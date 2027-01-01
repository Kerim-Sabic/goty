import assert from 'node:assert/strict'
import {test} from 'node:test'
import {top,topKinds,topName,topMark,topScope,topTurns,topValue} from '../packages/game-core/top.ts'
import {startGap,reviewGap,retryGap,nextGap} from '../packages/game-core/topGap.ts'
import panels from '../content/top/panels.json' with {type:'json'}

const locales=['en','hr','sr','bs']
const json=x=>JSON.parse(JSON.stringify(x))
const facts=new Map(Object.values(panels).flat().map(f=>[f.qid,f]))
const ids=Object.fromEntries(locales.map(l=>[l,Object.fromEntries(topKinds.map(k=>
 [k,new Map(panels[k].map(f=>[topName(f,l),f]))]))]))
const marks=new Map([...facts.values()].map(f=>[f,locales.map(l=>topMark(f,l))]))
const distinct=(a,b)=>a.value!==b.value&&marks.get(a).every((m,i)=>m!==marks.get(b)[i])
const equalPair=(pair,anchors)=>pair.every(c=>anchors.includes(c))
function counts(deck,seen,[low,high]){
 const n=[0,0,0]
 for(const f of deck)if(!seen.has(f.value)&&distinct(f,low)&&distinct(f,high)){
   n[Number(f.value>low.value)+Number(f.value>high.value)]++
 }
 return n
}
function completed(seed,turn,difficulty='easy',mode='endless'){
 const round=top.generate(seed,difficulty,'en',mode)
 const picks=topTurns(round).slice(0,turn).map(t=>t.winner)
 if(turn<10)picks.push(1-topTurns(round)[turn].winner)
 return {round,picks}
}

test('only fully revealed Endless prefixes seed a prior, including a zero and a perfect run',()=>{
 const p=completed(15,3),fresh=json(startGap(1,'en'))
 for(const bad of [completed(15,3,'easy','daily'),completed(15,3,'easy','duel'),completed(15,3,'easy','war'),
   {...p,picks:[]},{...p,picks:[2]},{...p,picks:p.picks.slice(0,3)},{...p,picks:[...p.picks,1]},
   {...p,round:{...p.round,version:'old'}},{...p,round:{...p.round,sequence:Array(11)}},
   {...p,round:{...p.round,sequence:p.round.sequence.toReversed()}}]){
   assert.deepEqual(json(startGap(1,'en',bad)),fresh)
 }
 for(const turn of [0,10])for(let seed=0;seed<48;seed++){
   const prior=completed(seed,turn,'hard'),original=JSON.stringify(prior)
   assert.equal(startGap(seed,'en',prior).kind,prior.round.kind)
   assert.equal(JSON.stringify(prior),original)
 }
 for(const seed of [NaN,1.3,Infinity,2**53])assert.throws(()=>startGap(seed,'en'),RangeError)
 for(const seed of [0,-1,Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER])assert.equal(startGap(seed,'en').leg,1)
 assert.throws(()=>startGap(1,'de'),RangeError)
 const leg=startGap(1,'en')
 for(const i of [-1,3,1.5,'0',null,undefined])assert.throws(()=>reviewGap(leg,i),RangeError)
 assert.throws(()=>{leg.target.name='changed'},TypeError)
})

test('language changes preserve all slots, retry and continuation regardless of chosen rank',()=>{
 for(let seed=0;seed<96;seed++){
   const prior=seed%3?completed(seed,seed%11,'medium'):undefined
   const paths=locales.map(l=>{
     const path=[]
     let leg=startGap(seed,l,prior)
     while(leg){
       assert.equal(leg.scope,topScope[leg.kind][l])
       assert.deepEqual(Object.keys(json(leg)).sort(),['anchors','kind','leg','origin','scope','target'])
       assert.deepEqual(Object.keys(leg.target).sort(),['mark','name'])
       const review=reviewGap(leg,0)
       for(const choice of [1,2]){
         const again=reviewGap(retryGap(review),choice)
         assert.equal(again.choice,choice)
         assert.deepEqual(json(again),{...json(review),choice})
         assert.deepEqual(json(nextGap(again)),json(nextGap(review)))
       }
       const trio=review.ordered.map(c=>ids[l][leg.kind].get(c.name))
       assert.ok(trio.every(Boolean))
       path.push([leg.origin,review.correct,...trio.map(c=>c.qid)])
       assert.equal(leg.target.name,review.ordered[review.correct].name)
       leg=nextGap(review)
     }
     return path
   })
   for(const path of paths)assert.deepEqual(path,paths[0])
 }
})

function study(withPrior){
 const n=withPrior?12000:6000
 const origins={},lengths=[0,0,0],slots=[0,0,0],kinds={},cards=new Set(),deals=new Set()
 let modal=0,seedPick=0,raw=0
 for(let s=0;s<n;s++){
   const locale=locales[(s+Math.floor(s/4))%4]
   const prior=withPrior?completed(Math.floor(s/5),[0,1,4,8,9][s%5]):undefined
   const previous=prior?topTurns(prior.round).slice(0,prior.picks.length).reverse():[]
   const seen=new Set(previous.flatMap(t=>t.pair.map(f=>f.value)))
   if(prior){
     const input={round:prior.round,moves:{picks:prior.picks},elapsedMs:5000}
     assert.ok(top.validate(input))
     assert.equal(top.score(input),10*(prior.picks.length-1))
   }
   let leg=startGap(s,locale,prior),carry=null,number=0
   const {kind,origin}=leg
   if(prior)assert.equal(kind,prior.round.kind)
   else assert.equal(origin,'fresh')
   origins[origin]=(origins[origin]??0)+1
   kinds[kind]??=[0,0,0]
   const deck=panels[kind],lookup=ids[locale][kind]
   while(leg){
     assert.equal(leg.leg,++number)
     assert.ok(number<=3)
     assert.equal(leg.kind,kind)
     const anchors=leg.anchors.map(c=>lookup.get(c.name)),target=lookup.get(leg.target.name)
     const [a,b]=anchors
     assert.ok(a.value<b.value&&distinct(a,b)&&distinct(a,target)&&distinct(b,target))
     assert.ok(!seen.has(target.value))
     const bins=counts(deck,seen,anchors)
     assert.ok(bins.every(Boolean))
     if(carry){
       assert.equal(leg.origin,'carry')
       assert.ok(anchors.includes(carry))
     }else{
       const match=previous.findIndex(t=>counts(deck,seen,t.pair.toSorted((x,y)=>x.value-y.value)).every(Boolean))
       if(match>=0){
         assert.equal(origin,match?'earlier':'last')
         assert.ok(equalPair(previous[match].pair,anchors))
       }else if(origin==='reference'){
         assert.equal(anchors.filter(f=>seen.has(f.value)).length,1)
         assert.ok(previous[0].pair.some(f=>anchors.includes(f)))
       }else assert.ok(origin==='fresh'&&anchors.every(f=>!seen.has(f.value)))
     }
     const r=reviewGap(leg,s%3)
     const sorted=[a,b,target].sort((x,y)=>x.value-y.value)
     assert.equal(r.correct,sorted.indexOf(target))
     assert.deepEqual(r.gaps,[sorted[1].value-sorted[0].value,sorted[2].value-sorted[1].value])
     for(const [i,f] of sorted.entries()){
       const c=r.ordered[i]
       assert.equal(c.value,f.value)
       assert.equal(c.display,topValue(kind,f.value))
       assert.equal(c.name,topName(f,locale))
       assert.equal(c.mark,topMark(f,locale))
       if(f!==target)assert.deepEqual(c,leg.anchors[anchors.indexOf(f)])
       else assert.deepEqual(leg.target,{name:c.name,mark:c.mark})
       seen.add(f.value)
     }
     if(number===1){
       slots[r.correct]++
       kinds[kind][r.correct]++
       const largest=Math.max(...bins)
       raw+=largest/(bins[0]+bins[1]+bins[2])
       modal+=Number(bins.indexOf(largest)===r.correct)
       seedPick+=Number(s%3===r.correct)
       cards.add(target.qid);deals.add([a.qid,b.qid,target.qid].join('/'))
     }
     carry=target
     leg=nextGap(r)
     assert.equal(!!leg,r.hasNext)
     if(!leg&&number<3){
       const free=deck.filter(f=>!seen.has(f.value))
       const possible=free.some(f=>f.value<target.value)&&free.some(f=>f.value>target.value)&&
         [a,b,...free].some(f=>distinct(target,f)&&
         counts(deck,seen,[target,f].sort((x,y)=>x.value-y.value)).every(Boolean))
       assert.equal(possible,false)
     }
   }
   lengths[number-1]++
 }
 console.log({withPrior,n,origins,lengths,slots,kinds,cards:cards.size,deals:deals.size,modal,seedPick,raw:raw/n})
 for(const row of [slots,...Object.values(kinds)])for(const k of row)
   assert.ok(Math.abs(k/row.reduce((a,b)=>a+b)-1/3)<.05)
 assert.ok(Math.abs(modal/n-1/3)<.03&&Math.abs(seedPick/n-1/3)<.03)
 assert.ok(lengths.every(Boolean)&&cards.size>=350)
}
test('standalone practice across all bank types',()=>study(false))
test('real local losses, first and subsequent placements',()=>study(true))
