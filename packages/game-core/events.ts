import scheduleJson from '../../content/events/schedule.json' with {type:'json'}
import {ids,utcDate,type GameId,type Locale,type Mode} from './common.ts'
import {seasonDates,seasonSku} from './seasons.ts'
import {roles,type Role} from './roles.ts'
import type {Entry,Save} from './progress.ts'
import {deliverable} from './catalog.ts'

export const EVENTS_SCHEMA='witlands.events.schedule.v1'
export const SEASON_CAP_XP=2400
export const MAX_ACTIVE_DAYS_RATIO=0.4
export const EVENT_ARCS=['dragonfall','frost','clockwork'] as const
export const EVENT_LOCALES=['en','bs','hr','sr'] as const

const DAY_MS=86_400_000
const DAY_RE=/^\d{4}-\d{2}-\d{2}$/
const ID_RE=/^[a-z0-9][a-z0-9_-]{2,63}$/
const HEX_RE=/^#[0-9A-Fa-f]{6}$/
const CYRILLIC_RE=/[\u0400-\u04FF]/
const VALID_MODES=new Set<Mode>(['daily','endless','war','duel'])

export type LocalizedText=Record<Locale,string>
export type EventArc=typeof EVENT_ARCS[number]
export type EventStatus='live'|'upcoming'|'ended'
export type DistinctionKind='campaign_seal'|'season_sovereign'
export type ObjectiveKind='rounds_score'|'total_points'|'distinct_games'|'active_days'|'post_cap_xp'
export type SpotlightRoute='shop'|'monthly'|'pass'|'treasure'

export type EventRecord={equipped?:string,unlocked:string[]}
export type EventSaveFields={events?:EventRecord}
/** [rounds, points, xp, rounds at or above each window threshold (eventThresholds)] for one game on one UTC day. */
export type EventMemoryCell=number[]
/**
 * Rounds that left the 512-entry history while an event window still needed them (written by
 * eventMemory.ts from progress.reward). live: per-day aggregates by window id. done: the objectives a
 * window had completed when it was settled after its end (bit i = objective i; 0 = settled, none complete).
 */
export type EventMemory={v:1,live?:Record<string,Record<string,Partial<Record<GameId,EventMemoryCell>>>>,done?:Record<string,number>}

export type EventObjectiveDef={
 id:string
 kind:ObjectiveKind
 games?:GameId[]
 target:number
 minScore?:number
 targetXp?:number
 minGames?:number
 playGame:GameId
 title:LocalizedText
}

export type EventObjectiveProgress={
 def:EventObjectiveDef
 current:number
 target:number
 gamesCurrent?:number
 gamesTarget?:number
 ratio:number
 complete:boolean
}

export type EventDistinction={
 id:string
 kind:DistinctionKind
 arc:EventArc
 sourceId:string
 art:string
 skyArt:string
 tileArt:string
 accentHex:string
 rimHex:string
 title:LocalizedText
 summary:LocalizedText
}

export type SpotlightDef={
 id:string
 route:SpotlightRoute
 productId?:string
 month?:number
 art:string
 title:LocalizedText
 note:LocalizedText
}

export type SpotlightState={
 def:SpotlightDef
 owned:boolean
}

export type WeeklyEventDef={
 id:string
 startDay:string
 endDay:string
 games:GameId[]
 requiredObjectives:number
 title:LocalizedText
 objectives:EventObjectiveDef[]
}

export type WeeklyEventState={
 def:WeeklyEventDef
 status:EventStatus
 dayIndex:number
 totalDays:number
 daysLeft:number
 objectives:EventObjectiveProgress[]
 completedObjectives:number
 stampEarned:boolean
 allComplete:boolean
}

export type CampaignEventDef={
 id:string
 seasonId:string
 arc:EventArc
 realmIndex:number
 startDay:string
 endDay:string
 featuredRoles:Role[]
 featuredGames:GameId[]
 distinctionId:string
 title:LocalizedText
 summary:LocalizedText
 objectives:EventObjectiveDef[]
 spotlights:SpotlightDef[]
}

export type CampaignEventState={
 def:CampaignEventDef
 status:EventStatus
 dayIndex:number
 totalDays:number
 daysLeft:number
 objectives:EventObjectiveProgress[]
 completedObjectives:number
 allComplete:boolean
 distinction:EventDistinction
 distinctionState:'locked'|'claimable'|'unlocked'|'equipped'
 spotlights:SpotlightState[]
}

export type SeasonEventDef={
 id:string
 sku:string
 arc:EventArc
 realmIndex:number
 startDay:string
 endDay:string
 postCapCapXp:number
 distinctionId:string
 title:LocalizedText
 subtitle:LocalizedText
 goals:EventObjectiveDef[]
 postCapGoals:EventObjectiveDef[]
 spotlights:SpotlightDef[]
}

export type SeasonEventState={
 def:SeasonEventDef
 status:EventStatus
 dayIndex:number
 totalDays:number
 daysLeft:number
 seasonXp:number
 distinctGames:number
 postCapReached:boolean
 postCapXp:number
 goals:EventObjectiveProgress[]
 postCapGoals:EventObjectiveProgress[]
 goalsCompleted:number
 postCapCompleted:number
 allPostCapComplete:boolean
 distinction:EventDistinction
 distinctionState:'locked'|'claimable'|'unlocked'|'equipped'
 spotlights:SpotlightState[]
}

export type EventSchedule={
 schema:string
 version:string
 publishedThroughUtc:string
 distinctions:EventDistinction[]
 seasons:SeasonEventDef[]
 campaigns:CampaignEventDef[]
 weeks:WeeklyEventDef[]
}

export type EventsCalendarSnapshot={
 now:number
 todayUtc:string
 publishedThroughUtc:string
 beyondSchedule:boolean
 activeSeason:SeasonEventState|null
 upcomingSeasons:SeasonEventState[]
 endedSeasons:SeasonEventState[]
 activeCampaign:CampaignEventState|null
 upcomingCampaigns:CampaignEventState[]
 endedCampaigns:CampaignEventState[]
 activeWeek:WeeklyEventState|null
 upcomingWeeks:WeeklyEventState[]
 endedWeeks:WeeklyEventState[]
 distinctions:Array<{
  def:EventDistinction
  state:'locked'|'claimable'|'unlocked'|'equipped'
  sourceTitle:LocalizedText
  startDay:string
  endDay:string
 }>
 record:EventRecord
 equippedDistinction:EventDistinction|null
 claimableCount:number
}

export type ScheduleValidationOptions={
 artKeys?:ReadonlySet<string>|readonly string[]
 now?:number
 minRunwayDays?:number
}

export type ScheduleValidationResult={
 valid:boolean
 errors:string[]
 warnings:string[]
 summary:{
  version:string
  publishedThroughUtc:string
  seasons:number
  campaigns:number
  weeks:number
  distinctions:number
  gamesCovered:GameId[]
  runwayDays:number|null
 }
}

export const defaultSchedule=scheduleJson as EventSchedule

export function parseUtcDay(day:string):number{
 if(typeof day!=='string'||!DAY_RE.test(day))return NaN
 const ms=Date.parse(day+'T00:00:00Z')
 if(!Number.isFinite(ms)||utcDate(ms)!==day)return NaN
 return ms
}

export function addUtcDays(day:string,delta:number):string{
 const ms=parseUtcDay(day)
 if(!Number.isFinite(ms)||!Number.isInteger(delta))throw new RangeError('Invalid UTC day or delta')
 return utcDate(ms+delta*DAY_MS)
}

export function diffUtcDays(startDay:string,endDay:string):number{
 const a=parseUtcDay(startDay),b=parseUtcDay(endDay)
 if(!Number.isFinite(a)||!Number.isFinite(b))return NaN
 return Math.round((b-a)/DAY_MS)
}

export function utcDaysRemaining(endDay:string,now=Date.now()):number{
 const end=parseUtcDay(endDay)
 if(!Number.isFinite(end)||!Number.isFinite(now))return 0
 return Math.max(0,Math.ceil((end-now)/DAY_MS))
}

function eventStatus(startDay:string,endDay:string,todayUtc:string):EventStatus{
 if(todayUtc<startDay)return 'upcoming'
 if(todayUtc>=endDay)return 'ended'
 return 'live'
}

/** The rounds events may count: a known game and mode, a real score and time, a real UTC day not after today. */
export function isValidHistoryEntry(entry:Entry,todayUtc:string):boolean{
 if(!entry||typeof entry!=='object')return false
 if(!ids.includes(entry.game))return false
 if(!VALID_MODES.has(entry.mode))return false
 if(!Number.isInteger(entry.score)||entry.score<0||entry.score>100)return false
 if(!Number.isFinite(entry.ms)||entry.ms<0)return false
 const stamp=parseUtcDay(entry.day)
 return Number.isFinite(stamp)&&entry.day<=todayUtc
}

function entriesInWindow(save:Save,startDay:string,endDay:string,todayUtc:string):Entry[]{
 if(!Array.isArray(save?.history))return []
 return save.history.filter(e=>isValidHistoryEntry(e,todayUtc)&&e.day>=startDay&&e.day<endDay)
}

export const entryXp=(score:number)=>10+Math.ceil(0.6*score)
/** The minimum scores a window's rounds_score objectives use, in order. A memory cell stores one count for each. */
export function eventThresholds(objectives:readonly EventObjectiveDef[]):number[]{
 return [...new Set(objectives.filter(o=>o.kind==='rounds_score'&&(o.minScore??0)>0).map(o=>o.minScore!))].sort((a,b)=>a-b)
}
/** A cell is trusted only in the exact shape eventMemory.ts writes: whole counts that agree with each other. */
export function validMemoryCell(cell:unknown,thresholds:readonly number[]):cell is EventMemoryCell{
 if(!Array.isArray(cell)||cell.length!==3+thresholds.length||!cell.every(v=>Number.isSafeInteger(v)&&v>=0))return false
 const [n,pts,xp]=cell as number[]
 if(n<1||n>100000||pts>100*n||xp<10*n||xp>70*n)return false
 for(let i=0;i<thresholds.length;i++){
  const c=cell[3+i] as number
  if(c>n||(i>0&&c>(cell[2+i] as number))||pts<c*thresholds[i])return false
 }
 return true
}
const DAY_KEY=DAY_RE
type WindowCell={day:string,game:GameId,cell:EventMemoryCell}
/** The remembered part of one window, validated against that window's own definition. Bounded: at most days x games cells. */
function windowMemory(save:Save,id:string,startDay:string,endDay:string,objectives:readonly EventObjectiveDef[]){
 const memory=(save as Save&{eventMemory?:EventMemory})?.eventMemory
 const cells:WindowCell[]=[]
 let done=0
 if(!memory||typeof memory!=='object'||memory.v!==1)return {cells,done}
 const thresholds=eventThresholds(objectives)
 const live=memory.live&&typeof memory.live==='object'?memory.live[id]:undefined
 if(live&&typeof live==='object'&&!Array.isArray(live)){
  for(const [day,games] of Object.entries(live)){
   if(!DAY_KEY.test(day)||!Number.isFinite(parseUtcDay(day))||day<startDay||day>=endDay||!games||typeof games!=='object')continue
   for(const [game,cell] of Object.entries(games))if(ids.includes(game as GameId)&&validMemoryCell(cell,thresholds))cells.push({day,game:game as GameId,cell})
  }
 }
 const mask=memory.done&&typeof memory.done==='object'?memory.done[id]:undefined
 if(Number.isSafeInteger(mask)&&mask!>=0&&mask!<2**objectives.length)done=mask!
 return {cells,done}
}

/**
 * One event window evaluated from the history still held plus what eventMemory.ts remembered of rounds
 * that left it. Remembered rounds obey the same day <= today rule; a settled result applies only from the
 * window's end, so a clock set back into the window sees live progress only.
 */
export function evaluateWindow(
 objectives:readonly EventObjectiveDef[],save:Save,startDay:string,endDay:string,todayUtc:string,id:string
){
 const entries=entriesInWindow(save,startDay,endDay,todayUtc)
 const memory=windowMemory(save,id,startDay,endDay,objectives)
 const cells=memory.cells.filter(c=>c.day<=todayUtc)
 const thresholds=eventThresholds(objectives)
 const games=new Set<GameId>(entries.map(e=>e.game))
 let xp=entries.reduce((t,e)=>t+entryXp(e.score),0)
 for(const c of cells){games.add(c.game);xp+=c.cell[2]}
 const settled=todayUtc>=endDay?memory.done:0
 const progress=objectives.map((o,i)=>mergedObjective(o,entries,cells,thresholds,xp,games.size,(settled>>i&1)===1))
 return {entries,xp,gamesCount:games.size,progress}
}

/** Match packages/game-core/achievements.ts XP formula using earned history only. */
export function seasonEventXp(save:Save,startDay:string,endDay:string,todayUtc:string):number{
 return entriesInWindow(save,startDay,endDay,todayUtc)
  .reduce((total,e)=>total+10+Math.ceil(0.6*e.score),0)
}

export function evaluateObjective(
 def:EventObjectiveDef,
 windowEntries:readonly Entry[],
 windowXp:number,
 windowGamesCount:number
):EventObjectiveProgress{
 return mergedObjective(def,windowEntries,[],[],windowXp,windowGamesCount,false)
}

function mergedObjective(
 def:EventObjectiveDef,
 windowEntries:readonly Entry[],
 cells:readonly WindowCell[],
 thresholds:readonly number[],
 windowXp:number,
 windowGamesCount:number,
 remembered:boolean
):EventObjectiveProgress{
 const allowed=def.games?.length?new Set(def.games):null
 const scoped=allowed?windowEntries.filter(e=>allowed.has(e.game)):windowEntries
 const scopedCells=allowed?cells.filter(c=>allowed.has(c.game)):cells
 let current=0
 let gamesCurrent:number|undefined
 let gamesTarget:number|undefined
 let complete=false
 const target=Math.max(1,def.kind==='post_cap_xp'?(def.targetXp??def.target):def.target)
 switch(def.kind){
  case 'rounds_score':{
   const minScore=def.minScore??0,slot=minScore>0?3+thresholds.indexOf(minScore):0
   current=scoped.filter(e=>e.score>=minScore).length+scopedCells.reduce((t,c)=>t+(c.cell[slot]??0),0)
   complete=current>=target
   break
  }
  case 'total_points':{
   current=scoped.reduce((sum,e)=>sum+e.score,0)+scopedCells.reduce((t,c)=>t+c.cell[1],0)
   complete=current>=target
   break
  }
  case 'distinct_games':{
   current=new Set([...scoped.map(e=>e.game),...scopedCells.map(c=>c.game)]).size
   complete=current>=target
   break
  }
  case 'active_days':{
   current=new Set([...scoped.map(e=>e.day),...scopedCells.map(c=>c.day)]).size
   complete=current>=target
   break
  }
  case 'post_cap_xp':{
   current=windowXp
   gamesTarget=def.minGames??0
   gamesCurrent=windowGamesCount
   complete=windowXp>=target&&windowGamesCount>=gamesTarget
   break
  }
 }
 // Completed before its rounds left the history: shown complete, with the original target.
 if(remembered&&!complete){
  complete=true
  current=Math.max(current,target)
  if(gamesTarget!==undefined)gamesCurrent=Math.max(gamesCurrent??0,gamesTarget)
 }
 const xpRatio=Math.min(1,Math.max(0,current/target))
 const ratio=gamesTarget&&gamesTarget>0?Math.min(1,xpRatio*0.7+Math.min(1,(gamesCurrent??0)/gamesTarget)*0.3):xpRatio
 return {def,current,target,gamesCurrent,gamesTarget,ratio,complete}
}

function isLocalized(value:unknown):value is LocalizedText{
 return !!value&&typeof value==='object'&&!Array.isArray(value)
}

function checkLocalizedText(
 value:unknown,
 path:string,
 errors:string[],
 warnings:string[],
 maxCompactChars=46
){
 if(!isLocalized(value)){errors.push(path+': missing localized object');return}
 for(const loc of EVENT_LOCALES){
  const text=(value as Record<string,unknown>)[loc]
  if(typeof text!=='string'||!text.trim()){
   errors.push(`${path}.${loc}: must be a non-empty string`)
   continue
  }
  if(loc==='sr'&&!CYRILLIC_RE.test(text)){
   errors.push(`${path}.sr: Serbian text must use Cyrillic script`)
  }
  if(text.trim().length>maxCompactChars){
   warnings.push(`${path}.${loc}: long copy (${text.trim().length} chars > ${maxCompactChars}) may wrap on 320px`)
  }
 }
}

function checkAssetKey(
 key:unknown,
 path:string,
 artSet:ReadonlySet<string>|null,
 errors:string[]
){
 if(typeof key!=='string'||!key.trim()){errors.push(path+': missing art key');return}
 if(artSet&&!artSet.has(key))errors.push(`${path}: unknown art key "${key}"`)
}

function checkSpotlight(
 s:SpotlightDef,
 path:string,
 artSet:ReadonlySet<string>|null,
 errors:string[],
 warnings:string[]
){
 if(!s||typeof s!=='object'){errors.push(path+': must be object');return}
 if(!ID_RE.test(s.id??''))errors.push(path+': invalid spotlight id')
 checkLocalizedText(s.title,path+'.title',errors,warnings,32)
 checkLocalizedText(s.note,path+'.note',errors,warnings,54)
 checkAssetKey(s.art,path+'.art',artSet,errors)
 if(s.route==='shop'){
  if(typeof s.productId!=='string'||!deliverable(s.productId)){
   errors.push(`${path}.productId: "${String(s.productId)}" is not a deliverable catalog product`)
  }
 }else if(s.route==='monthly'){
  if(!Number.isInteger(s.month)||s.month!<0||s.month!>11){
   errors.push(`${path}.month: expected integer 0..11`)
  }
 }else if(s.route!=='pass'&&s.route!=='treasure'){
  errors.push(`${path}.route: invalid route "${String(s.route)}"`)
 }
}

function checkObjective(
 o:EventObjectiveDef,
 path:string,
 windowDays:number,
 capXp:number|null,
 errors:string[],
 warnings:string[],
 seenObjIds:Set<string>
){
 if(!o||typeof o!=='object'){errors.push(path+': must be object');return}
 if(!ID_RE.test(o.id??''))errors.push(path+': invalid objective id')
 else if(seenObjIds.has(o.id))errors.push(`${path}: duplicate objective id "${o.id}"`)
 else seenObjIds.add(o.id)
 checkLocalizedText(o.title,path+'.title',errors,warnings,40)
 if(!ids.includes(o.playGame))errors.push(`${path}.playGame: invalid game "${String(o.playGame)}"`)
 if(o.games!==undefined){
  if(!Array.isArray(o.games)||!o.games.length||o.games.some(g=>!ids.includes(g))){
   errors.push(`${path}.games: must be a non-empty array of valid GameIds`)
  }
 }
 if(!Number.isInteger(o.target)||o.target<1)errors.push(`${path}.target: must be integer >= 1`)
 if(o.kind==='rounds_score'){
  if(o.minScore!==undefined&&(!Number.isInteger(o.minScore)||o.minScore<0||o.minScore>100)){
   errors.push(`${path}.minScore: must be integer 0..100`)
  }
 }else if(o.kind==='distinct_games'){
  if(o.target>ids.length)errors.push(`${path}.target: cannot exceed ${ids.length} games`)
 }else if(o.kind==='active_days'){
  const maxAllowed=Math.max(1,Math.floor(windowDays*MAX_ACTIVE_DAYS_RATIO))
  if(o.target>maxAllowed){
   errors.push(`${path}.target: ${o.target} active days in ${windowDays}d exceeds missed-day-friendly ceiling ${maxAllowed}`)
  }
 }else if(o.kind==='post_cap_xp'){
  if(capXp==null)errors.push(`${path}: post_cap_xp only allowed inside season postCapGoals`)
  else if(!Number.isInteger(o.targetXp)||o.targetXp!<=capXp){
   errors.push(`${path}.targetXp: must exceed postCapCapXp (${capXp})`)
  }
  if(o.minGames!==undefined&&(!Number.isInteger(o.minGames)||o.minGames<1||o.minGames>ids.length)){
   errors.push(`${path}.minGames: must be integer 1..${ids.length}`)
  }
 }else if(o.kind!=='total_points'){
  errors.push(`${path}.kind: unknown objective kind "${String(o.kind)}"`)
 }
}

export function validateEventSchedule(
 schedule:EventSchedule,
 options:ScheduleValidationOptions={}
):ScheduleValidationResult{
 const errors:string[]=[]
 const warnings:string[]=[]
 const artSet=options.artKeys
  ?(options.artKeys instanceof Set?options.artKeys:new Set(options.artKeys))
  :null
 const gamesCovered=new Set<GameId>()

 if(!schedule||typeof schedule!=='object'){
  return {
   valid:false,
   errors:['schedule must be an object'],
   warnings:[],
   summary:{version:'',publishedThroughUtc:'',seasons:0,campaigns:0,weeks:0,distinctions:0,gamesCovered:[],runwayDays:null}
  }
 }
 if(schedule.schema!==EVENTS_SCHEMA)errors.push(`schema: expected "${EVENTS_SCHEMA}", got "${String(schedule.schema)}"`)
 if(typeof schedule.version!=='string'||!schedule.version.trim())errors.push('version: required non-empty string')
 const publishedMs=parseUtcDay(schedule.publishedThroughUtc)
 if(!Number.isFinite(publishedMs))errors.push('publishedThroughUtc: invalid UTC YYYY-MM-DD')

 const distMap=new Map<string,EventDistinction>()
 const seenObjIds=new Set<string>()
 const seenSpotIds=new Set<string>()

 if(!Array.isArray(schedule.distinctions)||!schedule.distinctions.length){
  errors.push('distinctions: must be a non-empty array')
 }else{
  schedule.distinctions.forEach((d,i)=>{
   const p=`distinctions[${i}]`
   if(!d||typeof d!=='object'){errors.push(p+': must be object');return}
   if(!ID_RE.test(d.id??''))errors.push(p+': invalid id')
   else if(distMap.has(d.id))errors.push(`${p}: duplicate distinction id "${d.id}"`)
   else distMap.set(d.id,d)
   if(d.kind!=='campaign_seal'&&d.kind!=='season_sovereign')errors.push(`${p}.kind: invalid kind "${String(d.kind)}"`)
   if(!EVENT_ARCS.includes(d.arc))errors.push(`${p}.arc: invalid arc "${String(d.arc)}"`)
   if(!HEX_RE.test(d.accentHex??''))errors.push(`${p}.accentHex: expected #RRGGBB`)
   if(!HEX_RE.test(d.rimHex??''))errors.push(`${p}.rimHex: expected #RRGGBB`)
   checkAssetKey(d.art,p+'.art',artSet,errors)
   checkAssetKey(d.skyArt,p+'.skyArt',artSet,errors)
   checkAssetKey(d.tileArt,p+'.tileArt',artSet,errors)
   checkLocalizedText(d.title,p+'.title',errors,warnings,32)
   checkLocalizedText(d.summary,p+'.summary',errors,warnings,80)
  })
 }

 const seasonMap=new Map<string,SeasonEventDef>()
 const seasonsSorted=Array.isArray(schedule.seasons)?[...schedule.seasons]:[]
 if(!seasonsSorted.length)errors.push('seasons: must be a non-empty array')
 seasonsSorted.forEach((s,i)=>{
  const p=`seasons[${i}]`
  if(!ID_RE.test(s.id??''))errors.push(p+': invalid id')
  if(seasonMap.has(s.id))errors.push(`${p}: duplicate season id "${s.id}"`)
  else seasonMap.set(s.id,s)
  const startMs=parseUtcDay(s.startDay),endMs=parseUtcDay(s.endDay)
  if(!Number.isFinite(startMs)||!Number.isFinite(endMs)){
   errors.push(`${p}: invalid startDay/endDay`)
  }else{
   const expected=seasonDates(startMs)
   if(expected.start!==startMs||expected.end!==endMs){
    errors.push(`${p}: ${s.startDay}..${s.endDay} does not match seasonDates() boundary ${utcDate(expected.start)}..${utcDate(expected.end)}`)
   }
   const expectedSku=seasonSku(startMs)
   if(s.sku!==expectedSku||s.id!==expectedSku){
    errors.push(`${p}: id/sku must equal seasonSku() "${expectedSku}"`)
   }
  }
  if(!EVENT_ARCS.includes(s.arc))errors.push(`${p}.arc: invalid arc`)
  if(!Number.isInteger(s.realmIndex)||s.realmIndex<0||s.realmIndex>5)errors.push(`${p}.realmIndex: expected 0..5`)
  if(s.postCapCapXp!==SEASON_CAP_XP)errors.push(`${p}.postCapCapXp: expected ${SEASON_CAP_XP}`)
  const dist=distMap.get(s.distinctionId)
  if(!dist||dist.kind!=='season_sovereign'||dist.sourceId!==s.id){
   errors.push(`${p}.distinctionId: must link to a season_sovereign distinction with sourceId="${s.id}"`)
  }
  checkLocalizedText(s.title,p+'.title',errors,warnings,34)
  checkLocalizedText(s.subtitle,p+'.subtitle',errors,warnings,64)
  if(!Array.isArray(s.goals)||s.goals.length!==3)errors.push(`${p}.goals: expected 3 goals`)
  else s.goals.forEach((g,j)=>checkObjective(g,`${p}.goals[${j}]`,28,null,errors,warnings,seenObjIds))
  if(!Array.isArray(s.postCapGoals)||s.postCapGoals.length!==3)errors.push(`${p}.postCapGoals: expected 3 post-cap goals`)
  else{
   let prevXp=s.postCapCapXp
   s.postCapGoals.forEach((g,j)=>{
    checkObjective(g,`${p}.postCapGoals[${j}]`,28,s.postCapCapXp,errors,warnings,seenObjIds)
    if(g.targetXp!=null&&g.targetXp<=prevXp)errors.push(`${p}.postCapGoals[${j}]: targetXp must increase monotonically`)
    prevXp=g.targetXp??prevXp
   })
  }
  if(!Array.isArray(s.spotlights)||!s.spotlights.length)errors.push(`${p}.spotlights: need at least 1 spotlight`)
  else s.spotlights.forEach((sp,j)=>{
   if(seenSpotIds.has(sp.id))errors.push(`${p}.spotlights[${j}]: duplicate spotlight id "${sp.id}"`)
   seenSpotIds.add(sp.id)
   checkSpotlight(sp,`${p}.spotlights[${j}]`,artSet,errors,warnings)
  })
  if(i>0){
   const prev=seasonsSorted[i-1]
   if(prev.endDay!==s.startDay)errors.push(`${p}: season gap or overlap (${prev.endDay} -> ${s.startDay})`)
  }
 })

 const campaignMap=new Map<string,CampaignEventDef>()
 const campaignsSorted=Array.isArray(schedule.campaigns)?[...schedule.campaigns]:[]
 if(!campaignsSorted.length)errors.push('campaigns: must be a non-empty array')
 campaignsSorted.forEach((c,i)=>{
  const p=`campaigns[${i}]`
  if(!ID_RE.test(c.id??''))errors.push(p+': invalid id')
  if(campaignMap.has(c.id))errors.push(`${p}: duplicate campaign id "${c.id}"`)
  else campaignMap.set(c.id,c)
  const len=diffUtcDays(c.startDay,c.endDay)
  if(len!==14)errors.push(`${p}: campaign length must be 14 UTC days, got ${len}`)
  const parent=seasonMap.get(c.seasonId)
  if(!parent)errors.push(`${p}.seasonId: unknown season "${String(c.seasonId)}"`)
  else if(c.startDay<parent.startDay||c.endDay>parent.endDay){
   errors.push(`${p}: campaign ${c.startDay}..${c.endDay} falls outside parent season ${parent.startDay}..${parent.endDay}`)
  }
  if(!EVENT_ARCS.includes(c.arc))errors.push(`${p}.arc: invalid arc`)
  if(!Number.isInteger(c.realmIndex)||c.realmIndex<0||c.realmIndex>5)errors.push(`${p}.realmIndex: expected 0..5`)
  if(!Array.isArray(c.featuredRoles)||c.featuredRoles.length<1||c.featuredRoles.some(r=>!roles.includes(r))){
   errors.push(`${p}.featuredRoles: invalid role list`)
  }
  if(!Array.isArray(c.featuredGames)||c.featuredGames.length<2||c.featuredGames.some(g=>!ids.includes(g))){
   errors.push(`${p}.featuredGames: invalid game list`)
  }else{
   c.featuredGames.forEach(g=>gamesCovered.add(g))
  }
  const dist=distMap.get(c.distinctionId)
  if(!dist||dist.kind!=='campaign_seal'||dist.sourceId!==c.id){
   errors.push(`${p}.distinctionId: must link to a campaign_seal distinction with sourceId="${c.id}"`)
  }
  checkLocalizedText(c.title,p+'.title',errors,warnings,36)
  checkLocalizedText(c.summary,p+'.summary',errors,warnings,72)
  if(!Array.isArray(c.objectives)||c.objectives.length!==3)errors.push(`${p}.objectives: expected 3 objectives`)
  else c.objectives.forEach((o,j)=>checkObjective(o,`${p}.objectives[${j}]`,14,null,errors,warnings,seenObjIds))
  if(!Array.isArray(c.spotlights)||!c.spotlights.length)errors.push(`${p}.spotlights: need at least 1 spotlight`)
  else c.spotlights.forEach((sp,j)=>{
   if(seenSpotIds.has(sp.id))errors.push(`${p}.spotlights[${j}]: duplicate spotlight id "${sp.id}"`)
   seenSpotIds.add(sp.id)
   checkSpotlight(sp,`${p}.spotlights[${j}]`,artSet,errors,warnings)
  })
  if(i>0){
   const prev=campaignsSorted[i-1]
   if(prev.endDay!==c.startDay)errors.push(`${p}: campaign gap or overlap (${prev.endDay} -> ${c.startDay})`)
  }
 })

 const weekIds=new Set<string>()
 const weeksSorted=Array.isArray(schedule.weeks)?[...schedule.weeks]:[]
 if(!weeksSorted.length)errors.push('weeks: must be a non-empty array')
 weeksSorted.forEach((w,i)=>{
  const p=`weeks[${i}]`
  if(!ID_RE.test(w.id??''))errors.push(p+': invalid id')
  if(weekIds.has(w.id))errors.push(`${p}: duplicate week id "${w.id}"`)
  weekIds.add(w.id)
  const startMs=parseUtcDay(w.startDay),len=diffUtcDays(w.startDay,w.endDay)
  if(!Number.isFinite(startMs)||new Date(startMs).getUTCDay()!==1){
   errors.push(`${p}.startDay: "${w.startDay}" must be a UTC Monday`)
  }
  if(len!==7)errors.push(`${p}: week length must be 7 UTC days, got ${len}`)
  if(!Array.isArray(w.games)||w.games.length<2||w.games.some(g=>!ids.includes(g))){
   errors.push(`${p}.games: must list at least 2 valid GameIds`)
  }else{
   w.games.forEach(g=>gamesCovered.add(g))
  }
  if(!Array.isArray(w.objectives)||w.objectives.length<2){
   errors.push(`${p}.objectives: must contain at least 2 objectives`)
  }else{
   w.objectives.forEach((o,j)=>checkObjective(o,`${p}.objectives[${j}]`,7,null,errors,warnings,seenObjIds))
   if(!Number.isInteger(w.requiredObjectives)||w.requiredObjectives<1||w.requiredObjectives>w.objectives.length){
    errors.push(`${p}.requiredObjectives: invalid threshold`)
   }
  }
  checkLocalizedText(w.title,p+'.title',errors,warnings,32)
  if(i>0){
   const prev=weeksSorted[i-1]
   if(prev.endDay!==w.startDay)errors.push(`${p}: week gap or overlap (${prev.endDay} -> ${w.startDay})`)
  }
 })

 for(const d of distMap.values()){
  if(d.kind==='campaign_seal'&&!campaignMap.has(d.sourceId))errors.push(`distinction "${d.id}": unknown campaign sourceId "${d.sourceId}"`)
  if(d.kind==='season_sovereign'&&!seasonMap.has(d.sourceId))errors.push(`distinction "${d.id}": unknown season sourceId "${d.sourceId}"`)
 }

 if(seasonsSorted.length&&weeksSorted.length){
  const firstSeason=seasonsSorted[0],lastSeason=seasonsSorted[seasonsSorted.length-1]
  if(weeksSorted[0].startDay>firstSeason.startDay)errors.push('weeks do not cover start of first season')
  if(weeksSorted[weeksSorted.length-1].endDay<lastSeason.endDay)errors.push('weeks do not cover end of last season')
  if(Number.isFinite(publishedMs)&&lastSeason.endDay!==addUtcDays(schedule.publishedThroughUtc,1)){
   errors.push(`publishedThroughUtc (${schedule.publishedThroughUtc}) should equal day before last season end (${lastSeason.endDay})`)
  }
 }

 for(const g of ids){
  if(!gamesCovered.has(g))errors.push(`game coverage missing: "${g}" never featured in any campaign or week`)
 }

 let runwayDays:number|null=null
 if(options.now!==undefined&&Number.isFinite(publishedMs)){
  const minRunway=options.minRunwayDays??14
  runwayDays=diffUtcDays(utcDate(options.now),schedule.publishedThroughUtc)
  if(runwayDays<minRunway){
   warnings.push(`Schedule runway is ${runwayDays} day(s) from ${utcDate(options.now)} (below recommended ${minRunway} days)`)
  }
 }

 return {
  valid:errors.length===0,
  errors,
  warnings,
  summary:{
   version:schedule.version??'',
   publishedThroughUtc:schedule.publishedThroughUtc??'',
   seasons:seasonsSorted.length,
   campaigns:campaignsSorted.length,
   weeks:weeksSorted.length,
   distinctions:distMap.size,
   gamesCovered:[...gamesCovered],
   runwayDays
  }
 }
}

function getKnownDistinctions(schedule:EventSchedule):Map<string,EventDistinction>{
 return new Map(schedule.distinctions.map(d=>[d.id,d]))
}

/** Safely sanitize optional Save.events without letting unknown IDs survive. */
export function readEventRecord(save:Save,schedule:EventSchedule=defaultSchedule):EventRecord{
 const raw=(save as Save&EventSaveFields)?.events
 if(!raw||typeof raw!=='object')return {unlocked:[]}
 const known=getKnownDistinctions(schedule)
 const unlocked=Array.isArray(raw.unlocked)
  ?[...new Set(raw.unlocked.filter((id):id is string=>typeof id==='string'&&known.has(id)))]
  :[]
 const equipped=typeof raw.equipped==='string'&&unlocked.includes(raw.equipped)?raw.equipped:undefined
 return equipped?{unlocked,equipped}:{unlocked}
}

function isCosmeticOwned(save:Save,sp:SpotlightDef):boolean{
 if(sp.route==='monthly'&&sp.month!=null)return save.owned.includes('monthly-'+sp.month)
 if(sp.route==='shop'&&sp.productId){
  if(sp.productId==='season')return save.owned.includes(seasonSku())
  return save.owned.includes(sp.productId)
 }
 return false
}

function evaluateWeek(def:WeeklyEventDef,save:Save,todayUtc:string,now:number):WeeklyEventState{
 const totalDays=diffUtcDays(def.startDay,def.endDay)
 const status=eventStatus(def.startDay,def.endDay,todayUtc)
 const dayIndex=status==='live'?diffUtcDays(def.startDay,todayUtc)+1:status==='ended'?totalDays:0
 const objectives=evaluateWindow(def.objectives,save,def.startDay,def.endDay,todayUtc,def.id).progress
 const completedObjectives=objectives.filter(o=>o.complete).length
 return {
  def,status,dayIndex,totalDays,
  daysLeft:status==='upcoming'?utcDaysRemaining(def.startDay,now):status==='live'?utcDaysRemaining(def.endDay,now):0,
  objectives,completedObjectives,
  stampEarned:completedObjectives>=def.requiredObjectives,
  allComplete:completedObjectives===objectives.length
 }
}

function evaluateCampaign(
 def:CampaignEventDef,
 save:Save,
 todayUtc:string,
 now:number,
 distMap:Map<string,EventDistinction>,
 record:EventRecord
):CampaignEventState{
 const totalDays=diffUtcDays(def.startDay,def.endDay)
 const status=eventStatus(def.startDay,def.endDay,todayUtc)
 const dayIndex=status==='live'?diffUtcDays(def.startDay,todayUtc)+1:status==='ended'?totalDays:0
 const objectives=evaluateWindow(def.objectives,save,def.startDay,def.endDay,todayUtc,def.id).progress
 const completedObjectives=objectives.filter(o=>o.complete).length
 const allComplete=completedObjectives===objectives.length
 const distinction=distMap.get(def.distinctionId)!
 const unlocked=record.unlocked.includes(distinction.id)
 const distinctionState=record.equipped===distinction.id?'equipped':unlocked?'unlocked':allComplete?'claimable':'locked'
 return {
  def,status,dayIndex,totalDays,
  daysLeft:status==='upcoming'?utcDaysRemaining(def.startDay,now):status==='live'?utcDaysRemaining(def.endDay,now):0,
  objectives,completedObjectives,allComplete,distinction,distinctionState,
  spotlights:def.spotlights.map(s=>({def:s,owned:isCosmeticOwned(save,s)}))
 }
}

function evaluateSeason(
 def:SeasonEventDef,
 save:Save,
 todayUtc:string,
 now:number,
 distMap:Map<string,EventDistinction>,
 record:EventRecord
):SeasonEventState{
 const totalDays=diffUtcDays(def.startDay,def.endDay)
 const status=eventStatus(def.startDay,def.endDay,todayUtc)
 const dayIndex=status==='live'?diffUtcDays(def.startDay,todayUtc)+1:status==='ended'?totalDays:0
 const all=evaluateWindow([...def.goals,...def.postCapGoals],save,def.startDay,def.endDay,todayUtc,def.id)
 const seasonXp=all.xp,distinctGames=all.gamesCount
 const goals=all.progress.slice(0,def.goals.length)
 const postCapGoals=all.progress.slice(def.goals.length)
 const goalsCompleted=goals.filter(o=>o.complete).length
 const postCapCompleted=postCapGoals.filter(o=>o.complete).length
 const allPostCapComplete=postCapCompleted===postCapGoals.length
 const distinction=distMap.get(def.distinctionId)!
 const unlocked=record.unlocked.includes(distinction.id)
 const distinctionState=record.equipped===distinction.id?'equipped':unlocked?'unlocked':allPostCapComplete?'claimable':'locked'
 return {
  def,status,dayIndex,totalDays,
  daysLeft:status==='upcoming'?utcDaysRemaining(def.startDay,now):status==='live'?utcDaysRemaining(def.endDay,now):0,
  seasonXp,distinctGames,
  postCapReached:seasonXp>=def.postCapCapXp,
  postCapXp:Math.max(0,seasonXp-def.postCapCapXp),
  goals,postCapGoals,goalsCompleted,postCapCompleted,allPostCapComplete,
  distinction,distinctionState,
  spotlights:def.spotlights.map(s=>({def:s,owned:isCosmeticOwned(save,s)}))
 }
}

export function evaluateEventsCalendar(
 save:Save,
 now=Date.now(),
 schedule:EventSchedule=defaultSchedule
):EventsCalendarSnapshot{
 const safeNow=Number.isFinite(now)?now:Date.now()
 const todayUtc=utcDate(safeNow)
 const distMap=getKnownDistinctions(schedule)
 const record=readEventRecord(save,schedule)

 const seasons=schedule.seasons.map(s=>evaluateSeason(s,save,todayUtc,safeNow,distMap,record))
 const campaigns=schedule.campaigns.map(c=>evaluateCampaign(c,save,todayUtc,safeNow,distMap,record))
 const weeks=schedule.weeks.map(w=>evaluateWeek(w,save,todayUtc,safeNow))

 const seasonById=new Map(seasons.map(s=>[s.def.id,s]))
 const campaignById=new Map(campaigns.map(c=>[c.def.id,c]))

 const distinctions=schedule.distinctions.map(def=>{
  const campaign=def.kind==='campaign_seal'?campaignById.get(def.sourceId):undefined
  const season=def.kind==='season_sovereign'?seasonById.get(def.sourceId):undefined
  const state=campaign?.distinctionState??season?.distinctionState??(record.equipped===def.id?'equipped':record.unlocked.includes(def.id)?'unlocked':'locked')
  return {
   def,
   state,
   sourceTitle:campaign?.def.title??season?.def.title??def.title,
   startDay:campaign?.def.startDay??season?.def.startDay??todayUtc,
   endDay:campaign?.def.endDay??season?.def.endDay??todayUtc
  }
 })

 const equippedDistinction=record.equipped?distMap.get(record.equipped)??null:null
 const claimableCount=distinctions.filter(d=>d.state==='claimable').length

 return {
  now:safeNow,
  todayUtc,
  publishedThroughUtc:schedule.publishedThroughUtc,
  beyondSchedule:todayUtc>schedule.publishedThroughUtc,
  activeSeason:seasons.find(s=>s.status==='live')??null,
  upcomingSeasons:seasons.filter(s=>s.status==='upcoming'),
  endedSeasons:seasons.filter(s=>s.status==='ended').reverse(),
  activeCampaign:campaigns.find(c=>c.status==='live')??null,
  upcomingCampaigns:campaigns.filter(c=>c.status==='upcoming'),
  endedCampaigns:campaigns.filter(c=>c.status==='ended').reverse(),
  activeWeek:weeks.find(w=>w.status==='live')??null,
  upcomingWeeks:weeks.filter(w=>w.status==='upcoming'),
  endedWeeks:weeks.filter(w=>w.status==='ended').reverse(),
  distinctions,
  record,
  equippedDistinction,
  claimableCount
 }
}

export function canClaimDistinction(
 save:Save,
 id:string,
 now=Date.now(),
 schedule:EventSchedule=defaultSchedule
):boolean{
 const snap=evaluateEventsCalendar(save,now,schedule)
 return snap.distinctions.some(d=>d.def.id===id&&d.state==='claimable')
}

export function mayWearDistinction(
 save:Save,
 id:string,
 now=Date.now(),
 schedule:EventSchedule=defaultSchedule
):boolean{
 const record=readEventRecord(save,schedule)
 if(record.unlocked.includes(id))return true
 return canClaimDistinction(save,id,now,schedule)
}

export function activeEventDistinction(
 save:Save,
 schedule:EventSchedule=defaultSchedule
):EventDistinction|null{
 const record=readEventRecord(save,schedule)
 if(!record.equipped)return null
 return getKnownDistinctions(schedule).get(record.equipped)??null
}

/** Verify earned progress before unlocking into Save.events. Never grants unearned IDs. */
export function claimEventDistinction(
 save:Save,
 id:string,
 now=Date.now(),
 options:{equip?:boolean,schedule?:EventSchedule}={}
):EventSaveFields|null{
 const schedule=options.schedule??defaultSchedule
 if(!canClaimDistinction(save,id,now,schedule))return null
 const record=readEventRecord(save,schedule)
 const unlocked=record.unlocked.includes(id)?record.unlocked:[...record.unlocked,id]
 const equipped=options.equip===false?record.equipped:id
 return {events:equipped?{unlocked,equipped}:{unlocked}}
}

/** Equip an already unlocked earned distinction, or pass undefined to remove it. */
export function equipEventDistinction(
 save:Save,
 id:string|undefined,
 schedule:EventSchedule=defaultSchedule
):EventSaveFields|null{
 const record=readEventRecord(save,schedule)
 if(id===undefined)return {events:{unlocked:record.unlocked}}
 if(!record.unlocked.includes(id))return null
 return {events:{unlocked:record.unlocked,equipped:id}}
}
