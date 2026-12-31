// Run against a disposable local PostgreSQL instance only. Do not use a cloud project.
// .cache/postgres/local.json must hold the scratch client config, with its own pg module.
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const load=createRequire(new URL('../.cache/postgres/proof.cjs',import.meta.url))
const {Client}=load('pg'), config=load('./local.json')
assert.equal(config.host,'127.0.0.1')
assert.equal(config.database,'postgres')
assert.equal(config.port,55567)
const id='wt_'+randomUUID().replaceAll('-','')
const handles=[]
async function open(database){
 const db=new Client({...config,database})
 await db.connect();handles.push(db);return db
}
try{
 const db=await open('postgres')
 await db.query('create database '+id)
 const c=await open(id),other=await open(id)
 const roles=['anon','authenticated','service_role']
 for(const role of roles)await c.query('create role '+id+'_'+role+' nologin')
 const [guest,player,store]=roles.map(x=>id+'_'+x)
 await c.query(`create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('witlands.testuser',true)::uuid$$;
 grant usage on schema auth to ${player};
 alter role ${store} bypassrls;`)
 for(const file of ['20261231200000_save_and_store.sql','20261231201000_backup_revision.sql','20261231220000_rooms.sql']){
   const sql=await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8')
   await c.query(sql.replace(/\b(anon|authenticated|service_role)\b/g,n=>id+'_'+n))
 }
 const first=randomUUID(),second=randomUUID()
 await c.query('insert into auth.users values ($1),($2)',[first,second])
 const asUser=async(conn,who)=>{
   await conn.query('set role '+player)
   await conn.query("select set_config('witlands.testuser',$1,false)",[who])
 }
 await asUser(c,first)
 await asUser(other,second)
 await c.query("insert into personal_saves(user_id,journey) values ($1,'{}')",[first])
 const count=async(conn,sql)=>(await conn.query(sql)).rowCount
 assert.equal(await count(other,'select * from personal_saves'),0)
 assert.equal(await count(other,'update personal_saves set revision=revision+1'),0)
 await assert.rejects(()=>other.query("insert into personal_saves(user_id,journey) values ($1,'{}')",[first]),{code:'42501'})
 await assert.rejects(()=>c.query('select save_store_snapshot($1,$2,1)',[first,['season']]),{code:'42501'})
 await asUser(other,first)
 const race=await Promise.all([c,other].map(x=>count(x,'update personal_saves set revision=2 where revision=1')))
 assert.equal(race.reduce((x,y)=>x+y),1)
 await c.query('set role '+store)
 const reconcile=async(at,items)=>(await c.query('select save_store_snapshot($1,$2,$3) as items',[first,items,at])).rows[0].items
 assert.deepEqual(await reconcile(20,['divine-knight']),['divine-knight'])
 assert.equal(await count(other,'select * from store_snapshots'),1)
 await asUser(other,second)
 assert.equal(await count(other,'select * from store_snapshots'),0)
 assert.deepEqual(await reconcile(40,[]),[])
 assert.deepEqual(await reconcile(30,['divine-knight']),[])
 const room={code:'ABCDEF23',game:'scale',locale:'en',capacity:5,seed:42,expires:Date.now()+86400000,running:false}
 const big={...room,code:'BIGROOM2',capacity:20}
 const seat=n=>({seat:n,start:null,score:null,ms:null})
 const send=async(conn,user,version,value,s)=>(await conn.query('select public.room_commit($1,$2,$3,$4) as result',[user,version,value,s])).rows[0].result
 const read=async()=> (await c.query('select public.room_read($1) as data',[room.code])).rows[0].data
 await assert.rejects(()=>send(other,second,0,room,seat(1)),{code:'42501'})
 assert.equal(await send(c,first,0,big,seat(1)),'plus')
 assert.equal(await send(c,first,0,room,seat(1)),'ok')
 assert.equal((await read()).seats.length,1)
 await other.query('set role '+store)
 const lobby=await Promise.all([c,other].map(q=>send(q,second,1,room,seat(2))))
 assert.deepEqual(lobby.sort(),['conflict','ok'])
 assert.equal((await read()).seats.length,2)
 assert.equal(await send(c,second,2,{...room,running:true},seat(2)),'conflict')
 const live={...room,running:true}
 assert.equal(await send(c,first,2,live,seat(1)),'ok')
 const playerRound={...seat(2),start:Date.now()-3100}
 assert.equal(await send(c,second,3,live,playerRound),'ok')
 const finals=await Promise.all([c,other].map(q=>send(q,second,4,live,{...playerRound,score:89,ms:3100})))
 assert.deepEqual(finals.sort(),['conflict','ok'])
 assert.equal((await read()).seats[1].score,89)
 assert.deepEqual((await c.query('select public.room_recent($1) as list',[second])).rows[0].list,[room.code])
 await reconcile(Date.now()-90_000_000,['plus-year'])
 assert.equal(await send(c,first,0,big,seat(1)),'plus')
 await reconcile(Date.now(),['plus-year'])
 assert.equal(await send(c,first,0,big,seat(1)),'ok')
 console.log('PASS free and Plus rooms, stale entitlement, concurrent join, host start, settle-once, recent rooms')
 await other.query('set role '+guest)
 await assert.rejects(()=>other.query('select * from personal_saves'),{code:'42501'})
 await c.query('reset role')
 await c.query('delete from auth.users where id=$1',[first])
 assert.equal(await count(c,'select * from personal_saves'),0)
 assert.equal(await count(c,'select * from store_snapshots'),0)
 assert.equal(await count(c,'select * from friend_seats'),0)
 assert.equal(await count(c,'select * from friend_rooms'),0)
 console.log('PASS independent clients, row isolation, one of two concurrent writes, server-only inventory, refund ordering and account cascade')
}finally{
 await Promise.all(handles.map(c=>c.end()))
}
