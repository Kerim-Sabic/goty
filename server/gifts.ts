// Loopback-only counterpart to tools/host.mjs. There is no provider, product,
// or payment operation here. The cloud function must never instantiate this.
import {codeAlphabet,inviteLifetime,parseGift,type GiftAsk,type GiftCard,type GiftFault,type GiftReply,type GiftState} from '../packages/game-core/gifts.ts'

type Group={realm:string,crew:number}
type Options={
 now?:()=>number
 local?:{crew:(user:string)=>Promise<Group|null>}
}
type Ticket=Omit<GiftCard,'sender'>&{
 host:string,guest?:string,group?:Group,attempt:string,seen:boolean
}
type Profile={next:string,worn?:string,published?:Group,tries:number,minute:number}
const fail=(error:GiftFault):GiftReply=>({ok:false,error})
const open=(t:Ticket)=>t.stage==='invite'||t.stage==='accepted'
const owns=(t:Ticket,u:string)=>t.stage==='delivered'&&(u===t.guest||t.kind==='festival'&&t.host===u)
const same=(a?:Group|null,b?:Group|null)=>!!a&&!!b&&a.realm===b.realm&&a.crew===b.crew
const card=(t:Ticket,u:string):GiftCard=>({
 code:t.code,stage:t.stage,kind:t.kind,message:t.message,expires:t.expires,sender:t.host===u
})

export function createGifts({local,now=Date.now}:Options={}){
 const players=new Map<string,Profile>(),tickets=new Map<string,Ticket>()
 const all=()=>Array.from(tickets.values())
 function profile(user:string){
  let p=players.get(user)
  if(!p){p={next:crypto.randomUUID(),tries:0,minute:-1};players.set(user,p)}
  return p
 }
 function issueCode(){
  let value:string
  do {value=Array.from(crypto.getRandomValues(new Uint8Array(8)),byte=>codeAlphabet[byte%32]).join('')}
  while(tickets.has(value))
  return value
 }
 const involved=(t:Ticket,user:string)=>t.host===user||t.guest===user
 function snapshot(user:string,crew:Group|undefined,groups:Map<string,Group|undefined>):GiftState{
  const me=profile(user),mine=all().filter(t=>involved(t,user)).reverse()
  const current=mine.find(open)
  const unseen=mine.find(t=>t.stage==='delivered'&&t.guest===user&&!t.seen)
  const board={medal:0,festival:0}
  // A published badge is just an anonymous contribution to the count.
  // Recheck membership and ownership, never send crew, user or invite IDs.
  for(const [id,p] of players){
   if(!p.published)continue
   const badge=p.worn&&tickets.get(p.worn)
   if(!badge||!owns(badge,id)||!same(p.published,groups.get(id))){p.published=undefined;continue}
   if(same(p.published,crew))board[badge.kind]++
  }
  return {next:me.next,crew:!!crew,board,worn:me.worn,published:!!me.published,
   active:current&&card(current,user),reveal:unseen&&card(unseen,user),
   badges:mine.filter(t=>owns(t,user)).map(t=>card(t,user)),
   // Keep every outstanding sender receipt reachable even after later cancellations.
   recent:mine.filter(t=>!open(t)).filter((t,i)=>i<8||t.stage==='delivered'&&t.host===user).map(t=>card(t,user))}
 }
 function change(user:string,a:GiftAsk,at:number,groups:Map<string,Group|undefined>):GiftReply{
  const me=profile(user),crew=groups.get(user)
  const reply=(preview?:Ticket):GiftReply=>({ok:true,test:true,state:snapshot(user,crew,groups),preview:preview&&card(preview,user)})
  for(const t of tickets.values())if(open(t)&&t.expires<=at)t.stage='expired'
  if(a.op==='state')return reply()
  const active=(id:string)=>all().some(t=>open(t)&&involved(t,id))
  const duplicate=(id:string,kind:Ticket['kind'])=>all().some(t=>t.kind===kind&&owns(t,id))
  if(a.op==='create'){
   const replay=all().find(t=>t.host===user&&t.attempt===a.attempt)
   if(replay)return replay.kind===a.kind&&replay.message===a.message?reply():fail('stale')
   if(me.next!==a.attempt)return fail('stale')
   if(active(user))return fail('busy')
   if(a.kind==='festival'&&!crew)return fail('crew')
   if(a.kind==='festival'&&duplicate(user,a.kind))return fail('duplicate')
   if(all().filter(t=>t.host===user&&t.expires>at).length>=10)return fail('limit')
   const code=issueCode()
   tickets.set(code,{code,kind:a.kind,attempt:a.attempt,host:user,stage:'invite',seen:false,
    message:a.message,group:a.kind==='festival'?crew:undefined,expires:at+inviteLifetime})
   me.next=crypto.randomUUID()
   return reply()
  }
  const t=tickets.get(a.code)
  if(!t||!involved(t,user)){
   const minute=Math.floor(at/60000)
   if(me.minute!==minute){me.minute=minute;me.tries=0}
   if(++me.tries>12)return fail('limit')
  }
  if(!t)return fail('missing')
  const host=t.host===user,guest=t.guest===user
  if(!host&&!guest&&a.op!=='inspect'&&a.op!=='accept')return fail('forbidden')
  if(t.stage==='expired')return fail('expired')
  if(a.op==='inspect'||a.op==='accept'){
   if(host)return fail('self')
   if(guest&&(t.stage==='accepted'||t.stage==='delivered'))return reply()
   if(t.stage!=='invite')return fail('closed')
   if(active(user))return fail('busy')
   if(t.group&&(!same(t.group,crew)||!same(t.group,groups.get(t.host))))return fail('crew')
   if(duplicate(user,t.kind))return fail('duplicate')
   if(a.op==='inspect')return reply(t)
   t.stage='accepted';t.guest=user
   return reply()
  }
  if(a.op==='withdraw'){
   if(t.stage==='withdrawn')return reply()
   if(!open(t))return fail('closed')
   t.stage='withdrawn'
  }else if(a.op==='send'){
   if(!host)return fail('forbidden')
   if(t.stage==='delivered')return reply()
   if(!open(t))return fail('closed')
   if(t.stage!=='accepted'||!t.guest)return fail('notReady')
   if(t.group&&(!same(t.group,crew)||!same(t.group,groups.get(t.guest))))return fail('crew')
   if(duplicate(t.guest,t.kind)||t.kind==='festival'&&duplicate(user,t.kind))return fail('duplicate')
   // This commit grants only test badges. Invites expire, delivered badges do not.
   t.stage='delivered'
  }else if(a.op==='reverse'){
   if(!host)return fail('forbidden')
   if(t.stage==='reversed')return reply()
   if(t.stage!=='delivered')return fail('closed')
   t.stage='reversed'
   for(const p of players.values())if(p.worn===t.code){p.worn=undefined;p.published=undefined}
  }else if(a.op==='seen'){
   if(!guest||!owns(t,user))return fail('forbidden')
   t.seen=true
  }else if(a.op==='wear'){
   if(!owns(t,user))return fail('forbidden')
   if(guest&&a.enabled)t.seen=true
   if(a.enabled&&me.worn!==t.code){me.worn=t.code;me.published=undefined}
   if(!a.enabled&&me.worn===t.code){me.worn=undefined;me.published=undefined}
  }else if(a.op==='publish'){
   if(!owns(t,user)||me.worn!==t.code)return fail('forbidden')
   if(a.enabled&&!crew)return fail('crew')
   me.published=a.enabled?crew:undefined
  }
  return reply()
 }

 // Serialize eligibility reads and all transitions across both participants.
 // No await separates the final checks from the two-party change.
 let queue=Promise.resolve()
 function call(user:string|null,ask:unknown):Promise<GiftReply>{
  if(!user||typeof user!=='string')return Promise.resolve(fail('login'))
  const a=parseGift(ask)
  if(!a)return Promise.resolve(fail('invalid'))
  const run=queue.then(async()=>{
   const ids=new Set([user])
   if('code' in a){
    const item=tickets.get(a.code)
    if(item?.group){ids.add(item.host);if(item.guest)ids.add(item.guest)}
   }
   for(const [id,p] of players)if(p.published)ids.add(id)
   const groups=new Map(await Promise.all([...ids].map(async id=>[id,await local?.crew(id)??undefined] as const)))
   return change(user,a,now(),groups)
  }).catch(()=>fail('offline'))
  queue=run.then(()=>{})
  return run
 }
 return {call}
}
