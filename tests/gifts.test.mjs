import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGifts} from '../server/gifts.ts'
import {createLocal} from '../server/local.ts'
import {giftCode,validCode,inviteLifetime} from '../packages/game-core/gifts.ts'

const a='test-sender-private',b='test-player-private',c='test-stranger-private'
function setup(){
 let ms=Date.UTC(2026,11,31,23,59)
 const now=()=>ms
 const local=createLocal({now}),server=createGifts({local,now})
 const call=(user,op='state',params={})=>server.call(user,{op,...params})
 async function ok(user,op='state',params){
  const r=await call(user,op,params)
  assert.ok(r.ok&&r.test,JSON.stringify(r))
  const text=JSON.stringify(r)
  for(const key of [a,b,c,'"owned"','"product"','"price"','"user"','"realm"'])assert.equal(text.includes(key),false,key)
  return r.state
 }
 async function fail(error,user,op,params){
  assert.deepEqual(await call(user,op,params),{ok:false,error})
 }
 const invite=async(kind='medal',user=a)=>{
  const input={kind,message:'bravo',attempt:(await ok(user)).next}
  const {code}= (await ok(user,'create',input)).active
  assert.ok(validCode(code))
  return {input,ref:{code}}
 }
 const join=async(user,crew=0)=>{
  const {body}=await local.call(user,{op:'war.join',crew})
  assert.equal(body.me.crew,crew)
 }
 return {call,ok,fail,invite,local,join,advance:n=>{ms+=n}}
}

test('no prices, charges, owner overrides, free text, arbitrary badges or anonymous sessions',async()=>{
 const {ok,fail}=setup(),attempt=(await ok(a)).next
 const input={attempt,kind:'medal',message:'together'}
 await fail('login',null,'state')
 for(const extra of [{message:'hi@example.org'},{kind:'starter'},{adult:true},{paid:true},{user:b},{receipt:'x'},{owned:['starter']}]){
  await fail('invalid',a,'create',{...input,...extra})
 }
 for(const op of ['buy','claim','refund','approve','pay'])await fail('invalid',a,op,{code:'ABCDEFGH'})
 assert.equal((await ok(a)).next,attempt)
 assert.equal(giftCode('AbCd-ef2 3'),'ABCDEF23')
 assert.equal(validCode('ABCDEF10'),false)
})

test('one accepted recipient, explicit send, lost replies, reversible award with no purchase',async()=>{
 const {call,ok,invite,fail,advance}=setup(),{input,ref}=await invite()
 assert.equal((await ok(a,'create',input)).active.code,ref.code)
 await fail('stale',a,'create',{...input,message:'thanks'})
 await fail('self',a,'accept',ref)
 await fail('notReady',a,'send',ref)
 const inspected=await call(b,'inspect',ref)
 assert.equal(inspected.preview.message,'bravo')
 assert.equal(inspected.state.active,undefined)
 assert.equal(inspected.state.badges.length,0)
 const replies=await Promise.all([call(b,'accept',ref),call(c,'accept',ref)])
 assert.deepEqual(replies.map(r=>r.ok),[true,false])
 assert.equal(replies[1].error,'closed')
 await ok(b,'accept',ref)
 await fail('forbidden',b,'send',ref)
 await fail('forbidden',c,'withdraw',ref)
 assert.equal((await ok(b)).badges.length,0)
 await Promise.all([ok(a,'send',ref),ok(a,'send',ref)])
 assert.equal((await ok(a)).badges.length,0)
 assert.equal((await ok(b)).reveal.code,ref.code)
 const badges=(await ok(b,'wear',{...ref,enabled:true})).badges
 assert.equal(badges.length,1)
 assert.equal((await ok(b)).reveal,undefined)
 await fail('forbidden',c,'wear',{...ref,enabled:true})
 await fail('forbidden',a,'wear',{...ref,enabled:true})
 await fail('crew',b,'publish',{...ref,enabled:true})
 await fail('forbidden',b,'reverse',ref)
 const other=await invite('medal',c)
 await fail('duplicate',b,'inspect',other.ref)
 await fail('duplicate',b,'accept',other.ref)
 advance(100*inviteLifetime)
 assert.equal((await ok(b)).worn,ref.code)
 await ok(a,'reverse',ref);await ok(a,'reverse',ref)
 assert.equal((await ok(b)).worn,undefined)
 assert.equal((await ok(b)).badges.length,0)
 await fail('closed',a,'send',ref)
 assert.equal((await ok(a,'create',input)).active,undefined)
})

test('eligibility rechecked after consent and at the exact expiry, including UTC midnight',async()=>{
 const {ok,fail,invite,advance}=setup(),{ref}=await invite()
 advance(120000)
 await ok(b,'accept',ref)
 advance(inviteLifetime-120000)
 await fail('expired',a,'send',ref)
 assert.equal((await ok(b)).badges.length,0)
 const second=await invite()
 await ok(b,'accept',second.ref)
 await ok(b,'withdraw',second.ref)
 await fail('closed',a,'send',second.ref)
 const third=await invite()
 await ok(a,'withdraw',third.ref)
 await fail('closed',b,'accept',third.ref)
})

test('crew-only festival, anonymous opt-in counts, leaving, simultaneous reversal and retry',async()=>{
 const {ok,call,fail,local,join,invite}=setup()
 const make={attempt:(await ok(a)).next,message:'thanks',kind:'festival'}
 await fail('crew',a,'create',make)
 await join(a);await join(b);await join(c,1)
 const {ref}=await invite('festival')
 await fail('crew',c,'inspect',ref)
 await ok(b,'accept',ref)
 await local.call(b,{op:'war.leave'})
 await fail('crew',a,'send',ref)
 await join(b)
 await ok(a,'send',ref)
 assert.equal((await ok(b)).badges.length,1)
 assert.equal((await ok(a)).badges.length,1)
 await ok(b,'seen',ref)
 assert.equal((await ok(b)).reveal,undefined)
 const on={...ref,enabled:true}
 await ok(b,'wear',on)
 assert.equal((await ok(a)).board.festival,0)
 await ok(b,'publish',on)
 assert.equal((await ok(a)).board.festival,1)
 assert.equal((await ok(c)).board.festival,0)
 await local.call(b,{op:'war.leave'})
 assert.equal((await ok(a)).board.festival,0)
 await join(b);assert.equal((await ok(b)).published,false)
 await ok(a,'wear',on);await ok(a,'publish',on)
 const result=await Promise.all([call(a,'reverse',ref),call(b,'publish',on),call(a,'send',ref)])
 assert.deepEqual(result.map(r=>r.ok),[true,false,false])
 for(const u of [a,b]){
  const s=await ok(u)
  assert.equal(s.worn,undefined);assert.equal(s.published,false)
  assert.equal(s.board.festival,0);assert.deepEqual(s.badges,[])
 }
})

test('retry limits, second open invitations and double acceptance across two senders',async()=>{
 const {ok,call,invite,fail,advance}=setup()
 for(let i=0;i<12;i++)await fail('missing',c,'inspect',{code:'ABCDE234'})
 await fail('limit',c,'inspect',{code:'ABCDE234'})
 advance(60000)
 const x=await invite(),y=await invite('medal',c)
 await fail('busy',a,'create',{...x.input,attempt:(await ok(a)).next})
 const r=await Promise.all([call(b,'accept',x.ref),call(b,'accept',y.ref)])
 assert.deepEqual(r.map(v=>v.ok),[true,false])
 assert.equal(r[1].error,'busy')
 await ok(a,'withdraw',x.ref)
 for(let i=1;i<10;i++)await ok(a,'withdraw',(await invite()).ref)
 await fail('limit',a,'create',{...x.input,attempt:(await ok(a)).next})
 advance(inviteLifetime);await invite()
})

test('an older outstanding gift stays reversible without touching another badge of the same kind',async()=>{
 const {invite,ok}=setup()
 const first=(await invite()).ref
 await ok(b,'accept',first);await ok(a,'send',first)
 const other=(await invite()).ref
 await ok(c,'accept',other);await ok(a,'send',other)
 for(let i=0;i<8;i++)await ok(a,'withdraw',(await invite()).ref)
 const sent=(await ok(a)).recent.filter(g=>g.stage==='delivered')
 assert.deepEqual(sent.map(g=>g.code),[other.code,first.code])
 await ok(a,'reverse',first)
 assert.equal((await ok(b)).badges.length,0)
 assert.equal((await ok(c)).badges[0].code,other.code)
})

test('cloud handler refuses every method even with a forged receipt, before reading a body',async()=>{
 let handler
 const old=globalThis.Deno
 try{
  globalThis.Deno={serve:f=>{handler=f}}
  await import('../supabase/functions/gifts/index.ts')
  for(const method of ['POST','GET','OPTIONS']){
   const r=await handler({method,json(){throw Error('body should not be read')}})
   assert.equal(r.status,403)
   assert.deepEqual(await r.json(),{ok:false,error:'gifts_unavailable'})
  }
 }finally{globalThis.Deno=old}
})
