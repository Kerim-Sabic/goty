import test from 'node:test'
import assert from 'node:assert/strict'
import {onEachStore,u} from '../server/testkit.mjs'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {chain} from '../packages/game-core/scale.ts'
import {dealScale} from '../packages/game-core/scaleRevision.ts'
import {rememberFinish,addFinish,readQueue,nextFinish,removeFinish} from '../src/finishQueue.ts'

const mode='war',user=u.ann
async function issue(s,kind){
 const as=s.as(user)
 if(kind==='duel'){
   const {duel}=await as({op:'duel.create',game:'scale',sync:false,locale:'sr'})
   await s.as(u.bob)({op:'duel.join',code:duel.code})
   return (await as({op:'duel.start',duel:duel.id})).ticket
 }
 const {world,realm}=await as({op:'war.join',crew:0,as:'traveller'})
 if(kind==='raid'){
   // Isolate one already scouted ruin. Only its game and visibility are fixtures.
   let hex
   await s.edit('realm',realm,doc=>{
     const {world:w}=doc,r=w.tiles.find(t=>t.feature==='ruins')
     r.game='scale'
     hex=r.id
     if(!w.crews[0].visible.includes(hex))w.crews[0].visible.push(hex)
   })
   return (await as({op:'war.raid',hex,locale:'bs'})).ticket
 }
 const hex=world.crews[0].visible.find(i=>world.tiles[i].owner===null)
 return (await as({op:'war.attack',hex,locale:'hr'})).ticket
}

await onEachStore(test,it=>{
 for(const kind of ['duel','war','raid'])it(kind+' recovers a committed ticket even after expiry',async s=>{
   const ticket=await issue(s,kind)
   assert.ok(ticket.kind===kind&&ticket.id==='scale')
   const round=dealScale(ticket),moves={guess:chain[round.piece].truth}
   const at=s.clock.tick(4250)
   const r=rememberFinish({ticket,moves,round,elapsedMs:4011,score:0},user,at)
   assert.ok(r)
   const raw=JSON.stringify(addFinish(undefined,r))
   assert.ok(!raw.includes(user))
   for(const field of ['session','token','score','round'])assert.ok(!(field in r))
   const ask={op:'round.finish',key:ticket.key,moves,...(kind==='duel'?{}:{as:'traveller'})}
   const first=await s.as(user)(ask)
   assert.equal(first.score,100)
   assert.equal(first.elapsedMs,4250)
   if(kind!=='duel'){
     assert.equal(first[kind].me.id,'traveller')
     assert.equal(first[kind].world.players.traveller.banners,kind==='war'?4:5)
     assert.ok(!JSON.stringify(first[kind]).includes(user))
   }
   s.clock.set(ticket.expiresAt+1)
   const recent=readQueue(JSON.parse(raw),undefined,s.clock.now())
   assert.equal(nextFinish(recent,u.bob,s.clock.now()),undefined)
   const again=nextFinish(recent,user,s.clock.now())
   assert.deepEqual(again.ticket,ticket)
   assert.deepEqual(again.moves,moves)
   const engine=createEngine({store:s.store,registry,now:s.clock.now})
   assert.equal((await engine.handle(u.bob,ask)).body.error,'ticket')
   const repeated=(await engine.handle(user,{...ask,key:again.ticket.key,moves:again.moves})).body
   assert.ok(repeated.ok&&repeated.repeat)
   assert.equal(repeated.elapsedMs,first.elapsedMs)
   assert.equal(repeated.score,first.score)
   if(kind==='duel'){
     assert.deepEqual(repeated.duel.me,first.duel.me)
   }else{
     const v=repeated[kind]
     assert.equal(v.me.id,'traveller')
     assert.equal(v.world.players.traveller.scouts,1)
     assert.equal(v.hex,ticket.hex)
     assert.deepEqual(v.me,first[kind].me)
     if(kind==='raid'){
       assert.ok(v.cleared)
       assert.equal(v.world.crews[0].gold,first.raid.world.crews[0].gold)
       assert.deepEqual(v.world.crews[0].cleared,[ticket.hex])
     }else{
       assert.ok(v.captured)
       assert.equal(v.world.tiles[ticket.hex].owner,0)
       assert.equal(v.world.events.filter(e=>e.id===ticket.hex).length,1)
     }
   }
   assert.equal(removeFinish(recent,ticket.key),undefined)
   assert.equal(readQueue(JSON.parse(raw),ticket.key,s.clock.now()),undefined)
 },{registry})
 for(const kind of ['duel','war','raid'])it(kind+' expires an undelivered first attempt without a scout',async s=>{
   const ticket=await issue(s,kind)
   s.clock.set(ticket.expiresAt+1)
   const submit=()=>s.as(user)({op:'round.finish',key:ticket.key,moves:{guess:1},as:'traveller'})
   for(let i=0;i<2;i++)assert.equal((await submit()).error,'expired')
   if(kind!=='duel'){
     const {me}=await s.as(user)({op:'war.state'})
     assert.equal(me.scouts,0)
     assert.equal(me.banners,kind==='war'?4:5)
   }
 },{registry})
})

test('matching a pending battle selects the right ticket without exposing another account',()=>{
 const now=Date.UTC(2026,10,30),base={kind:'war',mode,id:'scale',locale:'en',difficulty:'medium',seed:3,
   target:42,hex:0,key:'a'.repeat(26),issuedAt:now-3000,expiresAt:now+597000}
 const make=(change,owner=user)=>rememberFinish({ticket:{...base,...change},moves:{guess:22},elapsedMs:3000},owner,now)
 for(const change of [{duel:'a'.repeat(12)},{kind:'duel'},{hex:-1},{hex:169},{hex:null},{mode:'duel'},
   {target:101},{target:undefined},{target:-1},{expiresAt:now-5000},{issuedAt:undefined},{day:'2026-11-30'}]){
   assert.equal(make(change),undefined)
 }
 const duel={kind:'duel',mode:'duel',duel:'b'.repeat(12),hex:undefined,target:0}
 for(const change of [{duel:'invite'},{duel:1},{hex:0},{mode:'war'},{target:NaN}]){
   assert.equal(make({...duel,...change}),undefined)
 }
 const entries=[make({},u.bob),make({...duel,key:'c'.repeat(26)}),make({kind:'raid',key:'d'.repeat(26)})]
 assert.equal(nextFinish(entries,user,now),entries[1])
 assert.equal(nextFinish(entries,user,now,t=>t.mode==='war'),entries[2])
 assert.equal(nextFinish(entries,user,now,t=>t.kind==='war'),undefined)
})
