import assert from 'node:assert/strict'
import bank from '../content/lockpick/words.json' with {type:'json'}
import {seedFor,shuffle} from '../packages/game-core/common.ts'
import {lockpick,lockpickAlphabet,lockpickLetters,lockpickView,lockpickRefusal} from '../packages/game-core/lockpick.ts'
import {lockpickOpenings,openingReview} from '../packages/game-core/lockpickStudy.ts'

const levels=['easy','medium','hard'],locales=['en','bs','hr','sr']
const sign=lock=>lock.marks.map(m=>m[0]).join('')
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const mean=xs=>sum(xs)/xs.length
const fraction=(xs,p)=>xs.filter(p).length/xs.length
function study(locale,level){
  const answers=bank[locale][level],n=answers.length
  const dial=w=>lockpickLetters(w,locale)
  const inside=answers.map(dial)
  const outside=levels.filter(d=>d!==level).flatMap(d=>bank[locale][d]).map(dial)
  // Use one real generated single-lock round per answer, then weight answers equally.
  const rounds=[]
  for(let seed=0,count=0;count<n;seed++){
    assert.ok(seed<5000)
    const r=lockpick.generate(seed,level,locale)
    const i=answers.indexOf(r.secrets[0])
    if(!rounds[i]){rounds[i]=r;count++}
  }
  const indices=inside.map((_,i)=>i)
  const profile=(letters,id)=>{
    const marks=rounds.map(r=>sign(lockpickView(r,[letters]).locks[0]))
    const buckets=new Map()
    for(const m of marks)buckets.set(m,(buckets.get(m)??0)+1)
    const sizes=marks.map(m=>buckets.get(m))
    return {letters,id,marks,sizes,left:mean(sizes),gold:mean(marks.map(m=>m.split('l').length-1)),
      middle:fraction(sizes,k=>k>=3&&k<=9),wide:fraction(sizes,k=>k>12),single:fraction(sizes,k=>k===1)}
  }
  const probes=outside.map(profile)
  // Distinct tradeoffs. Both openings must leave frequent mid-size branches.
  const edges=[]
  for(const a of probes)for(const b of probes){
    if(a.gold-b.gold<.1||a.left-b.left<.5||a.wide<b.wide||a.single-b.single<.04||Math.max(...a.sizes)<=Math.max(...b.sizes))continue
    if(new Set(b.letters.filter(x=>!a.letters.includes(x))).size<2)continue
    const merit=Math.min(a.middle,b.middle)+.25*(a.middle+b.middle)-.5*(a.wide+b.wide)
    edges.push({a,b,merit})
  }
  const used=new Set(),pairs=[]
  for(const {a,b} of edges.sort((x,y)=>y.merit-x.merit)){
    if(used.has(a)||used.has(b))continue
    used.add(a);used.add(b);pairs.push([a,b])
    if(pairs.length===8)break
  }
  return {n,rounds,indices,inside,outside,profile,probes,pairs}
}
const totals={},pools=[],trade=[0,0,0],finished=[0,0,0],joinedCounts={},uncurated={}
const lessons={}
const record=(name,row)=>(totals[name]??=[]).push(row)
for(const locale of locales)for(const level of levels){
 const {n,rounds,indices,inside,profile,probes,pairs}=study(locale,level)
 const candidates=inside.map(profile)
 // Give each target equal weight, as for the curated pair measurements.
 for(const metric of ['middle','wide','left','single'])
   (uncurated[metric]??=[]).push(...Array(n).fill(mean(probes.map(p=>p[metric]))))
 const repeated=i=>new Set(inside[i]).size<5
 const joined=i=>inside[i].some(x=>x.length>1||'љњџ'.includes(x))
 for(const x of inside.flat().filter(x=>x.length>1||'љњџ'.includes(x)))joinedCounts[x]=(joinedCounts[x]??0)+1
 const best=ps=>ps.slice().sort((a,b)=>a.left-b.left)[0]
 const fixed=best(candidates)
 const alphabet=lockpickAlphabet(locale)
 const frequencies=alphabet.map(x=>({x,hits:inside.filter(w=>w.includes(x)).length})).sort((a,b)=>b.hits-a.hits)
 const common=frequencies.slice(0,10).map(t=>t.x)
 const custom=Array.from({length:96},(_,s)=>profile(shuffle(common,seedFor('custom',s)).slice(0,5),-1))
 const free=best([...candidates,...probes,...custom])
 const history=new Map()
 // Every future candidate obeys the same locks. A legal single-lock guess already
 // puts exact letters there, so its fresh marks equal its replayed marks.
 function choose(ids,wide){
   const key=Number(wide)+'/'+ids.join(',')
   if(history.has(key))return history.get(key)
   let next,loss=Infinity
   function consider(p,possible){
     const counts=new Map()
     for(const i of ids)counts.set(p.marks[i],(counts.get(p.marks[i])??0)+1)
     const cost=sum([...counts.values()].map(m=>m*m))-Number(possible)
     if(cost<loss){loss=cost;next=p}
   }
   for(const i of ids)consider(candidates[i],true)
   if(wide&&ids.length>2){
     // Extra legal nonword probes preserve every position shared by survivors.
     const base=inside[ids[0]].map((x,k)=>ids.every(i=>inside[i][k]===x)?x:null)
     const varying=frequencies.map(f=>f.x).filter(x=>ids.some(i=>inside[i].some((y,k)=>!base[k]&&y===x)))
     for(let j=0;j<8;j++){
       const order=shuffle(varying,seedFor('probe',key,j))
       let at=0
       const letters=base.map(x=>x??order[at++%order.length])
       const marks=[]
       for(const i of ids)marks[i]=sign(lockpickView(rounds[i],[letters]).locks[0])
       consider({letters,marks},false)
     }
   }
   history.set(key,next)
   return next
 }
 function play(i,opening,wide=false){
   let ids=indices,p=opening,view
   const guesses=[],path=[]
   while(!view?.over){
     const guess=p.letters
     assert.equal(lockpickRefusal(rounds[i],guesses,guess),null)
     guesses.push(guess)
     view=lockpickView(rounds[i],guesses)
     const feedback=sign(view.locks[0])
     assert.equal(p.marks[i],feedback)
     ids=ids.filter(j=>p.marks[j]===feedback)
     assert.ok(ids.includes(i))
     path.push(ids.length)
     if(!view.over)p=choose(ids,wide)
   }
   const input={round:rounds[i],moves:{guesses},elapsedMs:30000}
   assert.ok(lockpick.validate(input))
   assert.equal(view.score,lockpick.score(input))
   return {first:path[0],second:path[1]??1,tries:view.tried,win:view.solved,locks:opening.marks[i].split('l').length-1}
 }
 assert.equal(pairs.length,8)
 const offered=new Set()
 let previous
 for(let index=0;index<24;index++){
   const choices=lockpickOpenings(locale,level,341,index)
   assert.deepEqual(choices,lockpickOpenings(locale,level,341,index))
   const pair=pairs.find(a=>a[0].letters.join()===choices.find(c=>c.style==='catch').letters.join())
   assert.ok(pair&&pair!==previous)
   previous=pair
   if(index%8===0)offered.clear()
   offered.add(pair)
   assert.equal(offered.size,index%8+1)
   assert.deepEqual(pair[1].letters,choices.find(c=>c.style==='split').letters)
   assert.ok(pair.every(p=>!inside.some(w=>w.join()===p.letters.join())))
 }
 const accepted=indices.filter(i=>fixed.sizes[i]>=3&&fixed.sizes[i]<=9)
 for(const [a,b] of pairs){
   assert.ok(a.sizes.some((s,i)=>s<b.sizes[i])&&a.sizes.some((s,i)=>s>b.sizes[i]))
 }
 const local=[]
 for(const i of indices){
   const base=play(i,fixed)
   record('fixed',base)
   record('free',play(i,free,true))
   if(accepted.includes(i))record('filtered',base)
   for(const carry of candidates)record('relay',play(i,carry))
   for(const [a,b] of pairs){
     const choices=[{style:'catch',letters:a.letters},{style:'split',letters:b.letters}]
     for(const picked of [0,1]){
       const probe=choices[picked].letters
       assert.equal(openingReview(rounds[i],{guesses:[probe]},choices),null)
       const guesses=picked?[probe,inside[i]]:Array(6).fill(probe)
       const result=openingReview(rounds[i],{guesses},choices)
       assert.equal(result.picked,picked)
       assert.deepEqual(result.solution,inside[i])
       assert.deepEqual(result.rows.map(r=>r.remaining),[a.sizes[i],b.sizes[i]])
       assert.deepEqual(result.rows.map(sign),[a.marks[i],b.marks[i]])
       const rows=[a,b].map(p=>({n:p.sizes[i],gold:p.marks[i].split('l').length-1}))
       const sorted=[...rows].sort((x,y)=>x.n-y.n)
       const expected=sorted[0].n===sorted[1].n?(sorted[0].n===1?'unique':'same'):
         sorted[0].gold<sorted[1].gold?'trade':sorted[0]===rows[picked]?'tighter':'wider'
       assert.equal(result.lesson,expected)
       lessons[result.lesson]=(lessons[result.lesson]??0)+1
       assert.equal(openingReview({...rounds[i],mode:'daily'},{guesses},choices),null)
     }
     const catchRow=play(i,a),splitRow=play(i,b)
     trade[1+Math.sign(catchRow.first-splitRow.first)]++
     finished[1+Math.sign(catchRow.tries-splitRow.tries)]++
     record('catch',catchRow);record('split',splitRow)
     for(const [row,p] of [[catchRow,a],[splitRow,b]]){
       local.push(row)
       record('choice',row)
       record('adaptive',play(i,p,true))
       if(repeated(i))record('repeat',row)
       if(joined(i))record('joined',row)
     }
   }
 }
 pools.push({locale,level,n,accepted:accepted.length,rep:indices.filter(repeated).length,join:indices.filter(joined).length,
   fixed:mean(fixed.sizes).toFixed(2),first:mean(local.map(r=>r.first)).toFixed(2),mid:(100*fraction(local,r=>r.first>=3&&r.first<=9)).toFixed(1),
   tries:mean(local.map(r=>r.tries)).toFixed(2),fails:local.filter(r=>!r.win).length})
}
console.table(pools)
assert.equal(Object.keys(lessons).length,5)
console.log('lessons',JSON.stringify(lessons))
console.log('all off-tier probes',Object.fromEntries(Object.entries(uncurated).map(([k,xs])=>[k,mean(xs).toFixed(4)])))
const pct=(rows,p)=>(100*fraction(rows,p)).toFixed(2)
const avg=(rows,k)=>mean(rows.map(r=>r[k])).toFixed(3)
console.table(Object.entries(totals).map(([name,rs])=>({name,runs:rs.length,locks:avg(rs,'locks'),left:avg(rs,'first'),
  singleton:pct(rs,r=>r.first===1),pair:pct(rs,r=>r.first===2),mid:pct(rs,r=>r.first>=3&&r.first<=9),
  wide:pct(rs,r=>r.first>12),bits:mean(rs.map(r=>Math.log2(r.first))).toFixed(2),still:pct(rs,r=>r.second>1),tries:avg(rs,'tries'),
  turns:[1,2,3,4,5,6].map(t=>rs.filter(r=>r.win&&r.tries===t).length).join('/'),lost:rs.filter(r=>!r.win).length})))
assert.throws(()=>lockpickOpenings('en','easy',0,-1),RangeError)
console.log('catch wins / ties / split wins',trade,'faster finish',finished,'joined dials',joinedCounts)
const start=performance.now()
for(let i=0;i<12000;i++)lockpickOpenings(locales[i%4],levels[i%3],42,i)
console.log('12000 offers ms',Math.round(performance.now()-start))
console.log('peak RSS MiB',Math.ceil(process.resourceUsage().maxRSS/1024))
