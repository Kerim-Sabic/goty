import {ids,type GameId,type Locale} from '../packages/game-core/common.ts'
import type {PublicLook} from '../packages/game-core/publicLook.ts'
import {OFF,clientSupports,parseClientRevs,scaleSchedule,stampScale,type ScaleRev,type ScaleSchedule} from '../packages/game-core/scaleRevision.ts'
import {deal,pluginOf,registry} from './registry.ts'
import type {Rpc} from './supabase.ts'

const DAY=86400000
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function invite(){
 return [...crypto.getRandomValues(new Uint8Array(8))].map(n=>alphabet[n%32]).join('')
}
type Seat={user:string,seat:number,start:number|null,score:number|null,ms:number|null}
// scaleRev: To Scale rules stamped when the room was created. Absent: legacy, forever.
type Document={code:string,game:GameId,locale:Locale,capacity:5|20,expires:number,seed:number,running:boolean,version:number,seats:Seat[],attempt?:string,scaleRev?:string}
type Commit='ok'|'plus'|'conflict'|{existing:Document}
interface Store {
 read(code:string):Promise<Document|null>
 recent(user:string,now:number):Promise<string[]>
 commit(doc:Document,actor:Seat):Promise<Commit>
}
// look: the hero and outfit this player lets others see, already checked against the shop's record.
// Missing when the player never chose one: draw fallbackLook(seat-1). A room never keeps looks itself.
export type RoomView={
 checksSeat?:true,code:string,game:GameId,locale:Locale,capacity:5|20,expires:number,me:number,phase:'invite'|'playing'|'done',
 standings:{seat:number,started:boolean,score:number|null,ms:number|null,look?:PublicLook}[]
}
/** Checked looks by player, from server/looks.ts (local.looks, or lookResolver over play_looks). */
export type RoomLooks=(users:string[])=>Promise<ReadonlyMap<string,PublicLook>>
export type RoomTicket={id:GameId,seed:number,locale:Locale,difficulty:'medium',mode:'duel',scaleRev?:ScaleRev}
export type RoomError='auth'|'invalid'|'expired'|'full'|'closed'|'host'|'invite'|'wait'|'moves'|'early'|'plus'|'busy'|'network'|'upgrade'
export type RoomReply={ok:false,error:RoomError}|{ok:true,room:RoomView,ticket?:RoomTicket}|{ok:true,recent:string[]}
// supports: what this build can play, on any ask (see Supports in contract.ts). Capabilities, never a choice of rules.
export type RoomAsk=({op:'recent'}|{op:'create',game:GameId,locale:Locale,capacity:5|20,attempt?:string}|
 {op:'join'|'state'|'start'|'play',code:string}|{op:'finish',code:string,moves:unknown,expectedSeat?:number})&{supports?:{scale?:string[]}}

export function roomStore(rpc:Rpc):Store{
 return {
  read:code=>rpc('room_read',{p_code:code}) as Promise<Document|null>,
  recent:user=>rpc('room_recent',{p_user:user}) as Promise<string[]>,
  commit:({version,seats:_,...room},{user,...seat})=>rpc(!version&&room.attempt?'room_create_once':'room_commit',{
    p_user:user,p_version:version,p_room:room,p_seat:seat
  }) as Promise<Commit>
 }
}

// Development only. The local HTTP host never passes a fixture.
function memory(plusFixture?:ReadonlySet<string>):Store{
 const docs=new Map<string,Document>()
 return {
  async read(code){return structuredClone(docs.get(code)??null)},
  async recent(user,now){
   const found:string[]=[]
   for(const [code,d] of docs){
    if(d.expires<=now)docs.delete(code)
    else if(d.seats.some(s=>s.user===user))found.push(code)
   }
   return found.slice(-8).reverse()
  },
  async commit(doc,actor){
   if(!doc.version&&doc.attempt){
    for(const old of docs.values())if(old.attempt===doc.attempt&&old.seats[0]?.user===actor.user){
     return {existing:structuredClone(old)}
    }
   }
   if(!doc.version&&doc.capacity===20&&!plusFixture?.has(actor.user))return 'plus'
   if((docs.get(doc.code)?.version??0)!==doc.version)return 'conflict'
   docs.set(doc.code,structuredClone({...doc,version:doc.version+1}))
   return 'ok'
  }
 }
}
function view(doc:Document,me:Seat,looks?:ReadonlyMap<string,PublicLook>):RoomView{
 const {code,game,locale,capacity,expires}=doc
 const standings=doc.seats.map(({seat,score,ms,start,user})=>{
  const look=looks?.get(user)
  return {seat,started:start!==null,score,ms,...(look?{look:{role:look.role,skin:look.skin}}:{})}
 })
 standings.sort((a,b)=>(b.score??-1)-(a.score??-1)||(a.ms??0)-(b.ms??0)||a.seat-b.seat)
 return {checksSeat:true,code,game,locale,capacity,expires,me:me.seat,standings,
   phase:!doc.running?'invite':standings.every(s=>s.score!==null)?'done':'playing'}
}
const fail=(error:RoomError)=>({ok:false as const,error})
function replay(doc:Document,moves:unknown,elapsedMs:number){
 const entry=registry[doc.game]
 if(!entry||moves===undefined)return 'moves'
 try{
   // The room's own stamped rules. A stamp this build does not know throws here and is never scored.
   const d={game:doc.game,locale:doc.locale,seed:doc.seed,mode:'duel' as const,difficulty:'medium' as const,variant:null,
    ...(doc.scaleRev!==undefined?{scaleRev:doc.scaleRev}:{})}
   const plugin=pluginOf(entry,d),round=deal(entry,d)
   const input={moves,round,elapsedMs}
   if(!plugin.validate(input))return 'moves'
   if(elapsedMs<Math.max(250,entry.floor?.(moves)??0))return 'early'
   const score=plugin.score(input)
   return Number.isInteger(score)&&score>=0&&score<=100?score:'moves'
 }catch{return 'moves'}
}

/** scaleSchedule: when To Scale revisions apply (scaleRevision.ts), the same schedule as the engine's. Default: off. */
export function createRooms(options:{store?:Store,now?:()=>number,plusFixture?:ReadonlySet<string>,looks?:RoomLooks,scaleSchedule?:ScaleSchedule}={}){
 const store=options.store??memory(options.plusFixture)
 const clock=options.now??Date.now
 const schedule=options.scaleSchedule?scaleSchedule(options.scaleSchedule):OFF
 // A look is decoration. A room is never refused or delayed because one could not be read.
 const show=async(doc:Document,me:Seat)=>{
  let looks:ReadonlyMap<string,PublicLook>|undefined
  try{looks=await options.looks?.(doc.seats.map(s=>s.user))}catch{/* default looks */}
  return view(doc,me,looks)
 }
 async function call(user:string,ask:unknown):Promise<RoomReply>{
  if(typeof user!=='string'||!user.trim())return fail('auth')
  if(!ask||typeof ask!=='object'||Array.isArray(ask))return fail('invalid')
  const a=ask as RoomAsk
  const fields=a.op==='create'?['op','game','locale','capacity','attempt']:a.op==='recent'?['op']:
   a.op==='finish'?['op','code','moves','expectedSeat']:['op','code']
  if(Object.keys(a).some(k=>!fields.includes(k)&&k!=='supports'))return fail('invalid')
  if(a.supports!==undefined&&(!a.supports||typeof a.supports!=='object'||Array.isArray(a.supports)))return fail('invalid')
  const client=parseClientRevs(a.supports?.scale)
  if(!['recent','create','join','state','start','play','finish'].includes(a.op))return fail('invalid')
  const now=clock()
  // Stamped once, when the room is created. Seats that join or play later keep it whatever the schedule says by then.
  let stamp:{scaleRev?:string}={}
  if(a.op==='create'&&ids.includes(a.game)){
   const s=stampScale({game:a.game,kind:'duel',issuedAt:now,createdAt:now,client},schedule)
   if(!s.ok)return fail('upgrade')
   if(s.scaleRev)stamp={scaleRev:s.scaleRev}
  }
  if(a.op==='recent')return {ok:true,recent:await store.recent(user,now)}
  if(a.op==='create'){
   if(a.attempt!==undefined&&(typeof a.attempt!=='string'||!/^[a-zA-Z0-9_-]{12,64}$/.test(a.attempt)))return fail('invalid')
   if(!ids.includes(a.game)||!registry[a.game]||!['en','bs','hr','sr'].includes(a.locale)||
      (a.capacity!==5&&a.capacity!==20))return fail('invalid')
  }else if(typeof a.code!=='string'||!/^[A-Z2-9]{8}$/.test(a.code))return fail('invalid')
  // Each retry reads a fresh snapshot. Keep the original receipt time for fair ties.
  for(let i=0;i<32;i++){
   const doc:Document|null=a.op==='create'?{
    code:invite(),game:a.game,locale:a.locale,capacity:a.capacity,expires:now+DAY,
    ...(a.attempt?{attempt:a.attempt}:{}),
    seed:crypto.getRandomValues(new Uint32Array(1))[0],version:0,running:false,seats:[],...stamp
   }:await store.read(a.code)
   if(!doc||now>=doc.expires)return fail('expired')
   // A stamped room is joined, started and played only by a build that can play its rules. Standings stay visible.
   if(a.op!=='state'&&!clientSupports(client,doc.scaleRev))return fail('upgrade')
   let me=doc.seats.find(s=>s.user===user)
   let ticket:RoomTicket|undefined
   let dirty=false
   if(!me){
    if(a.op!=='create'&&a.op!=='join')return fail('expired')
    if(doc.running)return fail('closed')
    if(doc.seats.length>=doc.capacity)return fail('full')
    let seat=1
    while(doc.seats.some(s=>s.seat===seat))seat++
    me={user,seat,start:null,score:null,ms:null}
    doc.seats.push(me)
    dirty=true
   }
   if(a.op==='start'){
    if(me.seat!==1)return fail('host')
    if(doc.seats.length<2&&!doc.running)return fail('invite')
    if(!doc.running){doc.running=true;dirty=true}
   }
   if(a.op==='play'&&me.score===null){
    if(!doc.running)return fail('wait')
    if(me.start===null){me.start=now;dirty=true}
    ticket={id:doc.game,seed:doc.seed,locale:doc.locale,difficulty:'medium',mode:'duel',...(doc.scaleRev?{scaleRev:doc.scaleRev as ScaleRev}:{})}
   }
   // A cookie or account can change between reading the board and sending a
   // saved answer. A seat is a precondition only, never a way to select a user.
   if(a.op==='finish'&&a.expectedSeat!==undefined&&a.expectedSeat!==me.seat)return fail('auth')
   if(a.op==='finish'&&me.score===null){
    if(!doc.running||me.start===null)return fail('wait')
    const ms=now-me.start
    const score=replay(doc,a.moves,ms)
    if(typeof score!=='number')return fail(score)
    me.score=score;me.ms=ms;dirty=true
   }
   if(dirty){
    const result=await store.commit(doc,me)
    if(result&&typeof result==='object'&&'existing' in result){
     const old=result.existing,host=old.seats.find(s=>s.seat===1&&s.user===user)
     if(!host||old.game!==doc.game||old.locale!==doc.locale||old.capacity!==doc.capacity)return fail('invalid')
     if(now>=old.expires)return fail('expired')
     if(!clientSupports(client,old.scaleRev))return fail('upgrade')
     return {ok:true,room:await show(old,host)}
    }
    if(result==='plus')return fail('plus')
    if(result==='conflict')continue
    if(result!=='ok')return fail('network')
   }
   return {ok:true,room:await show(doc,me),...(ticket?{ticket}:{})}
  }
  return fail('busy')
 }
 return {call}
}
