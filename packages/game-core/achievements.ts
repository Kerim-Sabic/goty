import {tiers} from './catalog.ts'
import type {Save} from './progress.ts'
import type {World} from './world.ts'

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
export type Keepsakes={start:number,xp:number,earned:number[],goldDays:number[],pin?:number}
export const hasPlus=(s:Save)=>s.owned.some(id=>id==='plus-year'||id==='plus-month')
export function hasPass(s:Save){return s.owned.includes('season')||s.owned.includes('deluxe')}
export function calendarXP(s:Save,start:number) {
 return s.history.reduce((total,e)=>Date.parse(e.day)>=start?total+10+Math.ceil(.6*e.score):total,0)
}
export function settleSeason(s:Save,w:Pick<World,'awards'|'start'>,player:string):Keepsakes{
 const last=s.keepsakes
 const xp=last?.start===w.start?last.xp:calendarXP(s,w.start)
 const earned=new Set(last?.earned)
 const goldDays=new Set(last?.goldDays)
 for(const t of tiers)if(t.free&&xp>=t.xp)earned.add(t.id)
 for(const award of w.awards)if(award.members.includes(player))goldDays.add(award.day)
 return {start:w.start,xp,earned:[...earned],goldDays:[...goldDays],pin:last?.pin}
}
export function mayWear(s:Save,id:number){
 const stash=s.keepsakes
 if(!stash||!Number.isInteger(id))return false
 if(id<0)return stash.goldDays.includes(-id)
 const t=tiers.find(v=>v.id===id)
 return !!t&&(t.free?stash.earned.includes(id):hasPass(s)&&stash.xp>=t.xp)
}
export function worn(s:Save){
 const id=s.keepsakes?.pin
 if(!id||!mayWear(s,id))return
 return id<0?{id,title:'Golden hex · '+new Date(-id*86400000).toISOString().slice(0,10),art:'icons/crown'}:tiers[id-1]
}
