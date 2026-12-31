import {tiers} from './catalog.ts'
import type {Save} from './progress.ts'
import type {World} from './world.ts'
import {seasonDates,seasonSku,seasonWindow} from './seasons.ts'
import {MASTERY_XP,challenges,masteryMarks,prestige,standing,type CrewView} from './mastery.ts'

// The first island is a permanent solo tutorial. Its targets never spend
// the crew's daily banners. Regular War uses attackTicket and settleAttack.
export const goals=[63,74,52,48,68,71,61,42,73,56,58,49,80,55] as const
export function frontierScore(id:number,marks:Record<number,number>){
 const goal=goals[id]
 if(goal==null)throw Error('Invalid island')
 return Math.max(goal,marks[id]??0)
}
export function takeIsland(id:number,marks:Record<number,number>,score:number){
 if(!Number.isInteger(score)||score<0||score>100)throw Error('Invalid result')
 if(score<=frontierScore(id,marks))return marks
 return {...marks,[id]:score}
}

// SEASON REWARDS
// A season is one fixed 28-day UTC period (seasons.ts). The forty tiers are the same
// charms every season; what a player may wear follows from two records only:
//   the XP reached in each season (kept here), and
//   the dated passes the store has verified (save.owned, written by mirrorRights).
// Free tiers are kept for good once reached. A premium tier is open when one season
// has both its own pass and enough XP. Nothing bought is copied into the keepsakes,
// so buying late opens everything already reached, a finished season keeps what it
// opened, and a refund closes exactly the tiers of the season it paid for.
export const kinds=['banner','tower','trail','companion','crest'] as const
export type Kind=typeof kinds[number]
export type Keepsakes={
 /** Start of the season `xp` belongs to. Older saves hold the start of their map here; the next settle re-reads them. */
 start:number,
 xp:number,
 /** Free tiers reached, in any season. Never shortened. */
 earned:number[],
 goldDays:number[],
 /** The charm worn last. Older saves have only this. */
 pin?:number,
 /** XP reached in each finished season, by its pass SKU. */
 past?:Record<string,number>,
 /** One worn charm per kind. */
 kit?:Partial<Record<Kind,number>>,
 /** Mastery challenges completed, by season. */
 marks?:Record<string,string[]>
}
/** progress.reward keeps this many rounds. A shorter history has lost nothing. */
export const HISTORY_ROUNDS=512
export const hasPlus=(s:Save)=>s.owned.some(id=>id==='plus-year'||id==='plus-month')
/** The pass of the season that holds `now`. An undated pass from before dated seasons never counts. */
export function hasPass(s:Pick<Save,'owned'>,now=Date.now()){return s.owned.includes(seasonSku(now))}
/** Every dated pass the store has verified for this player, oldest first. */
export function passes(s:Pick<Save,'owned'>){return [...new Set(s.owned.filter(id=>!!seasonWindow(id)))].sort()}

const roundXP=(score:number)=>10+Math.ceil(.6*score)
// A round counts when it has a real UTC day and a score a game can give.
const dated=(e:Save['history'][number])=>typeof e?.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.day)&&Number.isFinite(e.score)&&e.score>=0&&e.score<=100?Date.parse(e.day):NaN
// The optional records below are not checked when a save or a backup is loaded,
// so they are read through these: damaged data opens nothing and breaks nothing.
const amount=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:0
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{}
function pastOf(stash?:Keepsakes){
 const raw=record(stash?.past),out:Record<string,number>={}
 for(const key of Object.keys(raw))if(seasonWindow(key)&&amount(raw[key]))out[key]=raw[key] as number
 return out
}
function kitOf(stash?:Keepsakes){
 const raw=record(stash?.kit),out:Partial<Record<Kind,number>>={}
 for(const kind of kinds)if(Object.hasOwn(raw,kind)&&Number.isInteger(raw[kind]))out[kind]=raw[kind] as number
 return out
}
function marksOf(stash:Keepsakes|undefined,sku:string){
 const raw=record(stash?.marks),list=Object.hasOwn(raw,sku)?raw[sku]:undefined
 return Array.isArray(list)?list.filter((v):v is string=>typeof v==='string'):[]
}
/** XP of the rounds dated from `start` up to, not including, `end`. */
export function calendarXP(s:Pick<Save,'history'>,start:number,end=Infinity) {
 return s.history.reduce((total,e)=>{const at=dated(e);return at>=start&&at<end?total+roundXP(e.score):total},0)
}
function seasonTotals(history:Save['history']){
 const totals=new Map<number,number>()
 for(const e of history){
  const at=dated(e)
  if(!Number.isFinite(at))continue
  const {start}=seasonDates(at)
  totals.set(start,(totals.get(start)??0)+roundXP(e.score))
 }
 return totals
}
/** XP on record for one season: the running total of the one being played, or the final total of a finished one. */
export function seasonXP(s:Pick<Save,'keepsakes'>,sku:string){
 const stash=s.keepsakes,window=seasonWindow(sku)
 if(!stash||!window)return 0
 return Math.max(window.start===stash.start?amount(stash.xp):0,pastOf(stash)[sku]??0)
}
type Realm=Pick<World,'awards'|'start'>&Partial<Pick<World,'now'|'tiles'|'flags'|'previousFlagWins'|'players'|'small'>>
// Crew objectives are shared work in a real realm. The solo practice map has none.
const crewView=(s:Pick<Save,'crew'>,w?:Realm)=>s.crew!=null&&w?.tiles&&w.flags&&w.players?w as CrewView:undefined
/**
 * Bring the keepsakes up to `now`. Safe to call at any time and any number of times.
 * A round counts for the season its UTC day lies in. While the whole history is still
 * on the device the totals are read from it, so a round dated the last day of a season
 * can never be credited to the next one. When the season has changed, the old total is
 * filed under its pass SKU and the count starts again from the rounds of the new one.
 */
export function settleSeason(s:Save,w:Realm,player:string,now:number=w.now??w.start):Keepsakes{
 const last=s.keepsakes
 const {start,end}=seasonDates(now),sku=seasonSku(now)
 const seen=seasonTotals(s.history),whole=s.history.length<HISTORY_ROUNDS
 const past=pastOf(last),lastXP=amount(last?.xp)
 const file=(from:number,xp:number)=>{
  if(!(xp>0)||from>=start)return
  const key=seasonSku(from)
  past[key]=Math.max(past[key]??0,xp)
 }
 // The running total of a season that has ended may already hold the first rounds of the next
 // one, played before this was called. With the whole history the rounds themselves are counted;
 // without it, those newer rounds (always still on the device) are taken off the total.
 if(last&&!whole&&last.start<start&&seasonDates(last.start).start===last.start){
  let newer=0
  for(const [from,xp] of seen)if(from>last.start)newer+=xp
  file(last.start,lastXP-newer)
 }
 for(const [from,xp] of seen)file(from,xp)
 // A total counted since a day inside this season is a floor when rounds have dropped off the history.
 const carried=last&&last.start>=start&&last.start<end?lastXP:0
 const xp=whole?seen.get(start)??0:Math.max(carried,seen.get(start)??0)
 const best=Math.max(xp,...Object.values(past))
 const earned=new Set(last?.earned)
 const goldDays=new Set(last?.goldDays)
 for(const t of tiers)if(t.free&&best>=t.xp)earned.add(t.id)
 for(const award of w.awards)if(award.members.includes(player))goldDays.add(award.day)
 const done=masteryMarks(s.history,crewView(s,w),player,now,xp,marksOf(last,sku))
 const marks=done.length?{...record(last?.marks) as Record<string,string[]>,[sku]:done}:last?.marks
 return {start,xp,earned:[...earned],goldDays:[...goldDays],pin:last?.pin,
  ...(Object.keys(past).length?{past}:{}),...(last?.kit?{kit:last.kit}:{}),...(marks?{marks}:{})}
}
export function mayWear(s:Save,id:number){
 const stash=s.keepsakes
 if(!stash||!Number.isInteger(id))return false
 if(id<0)return stash.goldDays.includes(-id)
 const t=tiers.find(v=>v.id===id)
 if(!t)return false
 if(t.free)return stash.earned.includes(id)||Math.max(amount(stash.xp),...Object.values(pastOf(stash)))>=t.xp
 return passes(s).some(sku=>seasonXP(s,sku)>=t.xp)
}
export function worn(s:Save){
 const id=s.keepsakes?.pin
 if(!id||!mayWear(s,id))return
 return id<0?{id,title:'Golden hex · '+new Date(-id*86400000).toISOString().slice(0,10),art:'icons/crown'}:tiers[id-1]
}

// THE KIT
// The charms come in five kinds and each kind has its own place on the hero, so
// one of each can be worn together. A golden hex is worn where a crest goes.
export function kindOf(id:number):Kind{
 return id<0?'crest':kinds[(((id-1)%5)+5)%5]
}
/** What is worn right now, by kind. A charm that may no longer be worn is left out, not erased. */
export function kit(s:Save){
 const stash=s.keepsakes,out:Partial<Record<Kind,number>>={}
 if(!stash)return out
 const worn=kitOf(stash)
 for(const kind of kinds){
  const id=worn[kind]
  if(id!=null&&kindOf(id)===kind&&mayWear(s,id))out[kind]=id
 }
 const pin=stash.pin
 if(pin!=null&&mayWear(s,pin)&&out[kindOf(pin)]==null)out[kindOf(pin)]=pin
 return out
}
export function wear(stash:Keepsakes,id:number):Keepsakes{
 if(!Number.isInteger(id)||id===0||id>tiers.length)return stash
 return {...stash,pin:id,kit:{...kitOf(stash),[kindOf(id)]:id}}
}
export function unwear(stash:Keepsakes,id:number):Keepsakes{
 const kit=kitOf(stash)
 for(const kind of kinds)if(kit[kind]===id)delete kit[kind]
 const pin=stash.pin===id?[...kinds].reverse().map(kind=>kit[kind]).find(v=>v!=null):stash.pin
 return {...stash,kit,pin}
}

// THE COLLECTION
export type SeasonPage={
 sku:string,start:number,end:number,
 /** The season that holds `now`. */ current:boolean,
 /** Its dated pass is verified. */ pass:boolean,
 xp:number,tier:number,
 /** Free tiers reached that season. */ free:number[],
 /** Premium tiers its pass opened. */ paid:number[],
 /** Premium tiers reached without a pass. They open at once if this season's pass is bought while it runs. */ waiting:number[],
 marks:string[],rank:number
}
/** Every season with something to show, newest first: the one being played, each one with XP on record and each one with a pass. */
export function ledger(s:Save,now=Date.now()):SeasonPage[]{
 const stash=s.keepsakes,held=passes(s),live=seasonSku(now)
 const skus=new Set([live,...held,...Object.keys(pastOf(stash)),...Object.keys(record(stash?.marks)).filter(sku=>marksOf(stash,sku).length)])
 if(stash&&amount(stash.xp)&&seasonDates(stash.start).start===stash.start)skus.add(seasonSku(stash.start))
 return [...skus].filter(sku=>seasonWindow(sku)).sort().reverse().map(sku=>{
  const {start,end}=seasonWindow(sku)!,xp=seasonXP(s,sku),pass=held.includes(sku)
  const reached=tiers.filter(t=>xp>=t.xp),premium=reached.filter(t=>!t.free).map(t=>t.id)
  const marks=marksOf(stash,sku)
  return {sku,start,end,current:sku===live,pass,xp,tier:reached.length,free:reached.filter(t=>t.free).map(t=>t.id),
   paid:pass?premium:[],waiting:pass?[]:premium,marks,rank:prestige(marks.length).rank}
 })
}
/** Mastery of the season that holds `now`, for the reward screen. `world` is only needed for live crew progress. */
export function mastery(s:Save,w:Realm|undefined,player:string,now=Date.now()){
 const sku=seasonSku(now),xp=seasonXP(s,sku),recorded=marksOf(s.keepsakes,sku)
 const realm=crewView(s,w),open=xp>=MASTERY_XP
 const list=challenges(seasonDates(now).start,realm?.small??true).map(c=>standing(c,s.history,realm,player,now,recorded))
 const marks=open?list.filter(v=>v.done).length:recorded.length
 return {open,xp,goal:MASTERY_XP,list,marks,crew:!!realm,...prestige(marks)}
}
