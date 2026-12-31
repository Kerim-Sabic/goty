// A short device-only journal of unconfirmed solo submissions. Never store
// auth tokens, player IDs, scores, purchases, generated boards or raw free text.
import {ids,seedFor} from '../packages/game-core/common.ts'
import {nobodyResult,type NobodyMoves} from '../packages/game-core/nobody.ts'
import type {Finished,Ticket} from './Arcade'

type SoloTicket=Ticket&{key:string,kind:'daily'|'endless'}
export type Unconfirmed={ticket:SoloTicket,moves:unknown,elapsedMs:number,owner:string,at:number}
const limit=8, lifetime=48*3600000
// This tag only selects whose prompt to show. The host checks ownership of the
// original ticket again and supplies the score and elapsed time on every retry.
const tag=(account:string,key:string)=>seedFor(key,account).toString(36)+'-'+seedFor(account,key,'finish').toString(36)
const validTicket=(t:Ticket):t is SoloTicket=>!!t&&typeof t.key==='string'&&/^[a-z0-9]{26}$/.test(t.key)&&
 (t.kind==='daily'||t.kind==='endless')&&t.mode===t.kind&&ids.includes(t.id)&&
 ['en','bs','hr','sr'].includes(t.locale)&&['easy','medium','hard'].includes(t.difficulty)&&
 Number.isSafeInteger(t.seed)&&!t.challenge&&!t.archive&&!t.visit&&!t.incompatible&&
 t.target===undefined&&t.duel===undefined&&t.hex===undefined&&
 (t.scaleRev===undefined||t.id==='scale'&&t.scaleRev==='sight-1')&&
 (t.kind!=='daily'||typeof t.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(t.day))
function valid(r:Unconfirmed,now:number){
 return !!r&&validTicket(r.ticket)&&typeof r.owner==='string'&&r.owner.length<=16&&
   Number.isSafeInteger(r.at)&&r.at<=now+60000&&r.at>now-lifetime&&
   Number.isFinite(r.elapsedMs)&&r.elapsedMs>=0&&!!r.moves&&typeof r.moves==='object'&&
   JSON.stringify(r).length<=131072
}
export function readQueue(items:unknown,last?:string,now=Date.now()):Unconfirmed[]|undefined{
 if(!Array.isArray(items))return
 const seen=new Set<string>()
 const queue=items.slice(-limit).filter(r=>{
   if(!valid(r,now)||r.ticket.key===last||seen.has(r.ticket.key))return false
   seen.add(r.ticket.key)
   return true
 })
 return queue.length?queue:undefined
}
// Keep the scored, reviewed answer only, even if a player typed extra text.
export function retryMoves(r:Finished):unknown{
 if(r.ticket.id!=='nobody')return r.moves
 const answers=(r.moves as NobodyMoves).answers.map(({id,text,ms},i)=>({
   id,ms,text:nobodyResult(r.round,i,text)?.pick?.name??null,
 }))
 return {answers}
}
export function rememberFinish(r:Finished,user:string|undefined,at=Date.now()):Unconfirmed|undefined{
 const {ticket,elapsedMs}=r
 if(!user||!validTicket(ticket))return
 const receipt={ticket,moves:retryMoves(r),elapsedMs,at,owner:tag(user,ticket.key)}
 return valid(receipt,at)?receipt:undefined
}
export function addFinish(queue:Unconfirmed[]|undefined,entry:Unconfirmed){
 if(queue?.some(r=>r.ticket.key===entry.ticket.key))return queue
 return [...(queue??[]),entry].slice(-limit)
}
export function removeFinish(queue:Unconfirmed[]|undefined,key:string){
 const left=queue?.filter(r=>r.ticket.key!==key)
 return left?.length?left:undefined
}
export function ownsFinish(r:Unconfirmed,user?:string){
 return !!user&&r.owner===tag(user,r.ticket.key)
}
export function forgetFinishes(queue:Unconfirmed[]|undefined,user:string){
 const left=queue?.filter(r=>!ownsFinish(r,user))
 return left?.length?left:undefined
}
export function nextFinish(queue:Unconfirmed[]|undefined,user?:string,now=Date.now()){
 return queue?.find(r=>r.at>now-lifetime&&ownsFinish(r,user))
}
