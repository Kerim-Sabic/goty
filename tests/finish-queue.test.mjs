import test from 'node:test'
import assert from 'node:assert/strict'
import {readQueue,addFinish,removeFinish,nextFinish,rememberFinish,forgetFinishes} from '../src/finishQueue.ts'
import {rng} from '../packages/game-core/common.ts'
import {scaleSchedule,dealScale} from '../packages/game-core/scaleRevision.ts'
import {nobody,nobodyPanel} from '../packages/game-core/nobody.ts'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const day='2027-03-01',now=Date.parse(day+'T23:59:54Z')
const ticket={id:'scale',kind:'daily',mode:'daily',difficulty:'medium',day,locale:'sr',seed:0,key:'a'.repeat(26)}
const raw=(t=ticket)=>({ticket:t,moves:{guess:3},score:99,round:{},elapsedMs:1800})
const copy=o=>JSON.parse(JSON.stringify(o))
const entry=rememberFinish(raw(),u.ann,now)

test('unconfirmed results require the matching guest and stay on this device briefly',()=>{
 const queue=readQueue(copy([entry,entry]),undefined,now+1)
 assert.equal(queue.length,1)
 assert.deepEqual(nextFinish(queue,u.ann,now+1),entry)
 assert.equal(nextFinish(queue,undefined,now),undefined)
 assert.equal(nextFinish(queue,u.ann+'changed',now),undefined)
 assert.equal(readQueue(queue,ticket.key,now),undefined)
 assert.equal(readQueue(queue,undefined,now+48*3600000),undefined)
 assert.equal(nextFinish(queue,u.ann,now+48*3600000),undefined)
 assert.ok(!JSON.stringify(queue).includes(u.ann))
 for(const k of ['round','score','save','session','user','token'])assert.ok(!(k in entry))
 assert.equal(addFinish(queue,entry),queue)
 assert.equal(removeFinish(queue,ticket.key),undefined)
 const other=rememberFinish(raw({...ticket,key:'b'.repeat(26)}),u.ann+'b',now)
 assert.deepEqual(forgetFinishes([entry,other],u.ann),[other])
 assert.equal(forgetFinishes([entry],u.ann),undefined)
})

test('ignore local, challenge, competitive, malformed and unsupported requests',()=>{
 for(const changes of [{key:undefined},{key:5},{key:'not-issued'},{archive:true},{visit:true},{challenge:true},
  {incompatible:true},{kind:'duel',mode:'duel'},{kind:'raid',mode:'war'},{kind:'war',mode:'war'},
  {target:0},{hex:0},{id:'missing'},{id:'top',scaleRev:'sight-1'},{scaleRev:'future'},{locale:null},{seed:NaN},
  {day:undefined},{mode:'endless'},{difficulty:'impossible'}]){
   assert.equal(rememberFinish(raw({...ticket,...changes}),u.ann,now),undefined)
 }
 assert.equal(rememberFinish(raw(),undefined,now),undefined)
 assert.equal(readQueue([null,{},1,{...entry,ticket:null},{...entry,moves:'broken'}],undefined,now),undefined)
 assert.equal(readQueue([{...entry,moves:{text:'x'.repeat(131072)}}],undefined,now),undefined)
 let waiting
 for(let i=0;i<19;i++)waiting=addFinish(waiting,rememberFinish(raw({...ticket,key:String(i).padStart(26,'b')}),u.ann,now+i))
 assert.equal(waiting.length,8)
 assert.deepEqual(removeFinish(waiting,waiting[0].ticket.key),waiting.slice(1))
})

test('a lost acknowledgement or a lost request uses the same server ticket after reload',async()=>{
 for(const mode of ['daily','endless'])for(const lostReply of [true,false])for(const stamped of [undefined,'sight-1','ruler-1']){
   let time=now
   const store=memoryStore()
   const schedule=stamped?scaleSchedule([{rev:stamped,from:day}]):undefined
   const engine=createEngine({store,registry,now:()=>time,random:rng(84),scaleSchedule:schedule})
   const {ticket:t}=(await engine.handle(u.ann,{op:'round.start',game:'scale',mode,locale:'sr',difficulty:'medium',supports:{scale:['sight-1','ruler-1']}})).body
   assert.equal(t.scaleRev,stamped)
   const round=dealScale(t),moves={guess:round.start}
   time+=4100
   const journal=copy([rememberFinish({ticket:t,moves,round,score:-1,elapsedMs:4100},u.ann,time)])
   const ask={op:'round.finish',key:t.key,moves}
   const first=lostReply?(await engine.handle(u.ann,ask)).body:null
   time+=2400
   const r=nextFinish(readQueue(journal,undefined,time),u.ann,time)
   assert.deepEqual(r.ticket,t)
   assert.deepEqual(r.moves,moves)
   const restarted=createEngine({store,registry,now:()=>time,random:rng(26)})
   const retry={op:'round.finish',key:r.ticket.key,moves:r.moves}
   assert.equal((await restarted.handle(u.ann+'b',retry)).body.error,'ticket')
   const reply=(await restarted.handle(u.ann,retry)).body
   assert.equal(reply.ok,true)
   assert.equal(!!reply.repeat,lostReply)
   assert.equal(reply.elapsedMs,lostReply?4100:6500)
   if(first)assert.equal(reply.score,first.score)
   if(mode==='daily')assert.equal(reply.daily.day,day)
   assert.equal(removeFinish(journal,r.ticket.key),undefined)
 }
})

test('Nobody retries store reviewed spellings, with no changes to the scored answers',()=>{
 for(const locale of ['en','bs','hr','sr']){
   const t={...ticket,id:'nobody',locale}
   const round=nobody.generate(t.seed,t.difficulty,locale,t.mode)
   const answers=round.ids.map((id,i)=>({id,text:i===1?null:' '+nobodyPanel(round,i).picks[0].name+' ',ms:1250}))
   const result={round,ticket:t,moves:{answers},elapsedMs:answers.length*1300}
   assert.ok(nobody.validate(result))
   const saved=rememberFinish(result,u.ann,now)
   assert.notDeepEqual(saved.moves,result.moves)
   assert.ok(nobody.validate({...result,moves:saved.moves}))
   assert.equal(nobody.score(result),nobody.score({...result,moves:saved.moves}))
 }
})
