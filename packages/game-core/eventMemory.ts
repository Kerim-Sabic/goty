// Event memory: keeps what event windows still need from rounds that leave the 512-entry history.
// progress.reward calls rememberEvicted only when an entry actually leaves; events.ts reads the result.
// Import direction, no cycle: progress -> eventMemory -> events, eventCycle -> (common, seasons, roles, catalog).
//
// Bounded by design:
// - live: per-day, per-game aggregates for at most MEMORY_LIVE_LIMIT windows not yet settled,
//   each at most (window days) x 8 games cells;
// - done: one small integer per settled window, at most one per authored season, campaign and week and
//   per cycle week through 2032 (about 280).
// Per eviction: a lookup of the windows containing the day (at most one season, one campaign, one week),
// O(1) per cell, and a single pass over history only the first time a window is settled.
import {ids,type GameId} from './common.ts'
import type {Entry,Save} from './progress.ts'
import {
 defaultSchedule,eventThresholds,evaluateWindow,isValidHistoryEntry,parseUtcDay,validMemoryCell,entryXp,
 type EventMemory,type EventMemoryCell,type EventObjectiveDef,type EventSchedule
} from './events.ts'
import {cycleWeekAt} from './eventCycle.ts'

export const MEMORY_LIVE_LIMIT=8
type Window={id:string,startDay:string,endDay:string,objectives:EventObjectiveDef[]}

// The authored windows are fixed data: index them once.
function indexSchedule(schedule:EventSchedule){
 const list:Window[]=[
  ...schedule.seasons.map(s=>({id:s.id,startDay:s.startDay,endDay:s.endDay,objectives:[...s.goals,...s.postCapGoals]})),
  ...schedule.campaigns.map(c=>({id:c.id,startDay:c.startDay,endDay:c.endDay,objectives:c.objectives})),
  ...schedule.weeks.map(w=>({id:w.id,startDay:w.startDay,endDay:w.endDay,objectives:w.objectives}))
 ]
 return {list,byId:new Map(list.map(w=>[w.id,w])),weeks:schedule.weeks}
}
const official=indexSchedule(defaultSchedule)
const CYCLE_ID=/^cycle-week-(\d{4}-\d{2}-\d{2})$/

function cycleWindow(day:string):Window|null{
 if(official.weeks.some(w=>w.startDay<=day&&day<w.endDay))return null
 const w=cycleWeekAt(day)
 return w&&{id:w.id,startDay:w.startDay,endDay:w.endDay,objectives:w.objectives}
}
/** The windows whose goals a round on `day` counts toward: at most one season, one campaign and one week. */
export function windowsAt(day:string):Window[]{
 const out=official.list.filter(w=>w.startDay<=day&&day<w.endDay)
 const cycle=cycleWindow(day)
 if(cycle)out.push(cycle)
 return out
}
// Deterministic, and bounded by the calendar: about 280 valid ids through 2032.
const cycleCache=new Map<string,Window>()
export function windowById(id:string):Window|null{
 const w=official.byId.get(id)
 if(w)return w
 const hit=cycleCache.get(id)
 if(hit)return hit
 const m=CYCLE_ID.exec(id)
 if(!m||!Number.isFinite(parseUtcDay(m[1])))return null
 const c=cycleWindow(m[1])
 if(!c||c.id!==id)return null
 cycleCache.set(id,c)
 return c
}

/** A sanitized copy: unknown windows, malformed cells and bad masks are dropped. Undefined when empty. */
export function readEventMemory(save:Save):EventMemory|undefined{
 const raw=(save as Save&{eventMemory?:unknown})?.eventMemory as EventMemory|undefined
 if(!raw||typeof raw!=='object'||raw.v!==1)return undefined
 const out:EventMemory={v:1}
 if(raw.done&&typeof raw.done==='object'&&!Array.isArray(raw.done)){
  for(const [id,mask] of Object.entries(raw.done)){
   const w=windowById(id)
   if(w&&Number.isSafeInteger(mask)&&mask>=0&&mask<2**w.objectives.length)(out.done??={})[id]=mask
  }
 }
 if(raw.live&&typeof raw.live==='object'&&!Array.isArray(raw.live)){
  const kept:[Window,Record<string,Partial<Record<GameId,EventMemoryCell>>>][]=[]
  for(const [id,days] of Object.entries(raw.live)){
   const w=windowById(id)
   if(!w||!days||typeof days!=='object'||Array.isArray(days))continue
   const t=eventThresholds(w.objectives),clean:Record<string,Partial<Record<GameId,EventMemoryCell>>>={}
   for(const [day,games] of Object.entries(days)){
    if(!Number.isFinite(parseUtcDay(day))||day<w.startDay||day>=w.endDay||!games||typeof games!=='object'||Array.isArray(games))continue
    for(const [g,cell] of Object.entries(games))if(ids.includes(g as GameId)&&validMemoryCell(cell,t))(clean[day]??={})[g as GameId]=[...cell]
   }
   if(Object.keys(clean).length)kept.push([w,clean])
  }
  // Keep the earliest windows: those are the ones settling next.
  kept.sort((a,b)=>a[0].endDay.localeCompare(b[0].endDay)||a[0].id.localeCompare(b[0].id))
  for(const [w,clean] of kept.slice(0,MEMORY_LIVE_LIMIT))(out.live??={})[w.id]=clean
 }
 return out.done||out.live?out:undefined
}

function addCell(memory:EventMemory,w:Window,e:Entry){
 const t=eventThresholds(w.objectives)
 const day=((memory.live??={})[w.id]??={})[e.day]??={}
 const cell=day[e.game]??=[0,0,0,...t.map(()=>0)]
 cell[0]++;cell[1]+=e.score;cell[2]+=entryXp(e.score)
 t.forEach((min,i)=>{if(e.score>=min)cell[3+i]++})
}
function settle(memory:EventMemory,w:Window,save:Save,today:string){
 const withCells={...save,eventMemory:memory} as Save
 const mask=evaluateWindow(w.objectives,withCells,w.startDay,w.endDay,today,w.id).progress
  .reduce((m,o,i)=>o.complete?m|(1<<i):m,memory.done?.[w.id]??0)
 ;(memory.done??={})[w.id]=mask
 if(memory.live){delete memory.live[w.id];if(!Object.keys(memory.live).length)delete memory.live}
}

/**
 * The memory after `evicted` rounds left `next.history` (next is the save reward() just built, with its
 * history already cut to 512). `today` is the UTC day of the round being rewarded.
 */
export function rememberEvicted(next:Save,evicted:readonly Entry[],today:string):EventMemory|undefined{
 const before=(next as Save&{eventMemory?:EventMemory}).eventMemory
 if(!Number.isFinite(parseUtcDay(today))||!evicted.length)return before
 const memory=readEventMemory(next)??{v:1}
 // A lone jump forward must not compact a live week irreversibly. Require
 // the eight latest round dates to agree the window has closed. Display
 // still respects today's actual UTC day. A claimed crest never stops
 // accrual toward the rest of that campaign or the post-cap goals.
 let closedThrough=today
 for(const e of next.history.slice(0,8)){
  if(e&&e.day<closedThrough&&Number.isFinite(parseUtcDay(e.day)))closedThrough=e.day
 }
 const full=(w:Window)=>memory.done?.[w.id]===2**w.objectives.length-1
 // evicted is oldest last; process in play order.
 for(const e of [...evicted].reverse()){
  // A round dated after today (a clock set back) is still kept: reading hides it until its day.
  if(!e||!isValidHistoryEntry(e,'9999-12-31'))continue
  for(const w of windowsAt(e.day)){
   if(full(w))continue
   const settled=memory.done?.[w.id]!==undefined
   if(closedThrough<w.endDay&&!settled){addCell(memory,w,e);continue}
   if(today<w.endDay){addCell(memory,w,e);continue}
   // Ended and settled before: its result is already kept.
   if(settled&&!memory.live?.[w.id])continue
   // First time this ended window loses a round: settle it once, from what history still holds plus this round.
   addCell(memory,w,e)
   settle(memory,w,next,today)
  }
 }
 // Windows that ended since their rounds were remembered.
 for(const id of Object.keys(memory.live??{})){
  const w=windowById(id)
  if(!w)continue
  if(closedThrough>=w.endDay)settle(memory,w,next,today)
 }
 if(memory.live&&!Object.keys(memory.live).length)delete memory.live
 if(memory.live){
  const ids=Object.keys(memory.live).map(id=>windowById(id)!).sort((a,b)=>a.endDay.localeCompare(b.endDay)||a.id.localeCompare(b.id))
  for(const w of ids.slice(MEMORY_LIVE_LIMIT))delete memory.live[w.id]
 }
 return memory.done||memory.live?memory:undefined
}
