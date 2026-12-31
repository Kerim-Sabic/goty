import test from 'node:test'
import assert from 'node:assert/strict'
import {archiveMonth,archiveRound,activeEmblem,earnedChoice,historyStats,launchDay,unlocks,weekGoals,replayReview,practicePick} from '../packages/game-core/plus.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {dailySeed,ids,utcDate} from '../packages/game-core/common.ts'
import {scale} from '../packages/game-core/scale.ts'

const subscribed=(locale='en')=>({...init(locale),owned:['plus-month']})
const jan=Date.UTC(2027,0,1)
const entry=(game,score)=>({game,score,mode:'endless',day:launchDay,ms:4000,seed:score})

test('expired rights hide all benefits even with prior history and a stored emblem',()=>{
 const s={...reward(subscribed(),entry('top',100)),emblem:{mark:1,ink:1}}
 for(const owned of [[],['plus'],['plus-monthly'],['celestial']]){
  const guest={...s,owned}
  assert.equal(archiveMonth(guest,0,jan),undefined)
  assert.equal(archiveRound(guest,'top',launchDay,jan),undefined)
  assert.equal(historyStats(guest,'top'),undefined)
  assert.equal(activeEmblem(guest),undefined)
 }
 assert.deepEqual(activeEmblem({...s,owned:['plus-year']}),s.emblem)
})

test('UTC launch rollover, invalid dates, today, future, invalid game and invalid clock',()=>{
 const s=subscribed()
 assert.equal(archiveMonth(s,0,jan-1),undefined)
 assert.equal(archiveRound(s,'top',launchDay,jan-1),undefined)
 assert.deepEqual(archiveMonth(s,0,jan),{days:['2026-12-31'],older:false,newer:false})
 assert.ok(archiveRound(s,'top',launchDay,jan))
 for(const day of ['2026-12-30','2027-03-01','2027-03-02','2027-02-29','2027-02-30','2027-2-8','2027-01-01Z','2027-13-01',null]){
  assert.equal(archiveRound(s,'top',day,Date.UTC(2027,2,1,23,59)),undefined)
 }
 assert.equal(archiveRound(s,'other',launchDay,jan),undefined)
 for(const now of [Infinity,NaN,-1]){
  assert.equal(archiveMonth(s,0,now),undefined)
  assert.equal(archiveRound(s,'top',launchDay,now),undefined)
 }
 for(const offset of [-1,0.5,NaN,1,Number.MAX_SAFE_INTEGER])assert.equal(archiveMonth(s,offset,jan),undefined)
})

test('month pages cover exactly every closed day through leap day without gaps or duplicates',()=>{
 const s=subscribed(),now=Date.UTC(2028,2,1),days=[]
 for(let i=0;;i++){
  const page=archiveMonth(s,i,now)
  assert.equal(page.newer,i>0)
  days.push(...page.days)
  if(!page.older)break
 }
 assert.equal(days[0],'2028-02-29')
 assert.equal(days.at(-1),launchDay)
 assert.equal(days.length,426)
 for(const [i,day] of days.entries()){
  assert.equal(day,utcDate(now-(i+1)*86400000))
  assert.ok(archiveRound(s,'top',day,now))
 }
})

test('Daily ticket is reproducible and unranked regardless of prior play, with no save changes',()=>{
 for(const locale of ['en','bs','hr','sr']){
  const s=subscribed(locale)
  for(const id of ids){
   for(const score of [undefined,-1,0,100]){
    if(score!==undefined)s.daily[launchDay+'/'+id]=score
    const before=structuredClone(s)
    const round=archiveRound(s,id,launchDay,jan)
    assert.deepEqual(round,{id,day:launchDay,mode:'daily',seed:dailySeed(id,launchDay),difficulty:'medium',locale,archive:true,unranked:true})
    if(id==='scale')assert.deepEqual(scale.generate(round.seed,round.difficulty,round.locale,round.mode),
     scale.generate(dailySeed(id,launchDay),'medium',locale,'daily'))
    assert.deepEqual(s,before)
   }
  }
 }
})

test('saved history is game-specific, chronological for display and compares two complete groups',()=>{
 let s=subscribed()
 assert.equal(historyStats(s,'top').mean,undefined)
 for(const n of [100,0,20,40,60,80,100]){
  s=reward(s,entry('scale',0))
  s=reward(s,entry('top',n))
  if(s.rounds<12)assert.equal(historyStats(s,'top').delta,undefined)
 }
 const before=structuredClone(s),a=historyStats(s,'top')
 assert.deepEqual(a.recent.map(e=>e.score),[0,20,40,60,80,100])
 assert.equal(a.count,7)
 assert.equal(a.best,100)
 assert.equal(a.mean,57)
 assert.equal(a.perfect,2)
 assert.equal(a.delta,60)
 assert.equal(historyStats(s,'scale').best,0)
 assert.equal(historyStats(s,'scale').delta,0)
 assert.equal(historyStats({...s,history:[...s.history].reverse()},'top').delta,-20)
 assert.deepEqual(s,before)
})

test('only earned emblem combinations are accepted, with no user text',()=>{
 const s=subscribed()
 for(const part of ['mark','ink']){
  for(const [i,n] of unlocks[part].entries()){
   assert.equal(earnedChoice({...s,rounds:n},part,i),true)
   assert.equal(earnedChoice({...s,rounds:n-1},part,i),false)
  }
  for(const i of [-1,5,NaN,'1',1.5,Infinity])assert.equal(activeEmblem({...s,rounds:999},{mark:0,ink:0,[part]:i}),undefined)
 }
 assert.deepEqual(activeEmblem(s,{mark:0,ink:0,text:'custom'}),{mark:0,ink:0})
 assert.equal(activeEmblem(s,{mark:0,ink:1}),undefined)
})

test('a selected result only compares with three older rounds in its own game and mode',()=>{
 const history=[100,26,62,32,80,20,10,0].map((score,i)=>({...entry('top',score),day:'2027-01-0'+(8-i)}))
 history[1].mode='duel'
 history[3].game='line'
 const s={...subscribed(),history},before=structuredClone(s)
 const data=historyStats(s,'top',Date.UTC(2027,0,8))
 assert.deepEqual(data.span,{from:'2027-01-01',to:'2027-01-08'})
 assert.equal(historyStats(s,'top',NaN),undefined)
 assert.deepEqual(data.recent.map(e=>e.score),[10,20,80,62,26,100])
 assert.deepEqual(data.analysis.at(-1),{samples:3,comparison:{from:'2027-01-03',to:'2027-01-06',mean:54,difference:46,target:100}})
 assert.deepEqual(data.analysis.at(-2),{samples:0})
 assert.deepEqual(data.analysis.at(-3),{samples:3,comparison:{from:'2027-01-02',to:'2027-01-04',mean:37,difference:25,target:81}})
 assert.deepEqual(data.periods,[{from:'2027-01-02',to:'2027-01-04'},{from:'2027-01-06',to:'2027-01-08'}])
 assert.deepEqual(s,before)
})
test('weekly progress rolls over at UTC Monday, ignores future and invalid plays, and gates on Plus',()=>{
 const monday=Date.UTC(2027,0,4)
 const history=['top','scale','scale','line','line','top'].map((id,i)=>({...entry(id,0),day:utcDate(monday+i*86400000)}))
 history.push({...entry('nobody',55),day:'2027-02-30'},{...entry('lasso',110),day:'2027-01-05'})
 const s={...subscribed(),history}
 assert.equal(weekGoals(s,monday-1).rounds,0)
 assert.deepEqual(weekGoals(s,monday+4*86400000),{start:'2027-01-04',end:'2027-01-10',rounds:5,games:3,roundsGoal:5,gamesGoal:3})
 assert.equal(weekGoals(s,monday+7*86400000).games,0)
 assert.equal(weekGoals({...s,owned:['monthly-0']},monday),undefined)
 assert.equal(weekGoals(s,NaN),undefined)
 assert.equal(historyStats(s,'line',monday).count,0)
 assert.equal(historyStats(s,'lasso',monday+7*86400000).count,0)
})
test('a replay compares the actual archived Daily only, including zero, with no reward or grant',()=>{
 const run={day:launchDay,game:'top',score:72,ms:5180}
 const previous={...entry('top',0),mode:'daily',seed:dailySeed('top',launchDay)}
 const s={...subscribed(),daily:{[launchDay+'/top']:0},history:[entry('top',100),previous]}
 const before=structuredClone(s)
 assert.deepEqual(replayReview(s,run,jan),{...run,comparison:{score:0,difference:72,ms:4000}})
 assert.equal(replayReview({...s,history:[]},run,jan).comparison.ms,undefined)
 assert.equal(replayReview({...s,history:[{...previous,seed:9}]},run,jan).comparison.ms,undefined)
 for(const daily of [{},{[launchDay+'/top']:-1}])assert.equal(replayReview({...s,daily},run,jan).comparison,undefined)
 assert.equal(replayReview(s,run,jan-1),undefined)
 assert.equal(replayReview({...s,owned:[]},run,jan),undefined)
 for(const patch of [{ms:NaN},{ms:-1},{score:105},{game:'x'},{day:'2027-01-01'}]){
  assert.equal(replayReview(s,{...run,...patch},jan),undefined)
 }
 assert.deepEqual(s,before)
})

test('a practice suggestion uses one replayable Daily, never today, stale or unverified scores',()=>{
 const now=Date.UTC(2027,1,12,15)
 const s=subscribed()
 const daily=(days,score)=>{
  const day=utcDate(now-days*86400000)
  s.daily[day+'/scale']=score
  return {game:'scale',day,score,mode:'daily',seed:dailySeed('scale',day),ms:7000}
 }
 s.history=[daily(0,0),{...daily(1,1),seed:0},daily(2,100),daily(3,51),daily(4,51),daily(5,94),daily(6,52),daily(7,90),daily(8,4)]
 const before=structuredClone(s)
 assert.deepEqual(practicePick(s,'scale',now),{game:'scale',day:'2027-02-09',score:51})
 assert.deepEqual(s,before)
 assert.equal(practicePick(s,'top',now),undefined)
 assert.equal(practicePick(s,'scale',now+37*86400000),undefined)
 assert.equal(practicePick({...s,owned:['monthly-1']},'scale',now),undefined)
 assert.equal(practicePick({...s,daily:{}},'scale',now),undefined)
 assert.equal(practicePick({...s,history:s.history.slice(0,3)},'scale',now),undefined)
})
