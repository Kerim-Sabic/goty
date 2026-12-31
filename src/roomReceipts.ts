// A room result belongs to its seat. These device-only moves are deliberately
// outside the campaign, its safety copy and cloud backup. A fresh room read
// supplies every code, seat and score that can be shown or submitted.
import {ids,seedFor,type GameId} from '../packages/game-core/common.ts'
import type {RoomAsk,RoomView} from '../server/rooms.ts'
import type {Finished} from './Arcade'
import {retryMoves} from './finishQueue.ts'

export type RoomFinish=Extract<RoomAsk,{op:'finish'}>
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
type RecordOfPlay={ref:string,owner:string,seat:number,expires:number,at:number,game:GameId,moves:unknown}
const key='witlands.rooms.waiting.1'
const limit=8,day=86400000,max=131072
// These labels are only for local matching. Authorization remains with the host.
const label=(a:string,b:string)=>seedFor(a,b).toString(36)+'-'+seedFor(b,a,'room').toString(36)
const refOf=(code:string)=>label('code',code)
const belongs=(r:RecordOfPlay,user:string,code?:string)=>r.owner===label(user,r.ref)&&(code===undefined||r.ref===refOf(code))
// Old hosts reject unknown fields. Their room view does not advertise the
// extra seat check, so keep the original wire format for those hosts.
function submission(room:RoomView,moves:unknown):RoomFinish{
 return {op:'finish',code:room.code,...(room.checksSeat?{expectedSeat:room.me}:{}),moves}
}
const usable=(r:RecordOfPlay,now:number)=>r&&typeof r==='object'&&
 typeof r.ref==='string'&&typeof r.owner==='string'&&/^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(r.ref)&&
 /^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(r.owner)&&Number.isInteger(r.seat)&&r.seat>=1&&r.seat<=20&&
 Number.isSafeInteger(r.expires)&&r.expires>now&&Number.isSafeInteger(r.at)&&r.at<=now+60000&&r.at>now-day&&
 ids.includes(r.game)&&r.moves&&typeof r.moves==='object'&&JSON.stringify(r).length<=max

export function roomJournal(storage:()=>Store=()=>localStorage,clock=Date.now){
 function read():RecordOfPlay[]{
   try{
     const raw=storage().getItem(key)
     if(!raw||raw.length>(max+1)*limit+1)return []
     const values=JSON.parse(raw),now=clock()
     if(!Array.isArray(values))return []
     const valid=values.slice(-limit).filter(r=>usable(r,now))
     if(valid.length!==values.length)write(valid)
     return valid
   }catch{return []}
 }
 function write(records:RecordOfPlay[]){
   try{
     if(records.length)storage().setItem(key,JSON.stringify(records.slice(-limit)))
     else storage().removeItem(key)
     return true
   }catch{return false}
 }
 function forget(user:string,code?:string){
   const values=read()
   const rest=values.filter(v=>!belongs(v,user,code))
   if(rest.length!==values.length)write(rest)
 }
 function remember(user:string,room:RoomView,result:Finished){
   const moves=retryMoves(result)
   const ask=submission(room,moves)
   const ref=refOf(room.code),at=clock()
   const record={ref,owner:label(user,ref),seat:room.me,expires:room.expires,at,game:room.game,moves}
   const stored=!!user&&usable(record,at)&&write([...read().filter(r=>!belongs(r,user,room.code)),record])
   return {ask,stored}
 }
 function restore(user:string,room:RoomView):RoomFinish|undefined{
   const r=read().find(v=>belongs(v,user,room.code))
   if(!r)return
   const self=room.standings.find(s=>s.seat===room.me)
   if(room.phase==='playing'&&self?.started&&self.score===null&&r.seat===room.me&&
     r.expires===room.expires&&r.game===room.game){
     return submission(room,r.moves)
   }
   forget(user,room.code)
 }
 function waiting(user:string,recent:string[]){
   const records=read()
   return recent.filter(code=>records.some(v=>belongs(v,user,code)))
 }
 return {remember,restore,forget,waiting}
}
export const roomReceipts=roomJournal()
