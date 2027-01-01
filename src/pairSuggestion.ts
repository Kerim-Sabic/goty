import {goals} from '../packages/game-core/achievements.ts'
import {ids,type GameId,type Locale} from '../packages/game-core/common.ts'
import {ridgeEarned,surveyGoal,surveyProgress} from '../packages/game-core/expedition.ts'
import {LOCKPICK_LADDER} from '../packages/game-core/lockpick.ts'
import {EARTH_KM,touchdownPoints} from '../packages/game-core/touchdown.ts'
import type {plotSuggestion} from './plotSuggestion.ts'
import {translate} from './words.ts'

type Inputs=Parameters<typeof plotSuggestion>
export type PairSuggestion=Readonly<{id:number,game:GameId,kind:'pair',details:string,hint:string}>

const copy={
 en:['Plot','Pair','right','correct in a row','tries','Solve in at most','Aim for less than','One of two plots won'],
 bs:['Polje','Par','tačnih','tačnih zaredom','pokušaja','Riješi u najviše','Ciljaj na manje od','Osvojeno jedno od dva polja'],
 hr:['Polje','Par','točnih','točnih zaredom','pokušaja','Riješi u najviše','Ciljaj na manje od','Osvojeno jedno od dva polja'],
 sr:['Поље','Пар','тачних','тачних заредом','покушаја','Реши у највише','Циљај на мање од','Освојено једно од два поља'],
} as const

function cue(game:GameId,score:number,locale:Locale){
 const [,pair,right,streak,tries,solve,aim,progress]=copy[locale]
 if(game==='top'){
   const n=Math.floor(score/10)+1
   return [n+' '+right,n+' '+streak]
 }
 if(game==='lockpick'){
   // Personal plots always open a single lock.
   const n=LOCKPICK_LADDER.filter(points=>points>score).length
   return ['≤'+n+' '+tries,solve+' '+n+' '+tries]
 }
 if(game==='touchdown'){
   // Last whole kilometre that still wins. Leave a margin for display rounding.
   let lo=0,hi=Math.ceil(Math.PI*EARTH_KM)
   while(hi-lo>1){
     const mid=Math.floor((lo+hi)/2)
     if(touchdownPoints(mid)>score)lo=mid
     else hi=mid
   }
   const limit=lo+(locale==='sr'?' км':' km')
   return ['<'+limit,aim+' '+limit]
 }
 return [pair+' 1/2',progress]
}

/** FirstMap only. A pair is a way to choose land, never an award. */
export function pairSuggestion({started,stats,locale}:Inputs[0],tiles:Inputs[1]):PairSuggestion|undefined{
 if(!started||!ridgeEarned(stats)||surveyProgress(stats)<surveyGoal||tiles.length!==goals.length)return
 if(new Set(tiles.map(t=>t.id)).size!==tiles.length)return
 const regular=tiles.filter(t=>Number.isInteger(t.id)&&goals[t.id]!=null&&t.id!==7&&t.id!==8&&
   !t.capital&&!t.cloud&&Number.isInteger(t.land)&&ids[t.land])
 const options=regular.flatMap(({id,land,owner,score})=>{
   if(owner!=null||score!==goals[id])return []
   const other=regular.find(t=>t.land===land&&t.id!==id)
   if(!other||other.owner==null||!Number.isInteger(other.owner)||other.owner<0)return []
   const best=other.score
   if(best==null||!Number.isInteger(best)||best<=goals[other.id]||best>100)return []
   const game=ids[land]
   // A tie still requires improvement. Prefer a concrete move goal within each tier.
   const rank=(score>=best?0:2)+(game==='top'||game==='lockpick'||game==='touchdown'?0:1)
   return [{id,game,score,other:other.id,best,rank,gap:Math.abs(score-best)}]
 })
 const first=options.sort((a,b)=>a.rank-b.rank||a.gap-b.gap||a.id-b.id)[0]
 if(!first)return
 const {id,game,score,other,best}=first
 const [short,long]=cue(game,score,locale)
 const previous=copy[locale][0]+' '+(other+1)+' · '+translate(locale,'Best '+best)
 return {id,game,kind:'pair',details:'>'+score+' · '+short,
   hint:previous+'. '+translate(locale,'Beat '+score)+'. '+long+'.'}
}
