import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed,utcDate} from '../packages/game-core/common.ts'
import {generate,evaluateSlice,solveTest,solveRound,polygonCentroid,perfect} from '../packages/game-core/perfect.ts'
import {canonicalCut,onSlate,sliceOffset,SLICE_PAD} from '../packages/game-core/slicePresentation.ts'

const horizontal=y=>({kind:'slice',a:{x:0,y},b:{x:1,y}})
const zero={x:0,y:0}
const rate=xs=>+(xs.reduce((a,b)=>a+b)/xs.length).toFixed(3)
function pair(t,offset,stroke,difficulty='medium'){
 const canonical=canonicalCut(stroke.a,stroke.b,offset)
 const shown={...t,vertices:t.vertices.map(v=>onSlate(v,offset))}
 const expected=evaluateSlice(shown,stroke,difficulty)
 if(!canonical){
  assert.equal(expected.crossed,false)
  return expected
 }
 const actual=evaluateSlice(t,canonical,difficulty)
 assert.equal(actual.crossed,expected.crossed)
 assert.ok(Math.abs(actual.ratioA-expected.ratioA)<1e-9)
 assert.equal(actual.score,expected.score)
 return actual
}
test('legacy daily reference and non-practice modes stay in original space',()=>{
 const scores=[]
 for(let i=0;i<1024;i++){
  const seed=dailySeed('perfect',utcDate(Date.UTC(2026,11,31+i)))
  const r=generate(seed,'medium','en','daily')
  const t=r.tests.find(x=>x.kind==='slice')
  if(!t)continue
  assert.deepEqual(sliceOffset(t,r),zero)
  scores.push(evaluateSlice(t,horizontal(.5),'medium').score)
 }
 assert.equal(scores.length,628)
 assert.equal(+rate(scores).toFixed(2),90.05)
 for(const mode of ['war','duel','daily','endless']){
  const r=generate(21,'hard','sr',mode,'slice')
  const original=solveRound(r)
  const input={round:r,moves:JSON.parse(JSON.stringify(original)),elapsedMs:36000}
  assert.ok(perfect.validate(input))
  assert.equal(perfect.score(input),100)
  const variants=mode==='endless'?[{archive:true},{target:0},{visit:true}]:[{}]
  for(const flags of variants){
   const offset=sliceOffset(r.tests[0],{...r,...flags})
   assert.deepEqual(offset,zero)
   const m=original.tests[0]
   assert.deepEqual(canonicalCut(m.a,m.b,offset),m)
  }
 }
})

test('10,000 paired medium boards, blind and informed policies, canonical replay',()=>{
 const results={},misses={},strata={}
 let clearance=1,clipped=0
 for(let seed=0;seed<10000;seed++){
  const round=generate(seed,'medium','en','endless','slice')
  const t=round.tests[0],offset=sliceOffset(t,round)
  assert.deepEqual(sliceOffset(t,{...round,locale:'sr'}),offset)
  const points=t.vertices.map(v=>onSlate(v,offset))
  for(const p of points)clearance=Math.min(clearance,p.x,p.y,1-p.x,1-p.y)
  const y=polygonCentroid(points).y
  const stratum=Math.abs(y-.5)<.08?'near':Math.abs(y-.5)<.16?'middle':'outer'
  function check(key,d,m){
   const ev=pair(t,d,m)
   ;(results[key]??=[]).push(ev.score)
   if(!ev.crossed)misses[key]=(misses[key]??0)+1
   return ev.score
  }
  check('oldMiddle',zero,horizontal(.5))
  check('middle',offset,horizontal(.5))
  check('vertical',offset,{kind:'slice',a:{x:.5,y:0},b:{x:.5,y:1}})
  check('diagonal',offset,{kind:'slice',a:{x:0,y:0},b:{x:1,y:1}})
  const box=vs=>(Math.min(...vs.map(v=>v.y))+Math.max(...vs.map(v=>v.y)))/2
  check('boxBefore',zero,horizontal(box(t.vertices)))
  check('boxAfter',offset,horizontal(box(points)))
  const a=check('centroidBefore',zero,horizontal(polygonCentroid(t.vertices).y))
  const b=check('centroidAfter',offset,horizontal(y))
  assert.equal(a,b)
  ;(strata[stratum]??=[]).push(b)
  for(const px of [165,295])check('plus3pxAt'+px,offset,horizontal(y+3/px))
  const tilt=seed%2===0?.25:-.25
  const stroke={kind:'slice',a:{x:0,y:y-tilt},b:{x:1,y:y+tilt}}
  check('angled',offset,stroke)
  const move=canonicalCut(stroke.a,stroke.b,offset)
  if(move.a.x!==-offset.x||Math.abs(move.b.x-(1-offset.x))>1e-10)clipped++
  const moves=solveRound(round)
  const ideal=solveTest(t)
  const mapped=canonicalCut(onSlate(ideal.a,offset),onSlate(ideal.b,offset),offset)
  assert.equal(evaluateSlice(t,mapped,'medium').score,100)
  moves.tests[0]=move
  assert.ok(perfect.validate({round,moves,elapsedMs:36000}))
 }
 const metrics=Object.fromEntries(Object.entries(results).map(([name,x])=>[name,{
  mean:rate(x),high:x.filter(n=>n>=80).length,noCut:misses[name]||0,
  onCut:+(x.reduce((a,b)=>a+b)/(x.length-(misses[name]||0))).toFixed(2)
 }]))

 console.log({metrics,clearance,clipped,strata:Object.entries(strata).map(([k,v])=>[k,v.length,rate(v)])})
 assert.ok(clearance>=SLICE_PAD-1e-10)
 assert.ok(clipped>100)
 assert.deepEqual(results.boxBefore,results.boxAfter)
 assert.ok(metrics.middle.onCut<metrics.oldMiddle.onCut-30)
 assert.ok(metrics.vertical.onCut<60)
 assert.ok(metrics.diagonal.onCut<70)
})

test('unforced and calm boards map diagonals without changing stored moves',()=>{
 for(const difficulty of ['easy','medium','hard']){
  for(const variant of [undefined,'calm']){
   let played=0
   for(let seed=0;seed<256;seed++){
    const round=generate(seed,difficulty,'bs','endless',variant)
    const slot=round.tests.findIndex(t=>t.kind==='slice')
    if(slot<0)continue
    played++
    const saved=JSON.stringify(round)
    const t=round.tests[slot],off=sliceOffset(t,round)
    const a=onSlate(polygonCentroid(t.vertices),off)
    const slope=(seed%81-40)/50
    const stroke={kind:'slice',a:{x:-.04,y:a.y-.25*slope},b:{x:1.04,y:a.y+.25*slope}}
    const ev=pair(t,off,stroke,difficulty)
    if(!ev.crossed)continue
    const moves=solveRound(round)
    moves.tests[slot]=canonicalCut(stroke.a,stroke.b,off)
    const input=JSON.parse(JSON.stringify({round,moves,elapsedMs:30000}))
    assert.ok(perfect.validate(input))
    assert.equal(perfect.score(input),Math.round((200+ev.score)/3))
    assert.equal(JSON.stringify(round),saved)
   }
   assert.ok(played>=100)
  }
 }
})
