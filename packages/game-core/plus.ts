import {editionSchedule,editionOn,knownEdition,type EditionSchedule} from './playEdition.ts'
import {revisionOn,OFF,type ScaleSchedule} from './scaleRevision.ts'
import {NO_DAILY_REVS,dailyRevisionOn,dailySchedule as checkedDaily,knownDailyRev,type DailySchedule} from './dailyRevision.ts'
import {dailySeed,ids,utcDate,type GameId} from './common.ts'
import type {Entry,Save} from './progress.ts'
import {hasPlus} from './achievements.ts'

export const launchDay='2026-12-31'
const dayMs=86_400_000
const launch=Date.parse(launchDay+'T00:00:00Z')

/** Newest first. Each page is one UTC month, bounded on both sides. */
export function archiveMonth(save:Save,offset=0,now=Date.now()){
  if(!hasPlus(save)||!Number.isSafeInteger(offset)||offset<0||!Number.isFinite(now))return
  const yesterday=Math.floor(now/dayMs)*dayMs-dayMs
  if(yesterday<launch)return
  const last=new Date(yesterday)
  const y=last.getUTCFullYear(),m=last.getUTCMonth()-offset
  const first=Math.max(launch,Date.UTC(y,m,1))
  const end=Math.min(yesterday,Date.UTC(y,m+1,1)-dayMs)
  if(!(end>=first))return
  const days=Array.from({length:1+(end-first)/dayMs},(_,i)=>utcDate(end-i*dayMs))
  return {days,older:first>launch,newer:offset>0}
}

/** Preserve Daily generation. Callers must bypass Daily consumption and settlement. */
export function archiveRound(save:Save,game:GameId,day:string,now=Date.now(),schedule:ScaleSchedule=OFF,dailySchedule:DailySchedule=NO_DAILY_REVS,editions:EditionSchedule=[]){
  if(!hasPlus(save)||!ids.includes(game)||typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))return
  const stamp=Date.parse(day+'T00:00:00Z')
  if(!Number.isFinite(stamp)||utcDate(stamp)!==day||stamp<launch||!(stamp+dayMs<=now&&Number.isFinite(now)))return
  // A saved Daily owns its revision, including the absence of a stamp.
  // For a missed day use the schedule supplied by the host.
  const rev=game==='scale'?(save.scaleDays?.[day]??(save.daily?.[day+'/scale']==null?revisionOn(schedule,day):undefined)):undefined
  // The same for a Nobody Daily: its recorded revision wins, a played day without one stays legacy,
  // and only a day never opened on this device follows the host's schedule.
  const recorded=game==='nobody'?save.nobodyDays?.[day]:undefined
  if(recorded!==undefined&&!knownDailyRev(recorded))return
  const dailyRev=game!=='nobody'?undefined:recorded??(save.daily?.[day+'/nobody']==null?dailyRevisionOn(hostSchedule(dailySchedule),game,day):undefined)
  let edition=save.editionDays?.[day+'/'+game]
  if(edition===undefined&&!dailyRev&&save.daily?.[day+'/'+game]==null){
   try{edition=editionOn(editionSchedule(editions),game,day)}catch{ /* unknown host configuration */ }
  }
  if(edition!==undefined&&(!knownEdition(game,edition)||dailyRev||rev))return
  return {...(edition?{edition}:{}),...(rev?{scaleRev:rev}:{}),...(dailyRev?{dailyRev}:{}),id:game,day,mode:'daily',difficulty:'medium',seed:dailySeed(game,day),locale:save.locale,archive:true,unranked:true} as const
}

/** A schedule from the host is data: anything malformed counts as none. */
function hostSchedule(s:unknown):DailySchedule{
  try{return Array.isArray(s)&&s.length?checkedDaily(s):NO_DAILY_REVS}catch{return NO_DAILY_REVS}
}

const validScore=(score:number)=>Number.isInteger(score)&&score>=0&&score<=100
function completed(e:Entry){
  return ids.includes(e.game)&&['daily','endless','war','duel'].includes(e.mode)&&
    validScore(e.score)&&Number.isFinite(e.ms)&&e.ms>=0&&/^\d{4}-\d\d-\d\d$/.test(e.day)&&
    Number.isFinite(Date.parse(e.day))&&utcDate(Date.parse(e.day))===e.day
}
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
const dates=(entries:Entry[])=>{
  const sorted=entries.map(e=>e.day).sort()
  return {from:sorted[0],to:sorted[sorted.length-1]}
}

// Compare with the three plays immediately before this one in the same game
// and mode. The target is an optional personal challenge, never a game rule.
function analyse(entry:Entry,older:Entry[]){
  const prior=older.filter(e=>e.mode===entry.mode).slice(0,3)
  if(prior.length!==3)return {samples:prior.length}
  const scores=prior.map(e=>e.score)
  const mean=Math.round(sum(scores)/3)
  return {samples:3,comparison:{...dates(prior),mean,difference:entry.score-mean,
    target:Math.min(100,Math.max(entry.score,...scores)+1)}}
}

// History is capped across all games and stored newest first. Never infer missing rounds.
export function historyStats(save:Save,game:GameId,now=Date.now()){
  if(!hasPlus(save)||!ids.includes(game)||!Number.isFinite(new Date(now).getTime()))return
  const today=utcDate(now)
  const entries=save.history.filter(e=>e.game===game&&completed(e)&&e.day<=today)
  const scores=entries.map(e=>e.score)
  const count=scores.length
  const latest=entries.slice(0,6)
  return {
    count,
    span:count?dates(entries):undefined,
    best:count?Math.max(...scores):undefined,
    mean:count?Math.round(sum(scores)/count):undefined,
    perfect:scores.filter(score=>score===100).length,
    analysis:latest.map((entry,i)=>analyse(entry,entries.slice(i+1))).reverse(),
    recent:latest.reverse(),
    periods:count>=6?[dates(entries.slice(3,6)),dates(entries.slice(0,3))]:undefined,
    delta:count>=6?Math.round((sum(scores.slice(0,3))-sum(scores.slice(3,6)))/3):undefined,
  }
}

// Monday through Sunday UTC. Count recorded plays only. Replays do not enter
// the save or confer rewards, and no analytics are sent or persisted here.
export function weekGoals(save:Save,now=Date.now()){
  if(!hasPlus(save)||!Number.isFinite(new Date(now).getTime()))return
  const monday=Math.floor(now/dayMs)*dayMs-((new Date(now).getUTCDay()+6)%7)*dayMs
  const start=utcDate(monday),today=utcDate(now)
  const records=save.history.filter(e=>completed(e)&&e.day>=start&&e.day<=today)
  return {start,end:utcDate(monday+6*dayMs),rounds:records.length,games:new Set(records.map(e=>e.game)).size,
    roundsGoal:5,gamesGoal:3}
}

// Suggest the largest point gap among the six latest confirmed Dailies for
// this game. Do not promote old, perfect or mismatched tickets.
export function practicePick(save:Save,game:GameId,now=Date.now()){
  if(!hasPlus(save)||!ids.includes(game)||!Number.isFinite(new Date(now).getTime()))return
  const cutoff=utcDate(now-28*dayMs)
  const recent=save.history.filter(e=>e.mode==='daily'&&e.game===game&&completed(e)&&Number.isSafeInteger(e.seed)&&e.day>=cutoff&&
    save.daily[e.day+'/'+game]===e.score&&archiveRound(save,game,e.day,now)?.seed===e.seed).slice(0,6)
  let best:Entry|undefined
  for(const e of recent)if(e.score<(best?.score??100))best=e
  if(best)return {game,day:best.day,score:best.score}
}

export type Replay={game:GameId,day:string,score:number,ms:number}
export function replayReview(save:Save,run:Replay,now=Date.now()){
  const ticket=archiveRound(save,run.game,run.day,now)
  if(!ticket||!validScore(run.score)||!Number.isFinite(run.ms)||run.ms<0)return
  const original=save.daily[run.day+'/'+run.game]
  const played=save.history.find(e=>e.game===run.game&&e.mode==='daily'&&e.day===run.day&&
    e.seed===ticket.seed&&e.score===original&&completed(e))
  return {game:run.game,day:run.day,score:run.score,ms:run.ms,
    comparison:validScore(original)?{score:original,difference:run.score-original,ms:played?.ms}:undefined}
}

export type EmblemChoice=NonNullable<Save['emblem']>
export const unlocks={mark:[0,1,3,6,12],ink:[0,1,2,4,8]} as const
export function earnedChoice(save:Save,part:keyof EmblemChoice,index:number){
  return hasPlus(save)&&Number.isInteger(index)&&index>=0&&index<unlocks[part].length&&
    Number.isSafeInteger(save.rounds)&&save.rounds>=unlocks[part][index]
}
export function activeEmblem(save:Save,choice=save.emblem){
  if(choice&&earnedChoice(save,'mark',choice.mark)&&earnedChoice(save,'ink',choice.ink)){
    return {mark:choice.mark,ink:choice.ink}
  }
}
