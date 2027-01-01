import test from 'node:test'
import assert from 'node:assert/strict'
import {onEachStore,u} from '../server/testkit.mjs'
import {registry} from '../server/registry.ts'
import {createEngine} from '../server/engine.ts'
import {lasso,lassoSolution} from '../packages/game-core/lasso.ts'
import {lassoBoard,isLassoBoard,matchesLassoBoard,LASSO_RECEIPT} from '../packages/game-core/lassoReceipt.ts'
import {rememberFinish,readQueue,addFinish} from '../src/finishQueue.ts'

const at=Date.parse('2027-01-01T10:00:00Z')
const opts={registry,at}
const player={supports:{lasso:LASSO_RECEIPT}}
const base={op:'round.start',game:'lasso',locale:'en',mode:'daily'}
const open={...base,...player}
const mismatch={ok:false,error:'upgrade',need:'lasso:positions-1'}
const board=t=>lasso.generate(t.seed,t.difficulty,t.locale,t.mode,t.variant)
const send=(t,moves)=>({op:'round.finish',key:t.key,moves})
const attempt=(ticket,round)=>rememberFinish({ticket,round,moves:lassoSolution(round),elapsedMs:5000},u.ann,at+5000)

test('the receipt covers all positions and group meanings without storing board text',()=>{
 const original=board({seed:88,locale:'sr',mode:'daily',difficulty:'medium'})
 const key=lassoBoard(original)
 assert.ok(isLassoBoard(key))
 assert.equal(key.length,92)
 for(const invalid of [null,{},12,[],key+'.',key.slice(1),key.replace('positions-1','positions-2')])
  assert.equal(isLassoBoard(invalid),false)
 assert.equal(key,lassoBoard(JSON.parse(JSON.stringify(original))))
 for(const [i] of original.words.entries()){
   const changed=structuredClone(original)
   changed.words[i]+='!'
   assert.notEqual(key,lassoBoard(changed))
 }
 for(const [i] of original.groups.entries()){
   for(const update of [{id:'x'},{name:'y'},{members:[9,9,9,9]}]){
     const changed=structuredClone(original)
     Object.assign(changed.groups[i],update)
     assert.notEqual(key,lassoBoard(changed))
   }
 }
 for(const prop of [{timed:false},{locale:'en'},{version:'next'},{seed:89},{mode:'war'},{difficulty:'hard'}])
  assert.notEqual(key,lassoBoard({...original,...prop}))
 assert.equal(matchesLassoBoard(original,undefined,undefined),true)
 assert.equal(matchesLassoBoard(original,key,undefined),false)
 assert.equal(matchesLassoBoard(original,undefined,key),true)
 assert.equal(matchesLassoBoard(original,key,key),true)
})

await onEachStore(test,it=>{
 it('the first displayed board is kept on reload and a foreign solution cannot silently score zero',async s=>{
   const call=s.as(u.ann)
   const {ticket:t}=await call(open)
   const ours=board(t),other=board({...t,locale:'bs'})
   assert.equal(t.lassoBoard,lassoBoard(ours))
   assert.equal((await s.store.ticket(t.key)).lassoBoard,t.lassoBoard)
   assert.deepEqual(await call(base),{...mismatch,now:s.clock.now()})
   assert.deepEqual((await call({...open,locale:'hr'})).ticket,t)
   const a=attempt(t,ours),b=attempt(t,other)
   assert.equal(b.moves.board,lassoBoard(other))
   assert.notEqual(b.moves.board,a.moves.board)
   const [receipt]=readQueue(JSON.parse(JSON.stringify(addFinish([a],b))),undefined,at+6000)
   assert.deepEqual(receipt,a)
   assert.deepEqual(Object.keys(receipt.moves).sort(),['board','pulls'])
   assert.ok(!JSON.stringify(receipt).includes(ours.words[0]))
   assert.deepEqual(receipt.moves.pulls,lassoSolution(ours).pulls)
   s.clock.tick(5000)
   const before=await s.store.ticket(t.key)
   for(const moves of [b.moves,lassoSolution(ours),{...a.moves,board:null},{...a.moves,board:'other'}]){
     assert.deepEqual(await call(send(t,moves)),{...mismatch,now:s.clock.now()})
     assert.deepEqual(await s.store.ticket(t.key),before)
   }
   // A catalog accidentally changed after issue. The server still holds the
   // correct receipt, and must independently derive it again before scoring.
   const shifted={...registry,lasso:{...registry.lasso,round:()=>other}}
   const restarted=createEngine({registry:shifted,store:s.store,now:s.clock.now})
   assert.deepEqual((await restarted.handle(u.ann,send(t,a.moves))).body,{...mismatch,now:s.clock.now()})
   assert.deepEqual(await s.store.ticket(t.key),before)
   const observed=s.race(2)
   const both=await Promise.all([call(send(t,receipt.moves)),call(send(t,receipt.moves))])
   assert.equal(observed.filter(x=>x==='ok').length,1)
   assert.equal(both.filter(x=>x.repeat).length,1)
   assert.deepEqual(both.map(x=>x.score),[100,100])
   // A lost reply must recover the stored verdict before any board check.
   const retry=(await restarted.handle(u.ann,send(t,b.moves))).body
   assert.equal(retry.repeat,true)
   assert.equal(retry.score,100)
 },opts)

 it('real zeroes remain valid and malformed pulls remain invalid',async s=>{
   const call=s.as(u.ann)
   const {ticket:t}=await call(open)
   const played=board(t),miss=lassoSolution(board({...t,locale:'bs'}))
   const moves={board:lassoBoard(played),...miss}
   assert.equal(lasso.score({round:played,moves,elapsedMs:5000}),0)
   s.clock.tick(5000)
   const bad=await call(send(t,{...moves,pulls:[[0,0,0,0]]}))
   assert.equal(bad.error,'invalid_moves')
   assert.equal((await s.store.ticket(t.key)).settledAt,null)
   const result=await call(send(t,moves))
   assert.equal(result.ok,true)
   assert.equal(result.score,0)
 },opts)

 it('older builds can settle unstamped tickets and other games have no extra fields',async s=>{
   const call=s.as(u.ann)
   const {ticket:t}=await call(base)
   assert(!('lassoBoard' in t))
   assert.deepEqual((await call(open)).ticket,t)
   s.clock.tick(5000)
   const foreign=attempt(t,board({...t,locale:'bs'}))
   assert.deepEqual(await call(send(t,foreign.moves)),{...mismatch,now:s.clock.now()})
   assert.equal((await call(send(t,lassoSolution(board(t))))).score,100)
   const scale=await call({...open,game:'scale'})
   assert(!('lassoBoard' in scale.ticket))
 },opts)

 it('duel hands and calm boards keep their own board check',async s=>{
   const call=s.as(u.ann)
   const {duel}=await call({op:'duel.create',game:'lasso',locale:'en',...player})
   const start={op:'duel.start',duel:duel.id}
   const {ticket:t}=await call({...start,...player})
   assert.equal(t.lassoBoard,lassoBoard(board(t)))
   assert.deepEqual(await call(start),{...mismatch,now:s.clock.now()})
   s.clock.tick(5000)
   assert.equal((await call(send(t,attempt(t,board(t)).moves))).score,100)
   const {ticket:calm}=await call({...open,mode:'endless',variant:'calm',difficulty:'easy'})
   assert.equal(board(calm).timed,false)
   assert.equal(calm.lassoBoard,lassoBoard(board(calm)))
   s.clock.tick(5000)
   assert.equal((await call(send(calm,attempt(calm,board(calm)).moves))).score,100)
 },opts)
})
