import test from 'node:test'
import assert from 'node:assert/strict'
import {circleMetrics,circleMove,circleRound,evaluateCircleTrial} from '../packages/game-core/circleTrial.ts'
import {instinct,instinctDeal,sharedInstruments,instruments,skillPoints} from '../packages/game-core/instinct.ts'
import {attempt,instrumentsBenchmark} from '../tools/gameplay-calibration.mjs'
import {rng,seedFor} from '../packages/game-core/common.ts'

function trace(seed,{n=80,spin=1,offset=0,size=1,height=1,distort=0,dx=0,dy=0}={}){
 const {radius:r,center:c}=circleRound(seed)
 return Array.from({length:n+1},(_,i)=>{
   const theta=offset+spin*i/n*2*Math.PI,radius=r*size*(1+distort*Math.sin(3*theta))
   return {x:c.x+r*dx+radius*Math.cos(theta),y:c.y+r*dy+radius*height*Math.sin(theta)}
 })
}
const points=(seed,args)=>skillPoints(evaluateCircleTrial(seed,circleMove(trace(seed,args))))

test('a complete circle scores equally in either direction, at any start and through a JSON replay',()=>{
 for(let seed=0;seed<1024;seed++){
   const {center:c,marker:m,radius:r}=circleRound(seed)
   assert(c.x>=r+56&&c.x<=944-r&&c.y>=r+56&&c.y<=944-r)
   assert(Math.abs(Math.hypot(m.x-c.x,m.y-c.y)-r)<1e-9)
   assert.deepEqual(circleRound(seed),circleRound(seed))
   for(const [spin,n] of [[1,64],[-1,256]]){
     const move=circleMove(trace(seed,{n,spin,offset:seed*.04}))
     assert.equal(move.path.length,Math.min(n+1,128))
     const after=JSON.parse(JSON.stringify(move))
     const metrics=circleMetrics(seed,after)
     assert.equal(metrics.accuracy,100,seed+' / '+spin)
     assert.equal(metrics.coverage,100)
     assert.equal(metrics.closure,100)
     assert.deepEqual(metrics,circleMetrics(seed,move))
   }
 }
})

test('ink length weighting removes pauses and avoids rewarding additional laps, reversals or missing arcs',()=>{
 for(let seed=0;seed<64;seed++){
   const path=trace(seed,{distort:.08,dx:.04})
   const pauses=path.flatMap((p,i)=>Array(i%14+1).fill(p))
   assert.deepEqual(circleMove(path),circleMove(pauses))
   const a=points(seed,{n:60,distort:.08,dx:.04})
   for(const n of [90,120,180,240,480])assert(Math.abs(a-points(seed,{n,distort:.08,dx:.04}))<=3)
   for(const spin of [-2,-.5,.5,.75,2,3])assert(points(seed,{spin})<15)
   const half=trace(seed,{spin:.5})
   assert.equal(evaluateCircleTrial(seed,circleMove([...half,...[...half].reverse()])),0)
   assert.equal(points(seed,{n:3})<10,true)
   assert(points(seed,{n:4})<30)
   assert(points(seed,{height:.65})<25)
   assert(points(seed,{n:16})>=94)
 }
})

test('size, position and roundness errors reduce points independently',()=>{
 for(let seed=0;seed<120;seed++){
   for(const key of ['size','dx','dy','distort']){
     const scores=[0,.03,.06,.1,.14].map(d=>points(seed,{[key]:key==='size'?1-d:d}))
     for(let i=1;i<scores.length;i++)assert(scores[i]<scores[i-1],key+' '+scores)
   }
 }
})

test('invalid, oversized or unreadable strokes are refused before any score',()=>{
 const seed=27,ok=circleMove(trace(seed)),p={x:10,y:20}
 let reads=0
 const accessor={get x(){reads++;return 10},y:5}
 assert.equal(circleMove([p,p,p]),undefined)
 assert.equal(circleMove([p,...trace(seed),{x:NaN,y:0}]),undefined)
 const sparse=[p,,...ok.path]
 for(const move of [null,{},[],{path:[]},{path:[p,p,p]},{path:[...ok.path,...ok.path]},{...ok,score:100},
  {path:sparse},{path:[accessor,...ok.path]},...[-1,1001,11.1,'0',NaN,null].map(x=>({path:[{x,y:1},...ok.path]}))]){
   assert.equal(evaluateCircleTrial(seed,move),null)
 }
 assert.equal(reads,0)
 const edge=circleMove([{x:-1,y:2000},p,{x:26.4,y:19.6}])
 assert.deepEqual(edge.path,[{x:0,y:1000},p,{x:26,y:20}])
})

test('the new Endless mix negotiates a separate stamp, keeps Calm identical and validates only its issued trials',()=>{
 const kinds=new Set()
 let count=0
 for(let i=0;i<1024;i++){
   const seed=seedFor('circle-evidence',i)
   const round=instinctDeal(seed,'easy','bs','endless','range-2')
   const calm=instinctDeal(seed,'medium','sr','endless','range-2-calm')
   assert.deepEqual(round.trials,calm.trials)
   assert(calm.calm&&!round.calm)
   assert.equal(new Set(round.trials.map(t=>t.kind)).size,3)
   round.trials.forEach(t=>kinds.add(t.kind))
   const j=round.trials.findIndex(t=>t.kind==='circle')
   if(j===-1)continue
   count++
   const input={round,moves:{tests:round.trials.map(t=>attempt(t,'perfect'))},elapsedMs:60000}
   assert.equal(instinct.score(input),100)
   assert(instinct.validate({...input,round:calm}))
   assert(!instinct.validate({...input,round:{...round,range:'range-1'}}))
   assert(!instinct.validate({...input,round:{...round,range:undefined}}))
   assert(!instinct.validate({...input,elapsedMs:0}))
   input.moves.tests[j].path[0].x=-1
   assert(!instinct.validate(input))
 }
 assert(count>100)
 assert.deepEqual(kinds,new Set(instruments))
 assert.equal(instruments.length,16)
 assert.equal(sharedInstruments.length,12)
 for(const mode of ['daily','war','duel'])assert.throws(()=>instinctDeal(1,'easy','en',mode,'range-2'),RangeError)
})

test('the expanded mix rewards deliberate placement over stock circles',t=>{
 const b=instrumentsBenchmark(3000,'endless','range-2')
 for(const k of ['random','fixed','middle','initial']){
   assert(b[k].clears42<12&&b[k].mean<25)
   assert(b[k].trials.circle<20)
 }
 assert(b.approx.trials.circle>45&&b.approx.trials.circle<80)
 assert(b.close.trials.circle>88&&b.perfect.trials.circle===100)
 t.diagnostic(Object.entries(b).map(([k,v])=>k+' '+v.trials.circle+' / mix '+v.mean+' / clears '+v.clears42).join(', '))
})

test('the coaching line names the dominant error, including a clean but misplaced circle',()=>{
 for(let seed=0;seed<32;seed++){
   const hint=options=>circleMetrics(seed,circleMove(trace(seed,options))).tip
   assert.equal(hint({}),'match')
   assert.equal(hint({dx:.12}),'center')
   assert.equal(hint({size:.88}),'grow')
   assert.equal(hint({size:1.12}),'shrink')
   assert.equal(hint({distort:.10}),'round')
   assert.equal(hint({spin:.95}),'close')
   assert.equal(hint({spin:2}),'loop')
 }
})

// Synthetic hand, not device measurements. Use the same 3% wobble and
// release 8 degrees beyond the join. Sensor jitter is in display pixels.
function gesture(seed,width,hz,{pause=250,overshoot=8,tremor=1.5,wobble=.03}={}){
 const {center,radius}=circleRound(seed),samples=Math.round(1.1*hz)
 const random=rng(seedFor('gesture',seed,seed+7))
 function noise(px){
   let z=-3
   for(let i=0;i<6;i++)z+=random()
   return z/Math.SQRT1_2*px*(1000/width)
 }
 const path=[]
 for(let i=0;i<samples;i++){
   const u=i/(samples-1),a=(360+overshoot)*u*Math.PI/180
   const r=radius*(1+wobble*Math.sin(3*a+1.3))
   const p={x:center.x+Math.cos(a)*r+noise(tremor),y:center.y+Math.sin(a)*r+noise(tremor)}
   path.push(p)
   if(Math.abs(u-.62)<.5/(samples-1)){
     for(let j=0;j<Math.round(hz*pause/1000);j++)path.push({x:p.x+noise(.4),y:p.y+noise(.4)})
   }
 }
 return circleMetrics(seed,circleMove(path)).accuracy
}

test('a pause and natural overlap are safe at different sampling rates without forgiving extra laps',t=>{
 const means=[],scores=[]
 for(const width of [320,390,768,1024])for(const hz of [30,60,120,240]){
   const sample=Array.from({length:300},(_,seed)=>gesture(seed,width,hz))
   const avg=a=>a.reduce((sum,x)=>sum+x,0)/a.length
   means.push(avg(sample))
   scores.push(avg(sample.map(skillPoints)))
 }
 const range=a=>[Math.min(...a),Math.max(...a)].map(n=>n.toFixed(2)).join(' to ')
 t.diagnostic('accuracy '+range(means)+', skill '+range(scores))
 assert(Math.min(...means)>91&&Math.max(...means)-Math.min(...means)<2.5)
 assert(Math.max(...scores)-Math.min(...scores)<5)
 for(let seed=0;seed<64;seed++){
   for(const pause of [300,800])assert(gesture(seed,320,60,{wobble:0,tremor:0,pause,overshoot:0})>=97)
   for(const spin of [-1.04,1.015,1.04])assert(points(seed,{spin})>=99)
   assert(points(seed,{spin:1.5})<5)
   assert(points(seed,{spin:1.15})<points(seed,{spin:1.09}))
   const {center,radius}=circleRound(seed)
   const zigzag=Array.from({length:128},(_,i)=>{
     const a=i/127*Math.PI*2,r=radius*(1+.08*Math.sin(24*a))
     return {x:center.x+r*Math.cos(a),y:center.y+r*Math.sin(a)}
   })
   assert(evaluateCircleTrial(seed,circleMove(zigzag))<47)
 }
})

test('the reveal accounts for each deduction, including a small miss on the smallest dial',()=>{
 const worst={shape:'round',center:'center',size:'grow',loop:'close'}
 for(let seed=0;seed<80;seed++){
   for(const [key,params] of [['shape',{distort:.09}],['center',{dx:.006}],['size',{size:.89}],['loop',{spin:.93}]]){
     const m=circleMetrics(seed,circleMove(trace(seed,params)))
     assert(m.accuracy<100)
     assert.equal(m.tip,worst[key])
     assert(m.grades[key]<100)
     assert.equal(m.grades[key],Math.min(...Object.values(m.grades)))
   }
 }
})
