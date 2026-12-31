import {dailySeed,ids,utcDate,type GameId} from './common.ts'
import type {Save} from './progress.ts'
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
export function archiveRound(save:Save,game:GameId,day:string,now=Date.now()){
  if(!hasPlus(save)||!ids.includes(game)||typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))return
  const stamp=Date.parse(day+'T00:00:00Z')
  if(!Number.isFinite(stamp)||utcDate(stamp)!==day||stamp<launch||!(stamp+dayMs<=now&&Number.isFinite(now)))return
  return {id:game,day,mode:'daily',difficulty:'medium',seed:dailySeed(game,day),locale:save.locale,archive:true,unranked:true} as const
}

// History is capped across all games and stored newest first. Never infer missing rounds.
export function historyStats(save:Save,game:GameId){
  if(!hasPlus(save)||!ids.includes(game))return
  const entries=save.history.filter(e=>e.game===game)
  const scores=entries.map(e=>e.score)
  const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
  const count=scores.length
  return {
    count,
    best:count?Math.max(...scores):undefined,
    mean:count?Math.round(sum(scores)/count):undefined,
    perfect:scores.filter(score=>score===100).length,
    recent:entries.slice(0,6).reverse(),
    delta:count>=6?Math.round((sum(scores.slice(0,3))-sum(scores.slice(3,6)))/3):undefined,
  }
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
