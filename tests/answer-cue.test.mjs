import test from 'node:test'
import assert from 'node:assert/strict'
import {answerMoment,playAnswer} from '../src/answerCue.ts'
import {dealDiscovery,weighTries} from '../packages/game-core/rare.ts'

const round=dealDiscovery({seed:96,difficulty:'easy',locale:'en',mode:'endless',variant:'field-3'})
function outcome(...words){
 const run=weighTries(round,words.map(text=>({text,ms:1200})))
 assert.ok(run,'accepted guesses')
 return run.result
}
function listen(t){
 t.mock.timers.enable({apis:['setTimeout']})
 const cues=[],stops=[]
 const play=(name,rate,gain)=>{
  assert.ok(rate>=.85&&rate<=1.2&&gain>0&&gain<=1)
  cues.push(name)
  return ()=>stops.push(name)
 }
 return {cues,stops,play,tick:ms=>t.mock.timers.tick(ms)}
}

test('the kitchen reveal changes with the achievement and clears both layers on handover',t=>{
 const {cues,stops,play,tick}=listen(t)
 for(const [guesses,sounds] of [
   [['spoon'],['dive-wake','good-hit']],
   [['spoon','air fryer'],['dive-wake','level-up']],
   [['spoon','air fryer','dzezva'],['dive-wake','dive-sonar']]
 ]){
   const start=cues.length
   const stop=playAnswer(outcome(...guesses),false,false,play)
   tick(600)
   assert.deepEqual(cues.slice(start),sounds)
   stop()
   assert.deepEqual(stops,cues)
 }
})

test('a weaker follow-up, a tie or a timeout keeping an earlier score cannot replay an ovation',t=>{
 const {cues,play,tick}=listen(t)
 const previous=outcome('dzezva')
 const weaker=outcome('dzezva','spoon')
 assert.equal(previous.score,weaker.score)
 assert.equal(answerMoment(previous),'rare')
 const tie={...weaker,tried:[previous.pick,{...previous.pick,qid:'other'}]}
 for(const [result,banked] of [[weaker,false],[tie,false],[previous,true]]){
   assert.equal(answerMoment(result,banked),'kept')
   playAnswer(result,banked,false,play)
 }
 tick(1200)
 assert.deepEqual(cues,Array(3).fill('score-tick'))
})

test('an early exit stops the wake immediately and cancels the delayed sound',t=>{
 const {cues,play,tick,stops}=listen(t)
 const stop=playAnswer(outcome('dzezva'),false,false,play)
 tick(55)
 stop()
 tick(1000)
 assert.deepEqual(cues,['dive-wake'])
 assert.deepEqual(stops,cues)
})

test('score bands, misses and a still reveal stay distinct, even when audio is off',t=>{
 const {cues,play,tick}=listen(t)
 const hit=outcome('spoon')
 for(const [score,label] of [[57,'familiar'],[58,'clear'],[69,'clear'],[70,'unusual'],[80,'unusual'],[81,'rare'],[92,'rare'],[93,'exceptional']]){
   const r={...hit,score}
   assert.equal(answerMoment(r),label)
   playAnswer(r,false,true,()=>{})?.()
 }
 playAnswer({...hit,pick:null,score:0},false,false,play)
 playAnswer({...hit,score:93},false,true,play)
 tick(69)
 assert.deepEqual(cues,['miss','score-tick'])
 tick(1)
 assert.deepEqual(cues,['miss','score-tick','level-up'])
})
