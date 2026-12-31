import test from 'node:test'
import assert from 'node:assert/strict'
import {roomJournal} from '../src/roomReceipts.ts'
import {createRooms} from '../server/rooms.ts'
import {chain,scale} from '../packages/game-core/scale.ts'

const start=Date.UTC(2026,11,30,23,0,0)
const a='one-local-guest',b='second-player'
function journal(){
 const db=new Map()
 const store={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)}
 let now=start
 const reload=()=>roomJournal(()=>store,()=>now)
 return {db,store,reload,tick:ms=>{now+=ms},text:()=>JSON.stringify([...db])}
}
const play=(code='ACBDE234',me=1)=>({code,me,phase:'playing',game:'scale',expires:start+86400000,
 checksSeat:true,standings:[1,2].map(seat=>({seat,started:true,score:null}))})
const answer={ticket:{id:'scale',seed:147258369},round:{},moves:{guess:21},score:100,elapsedMs:3000}

test('a recovered room answer is bound to a fresh room view and the original seat',()=>{
 const {reload,text}=journal(),room=play()
 const {ask,stored}=reload().remember(a,room,answer)
 assert.ok(stored)
 for(const value of [a,b,room.code,answer.ticket.seed,'score','elapsedMs','ticket','round'])assert.equal(text().includes(value),false)
 assert.deepEqual(ask,{op:'finish',code:room.code,expectedSeat:1,moves:answer.moves})
 assert.deepEqual(reload().waiting(a,['XYZAB234',room.code]),[room.code])
 assert.equal(reload().restore(b,room),undefined)
 assert.equal(reload().restore(a,play('ABBBB234')),undefined)
 assert.deepEqual(reload().restore(a,room),ask)
 // Old hosts and clients remain interoperable.
 const {expectedSeat,...legacy}=ask
 assert.deepEqual(reload().restore(a,{...room,checksSeat:undefined}),legacy)
 for(const changed of [{me:2},{phase:'done'},{phase:'invite'},{expires:room.expires+1},{game:'touchdown'},
   {standings:[]},{standings:[{seat:1,started:false,score:null}]},{standings:[{seat:1,started:true,score:0}]}]){
   reload().remember(a,room,answer)
   assert.equal(reload().restore(a,{...room,...changed}),undefined)
   assert.equal(reload().restore(a,room),undefined)
 }
})
test('a second account on the same device keeps its own pending room after deletion',()=>{
 const {reload,db}=journal(),room=play()
 reload().remember(a,room,answer)
 const peer=play(room.code,2)
 const {ask}=reload().remember(b,peer,{...answer,moves:{guess:62}})
 reload().forget(a)
 assert.equal(reload().restore(a,room),undefined)
 assert.deepEqual(reload().restore(b,peer),ask)
 reload().forget(b,room.code)
 assert.equal(db.size,0)
})
test('only the eight newest room answers can survive, and none after room closure',()=>{
 const {reload,tick,db}=journal()
 const rooms=Array.from('ABCDEFGHIJK',letter=>play('BXYZ234'+letter))
 for(const r of rooms)reload().remember(a,r,answer)
 assert.deepEqual(reload().waiting(a,rooms.map(r=>r.code)),rooms.slice(-8).map(r=>r.code))
 reload().remember(a,rooms.at(-1),answer)
 tick(86400000-1)
 assert.deepEqual(reload().restore(a,rooms.at(-1)).moves,answer.moves)
 tick(1)
 assert.equal(reload().restore(a,rooms.at(-1)),undefined)
 assert.equal(db.size,0)
})
test('unavailable storage leaves a usable same-screen retry and broken records never dispatch',()=>{
 const room=play(),store=roomJournal(()=>{throw Error('blocked')},()=>start)
 const {ask,stored}=store.remember(a,room,answer)
 assert.ok(!stored)
 assert.equal(ask.moves.guess,21)
 assert.equal(store.restore(a,room),undefined)
 const {reload,db}=journal()
 reload().remember(a,room,answer)
 const [[k,v]]=db
 const [valid]=JSON.parse(v)
 for(const raw of ['{','{}',JSON.stringify([null,3,{},[]]),...[
   {moves:null},{at:start+60001},{at:0},{expires:0},{seat:21},{ref:2},{owner:[]},{game:'no'},
   {moves:{text:'x'.repeat(131072)}},
 ].map(value=>JSON.stringify([{...valid,...value}]))]){
   db.set(k,raw)
   assert.equal(reload().restore(a,room),undefined)
 }
})

test('the host refuses a saved move after a seat switch, and preserves its first receipt time',async()=>{
 let now=start
 const {call}=createRooms({now:()=>now})
 const {room:{code}}=await call(a,{op:'create',game:'scale',locale:'en',capacity:5})
 await call(b,{op:'join',code})
 await call(a,{op:'start',code})
 const {room,ticket}=await call(a,{op:'play',code})
 await call(b,{op:'play',code})
 assert.equal(room.checksSeat,true)
 const {reload}=journal()
 const round=scale.generate(ticket.seed,ticket.difficulty,ticket.locale,ticket.mode)
 const {ask}=reload().remember(a,room,{...answer,ticket,round,moves:{guess:chain[round.piece].truth}})
 now+=2000
 assert.deepEqual(await call(b,ask),{ok:false,error:'auth'})
 for(const seat of [0,2,'1',null])assert.equal((await call(a,{...ask,expectedSeat:seat})).error,'auth')
 const pending=(await call(a,{op:'state',code})).room
 assert.ok(pending.standings.every(s=>s.score===null))
 const committed=await call(a,reload().restore(a,pending))
 now+=7000
 assert.deepEqual(await call(a,ask),committed)
 assert.equal(committed.room.standings[0].ms,2000)
 assert.equal(committed.room.standings[0].score,100)
 assert.equal(reload().restore(a,committed.room),undefined)
 assert.equal(reload().restore(a,pending),undefined)
})
