import {DAY,type World} from './world.ts'

export const LANTERN_GOLD=50
export const STAGES=[2,20,45,70,100] as const
export type FairView={stage:number,lit:boolean}
export type LightOffer={crew:number,day:number,cost:typeof LANTERN_GOLD}

/** Only roster and map size affect the target. The total number of lanterns
 * stays on the host. Stages already painted never recede as the realm fills. */
export function fairGoal(members:number,seats:number){
 if(!Number.isSafeInteger(members)||!Number.isSafeInteger(seats)||members<1||members>seats)
   throw Error('Invalid realm size')
 return Math.max(STAGES.length,2*members+Math.ceil(11*members*members/seats))
}

export function fairStage(count:number,goal:number,previous=0){
 let stage=previous
 // Leave at least one paid-in lantern for each distinct stage on very small maps.
 while(stage<STAGES.length&&count>=stage+1&&count*100>=goal*STAGES[stage])stage++
 return stage
}

export const fairDay=(w:World)=>Math.floor(w.now/DAY)
export const lightOffer=(w:World,crew:number):LightOffer=>({crew,day:fairDay(w),cost:LANTERN_GOLD})

export function fairView(w:World,user:string):FairView{
 return {stage:w.lanterns?.stage??0,lit:w.players[user]?.litDay===fairDay(w)}
}

/** Call with the current server snapshot. A retry on the same UTC day is
 * a read. On a different day it cannot authorize another debit. */
export function lightLantern(w:World,user:string,offer:LightOffer,mode:'shared'|'personal'):World{
 const seat=w.players[user]
 if(!Object.hasOwn(w.players,user)||!seat||seat.crew!==offer.crew||w.now>=w.end||
    offer.day!==fairDay(w)||offer.cost!==LANTERN_GOLD)throw Error('Offer expired')
 const c=w.crews[seat.crew]
 if(!c.members.includes(user))throw Error('Join a crew first')
 if(seat.litDay===offer.day)return w
 const prior=w.lanterns??{stage:0,count:0}
 if(prior.stage>=STAGES.length)throw Error('Fair complete')
 if(c.buildings.length!==3)throw Error('Build three first')
 if(c.gold<LANTERN_GOLD)throw Error('Insufficient gold')
 // Practice opponents never donate. A personal map needs five voluntary lights.
 const goal=mode==='personal'?STAGES.length:fairGoal(Object.keys(w.players).length,w.crews.length*w.limit)
 const count=prior.count+1,stage=fairStage(count,goal,prior.stage)
 return {...w,lanterns:{count,stage},
   players:{...w.players,[user]:{...seat,litDay:offer.day}},
   crews:w.crews.map(x=>x===c?{...x,gold:x.gold-LANTERN_GOLD}:x)}
}
