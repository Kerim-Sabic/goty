import test from 'node:test'
import assert from 'node:assert/strict'
import {answerMoment,playAnswer,findCue} from '../src/answerCue.ts'
import {dealDiscovery,weighTries} from '../packages/game-core/rare.ts'
import {sessionPanel,sessionResult} from '../packages/game-core/answerSession.ts'
import {oddity,ODDITIES} from '../packages/game-core/oddity.ts'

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

// One answer per stop. Seed 96 in English holds one example of every find.
const dive=dealDiscovery({seed:96,difficulty:'easy',locale:'en',mode:'endless',variant:'dive-1'})
const finds=[['plate',0,'common'],['barium',1,'uncommon'],['oryx',2,'rare'],['gabon',3,'epic'],['anise',4,'legendary']]
function stop(word,index){
 const result=sessionResult(dive,index,word)
 assert.ok(result?.pick&&!('tried' in result),word)
 return {result,picks:sessionPanel(dive,index).picks}
}
// The engine's own limits: a name heard twice sooner than this is dropped.
const cooldown={'dive-sonar':320,'water-float':360,'water-gate':90,'water-step':70,'score-tick':70}
// Longest take of each clip in ms, from audio/manifest.json, audio/contact.json and audio/oddsea.mjs.
const length={'dive-wake':1430,'dive-sonar':1120,'water-step':108,'water-gate':260,'water-float':571,'great-hit':1370,'cloud-clears':1180,'score-tick':100}
const allowed=Object.keys(length)
const ends=plan=>Math.max(...plan.map(([at,name,rate])=>at+length[name]/rate))
function timeline(t,result,picks,still=false){
 const sound=listen(t),heard=[]
 const clock={now:0}
 const stop=playAnswer(result,false,still,(name,rate,gain)=>{heard.push([clock.now,name,rate,gain]);return sound.play(name,rate,gain)},picks)
 const advance=ms=>{for(let i=0;i<ms;i++){clock.now++;sound.tick(1)}}
 return {heard,stop,advance,stops:sound.stops,cues:sound.cues}
}

test('the five finds follow their own schedules on the real dive, and the board of the question decides the find',t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 assert.deepEqual(ODDITIES.map(o=>o.id),finds.map(f=>f[2]))
 const spans=[]
 for(const [word,index,find] of finds){
   const {result,picks}=stop(word,index)
   assert.equal(oddity(result.score,picks).id,find)
   assert.equal(answerMoment(result,false,picks),find)
   for(const still of [false,true]){
     const plan=findCue(find,still),heard=[]
     let now=0
     const cancel=playAnswer(result,false,still,(name,rate,gain)=>{heard.push([now,name,rate,gain])},picks)
     for(;now<4000;now++)t.mock.timers.tick(1)
     // Timers fire on the tick that reaches them: the layer at 0 is synchronous.
     assert.deepEqual(heard.map(([at,...rest])=>[at&&at+1,...rest]),plan.map(x=>[...x]),find+(still?' still':''))
     cancel()
   }
   spans.push(ends(findCue(find)))
 }
 // anise scores 84: Epic on the fixed cutoffs, Legendary on the spice board.
 const {result,picks}=stop('anise',4)
 assert.equal(result.score,84)
 assert.equal(answerMoment(result),'epic')
 assert.equal(answerMoment(result,false,picks),'legendary')
 assert.deepEqual(spans,[...spans].sort((a,b)=>a-b),'each find sounds for longer than the one below')
 assert.ok(spans[0]<1300&&spans[4]>3000&&spans[4]<3200)
})

test('every find has a layer no lower find has, grows with rank and uses only short water, sonar and shimmer sounds',()=>{
 const order=['unranked',...finds.map(f=>f[2])]
 for(const still of [false,true]){
   const lower=new Set(),seen=new Set()
   let last=-1
   for(const find of order){
     const plan=findCue(find,still)
     const voice=([at,name,rate])=>name+'@'+rate
     for(const [at,name,rate,gain] of plan){
       assert.ok(allowed.includes(name),name)
       assert.ok(Number.isInteger(at)&&at>=0&&rate>=.85&&rate<=1.2&&gain>0&&gain<=1,find)
     }
     assert.equal(plan[0][0],0,'an accepted answer is confirmed at once')
     assert.equal(plan[0][1],still?'score-tick':'dive-wake')
     assert.equal(plan.filter(x=>x[1]==='dive-wake').length,still?0:1,'no moving wake in a still reveal')
     const at=plan.map(x=>x[0])
     assert.deepEqual(at,[...at].sort((a,b)=>a-b))
     // No name returns inside its cooldown, or the engine would drop the second one.
     for(const [i,[t1,name]] of plan.entries())for(const [t0,other] of plan.slice(0,i)){
       if(other===name)assert.ok(t1-t0>=(cooldown[name]??25)+80,find+' '+name)
     }
     const accents=plan.slice(1).map(voice)
     if(find!=='unranked')assert.ok(accents.some(x=>!lower.has(x)),find+' has its own signature')
     const shape=accents.join()
     assert.ok(!seen.has(shape),find+' is not a copy')
     seen.add(shape)
     for(const x of accents)lower.add(x)
     assert.ok(ends(plan)>last,find+' sounds for longer')
     last=ends(plan)
     if(still)assert.ok(at.at(-1)<=800&&last<2400,'a still reveal stays short')
   }
 }
 // Deeper and stronger with rank. Contact sounds always play at their own pitch.
 const wakes=order.map(find=>findCue(find)[0])
 for(let i=1;i<wakes.length;i++)assert.ok(wakes[i][2]<wakes[i-1][2]&&wakes[i][3]>wakes[i-1][3])
 for(const find of order)for(const [at,name,rate] of [...findCue(find),...findCue(find,true)])if(name.startsWith('water-'))assert.equal(rate,1)
})

test('leaving before, between and after the layers of a Legendary find cancels the rest and stops each voice once',t=>{
 const {result,picks}=stop('anise',4)
 const plan=findCue('legendary')
 assert.equal(plan.length,6)
 for(const [leave,started] of [[0,1],[55,1],[279,1],[281,2],[700,3],[1100,4],[1500,5],[1950,6],[3500,6]]){
   const {heard,stop:cancel,advance,stops,cues}=timeline(t,result,picks)
   advance(leave)
   assert.equal(heard.length,started,'before leaving at '+leave)
   cancel()
   assert.deepEqual(stops,plan.slice(0,started).map(x=>x[1]),'every started voice is stopped at '+leave)
   advance(4000)
   assert.equal(heard.length,started,'nothing begins after leaving at '+leave)
   cancel()
   assert.equal(stops.length,started,'a second cleanup stops nothing twice')
   assert.deepEqual(cues,heard.map(x=>x[1]))
   t.mock.timers.reset()
 }
})

test('every find cleans up in still and moving reveals, and with audio off',t=>{
 for(const [word,index,find] of finds)for(const still of [false,true]){
   const {result,picks}=stop(word,index)
   const plan=findCue(find,still)
   const early=timeline(t,result,picks,still)
   early.advance(plan[1][0]-1)
   early.stop()
   early.advance(4000)
   assert.deepEqual(early.cues,[plan[0][1]],find+' cancelled before its signature')
   assert.deepEqual(early.stops,early.cues)
   t.mock.timers.reset()
   const late=timeline(t,result,picks,still)
   late.advance(4000)
   assert.deepEqual(late.cues,plan.map(x=>x[1]))
   late.stop()
   assert.deepEqual(late.stops,late.cues,find+' stopped after every layer')
   t.mock.timers.reset()
   // Muted or backgrounded playback returns nothing to stop.
   t.mock.timers.enable({apis:['setTimeout']})
   const silent=playAnswer(result,false,still,()=>{},picks)
   t.mock.timers.tick(4000)
   silent()
   t.mock.timers.reset()
 }
})

test('an accepted answer under Common, a pass and a kept score stay plain',t=>{
 const {cues,play,tick}=listen(t)
 const {result,picks}=stop('plate',0)
 const low={...result,score:29}
 assert.equal(oddity(29,picks),null)
 assert.equal(answerMoment(low,false,picks),'unranked')
 playAnswer(low,false,false,play,picks)
 playAnswer(low,false,true,play,picks)
 playAnswer({...result,pick:null,score:0},false,false,play,picks)
 assert.equal(answerMoment(result,true,picks),'kept')
 playAnswer(result,true,false,play,picks)
 tick(4000)
 assert.deepEqual(cues,['dive-wake','score-tick','miss','score-tick'])
})
