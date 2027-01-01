import {seedFor,rng,shuffle} from '../packages/game-core/common.ts'
import {instinctDeal,instinct,angle,spatial,trialScore,trialAccuracy} from '../packages/game-core/instinct.ts'
import {angleRound,turn} from '../packages/game-core/angleTrial.ts'
import {spatialBoard,spatialTarget,spatialStart} from '../packages/game-core/spatialTrial.ts'
import {circleMove,circleRound} from '../packages/game-core/circleTrial.ts'
import {halfAnswer,halfRound} from '../packages/game-core/halfTrial.ts'
import {reflectionRound} from '../packages/game-core/reflectionTrial.ts'
import {parallelRound,parallelTurn} from '../packages/game-core/parallelTrial.ts'
import {recallRound} from '../packages/game-core/recallTrial.ts'
import {knowledgeExposure} from './knowledge-exposure.mjs'
export {knowledgeExposure}
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
const pct=(n,d)=>Math.round(10000*n/d)/100
const clamp=(v,l,h)=>Math.max(l,Math.min(h,Math.round(v)))
const range=(n)=>Array.from({length:n},(_,i)=>i)
const names=['random','fixed','middle','initial','approx','close','perfect']

// Approximate players inject bounded errors in the instrument's natural units.
// All blind players know the input format, including how many tiles to tap.
// There is no score search and no recording or use of real player behaviour.
export function attempt({kind,seed},bot){
 const random=rng(seedFor('simulated-response',seed,kind)),r=n=>Math.floor(random()*n)
 const noise=2*random()-1
 const e=bot==='approx'?1:bot==='close'?.2:0
 const uninformed=names.indexOf(bot)<4
 const pick=(randomValue,fixed,middle,start,exact)=>bot==='random'?randomValue:bot==='fixed'?fixed:
   bot==='middle'?middle:bot==='initial'?start:exact
 if(kind==='circle'){
  // Blind strategies draw ordinary circles, with no access to the seed's
  // outline. Informed strokes can drift in position, radius and curvature.
  let x=500,y=500,radius=bot==='fixed'?250:bot==='initial'?320:290
  let wobble=0
  if(bot==='random'){x=315+r(370);y=315+r(370);radius=190+r(130)}
  if(!uninformed){
   const b=circleRound(seed)
   x=b.center.x+b.radius*noise*.085*e
   y=b.center.y+b.radius*(2*random()-1)*.085*e
   radius=b.radius*(1+(2*random()-1)*.085*e)
   wobble=.075*e
  }
  return circleMove(range(65).map(i=>{
   const a=i*Math.PI/32,rad=radius*(1+wobble*Math.cos(3*a))
   return {x:x+Math.cos(a)*rad,y:y+Math.sin(a)*rad}
  }))
 }
 if(angle(kind)){
  const b=angleRound(kind,seed)
  return pick(r(3600)/10,90,180,kind==='read'?180:b.start,turn(b.target+noise*24*e))
 }
 if(spatial(kind)){
  const b=spatialBoard(kind,seed),a=spatialTarget(b)
  if(bot==='initial')return spatialStart(b,seed)
  if(kind==='count')return {value:pick(1+r(30),15,16,16,clamp(a.value+noise*4*e,1,30))}
  if(kind==='center')return pick({x:r(1001),y:r(501)},{x:333,y:250},{x:500,y:250},{x:500,y:250},
   {x:clamp(a.x+noise*65*e,0,1000),y:clamp(a.y+(2*random()-1)*65*e,0,500)})
  return {value:pick(r(1001),333,500,500,clamp(a.value+noise*110*e,0,1000))}
 }
 if(kind==='half'){
   const b=halfRound(seed)
   if(uninformed)return {value:pick(r(1001),333,500,b.start)}
   return {value:clamp(halfAnswer(seed).value+noise*42*e,0,1000)}
 }
 if(kind==='parallel'){
   const b=parallelRound(seed)
   if(uninformed)return pick(r(1800)/10,45,90,b.start)
   return parallelTurn(b.target+noise*12*e)
 }
 if(kind==='reflection'){
   const b=reflectionRound(seed)
   if(uninformed)return pick({x:r(1001),y:r(501)},{x:333,y:250},{x:500,y:250},b.start)
   return {x:clamp(b.target.x+noise*52*e,0,1000),y:clamp(b.target.y+(2*random()-1)*52*e,0,500)}
 }
 const b=recallRound(kind,seed)
 if(kind==='rotation')return {degrees:pick(r(360),90,180,0,Math.round(b.degrees+noise*27*e+360)%360)}
 if(kind==='duration')return {ms:pick(1800+r(5001),4000,4300,7000,Math.round(b.ms*(1+noise*.22*e)))}
 if(kind==='tempo')return {intervals:range(4).map(()=>pick(440+r(461),600,670,500,Math.round(b.period*(1+(noise*.13+(random()-.5)*.14)*e))))}
 const targets=b.cells
 const plan=bot==='random'?shuffle(range(12),seedFor('guess',seed)):bot==='middle'?[5,6,1,2,9,10]:range(12)
 if(uninformed)return {cells:plan.slice(0,targets.length).sort((a,b)=>a-b)}
 const misses=bot==='approx'?1+r(2):bot==='close'&&random()<.3?1:0
 return {cells:targets.slice(misses).concat(plan.filter(c=>!targets.includes(c)).slice(0,misses)).sort((a,b)=>a-b)}
}
export function instrumentsBenchmark(n=2000,mode='war',variant){
 const out={}
 for(const bot of names){
  const scores=[],per={}
  for(let i=0;i<n;i++){
   const round=instinctDeal(seedFor('instinct-benchmark-v1',i),'medium','en',mode,variant)
   const tests=round.trials.map(t=>attempt(t,bot))
   const input={round,moves:{tests},elapsedMs:90000}
   if(!instinct.validate(input))throw new Error('Invalid bot '+JSON.stringify([bot,i,tests]))
   scores.push(instinct.score(input))
   round.trials.forEach((t,j)=>(per[t.kind]??=[]).push(trialScore(t,tests[j])))
  }
  out[bot]={mean:+mean(scores).toFixed(2),clears42:pct(scores.filter(x=>x>=42).length,n),
    trials:Object.fromEntries(Object.entries(per).map(([k,v])=>[k,+mean(v).toFixed(1)]))}
 }
 return out
}
// Training draws never participate in instrumentsBenchmark.
export function curveBenchmark(n){
 const curves={
  linear:p=>p,square:p=>p*p,power:p=>p**2.5,gauss:p=>Math.exp(-10*(1-p)**2),
  logistic:p=>p/(1+3*(1-p)),hybrid:p=>p/(1+9*(1-p)**2),hybrid12:p=>p/(1+12*(1-p)**2)
 }
 return Object.fromEntries(names.map(bot=>{
  const totals=Object.fromEntries(Object.keys(curves).map(k=>[k,[]]))
  for(let i=0;i<n;i++){
   const {trials}=instinctDeal(seedFor('calibration-training',i),'medium','en','war')
   const a=trials.map(t=>trialAccuracy(t,attempt(t,bot))/100)
   for(const [k,f] of Object.entries(curves)){
    const v=mean(a.map(p=>p===1?100:Math.min(99,Math.round(100*f(p)))))
    totals[k].push(Math.round(v))
   }
  }
  return [bot,Object.fromEntries(Object.entries(totals).map(([k,values])=>[k,{
   mean:+mean(values).toFixed(2),clears42:pct(values.filter(x=>x>=42).length,n)
  }]))]
 }))
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const n=Number(process.argv[2]??2000)
 if(!Number.isInteger(n)||n<1||n>10000)throw Error('Choose 1–10000 rounds')
 const war=instrumentsBenchmark(n),knowledge=knowledgeExposure()
 console.log(JSON.stringify({n,war,knowledge,training:curveBenchmark(n)},null,2))
}
