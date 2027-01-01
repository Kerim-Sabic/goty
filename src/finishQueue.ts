import {resolveScale} from '../packages/game-core/scaleRevision.ts'
import {playableEdition} from '../packages/game-core/currentPlay.ts'
// A short device-only journal of unconfirmed server tickets. Never store
// auth tokens, player IDs, scores, purchases, generated boards or raw free text.
import {ids,seedFor} from '../packages/game-core/common.ts'
import {isLassoBoard,lassoBoard} from '../packages/game-core/lassoReceipt.ts'
import {playableDaily} from '../packages/game-core/dailyRevision.ts'
import {sessionResult as nobodyResult} from '../packages/game-core/answerSession.ts'
import {type NobodyMoves} from '../packages/game-core/nobody.ts'
import type {Finished,Ticket} from './Arcade'

type IssuedTicket=Ticket&{key:string,kind:NonNullable<Ticket['kind']>}
export type Unconfirmed={ticket:IssuedTicket,moves:unknown,elapsedMs:number,owner:string,at:number}
const limit=8, lifetime=48*3600000
// This tag only selects whose prompt to show. The host checks ownership of the
// original ticket again and supplies the score and elapsed time on every retry.
const tag=(account:string,key:string)=>seedFor(key,account).toString(36)+'-'+seedFor(account,key,'finish').toString(36)
function validTicket(t:Ticket):t is IssuedTicket{
 if(!t||typeof t.key!=='string'||!/^[a-z0-9]{26}$/.test(t.key)||!ids.includes(t.id)||
   !['en','bs','hr','sr'].includes(t.locale)||!['easy','medium','hard'].includes(t.difficulty)||
   !Number.isSafeInteger(t.seed)||t.challenge||t.archive||t.visit||t.incompatible||
   t.lassoBoard!==undefined&&(t.id!=='lasso'||!isLassoBoard(t.lassoBoard))||
   t.scaleRev!==undefined&&(t.scaleRev==null||!resolveScale(t).ok)||!playableDaily(t)||!playableEdition(t))return false
 if(t.kind==='daily'||t.kind==='endless')return t.mode===t.kind&&t.target===undefined&&
   t.duel===undefined&&t.hex===undefined&&(t.kind==='daily'?typeof t.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(t.day):t.day===undefined)
 // A late retry may recover a verdict the host already recorded. Do not
 // discard it on the device just because the play clock has run out.
 if(t.day!==undefined||typeof t.issuedAt!=='number'||typeof t.expiresAt!=='number'||
   !Number.isSafeInteger(t.issuedAt)||!Number.isSafeInteger(t.expiresAt)||t.expiresAt<=t.issuedAt||
   t.target!==undefined&&(!Number.isInteger(t.target)||t.target<0||t.target>100))return false
 if(t.kind==='duel')return t.mode==='duel'&&typeof t.duel==='string'&&/^[a-z2-9]{12}$/.test(t.duel)&&t.hex===undefined
 return (t.kind==='war'||t.kind==='raid')&&t.mode==='war'&&t.duel===undefined&&t.target!==undefined&&
   typeof t.hex==='number'&&Number.isInteger(t.hex)&&t.hex>=0&&t.hex<169
}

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
 // Preserve which board these positions refer to, including on an old ticket.
 // No generated word, label or solution is written to the journal.
 if(r.ticket.id==='lasso')return {pulls:r.moves.pulls,board:lassoBoard(r.round)}
 if(r.ticket.id!=='nobody')return r.moves
 const answers=(r.moves as NobodyMoves).answers.map(({id,text,ms,tries},i)=>({
   ...(tries?{tries:tries.map(a=>({text:nobodyResult(r.round,i,a.text)?.pick?.name??null,ms:a.ms}))}:{}),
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
export function nextFinish(queue:Unconfirmed[]|undefined,user?:string,now=Date.now(),match?:(t:IssuedTicket)=>boolean){
 return queue?.find(r=>r.at>now-lifetime&&ownsFinish(r,user)&&(!match||match(r.ticket)))
}
