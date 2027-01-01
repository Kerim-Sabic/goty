import test from 'node:test'
import assert from 'node:assert/strict'
import {init,reward} from '../packages/game-core/progress.ts'
import {defaultSchedule,evaluateEventsCalendar,addUtcDays} from '../packages/game-core/events.ts'
import {CYCLE_END,CYCLE_START,cycleWeekAt} from '../packages/game-core/eventCycle.ts'
import {eventBoard,weeklyThrough} from '../src/eventBoard.ts'

const time=day=>Date.parse(day+'T12:00Z')
const blank=init('en')
test('the dated rotation can be disabled independently of campaigns, shop and shelf',()=>{
 const first=eventBoard(blank,time('2027-01-01'))
 assert.equal(first.series,null)
 assert.deepEqual(first.snap,evaluateEventsCalendar(blank,time('2027-01-01')))
 const now=time('2028-02-29')
 assert.deepEqual(eventBoard(blank,now,false).snap,evaluateEventsCalendar(blank,now))
 const later=eventBoard(blank,now)
 assert.equal(later.snap.activeSeason,null)
 assert.equal(later.snap.activeCampaign,null)
 assert.ok(later.series)
 assert.equal(later.snap.publishedThroughUtc,weeklyThrough)
 assert.equal(later.snap.beyondSchedule,false)
 assert.deepEqual(later.snap.distinctions,evaluateEventsCalendar(blank,now).distinctions)
 assert.deepEqual(blank,init('en'))
})

test('upcoming Mondays, last authored seal and final stamp have distinct cutoffs',()=>{
 const cycleDay=Date.parse(CYCLE_START)
 const early=eventBoard(blank,cycleDay-21*86400000)
 assert.equal(early.snap.upcomingWeeks.at(-1).def.startDay,CYCLE_START)
 assert.equal(early.snap.upcomingWeeks.length,3)
 const ready=eventBoard(blank,cycleDay-1)
 assert.deepEqual(ready.snap.activeWeek.def,defaultSchedule.weeks.at(-1))
 assert.equal(ready.snap.upcomingWeeks[0].def.startDay,CYCLE_START)
 assert.equal(ready.snap.beyondSchedule,false)
 const last=eventBoard(blank,Date.parse(CYCLE_END)-1)
 assert.equal(last.snap.activeWeek.def.endDay,CYCLE_END)
 assert.equal(last.snap.upcomingWeeks.length,0)
 assert.equal(last.snap.beyondSchedule,false)
 const over=eventBoard(blank,Date.parse(CYCLE_END))
 assert.equal(over.snap.activeWeek,null)
 assert.equal(over.snap.beyondSchedule,true)
 assert.equal(over.series,null)
 assert.equal(over.snap.endedWeeks.length,2)
})

test('a replacement authored week wins without changing the other five dates',()=>{
 const start='2029-04-02',now=time(start)
 const prior=cycleWeekAt(start),sub={...prior,id:'special-2029'}
 const schedule={...defaultSchedule,weeks:[...defaultSchedule.weeks,sub],publishedThroughUtc:'2033-02-01'}
 const view=eventBoard(blank,now,true,schedule)
 assert.equal(view.snap.activeWeek.def,sub)
 assert.equal(view.snap.upcomingWeeks[0].def.startDay,addUtcDays(start,7))
 assert.equal(view.snap.publishedThroughUtc,'2033-02-01')
 assert.equal(view.snap.beyondSchedule,false)
})

test('each trial is achievable using existing free round results within a single UTC day',()=>{
 let weeks=0
 for(let day=CYCLE_START;day<CYCLE_END;day=addUtcDays(day,7)){
  const {snap}=eventBoard(blank,time(day)),w=snap.activeWeek
  assert.equal(w.def.startDay,day)
  assert.equal(w.stampEarned,false)
  let save=blank
  for(const [i,game] of [w.def.games[0],w.def.games[1],w.def.games[0]].entries()){
   save=reward(save,{day,mode:'endless',game,ms:4000,seed:i+1,score:60})
  }
  const view=eventBoard(save,time(day))
  assert.equal(view.snap.activeWeek.stampEarned,true,day)
  assert.equal(view.snap.claimableCount,0)
  assert.equal(save.owned.length,0)
  assert.equal(save.rounds,3)
  weeks++
 }
 assert.equal(weeks,247)
})
