import assert from 'node:assert/strict'
import {rng,seedFor,shuffle} from '../packages/game-core/common.ts'
import {chain,meters,scale,scaleScore} from '../packages/game-core/scale.ts'
import {sightScale} from '../packages/game-core/scaleRevision.ts'
import {band,tick} from '../packages/game-core/scalePresentation.ts'
import {generateStaffTrial,scaleTrial,snap,valueAt,RANGE} from '../packages/game-core/scaleTrial.ts'
import {generateDiscovery,reviewDiscovery,discoveryValue,discoveryPosition} from '../packages/game-core/discovery.ts'

// Mesa's six supplied dimensions, in metres. Temporary in-memory input, no art or new bank.
const extra=[['pingpong',.04,'diameter'],['puck',.0762,'diameter'],['tenpin',.381,'height'],
  ['stumps',.7112,'height'],['shuttle',56.0832,'height'],['elizabeth',96,'height']]
  .map(([id,meters,axis])=>({id,meters,axis}))
const base=chain.filter(x=>x.id!=='moon').map(x=>({id:x.id,axis:x.axis,meters:meters(x)}))
const catalog=[...base,...extra],newIds=extra.map(x=>x.id)
const index=new Map(catalog.map(x=>[x.id,x]))
const mean=a=>a.reduce((n,x)=>n+x,0)/a.length
const fmt=x=>+x.toFixed(2)
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const factor=(a,b)=>Math.max(a/b,b/a)
const seed=(set,i)=>seedFor('discovery-final',set,i)
const count=4000
assert.equal(base.length,21)

// Both alternatives use three disjoint pairs, the same rail, one guaranteed
// fresh target, hidden order, identical item scoring and a rounded mean.
function alternative(s,nearest){
  const random=rng(seedFor('discovery-1',s)),pick=a=>a[Math.floor(random()*a.length)]
  const used=new Set(),items=[]
  for(let i=0;i<3;i++){
    const refs=base.filter(a=>!used.has(a.meters))
    const options=(i?catalog:extra).filter(x=>!used.has(x.meters)).map(x=>({
      x,choices:refs.filter(a=>x.meters!==a.meters&&factor(a.meters,x.meters)<=6)
    })).filter(t=>t.choices.length)
    const {x,choices}=pick(options)
    const a=nearest?choices.sort((a,b)=>factor(x.meters,a.meters)-factor(x.meters,b.meters))[0]:pick(choices)
    items.push({id:x.id,axis:x.axis,referenceId:a.id,referenceMeters:a.meters,start:a.meters})
    used.add(a.meters);used.add(x.meters)
  }
  return shuffle(items,seedFor('discovery-order',s))
}

function board(mode,s){
  if(mode==='legacy'||mode==='sight-1'){
    const plugin=mode==='legacy'?scale:sightScale
    const round=plugin.generate(s,'hard','en','endless')
    const x=chain[round.piece],a=chain[round.reference],u=meters(x)/x.truth
    const {lo,hi,step}=mode==='legacy'?x:band(x.unit)
    const legal=g=>mode==='legacy'?+clamp(Math.round(g/u/step)*step,lo,hi).toFixed(5):tick(g/u,lo,hi,step)
    return {rows:[{id:x.id,axis:x.axis,ref:a.id,unit:x.unit,y:meters(x),start:round.start*u,
      lo:lo*u,hi:hi*u,mid:Math.sqrt(lo*hi)*u,project:g=>legal(g)*u}],
      score:([g])=>{
        const input={round,moves:{guess:legal(g)},elapsedMs:0}
        assert.ok(plugin.validate(input))
        return plugin.score(input)
      }}
  }
  if(mode==='staff'){
    const round=generateStaffTrial(s)
    return {rows:round.items.map(t=>({id:t.id,axis:chain[t.piece].axis,ref:'staff',unit:'m',y:meters(chain[t.piece]),
      start:t.start,...RANGE,mid:valueAt(.5),project:snap})),score:gs=>{
      const input={round,moves:{guesses:gs.map(snap)},elapsedMs:0}
      assert.ok(scaleTrial.validate(input))
      return scaleTrial.score(input)
    }}
  }
  const round=mode==='discovery'?generateDiscovery(s,catalog,newIds):null
  const items=round?.items??alternative(s,mode==='nearest')
  const rows=items.map(t=>{
    const a=t.referenceMeters
    return {id:t.id,axis:t.axis,ref:t.referenceId,unit:'m',y:index.get(t.id).meters,start:t.start,
      lo:a/8,hi:a*8,mid:a,project:g=>clamp(g,a/8,a*8)}
  })
  return {rows,score:gs=>{
    const guesses=gs.map((g,i)=>rows[i].project(g))
    const score=Math.round(mean(rows.map((r,i)=>scaleScore(guesses[i],r.y))))
    if(round)assert.equal(reviewDiscovery(round,catalog,guesses).score,score)
    return score
  }}
}

// Train on visible metadata, never a test subject's ID, seed, image or answer.
// Select the best mean item score among observed dimensions, using legal inputs.
const keys=[r=>r.unit+'|'+r.lo+'|'+r.hi,r=>r.unit+'|'+r.ref,r=>r.unit+'|'+r.ref+'|'+r.axis]
function train(mode){
  const maps=keys.map(()=>new Map())
  for(let i=0;i<count;i++)for(const r of board(mode,seed('train',i)).rows){
    keys.forEach((key,j)=>{
      const k=key(r)
      if(!maps[j].has(k))maps[j].set(k,{r,f:new Map()})
      const f=maps[j].get(k).f
      f.set(r.y,(f.get(r.y)??0)+1)
    })
  }
  for(const map of maps)for(const t of map.values()){
    let best=-1
    for(const c of t.f.keys()){
      const g=t.r.project(c)
      let sum=0
      for(const [y,n] of t.f)sum+=n*scaleScore(g,y)
      if(sum>best){best=sum;t.guess=g}
    }
  }
  return maps
}
const normal=random=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
// A stricter learner remembers previous targets perfectly and knows the
// current ruler. Refit after eliminating seen dimensions from training.
function eliminated(r,t,used){
  if(!t)return r.mid
  const left=[...t.f].filter(([m])=>!used.has(m))
  let best=-1,answer=t.guess
  for(const [x] of left){
    const candidate=r.project(x)
    const score=left.reduce((v,[y,n])=>v+n*scaleScore(candidate,y),0)
    if(score>best){best=score;answer=candidate}
  }
  return answer
}
// Median aggregation can reward spreading fixed guesses across the five
// slots. Coordinate ascent is a lower bound on that blind strategy.
function staffSpread(){
  const pool=[...new Set(base.map(x=>snap(x.meters)))]
  const train=Array.from({length:count},(_,i)=>generateStaffTrial(seed('train',i)).items.map(t=>t.piece))
  const table=pool.map(v=>chain.map(x=>scaleScore(v,meters(x))))
  const evaluate=g=>{
    let total=0
    for(const row of train){
      total+=row.map((piece,i)=>table[g[i]][piece]).sort((a,b)=>a-b)[2]
    }
    return total
  }
  let best=-1,slots
  for(const start of [[.09,.3,1.8,25,300],[.08,.22,.75,3.47,25],[25,300,.1,.5,1.8]]){
    const g=start.map(x=>pool.indexOf(x))
    assert.ok(g.every(k=>k>=0))
    for(let run=0;run<4;run++){
      let moved=false
      for(let j=0;j<5;j++){
        const old=g[j]
        let top=evaluate(g),choice=old
        for(let k=0;k<pool.length;k++){
          g[j]=k
          const value=evaluate(g)
          if(value>top){choice=k;top=value}
        }
        g[j]=choice
        moved||=choice!==old
      }
      if(!moved)break
    }
    if(evaluate(g)>best){best=evaluate(g);slots=g.map(k=>pool[k])}
  }
  return slots
}
const spread=staffSpread()
console.log('Metre fixed sequence',spread)
const summary={},detail={},seen=new Set()
const training=new Set(Array.from({length:count},(_,i)=>seed('train',i)))
assert.equal(training.size,count)
for(let i=0;i<count;i++)assert.ok(!training.has(seed('hold',i)))
for(const mode of ['legacy','sight-1','staff','nearest','wide','discovery']){
  const model=train(mode)
  const totals={},hits={}
  let singleton=0,n=0
  for(let i=0;i<count;i++){
    const s=seed('hold',i),{rows,score}=board(mode,s),random=rng(seedFor('uncertainty',i))
    const z=rows.map(()=>normal(random))
    const run=(name,fn)=>{
      const points=score(rows.map(fn))
      totals[name]=(totals[name]??0)+points
      hits[name]=(hits[name]??0)+Number(points>=80)
    }
    if(mode==='staff')run('spread',(_,k)=>spread[k])
    run('start',r=>r.start)
    run('mid',r=>r.mid)
    run('lo',r=>r.lo)
    run('hi',r=>r.hi)
    keys.forEach((key,j)=>run(['bounds','ref','axis'][j],r=>model[j].get(key(r))?.guess??r.mid))
    if(['nearest','wide','discovery'].includes(mode)){
      const used=new Set()
      run('prior',r=>{
        const g=eliminated(r,model[2].get(keys[2](r)),used)
        used.add(r.start);used.add(r.y)
        return g
      })
    }
    for(const q of [1.1,1.25,1.5])run(String(q), (r,k)=>r.y*q**z[k])
    for(const r of rows){
      const bucket=model[2].get(keys[2](r))
      n++
      singleton+=Number(bucket?.f.size===1)
      if(mode!=='discovery')continue
      seen.add(r.id)
      if(!newIds.includes(r.id))continue
      const d=detail[r.id]??={n:0,refs:new Set(),poss:0,single:0,axis:0,ref:0,small:0}
      d.n++;d.refs.add(r.ref);d.poss+=bucket?.f.size??0;d.single+=Number(bucket?.f.size===1)
      d.axis+=scaleScore(r.project(bucket?.guess??r.mid),r.y)
      d.ref+=scaleScore(r.project(model[1].get(keys[1](r))?.guess??r.mid),r.y)
      d.small+=Number(r.y<r.start)
    }
  }
  summary[mode]={...Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,fmt(v/count)])),
    singlePct:fmt(100*singleton/n),axis80:fmt(100*hits.axis/count),honest80:fmt(100*hits['1.25']/count)}
}
console.table(summary)
console.table(Object.fromEntries(Object.entries(detail).map(([id,d])=>[id,{n:d.n,refs:d.refs.size,meanChoices:fmt(d.poss/d.n),
  smallerPct:fmt(100*d.small/d.n),singlePct:fmt(100*d.single/d.n),ref:fmt(d.ref/d.n),axis:fmt(d.axis/d.n)}])))
console.log('unseen targets',catalog.filter(x=>!seen.has(x.id)).map(x=>x.id))
assert.equal(Object.keys(detail).length,6)
assert.ok(summary.discovery.start<summary.wide.start&&summary.discovery.axis<summary.nearest.axis)
assert.ok(summary.discovery['1.1']>summary.discovery['1.25']&&summary.discovery['1.25']>summary.discovery['1.5'])

// Extend only for the capacity check. These six synthetic lengths do not
// represent published specimens and never contribute to the simulation above.
const mocks=[.13,.43,.68,1.1,2.2,4.9].map((meters,i)=>({id:'mock-'+i,meters,axis:'length'}))
for(const added of [[],extra,[...extra,...mocks]]){
  const pool=[...base,...added],ids=added.map(x=>x.id),seenIds=new Set()
  for(let i=0;i<500;i++){
    const round=generateDiscovery(i,pool,ids)
    assert.deepEqual(round,generateDiscovery(i,[...pool].reverse(),[...ids].reverse()))
    const answers=round.items.map(t=>pool.find(x=>x.id===t.id).meters)
    assert.equal(new Set([...answers,...round.items.map(t=>t.referenceMeters)]).size,6)
    assert.equal(new Set(round.items.flatMap(t=>[t.id,t.referenceId])).size,6)
    assert.ok(!ids.length||round.items.some(t=>ids.includes(t.id)))
    for(const [j,t] of round.items.entries()){
      seenIds.add(t.id)
      assert.ok(!ids.includes(t.referenceId))
      assert.ok(!('meters' in t))
      assert.equal(t.start,t.referenceMeters)
      assert.equal(discoveryValue(t.start,0),t.start/8)
      assert.equal(discoveryValue(t.start,1),t.start*8)
      assert.equal(discoveryValue(t.start,.5),t.start)
      assert.ok(Math.abs(discoveryValue(t.start,discoveryPosition(t.start,answers[j]))/answers[j]-1)<1e-12)
    }
    const exact=reviewDiscovery(round,pool,answers)
    assert.equal(exact.score,100)
    assert.equal(exact.mastery,3)
    assert.equal(reviewDiscovery(round,pool,answers.slice(1)),null)
    assert.equal(reviewDiscovery(round,pool,[...answers,1]),null)
    for(const invalid of [NaN,Infinity,0,-1,round.items[0].start*9]){
      assert.equal(reviewDiscovery(round,pool,[invalid,...answers.slice(1)]),null)
    }
  }
  assert.ok(ids.every(id=>seenIds.has(id)))
  console.log('500 deterministic boards, new subjects seen',ids.length)
}
assert.throws(()=>generateDiscovery(0,[...base,base[0]]))
assert.throws(()=>generateDiscovery(1,base,['absent']))
assert.throws(()=>generateDiscovery(1,base,['moon']))
assert.throws(()=>generateDiscovery(1,base.map(x=>({...x,meters:1}))))
assert.throws(()=>generateDiscovery(1,[...base,{id:'bad',meters:NaN,axis:'height'}]))
assert.throws(()=>generateDiscovery(1.5,base))
console.log('deal, rail, review and invalid-input checks passed')
