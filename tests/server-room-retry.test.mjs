import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openSql,u} from '../server/testkit.mjs'
import {createRooms,roomStore} from '../server/rooms.ts'

const sql=await openSql()
test.after(async()=>{await sql.close?.()})
test('sql: concurrent room retries keep one invitation and one seat per host',{skip:sql.skip},async()=>{
 await sql.fresh()
 await sql.admin.query('create table public.store_snapshots(user_id uuid primary key,owned text[],checked_ms bigint);grant select on public.store_snapshots to service_role')
 for(const file of ['20261231220000_rooms','20261231230000_room_attempt']){
  await sql.admin.query(readFileSync(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'))
 }
 const {call}=createRooms({store:roomStore(sql.rpc)})
 const ask={op:'create',game:'scale',locale:'en',capacity:5,attempt:'invite-1234567890'}
 const batch=await Promise.all(Array.from({length:4},()=>call(u.ann,ask)))
 for(const r of batch)assert.equal(r.ok,true,JSON.stringify(r))
 const {code}=batch[0].room
 assert.ok(code)
 assert.ok(batch.every(r=>r.room.code===code))
 assert.equal((await call(u.ann,{...ask,locale:'sr'})).error,'invalid')
 assert.equal((await call(u.ann,{...ask,capacity:20,attempt:'invite-0987654321'})).error,'plus')
 assert.notEqual((await call(u.bob,ask)).room.code,code)
 assert.equal((await sql.admin.query('select * from public.friend_rooms')).rowCount,2)
 assert.equal((await sql.admin.query('select * from public.friend_seats')).rowCount,2)
 assert.deepEqual((await call(u.ann,{op:'recent'})).recent,[code])
 await assert.rejects(sql.asRole('authenticated',u.ann,query=>query(
  'select public.room_create_once($1,0,$2,$3)',[u.ann,{},{}]
 )),/permission denied/)
})
