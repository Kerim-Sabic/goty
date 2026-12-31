import {ids} from './common.ts'
import {DAY_MS,seasonDates,seasonIndex,seasonWeeks} from './seasons.ts'
import type {Entry} from './progress.ts'
import type {World} from './world.ts'

// Mastery opens once the fortieth tier is reached and is never required. Its
// challenges give marks, marks give a prestige rank, and a rank is a finish on
// the pass and behind the worn pin. Nothing here changes a score, a banner, a
// scout or any other part of play, and nothing here can be bought.
//
// Each crew challenge has a solo twin under the same id: the crew's work on the
// map or one player's scores in any game. Either completes it, and it is still
// one mark, so all three prestige ranks are open to a player without a crew and
// a crew member gains nothing extra. Ids, targets and rank thresholds are the
// ones earlier saves recorded.
export const MASTERY_XP=2400
export const prestigeMarks=[2,4,6] as const

export type WeekFeat='variety'|'peak'|'days'|'dailies'
export type CrewFeat='ground'|'golden'|'flags'
export type SoloFeat='range'|'steady'|'flawless'
export type Challenge=Readonly<{
 id:string,scope:'week'|'crew',kind:WeekFeat|CrewFeat,target:number,
 /** For 'peak': the score that counts. */
 min?:number,
 /** For a week challenge: 0 to 3. */
 week?:number,
 /** Start inclusive, end exclusive. Only what happens between them counts. */
 from:number,until:number,
 /** A crew challenge's solo twin: `target` of something at `min` or more, from this player's rounds. */
 solo?:Readonly<{kind:SoloFeat,target:number,min:number}>
}>
export type Standing={challenge:Challenge,count:number,done:boolean,
 /** Its dates have begun. */ open:boolean,
 /** It can still be worked on today. */ live:boolean,
 /** Progress on the solo twin of a crew challenge. */ solo?:{count:number,done:boolean}}
/** What a crew objective reads. A real realm, never the solo practice map. */
export type CrewView=Pick<World,'tiles'|'awards'|'flags'|'previousFlagWins'|'players'>&{small?:boolean}

const weekly:Record<WeekFeat,{target:number,min?:number}>={
 variety:{target:6},          // six different games in the week
 peak:{target:3,min:85},      // 85 or more in three different games
 days:{target:4},             // four different UTC days
 dailies:{target:4}           // four daily rounds
}
const order:WeekFeat[]=['variety','peak','days','dailies']
// Skill, not time: each twin asks for scores a player has to earn in real rounds.
const twins:Record<CrewFeat,{kind:SoloFeat,target:number,min:number}>={
 ground:{kind:'range',target:8,min:80},      // 80 or more in all eight games
 golden:{kind:'steady',target:12,min:70},    // 70 or more on twelve different days
 flags:{kind:'flawless',target:3,min:100}    // 100 in three different games
}

/** The challenges of the season that starts at `start`. Each season opens on a different one. */
export function challenges(start:number,small=true):Challenge[]{
 const n=seasonIndex(start),end=seasonDates(start).end
 const key='m'+n
 const weeks=seasonWeeks(start).map(w=>{
  const kind=order[((n+w.index)%4+4)%4]
  return {id:key+'-w'+w.index,scope:'week' as const,kind,week:w.index,...weekly[kind],from:w.start,until:w.end}
 })
 const crew=([['ground',small?12:18],['golden',3],['flags',1]] as const)
  .map(([kind,target])=>({id:key+'-'+kind,scope:'crew' as const,kind,target,from:start,until:end,solo:twins[kind]}))
 return [...weeks,...crew]
}

const valid=(e:Entry)=>!!e&&ids.includes(e.game)&&Number.isInteger(e.score)&&e.score>=0&&e.score<=100
  &&typeof e.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.day)&&Number.isFinite(Date.parse(e.day))
const within=(c:Challenge,history:readonly Entry[])=>history.filter(e=>valid(e)&&Date.parse(e.day)>=c.from&&Date.parse(e.day)<c.until)
function weekCount(c:Challenge,history:readonly Entry[]){
 const mine=within(c,history)
 if(c.kind==='variety')return new Set(mine.map(e=>e.game)).size
 if(c.kind==='peak')return new Set(mine.filter(e=>e.score>=(c.min??0)).map(e=>e.game)).size
 if(c.kind==='days')return new Set(mine.map(e=>e.day)).size
 return mine.filter(e=>e.mode==='daily').length
}
function soloCount(c:Challenge,history:readonly Entry[]){
 const twin=c.solo!,good=within(c,history).filter(e=>e.score>=twin.min)
 return new Set(good.map(e=>twin.kind==='steady'?e.day:e.game)).size
}
// Shared work: what the whole crew did counts for everyone who is in it. A golden
// day counts for the members who were on the roster that day. A realm outlives a
// season, so held ground counts the permanent home ring and only the land taken
// inside the challenge's dates: the same capture never counts in two seasons.
const taken=(t:CrewView['tiles'][number],c:Challenge)=>t.protected===true||
 typeof t.capturedAt==='number'&&Number.isFinite(t.capturedAt)&&t.capturedAt>=c.from&&t.capturedAt<c.until
function crewCount(c:Challenge,w:CrewView|undefined,player:string){
 const crew=w?.players?.[player]?.crew
 if(!w||!Number.isInteger(crew))return 0
 if(c.kind==='ground')return w.tiles.filter(t=>t.owner===crew&&taken(t,c)).length
 if(c.kind==='golden')return w.awards.filter(a=>a.crew===crew&&a.members.includes(player)&&a.day*DAY_MS>=c.from&&a.day*DAY_MS<c.until).length
 const won=(f:{winner:number,at:number})=>f.winner===crew&&f.at>=c.from&&f.at<c.until
 if(w.flags.some(won))return 1
 return Array.isArray(w.previousFlagWins)&&w.previousFlagWins.some(won)?1:0
}
/** Where one challenge stands. A challenge already recorded stays done after its dates pass. */
export function standing(c:Challenge,history:readonly Entry[],world:CrewView|undefined,player:string,now:number,recorded:readonly string[]=[]):Standing{
 const kept=recorded.includes(c.id)
 const open=now>=c.from,live=open&&now<c.until
 const count=Math.min(c.target,!open?0:c.scope==='week'?weekCount(c,history):live?crewCount(c,world,player):0)
 // The solo twin reads dated rounds, like a week, so it keeps counting after its dates pass.
 const solo=c.solo&&{count:Math.min(c.solo.target,open?soloCount(c,history):0),done:false}
 if(solo)solo.done=solo.count>=c.solo!.target
 const done=kept||count>=c.target||!!solo?.done
 return {challenge:c,count:kept&&!solo?.done&&count<c.target?c.target:count,done,open,live,...(solo?{solo}:{})}
}
/**
 * The marks of the season that holds `now`: everything recorded before, plus what
 * is complete today. Marks are only given from the fortieth tier on, but the work
 * of earlier weeks counts as soon as that tier is reached.
 */
export function masteryMarks(history:readonly Entry[],world:CrewView|undefined,player:string,now:number,xp:number,recorded:readonly string[]=[]){
 const {start}=seasonDates(now)
 const list=challenges(start,world?.small??true)
 const kept=recorded.filter(id=>list.some(c=>c.id===id))
 if(xp<MASTERY_XP)return kept
 return list.filter(c=>standing(c,history,world,player,now,kept).done).map(c=>c.id)
}
/** Rank 0 to 3, and how many marks the next rank asks for. */
export function prestige(marks:number){
 const rank=prestigeMarks.filter(n=>marks>=n).length
 return {rank,next:rank<prestigeMarks.length?prestigeMarks[rank]:null}
}
