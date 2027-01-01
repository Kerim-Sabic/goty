// Field-3 Endless Discovery: an answer may carry two or three tries. The best try scores, the first is counted.
// Serial, low memory: node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/discovery-tries.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed} from '../packages/game-core/common.ts'
import {discovery,discoveryPanel,dealDiscovery} from '../packages/game-core/rare.ts'
import {registry,answersOf} from '../server/registry.ts'
import {retryMoves} from '../src/finishQueue.ts'

const deal=(more={})=>dealDiscovery({seed:4242,difficulty:'easy',locale:'en',mode:'endless',variant:'field-3',...more})
const input=(round,answers,elapsedMs=60000)=>({round,moves:{answers:[].concat(answers)},elapsedMs})
const ok=(round,answers,elapsedMs)=>discovery.validate(input(round,answers,elapsedMs))
const score=(round,answers,elapsedMs)=>discovery.score(input(round,answers,elapsedMs))
/** Roster entries of one prompt whose displayed name the matcher accepts as that identity, rarest first. */
function named(round,i=0){
 const id=round.ids[i]
 return discoveryPanel(round,i).picks.map(p=>({...p,id,worth:100-p.hands}))
  .filter(p=>ok(round,[...round.ids.map((x,j)=>j===i?{id,text:p.name,ms:4000}:{id:x,text:null,ms:20000})],200000)&&
   (round.ids.length>1||score(round,{id,text:p.name,ms:4000})===p.worth))
}
const round=deal(),id=round.ids[0],all=named(round)
const rare=all[0],common=all.at(-1),mid=all.find(p=>p.worth<rare.worth&&p.worth>common.worth)
const twins=all.flatMap((a,i)=>all.slice(i+1).filter(b=>b.worth===a.worth).map(b=>[a,b]))[0]
const t=(p,ms=3000)=>({text:p.name,ms})
const move=(winner,tries)=>({id,text:winner.text,ms:winner.ms,tries})

test('the fixture has a rare, a middle and a common answer, and two that tie',()=>{
 assert.equal(round.variant,'field-3')
 assert.ok(rare&&mid&&common&&twins,'fixture')
 assert.ok(rare.worth>mid.worth&&mid.worth>common.worth)
})

test('a single answer keeps the legacy shape and score',()=>{
 const single={id,text:mid.name,ms:4000}
 assert.equal(ok(round,single),true)
 assert.equal(score(round,single),mid.worth)
 for(const tries of [undefined,null,[],[t(mid)]])if(tries!==undefined)assert.equal(ok(round,{...single,tries}),false,JSON.stringify(tries))
})

test('two or three tries score the best one, wherever it was typed',()=>{
 const orders=[[common,rare],[rare,common],[common,mid,rare],[rare,mid,common],[mid,rare,common]]
 for(const order of orders){
  const tries=order.map((p,i)=>t(p,1000+i)),best=tries[order.indexOf(rare)]
  assert.equal(ok(round,move(best,tries)),true,order.map(p=>p.name).join())
  assert.equal(score(round,move(best,tries)),rare.worth)
  // The summary may not claim a weaker try, another time, or an answer that was never tried.
  for(const wrong of tries.filter(x=>x!==best))assert.equal(ok(round,move(wrong,tries)),false)
  assert.equal(ok(round,move({...best,ms:best.ms+1},tries)),false)
  assert.equal(ok(round,move(t(all.find(p=>!order.includes(p)),best.ms),tries)),false)
  assert.equal(ok(round,move({text:null,ms:best.ms},tries)),false)
 }
 const four=[common,mid,rare,all.find(p=>![common,mid,rare].includes(p))].map((p,i)=>t(p,1000+i))
 assert.equal(ok(round,move(four[2],four)),false,'four tries')
})

test('on a tie the earliest try is the winner',()=>{
 const [a,b]=twins,tries=[t(b,1000),t(a,2000)]
 assert.equal(ok(round,move(tries[0],tries)),true)
 assert.equal(ok(round,move(tries[1],tries)),false)
 assert.equal(score(round,move(tries[0],tries)),a.worth)
})

test('every try is a distinct verified answer with a whole time under the prompt limit',()=>{
 const good=[t(common,1000),t(rare,2000)],win=good[1]
 assert.equal(ok(round,move(win,good)),true)
 const alias={text:common.name.toUpperCase(),ms:1500}
 if(ok(round,{id,text:alias.text,ms:1500})){
  assert.equal(ok(round,move(win,[alias,good[1]])),true,'an alias is a fine try')
  assert.equal(ok(round,move(win,[good[0],alias,good[1]])),false,'the same answer under another spelling')
 }
 assert.equal(ok(round,move(win,[good[0],good[0],good[1]])),false,'the same text twice')
 assert.equal(ok(round,move(win,[good[1],t(rare,2500)])),false)
 const bad=[null,undefined,'x',7,[],{},{text:null,ms:1000},{text:'zzqqxv unknown',ms:1000},{text:7,ms:1000},{text:[common.name],ms:1000},
  {text:common.name},{text:common.name,ms:-1},{text:common.name,ms:1.5},{text:common.name,ms:'1000'},{text:common.name,ms:20000},
  {text:common.name,ms:NaN},{text:common.name,ms:Infinity},{text:'',ms:1000},{text:'x'.repeat(65),ms:1000}]
 for(const entry of bad)assert.equal(ok(round,move(win,[entry,good[1]])),false,JSON.stringify(entry)??String(entry))
 for(const tries of ['ab',{0:good[0],1:good[1],length:2},{...good},7,true])assert.equal(ok(round,move(win,tries)),false,JSON.stringify(tries))
 assert.equal(ok(round,move({...win,ms:19999},[t(common,19999),t(rare,19999)]),40000),true)
})

test('the time of all tries together fits the elapsed time',()=>{
 const tries=[t(common,5000),t(mid,6000),t(rare,7000)],m=move(tries[2],tries)
 assert.equal(ok(round,m,18000),true)
 assert.equal(ok(round,m,17999),false)
 assert.equal(ok(round,m,7000),false,'the winning try alone is not the time spent')
})

test('tries exist only in field-3 Endless: other fields, modes and the Daily refuse them',()=>{
 const day='2027-03-01'
 const others=[deal({variant:'field-2'}),deal({variant:'field-1'}),deal({variant:null}),deal({mode:'duel',variant:null}),deal({mode:'war',variant:null}),
  dealDiscovery({seed:dailySeed('nobody',day),difficulty:'medium',locale:'en',mode:'daily',day})]
 for(const r of others){
  const picks=named(r),a=picks.at(-1),b=picks[0],label=r.mode+' '+(r.variant??'')
  assert.ok(a&&b&&a!==b,label)
  const rest=r.ids.slice(1).map(x=>({id:x,text:null,ms:20000})),elapsed=60000+20000*rest.length
  assert.equal(ok(r,[{id:r.ids[0],text:b.name,ms:2000},...rest],elapsed),true,label)
  assert.equal(ok(r,[{id:r.ids[0],text:b.name,ms:2000,tries:[t(a,1000),t(b,2000)]},...rest],elapsed),false,label)
 }
 // Hard and medium field-3 Endless accept them like Easy.
 for(const difficulty of ['medium','hard']){
  const r=deal({difficulty}),picks=named(r),tries=[t(picks.at(-1),1000),t(picks[0],2000)]
  assert.equal(ok(r,{id:r.ids[0],text:tries[1].text,ms:2000,tries}),true,difficulty)
 }
})

test('the server counts only the first identity, and a retry keeps every try by its canonical name',()=>{
 const ticket={game:'nobody',seed:round.seed,difficulty:'easy',locale:'en',mode:'endless',variant:'field-3',edition:'discovery-1'}
 const tries=[t(common,1000),t(mid,2000),t(rare,3000)],moves={answers:[move(tries[2],tries)]}
 assert.deepEqual(answersOf(registry.nobody,ticket,round,moves),[{prompt:id,qid:common.qid}])
 assert.deepEqual(answersOf(registry.nobody,ticket,round,{answers:[move(tries[2],[tries[2],tries[0]])]}),[{prompt:id,qid:rare.qid}])
 assert.deepEqual(answersOf(registry.nobody,ticket,round,{answers:[{id,text:mid.name,ms:4000}]}),[{prompt:id,qid:mid.qid}])
 // What is journaled for a retry: canonical names, same times, same order, same score.
 const typed=tries.map(x=>({...x,text:x.text.toUpperCase()}))
 const spelled=typed.every(x=>ok(round,{id,text:x.text,ms:x.ms}))?typed:tries
 const kept=retryMoves({ticket:{id:'nobody'},round,moves:{answers:[move(spelled[2],spelled)]},elapsedMs:60000})
 assert.deepEqual(kept,{answers:[{id,ms:3000,text:rare.name,tries}]})
 assert.equal(ok(round,kept.answers),true)
 assert.equal(score(round,kept.answers),rare.worth)
 assert.deepEqual(retryMoves({ticket:{id:'nobody'},round,moves:{answers:[{id,text:mid.name.toUpperCase(),ms:4000}]},elapsedMs:60000}),
  spelled===typed?{answers:[{id,ms:4000,text:mid.name}]}:{answers:[{id,ms:4000,text:null}]})
})
