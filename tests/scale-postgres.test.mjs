import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {openSql,u} from '../server/testkit.mjs'
import {createRooms,roomStore} from '../server/rooms.ts'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {parseScaleSchedule,dealScale} from '../packages/game-core/scaleRevision.ts'
import {chain} from '../packages/game-core/scale.ts'

const sql=await openSql()
test.after(async()=>{await sql.close?.()})
const opts={supports:{scale:['sight-1']}}
const scaleSchedule=parseScaleSchedule('sight-1@2026-01-01')
const migration=file=>sql.admin.query(readFileSync(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'))

test('sql: migrating an existing room preserves legacy seats, stamps new rooms once and rejects an incompatible update',{skip:sql.skip},async()=>{
 await sql.fresh()
 await sql.admin.query('create table public.store_snapshots(user_id uuid primary key,owned text[],checked_ms bigint);grant select on public.store_snapshots to service_role')
 await migration('20261231220000_rooms')
 await migration('20261231230000_room_attempt')
 const store=roomStore(sql.rpc)
 let now=Date.now()
 const old=createRooms({store,now:()=>now})
 const ask={op:'create',game:'scale',capacity:5,locale:'sr'}
 const early=(await old.call(u.ann,ask)).room.code
 const previous=await store.read(early)
 await migration('20270101013000_room_scale_revision')
 assert.deepEqual(await store.read(early),previous)
 const active=createRooms({store,scaleSchedule,now:()=>now})
 assert.equal((await active.call(u.bob,{op:'join',code:early})).ok,true)
 const create={...ask,attempt:'daily-room-10001',...opts}
 const result=await active.call(u.ann,create)
 assert.equal(result.ok,true,JSON.stringify(result))
 const {code}=result.room
 assert.equal((await active.call(u.ann,create)).room.code,code)
 const doc=await store.read(code)
 assert.equal(doc.scaleRev,'sight-1')
 assert.equal((await old.call(u.bob,{op:'join',code})).error,'upgrade')
 const stale={...doc,scaleRev:undefined}
 assert.equal(await sql.rpc('room_commit',{p_user:u.bob,p_version:doc.version,p_room:stale,p_seat:{seat:2}}),'conflict')
 for(const [op,user] of [['join',u.bob],['start',u.ann]]){
  assert.equal((await old.call(user,{op,code,...opts})).ok,true)
 }
 const {ticket}=await old.call(u.bob,{op:'play',code,...opts})
 assert.equal(ticket.scaleRev,'sight-1')
 const guess=chain[dealScale(ticket).piece].truth
 now+=5000
 const done=await old.call(u.bob,{op:'finish',code,...opts,moves:{guess}})
 assert.equal(done.ok,true,JSON.stringify(done))
 assert.equal((await store.read(code)).seats[1].score,100)
 assert.equal((await store.read(code)).scaleRev,'sight-1')
 await assert.rejects(sql.asRole('authenticated',u.ann,q=>q('select public.room_read($1)',[code])),/permission denied/)
})

test('sql: ticket and duel stamps survive a host restart and a changed schedule',{skip:sql.skip},async()=>{
 const {store}=await sql.fresh()
 let time=Date.now()
 const run=schedule=>{
   const e=createEngine({store,registry,now:()=>time,scaleSchedule:schedule})
   return async(user,ask)=>(await e.handle(user,ask)).body
 }
 const issue=run(scaleSchedule),resume=run(undefined)
 const {ticket}=await issue(u.ann,{op:'round.start',mode:'daily',game:'scale',locale:'en',...opts})
 assert.equal((await store.ticket(ticket.key)).scaleRev,'sight-1')
 const guess=chain[dealScale(ticket).piece].truth
 time+=5000
 const finish={op:'round.finish',key:ticket.key,moves:{guess}}
 const result=await resume(u.ann,finish)
 assert.equal(result.score,100,JSON.stringify(result))
 assert.equal((await issue(u.ann,{...finish,moves:{guess:0}})).score,100)
 const duel=await issue(u.ann,{op:'duel.create',game:'scale',locale:'en',...opts})
 const ask={op:'duel.join',code:duel.duel.code}
 assert.equal((await resume(u.bob,ask)).error,'upgrade')
 assert.equal((await resume(u.bob,{...ask,...opts})).duel.scaleRev,'sight-1')
})
