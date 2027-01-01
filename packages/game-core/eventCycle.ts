// Event cycle: a deterministic continuation of the weekly event calendar after the last authored week,
// through the week that contains 2031-12-31. Wired locally by src/eventBoard.ts; not yet released.
//
// What it adds: one playable weekly goal set per UTC week (stamps only) and a display-only marking of
// the recurring season arc. What it never adds: distinctions, claims, spotlights or other paid routes,
// new art, or save fields. Official data always wins. See docs/event-cycle.md.
import {ids,utcDate,type GameId,type Locale} from './common.ts'
import {seasonDates,seasonSku} from './seasons.ts'
import type {Save} from './progress.ts'
import {
 defaultSchedule,evaluateEventsCalendar,parseUtcDay,
 type EventArc,type EventDistinction,type EventObjectiveDef,type EventSchedule,type EventsCalendarSnapshot,type LocalizedText,
 type WeeklyEventDef,type WeeklyEventState
} from './events.ts'

const DAY_MS=86_400_000,WEEK_MS=7*DAY_MS
/** The Monday after the last authored week (content/events/schedule.json, version 2026-12-31.1). */
export const CYCLE_START='2027-04-12'
/** Exclusive: the end of the UTC week that contains 2031-12-31. */
export const CYCLE_END='2032-01-05'
/** The first official season, which starts the dragonfall, frost, clockwork rotation. */
export const SERIES_ORIGIN='2026-12-17'
/** After the last authored season ends. */
export const SERIES_START='2027-04-08'
export const PRIOR_WEEKS=2
export const UPCOMING_WEEKS=3
const START_MS=Date.parse(CYCLE_START+'T00:00:00Z'),END_MS=Date.parse(CYCLE_END+'T00:00:00Z')
const SERIES_ARCS:readonly EventArc[]=['dragonfall','frost','clockwork']

// Game names exactly as the official weekly goals already print them in each language.
export const GAME_NAMES:Record<GameId,LocalizedText>={
 scale:{en:'To Scale',bs:'U mjerilu',hr:'U mjerilu',sr:'У размери'},
 perfect:{en:'Perfect',bs:'Perfektno',hr:'Savršeno',sr:'Савршено'},
 top:{en:'Top That',bs:'Nadmaši',hr:'Nadmaši',sr:'Надмаши'},
 lasso:{en:'Lasso',bs:'Laso',hr:'Laso',sr:'Ласо'},
 lockpick:{en:'Lockpick',bs:'Brava',hr:'Brava',sr:'Брава'},
 touchdown:{en:'Touchdown',bs:'Touchdown',hr:'Touchdown',sr:'Тачдаун'},
 nobody:{en:'Nobody',bs:'Niko',hr:'Nitko',sr:'Нико'},
 line:{en:'One Line',bs:'Jedna linija',hr:'Jedna crta',sr:'Једна линија'}
}
// Arc names exactly as the official campaign titles print them ("Frost: Rimewatch").
export const ARC_NAMES:Record<EventArc,LocalizedText>={
 dragonfall:{en:'Dragonfall',bs:'Zmajev pad',hr:'Zmajev pad',sr:'Змајев пад'},
 frost:{en:'Frost',bs:'Mraz',hr:'Mraz',sr:'Мраз'},
 clockwork:{en:'Clockwork',bs:'Mehanizam',hr:'Mehanizam',sr:'Механизам'}
}
const per=(f:(l:Locale)=>string):LocalizedText=>({en:f('en'),bs:f('bs'),hr:f('hr'),sr:f('sr')})
const AND={en:'&',bs:'i',hr:'i',sr:'и'} as const
const AT={en:'at',bs:'sa',hr:'sa',sr:'са'} as const
// Reused word for word from the official weeks.
const FEATURED_ROUNDS:LocalizedText={en:'3 featured rounds (50+)',bs:'3 runde sedmice (50+)',hr:'3 runde tjedna (50+)',sr:'3 рунде недеље (50+)'}
const TWO_DAYS:LocalizedText={en:'Play on 2 UTC days',bs:'Igraj u 2 UTC dana',hr:'Igraj u 2 UTC dana',sr:'Играј у 2 UTC дана'}
// New, in the same register.
const FEATURED_POINTS:LocalizedText={en:'180 featured points',bs:'180 bodova sedmice',hr:'180 bodova tjedna',sr:'180 бодова недеље'}
const BOTH_GAMES:LocalizedText={en:'Play both featured games',bs:'Igraj obje igre sedmice',hr:'Igraj obje igre tjedna',sr:'Играј обе игре недеље'}
const CYCLE_MARK:LocalizedText={en:'Weekly cycle',bs:'Sedmični ciklus',hr:'Tjedni ciklus',sr:'Недељни циклус'}

// Every game leads once per 8 weeks and partners once. The partner offset changes each round of 8
// (1, 2, 3, then 7, 6, 5: the same pairs reversed), so a pair returns after 17 weeks at the earliest.
const SHIFTS=[1,2,3,7,6,5]
export const ROTATION:readonly GameId[]=['scale','nobody','perfect','lasso','top','lockpick','line','touchdown']
if(ROTATION.length!==ids.length||ids.some(g=>!ROTATION.includes(g)))throw Error('eventCycle: rotation must list every game once')

function dayMs(day:string,name='day'):number{
 const ms=parseUtcDay(day)
 if(!Number.isFinite(ms))throw new RangeError(`eventCycle: ${name} must be a real UTC YYYY-MM-DD`)
 return ms
}
function checkNow(now:number){
 if(typeof now!=='number'||!Number.isFinite(now))throw new RangeError('eventCycle: now must be a finite epoch millisecond')
}
/** The UTC Monday that starts the week containing `ms`. */
export function mondayOf(ms:number):number{
 const midnight=Math.floor(ms/DAY_MS)*DAY_MS
 return midnight-((new Date(midnight).getUTCDay()+6)%7)*DAY_MS
}
const roman=(n:number)=>{
 let out='',x=n
 for(const [v,s] of [[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']] as const)while(x>=v){out+=s;x-=v}
 return out
}

export type CycleWeekLabels={mark:LocalizedText,spoken:LocalizedText}

/** The generated week containing `day`, or null outside [CYCLE_START, CYCLE_END). O(1). */
export function cycleWeekAt(day:string):WeeklyEventDef|null{
 const start=mondayOf(dayMs(day))
 if(start<START_MS||start>=END_MS)return null
 const k=(start-START_MS)/WEEK_MS,slot=k%8,round=Math.floor(k/8)
 const shift=SHIFTS[round%6]
 const a=ROTATION[slot],b=ROTATION[(slot+shift)%8]
 const startDay=utcDate(start),endDay=utcDate(start+WEEK_MS),id='cyc-'+startDay
 const third:EventObjectiveDef=[
  {id:id+'-o3',kind:'active_days',target:2,playGame:a,title:TWO_DAYS},
  {id:id+'-o3',kind:'total_points',games:[a,b],target:180,playGame:b,title:FEATURED_POINTS},
  {id:id+'-o3',kind:'distinct_games',games:[a,b],target:2,playGame:b,title:BOTH_GAMES}
 ][k%3] as EventObjectiveDef
 return {
  id:'cycle-week-'+startDay,startDay,endDay,games:[a,b],requiredObjectives:2,
  title:per(l=>`${GAME_NAMES[a][l]} ${AND[l]} ${GAME_NAMES[b][l]}`),
  objectives:[
   {id:id+'-o1',kind:'rounds_score',games:[a],target:2,minScore:60,playGame:a,title:per(l=>`${GAME_NAMES[a][l]}: 2 ${AT[l]} 60+`)},
   {id:id+'-o2',kind:'rounds_score',games:[a,b],target:3,minScore:50,playGame:b,title:FEATURED_ROUNDS},
   third
  ]
 }
}
export const isCycleWeek=(def:{id:string})=>def.id.startsWith('cycle-week-')

/** Short visible and spoken strings for a week card, in all four languages. */
export function weekLabels(def:WeeklyEventDef):CycleWeekLabels{
 const [a,b]=def.games,n=def.requiredObjectives,of=def.objectives.length
 return {
  mark:CYCLE_MARK,
  spoken:{
   en:`Weekly goals: ${GAME_NAMES[a].en} and ${GAME_NAMES[b].en}. Finish ${n} of ${of} for the stamp.`,
   bs:`Sedmični ciljevi: ${GAME_NAMES[a].bs} i ${GAME_NAMES[b].bs}. Završi ${n} od ${of} za pečat.`,
   hr:`Tjedni ciljevi: ${GAME_NAMES[a].hr} i ${GAME_NAMES[b].hr}. Završi ${n} od ${of} za pečat.`,
   sr:`Недељни циљеви: ${GAME_NAMES[a].sr} и ${GAME_NAMES[b].sr}. Заврши ${n} од ${of} за печат.`
  }
 }
}

export type SeriesSeason={
 sku:string,startDay:string,endDay:string,arc:EventArc,cycle:number,realmIndex:number,
 sourceSeasonId:string,title:LocalizedText,spoken:LocalizedText
}
/** Display-only marking of the recurring season arc after the last authored season. No claim, goal or art. */
export function cycleSeasonAt(day:string,schedule:EventSchedule=defaultSchedule):SeriesSeason|null{
 const ms=dayMs(day),{start,end}=seasonDates(ms)
 if(start<Date.parse(SERIES_START+'T00:00:00Z')||start>=END_MS)return null
 if(schedule.seasons.some(s=>s.startDay===utcDate(start)))return null
 const k=Math.round((start-Date.parse(SERIES_ORIGIN+'T00:00:00Z'))/(end-start))
 const arc=SERIES_ARCS[k%3],cycle=Math.floor(k/3)+1
 const source=[...schedule.seasons].reverse().find(s=>s.arc===arc)
 if(!source)return null
 return {
  sku:seasonSku(start),startDay:utcDate(start),endDay:utcDate(end),arc,cycle,realmIndex:source.realmIndex,sourceSeasonId:source.id,
  title:per(l=>`${ARC_NAMES[arc][l]} · ${roman(cycle)}`),
  spoken:{en:`Season: ${ARC_NAMES[arc].en}, cycle ${cycle}`,bs:`Sezona: ${ARC_NAMES[arc].bs}, ciklus ${cycle}`,
   hr:`Sezona: ${ARC_NAMES[arc].hr}, ciklus ${cycle}`,sr:`Сезона: ${ARC_NAMES[arc].sr}, циклус ${cycle}`}
 }
}

export type CycleSnapshot={
 todayUtc:string
 source:'official'|'cycle'|'beyond'
 activeWeek:WeeklyEventState|null
 /** Newest first, at most PRIOR_WEEKS. */
 priorWeeks:WeeklyEventState[]
 /** Soonest first, at most UPCOMING_WEEKS. */
 upcomingWeeks:WeeklyEventState[]
 labels:Record<string,CycleWeekLabels>
 series:SeriesSeason|null
 /** Official distinctions, unchanged. */
 claimableCount:number
 equippedDistinction:EventDistinction|null
 /** The bounded snapshot the fields above come from: official seasons, campaigns and distinctions,
  * weeks limited to the window around today. One evaluation per call. */
 base:EventsCalendarSnapshot
}

/**
 * The weeks around `now`, evaluated by the shipped evaluateEventsCalendar on a bounded schedule:
 * official weeks where they exist, generated ones otherwise. Fixed work per call.
 */
export function evaluateCycle(save:Save,now:number,schedule:EventSchedule=defaultSchedule):CycleSnapshot{
 checkNow(now)
 const monday=mondayOf(now),official=new Map(schedule.weeks.map(w=>[w.startDay,w]))
 const weeks:WeeklyEventDef[]=[]
 for(let i=-PRIOR_WEEKS;i<=UPCOMING_WEEKS;i++){
  const day=utcDate(monday+i*WEEK_MS)
  const def=official.get(day)??(day>=CYCLE_START?cycleWeekAt(day):null)
  if(def)weeks.push(def)
 }
 const snap=evaluateEventsCalendar(save,now,{...schedule,weeks})
 const shown=[snap.activeWeek,...snap.endedWeeks,...snap.upcomingWeeks].filter((w):w is WeeklyEventState=>!!w)
 const labels:Record<string,CycleWeekLabels>={}
 for(const w of shown)if(isCycleWeek(w.def))labels[w.def.id]=weekLabels(w.def)
 const todayUtc=snap.todayUtc
 return {
  todayUtc,
  source:snap.activeWeek?(isCycleWeek(snap.activeWeek.def)?'cycle':'official'):todayUtc>=CYCLE_END?'beyond':'official',
  activeWeek:snap.activeWeek,
  priorWeeks:snap.endedWeeks.slice(0,PRIOR_WEEKS),
  upcomingWeeks:snap.upcomingWeeks.slice(0,UPCOMING_WEEKS),
  labels,
  series:snap.activeSeason?null:cycleSeasonAt(todayUtc,schedule),
  claimableCount:snap.claimableCount,
  equippedDistinction:snap.equippedDistinction,
  base:snap
 }
}

/** Every generated week, for validation and review only (about 247 entries). */
export function allCycleWeeks():WeeklyEventDef[]{
 const out:WeeklyEventDef[]=[]
 for(let ms=START_MS;ms<END_MS;ms+=WEEK_MS)out.push(cycleWeekAt(utcDate(ms))!)
 return out
}
