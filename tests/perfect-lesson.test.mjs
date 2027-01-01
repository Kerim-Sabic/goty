import test from 'node:test'
import assert from 'node:assert/strict'
import {generatePrecision,precisionEvaluation} from '../packages/game-core/precision.ts'
import {evaluateColor,oklabDeltaE} from '../packages/game-core/perfect.ts'
import {perfectLesson} from '../packages/game-core/perfectLesson.ts'

test('wrap hue, leave exact mixes alone, keep revisions independent',()=>{
 const target=Object.freeze({h:12,s:72,l:51}),guess=Object.freeze({h:352,s:63,l:70})
 assert.equal(perfectLesson(target,target),null)
 assert.equal(perfectLesson(target,guess).options[0].mix.h,2)
 assert.equal(perfectLesson(guess,target).options[0].mix.h,2)
 for(const x of perfectLesson(target,guess).options){
   assert.equal(x.distance,oklabDeltaE(target,x.mix))
   for(const k of ['h','s','l'])if(k!==x.axis)assert.equal(x.mix[k],guess[k])
 }
})

test('compare current feedback, biggest gap, mark gain and perceptual distance',()=>{
 const totals=[0,0,0,0],worse=[0,0,0,0]
 let eligible=0,shown=0
 for(let seed=1;seed<=1000;seed++){
   const t=generatePrecision(seed,seed%2===0).tests.find(t=>t.kind==='color')
   if(!t)continue
   const goal=t.target
   const mid=(a,b)=>Math.round((a+b)/2)
   for(const guess of [t.start,{h:(goal.h+Math.round(((t.start.h-goal.h+540)%360-180)/2)+360)%360,s:mid(goal.s,t.start.s),l:mid(goal.l,t.start.l)}]){
     const move={kind:'color',guess}
     const e=precisionEvaluation(t,move)
     if(e.score===100)continue
     eligible++
     const lesson=perfectLesson(goal,guess)
     if(!lesson)continue
     shown++
     const {options,best}=lesson
     const axis={light:'l',dark:'l',vivid:'s',muted:'s',hue:'h'}[e.feedbackKey]
     const gaps={h:Math.abs(e.dH)/180,s:Math.abs(e.dS)/100,l:Math.abs(e.dL)/82}
     const mark=x=>precisionEvaluation(t,{kind:'color',guess:x.mix}).score
     const picks=[options.find(x=>x.axis===axis),options.reduce((a,b)=>gaps[b.axis]>gaps[a.axis]?b:a),
       options.reduce((a,b)=>mark(b)>mark(a)?b:a),best]
     picks.forEach((x,i)=>{
       const d=x?evaluateColor(t,{kind:'color',guess:x.mix},'medium').deltaE:e.deltaE
       totals[i]+=100*(e.deltaE-d)/e.deltaE
       if(d>e.deltaE)worse[i]++
     })
     assert.deepEqual(precisionEvaluation(t,move),e)
     assert.ok(best.distance<e.deltaE)
   }
 }
 console.log({eligible,shown,meanErrorReductionPct:totals.map(x=>+(x/shown).toFixed(2)),worse})
 assert.ok(shown>900&&totals.slice(0,3).every(x=>x<totals[3]))
 assert.equal(worse[3],0)
})
