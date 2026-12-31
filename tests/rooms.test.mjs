import test from 'node:test'
import assert from 'node:assert/strict'
import {createRooms,roomStore} from '../server/rooms.ts'
import {roomJournal} from '../src/roomReceipts.ts'
import {ids} from '../packages/game-core/common.ts'
import {chain,scale} from '../packages/game-core/scale.ts'
import {registry,deal} from '../server/registry.ts'
import {solveRound} from '../packages/game-core/perfect.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {touchdownPlace} from '../packages/game-core/touchdown.ts'
import {lassoSolution} from '../packages/game-core/lasso.ts'
import {lockpickLetters} from '../packages/game-core/lockpick.ts'
import {nobodyPanel} from '../packages/game-core/nobody.ts'

const create={op:'create',capacity:5,game:'scale',locale:'en'}
const host='private-host',guest='private-guest'
test('a lost create response recovers the same room and never reuses another host’s invite',async()=>{
 const {call}=createRooms()
 const args={...create,attempt:'invite-1234567890'}
 const replies=await Promise.all([call(host,args),call(host,args),call(guest,args)])
 assert.ok(replies.every(x=>x.ok))
 const code=replies[0].room.code
 assert.equal(replies[1].room.code,code)
 assert.notEqual(replies[2].room.code,code)
 await call(guest,{op:'join',code})
 assert.equal((await call(host,args)).room.standings.length,2)
 assert.deepEqual((await call(host,{op:'recent'})).recent,[code])
 assert.equal((await call(host,{...args,game:'nobody'})).error,'invalid')
 assert.equal((await call(host,{...args,attempt:[]})).error,'invalid')
 assert.notEqual((await call(host,{...args,attempt:'invite-1234567891'})).room.code,code)
})
const base=Date.UTC(2026,11,31,23,59,59)
async function setup(extra={},options={}){
 let now=base
 const {call}=createRooms({now:()=>now,...options})
 const reply=await call(host,{...create,...extra})
 assert.equal(reply.ok,true)
 const {code}=reply.room
 const run=(user,op,more)=>call(user,{op,code,...more})
 const play=async()=>{
  await run(guest,'join')
  await run(host,'start')
  const a=await run(host,'play'),b=await run(guest,'play')
  assert.deepEqual(a.ticket,b.ticket)
  return a.ticket
 }
 return {call,run,play,code,tick:delta=>{now+=delta}}
}
function answer(ticket){
 const {piece}=scale.generate(ticket.seed,ticket.difficulty,ticket.locale,ticket.mode)
 return {moves:{guess:chain[piece].truth}}
}

test('only explicit server proof raises capacity, never client inventory or a guest',async()=>{
 const {call}=createRooms()
 for(const bad of [{...create,capacity:6},{...create,plus:true},{...create,owned:['plus-month']},
   {...create,game:'constructor'},{...create,locale:'XX'},{...create,seed:1},null,{},[]]){
  assert.equal((await call(host,bad)).error,'invalid')
 }
 assert.equal((await call('',create)).error,'auth')
 assert.equal((await call(host,{...create,capacity:20})).error,'plus')
 const rpc=async(name,args)=>{
  assert.equal(name,'room_commit')
  assert.equal(args.p_user,host)
  assert.equal(args.p_version,0)
  assert.equal(args.p_room.capacity,20)
  assert.deepEqual(args.p_seat,{seat:1,start:null,score:null,ms:null})
  return 'plus'
 }
 const remote=createRooms({store:roomStore(rpc),plusFixture:new Set([host])})
 assert.equal((await remote.call(host,{...create,capacity:20})).error,'plus')
})

for(const capacity of [5,20])test(capacity+' seats including host, simultaneous joins, overflow and reconnect',async()=>{
 const {run,code,call}=await setup({capacity},capacity===20?{plusFixture:new Set([host])}:{})
 const replies=await Promise.all(Array.from({length:capacity+4},(_,i)=>run('friend-'+i,'join')))
 assert.equal(replies.filter(r=>r.error==='full').length,5)
 const seats=replies.filter(r=>r.ok).map(r=>r.room.me)
 assert.equal(new Set(seats).size,capacity-1)
 const again=await run('friend-0','join')
 assert.equal(again.room.me,2)
 assert.deepEqual((await call('friend-0',{op:'recent'})).recent,[code])
 assert.deepEqual((await call('stranger',{op:'recent'})).recent,[])
 assert.equal(again.room.standings.length,capacity)
 assert.doesNotMatch(JSON.stringify(again),/seed|private-host|friend-|user|moves/)
})

test('invite stays open across midnight UTC, host controls start and locks admissions',async()=>{
 const {run,tick}=await setup()
 assert.equal((await run(host,'start')).error,'invite')
 assert.equal((await run(guest,'state')).error,'expired')
 assert.equal((await run(host,'play')).error,'wait')
 tick(3*3600000)
 await run(guest,'join')
 assert.equal((await run(guest,'start')).error,'host')
 const reply=await run(host,'start')
 assert.equal(reply.room.phase,'playing')
 assert.equal(reply.ticket,undefined)
 assert.equal((await run('third','join')).error,'closed')
 assert.equal((await run(guest,'join')).room.me,2)
 assert.equal((await run(guest,'finish',{moves:{guess:1}})).error,'wait')
})

test('all eight games use the same host-language duel deal for both seats',async()=>{
 assert.equal(ids.length,8)
 const solve={
  scale:r=>({guess:chain[r.piece].truth}),
  line:r=>({path:solveLine(r)}),
  perfect:r=>solveRound(r),
  lasso:r=>({pulls:lassoSolution(r).pulls}),
  top:r=>({picks:topTurns(r).map(t=>t.winner)}),
  nobody:r=>({answers:r.ids.map((id,j)=>({id,ms:1000,text:nobodyPanel(r,j).picks[0].name}))}),
  lockpick:r=>({guesses:r.secrets.map(word=>lockpickLetters(word,r.locale))}),
  touchdown:r=>{const {lat,lon}=touchdownPlace(r);return {lat,lon}}
 }
 for(const game of ids)for(const locale of ['en','bs','hr','sr']){
  const {play,run,tick}=await setup({game,locale})
  const t=await play()
  assert.equal(t.locale,locale)
  assert.equal(t.id,game)
  assert.equal(t.mode,'duel')
  const entry=registry[game]
  const input={...t,game,variant:null}
  const round=deal(entry,input)
  const moves=JSON.parse(JSON.stringify(solve[game](round)))
  tick(30000)
  const expected=entry.plugin.score({round,moves,elapsedMs:30000})
  const {room}=await run(guest,'state')
  let file
  const reopen=()=>roomJournal(()=>({getItem:()=>file,setItem:(_,raw)=>{file=raw},removeItem:()=>{file=undefined}}),()=>base+30000)
  const first=reopen().remember(guest,room,{ticket:t,moves,round})
  assert.ok(first.stored)
  const recovered=reopen().restore(guest,room)
  assert.deepEqual(recovered,first.ask)
  const result=await run(guest,'finish',recovered)
  assert.equal(result.ok,true,game+' '+locale+' '+result.error)
  assert.equal(reopen().restore(guest,result.room),undefined)
  assert.equal(file,undefined)
  assert.equal(result.room.standings[0].score,expected)
  assert.ok(expected>0)
 }
})

test('scores require validated moves, original start survives retry and server time breaks ties',async()=>{
 const {run,tick,play}=await setup()
 const t=await play(),moves=answer(t)
 assert.equal((await run(host,'finish',moves)).error,'early')
 tick(1000)
 assert.deepEqual((await run(host,'play')).ticket,t)
 assert.equal((await run(host,'finish',{score:100,...moves})).error,'invalid')
 assert.equal((await run(host,'finish',{elapsedMs:1,...moves})).error,'invalid')
 assert.equal((await run(host,'finish',{moves:{guess:-10}})).error,'moves')
 await run(guest,'finish',moves)
 tick(500)
 const result=await run(host,'finish',moves)
 assert.equal(result.room.phase,'done')
 assert.deepEqual(result.room.standings,[
  {seat:2,score:100,ms:1000,started:true},{seat:1,score:100,ms:1500,started:true}
 ])
 assert.equal((await run(host,'play')).ticket,undefined)
 assert.deepEqual(await run(host,'finish',{moves:{guess:0}}),result)
 assert.doesNotMatch(JSON.stringify(result),/private-|moves|guess|seed|ticket|user|reward/)
})

test('concurrent duplicate finishes cannot replace the accepted score',async()=>{
 const {run,play,tick}=await setup()
 const t=await play(),good=answer(t)
 const piece=chain[scale.generate(t.seed,t.difficulty,t.locale,t.mode).piece]
 const low={moves:{guess:Math.ceil(piece.lo/piece.step)*piece.step}}
 tick(990)
 const [a,b]=await Promise.all([run(host,'finish',low),run(host,'finish',good),run(guest,'finish',good)])
 assert.deepEqual(a,b)
 assert.ok(a.room.standings[0].score<100)
 const final=await run(host,'state')
 assert.equal(final.room.phase,'done')
 assert.equal(final.room.standings[0].seat,2)
})

test('24h cutoff also blocks mid-round commits and recent-room discovery',async()=>{
 const {run,tick,play,call}=await setup()
 const t=await play()
 tick(86400000-1)
 assert.equal((await run(host,'state')).ok,true)
 tick(1)
 for(const op of ['state','join','play','start','finish'])assert.equal((await run(host,op,op==='finish'?answer(t):{})).error,'expired')
 assert.deepEqual((await call(guest,{op:'recent'})).recent,[])
})
