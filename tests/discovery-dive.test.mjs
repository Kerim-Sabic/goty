// Dive: five single-answer prompts on the field-3 vocabulary.
// node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/discovery-dive.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {DIVE,freshDive,isField,isDive,fieldBase} from '../packages/game-core/fieldVariant.ts'
import {discovery,dealDiscovery,discoveryPanel,discoveryRoster,decide,spacedDiscovery} from '../packages/game-core/rare.ts'
import {sessionOffer} from '../packages/game-core/answerSession.ts'
import {playableEdition} from '../packages/game-core/currentPlay.ts'

const deal=(more={})=>dealDiscovery({seed:4242,difficulty:'easy',locale:'en',mode:'endless',variant:DIVE,...more})
const answers=(r,pick)=>r.ids.map((id,i)=>({id,text:pick(id,i),ms:3000}))
const best=(r,i)=>discoveryPanel(r,i).picks[0].name
const run=(r,a)=>({round:r,moves:{answers:a},elapsedMs:200000})

test('freshDive offers dive-2 by default and falls back unchanged',()=>{
 assert.equal(freshDive(),DIVE)
 assert.equal(DIVE,'dive-2')
 assert.equal(freshDive({discoveryDive:'dive-1'}),'dive-1')
 assert.equal(freshDive({discoveryDive:DIVE}),DIVE)
 assert.equal(freshDive({discoveryDive:'x',discoveryLocal:'field-3'}),'field-3')
 assert.equal(freshDive({discoveryDive:'x',discoveryInstruments:'field-2'}),'field-2')
 assert.equal(freshDive({discoveryDive:'x'}),undefined)
 assert.equal(isField(DIVE),false); assert.ok(isDive(DIVE)); assert.equal(fieldBase(DIVE),'field-3')
})
test('five distinct prompts, first one equals the field-3 deal',()=>{
 for(const difficulty of ['easy','medium','hard'])for(const seed of [1,4242,99]){
  const r=deal({seed,difficulty}),one=deal({seed,difficulty,variant:'field-3'})
  assert.equal(r.ids.length,5); assert.equal(new Set(r.ids).size,5)
  assert.equal(r.ids[0],one.ids[0]); assert.equal(r.variant,DIVE)
 }
})
test('same vocabulary and ratings as field-3',()=>{
 const r=deal(),f=deal({variant:'field-3'})
 for(const id of r.ids){
  assert.deepEqual(discoveryRoster(id,DIVE),discoveryRoster(id,'field-3'))
  assert.equal(decide(id,'zzzz qqq','en',DIVE).kind,decide(id,'zzzz qqq','en','field-3').kind)
 }
 assert.deepEqual(discoveryPanel(deal({variant:'dive-1'}),0),discoveryPanel({...f,ids:r.ids},0))
 assert.deepEqual(discoveryPanel(r,0).picks.map(p=>p.qid),discoveryPanel(f,0).picks.map(p=>p.qid))
 for(const id of r.ids)assert.equal(sessionOffer({...r,ids:[id]},0,'abc').kind,sessionOffer({...f,ids:[id]},0,'abc').kind)
})
test('five answers score the mean, one answer is refused',()=>{
 const r=deal(),a=answers(r,(id,i)=>best(r,i))
 assert.ok(discovery.validate(run(r,a)))
 const s=discovery.score(run(r,a))
 assert.ok(s>=60)
 const mixed=a.map((m,i)=>i?{...m,text:null}:m)
 assert.ok(discovery.score(run(r,mixed))<s)
 assert.equal(discovery.validate(run(r,a.slice(0,1))),false)
 assert.equal(discovery.validate(run(r,[...a,a[0]])),false)
})
test('tries are refused',()=>{
 const r=deal(),a=answers(r,(id,i)=>best(r,i))
 const two=discoveryPanel(r,0).picks.slice(0,2).map(p=>({text:p.name,ms:3000}))
 const bad=[{...a[0],tries:two},...a.slice(1)]
 assert.equal(discovery.validate(run(r,bad)),false)
})
test('variant only in Endless, rest untouched',()=>{
 for(const mode of ['daily','duel','war'])assert.throws(()=>deal({mode}))
 assert.throws(()=>deal({variant:'dive-3'}))
 assert.equal(dealDiscovery({seed:1,difficulty:'easy',locale:'en',mode:'endless'}).ids.length,1)
 assert.equal(dealDiscovery({seed:1,difficulty:'easy',locale:'en',mode:'endless',variant:'field-3'}).ids.length,1)
 const t={id:'nobody',edition:'discovery-1',mode:'endless',difficulty:'easy',seed:1,variant:DIVE}
 assert.ok(playableEdition(t)); assert.equal(playableEdition({...t,mode:'duel'}),false)
})
test('spacedDiscovery avoids recent dive prompts',()=>{
 const r=deal(),recent=r.ids.slice(0,3)
 const s=spacedDiscovery(4242,'easy','en',recent,DIVE)
 const ids=dealDiscovery({seed:s,difficulty:'easy',locale:'en',mode:'endless',variant:DIVE}).ids
 assert.ok(!ids.some(id=>recent.includes(id)))
 assert.equal(spacedDiscovery(4242,'easy','en',[]),4242)
})
