import type {Save} from '../packages/game-core/progress.ts'
import {utcDate} from '../packages/game-core/common.ts'
import {addUtcDays,defaultSchedule,evaluateEventsCalendar,type EventSchedule} from '../packages/game-core/events.ts'
import {CYCLE_START,CYCLE_END,UPCOMING_WEEKS,evaluateCycle,type SeriesSeason} from '../packages/game-core/eventCycle.ts'

// The continuation adds local goals only. It cannot issue a pass, publish
// a campaign or extend the sales period shown by the authored calendar.
export const WEEKLY_CONTINUATION=true
const firstPreview=addUtcDays(CYCLE_START,-7*UPCOMING_WEEKS)
export const weeklyThrough=addUtcDays(CYCLE_END,-1)
export function eventBoard(save:Save,now:number,enabled=WEEKLY_CONTINUATION,schedule:EventSchedule=defaultSchedule){
 const clock=Number.isFinite(now)?now:Date.now()
 const day=utcDate(clock)
 if(!enabled||day<firstPreview){
   return {snap:evaluateEventsCalendar(save,clock,schedule),series:null as SeriesSeason|null,extended:false}
 }
 const cycle=evaluateCycle(save,clock,schedule)
 const snap=cycle.base
 // A later authored release can extend the horizon again and takes priority.
 const extended=schedule.publishedThroughUtc<weeklyThrough
 const publishedThroughUtc=extended?weeklyThrough:schedule.publishedThroughUtc
 return {
   snap:{...snap,publishedThroughUtc,beyondSchedule:day>publishedThroughUtc},
   extended,series:cycle.activeWeek?cycle.series:null
 }
}
