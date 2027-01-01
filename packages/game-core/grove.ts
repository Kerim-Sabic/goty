import {ids,type GameId} from './common.ts'
import type {Save} from './progress.ts'

export const PETAL_TARGETS=[12,24,48] as const
export const PETALS=5
export type GrovePath={game:GameId,rounds:number,target:number,left:number}
export type Grove={petals:number,paths:GrovePath[]}

// An ornament is a view of permanent round totals. There is no second reward
// journal, entitlement, new currency or time limit. A replayed receipt that
// cannot advance those totals cannot change the flower.
type Progress=Pick<Save,'rounds'|'stats'|'opened'|'started'>
export function grove(s:Progress):Grove|undefined{
 if(!s.started||s.opened!==12||!(s.rounds>=36))return
 let petals=0
 const paths:GrovePath[]=[]
 for(const game of ids){
   const n=s.stats[game]?.count
   const rounds=typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:0
   for(const target of PETAL_TARGETS){
     if(rounds<target){
       paths.push({game,rounds,target,left:target-rounds})
       break
     }
     if(++petals===PETALS)return {petals,paths:[]}
   }
 }
 paths.sort((a,b)=>a.left-b.left||a.target-b.target)
 return {petals,paths}
}

// Only a newly recorded round can announce a petal. Existing progress revealed
// by opening a chest or restoring a save belongs in the Grove itself.
export function earnedPetal(before:Progress,after:Progress):number|undefined{
 if(before.opened!==12||after.rounds!==before.rounds+1)return
 const old=grove(before)?.petals
 if(old===undefined||old===PETALS)return
 const total=grove(after)?.petals
 return total===old+1?total:undefined
}
