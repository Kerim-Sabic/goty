import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewDisputes,reviewJson} from '../tools/review-discovery.mjs'
import {decide,discoveryCatalog,discoveryMatch,DISCOVERY} from '../packages/game-core/rare.ts'

const fixture=(prompt,text,locale='en')=>({prompt,text,locale,time:1800000000000,edition:DISCOVERY})
const check=(...args)=>reviewDisputes([fixture(...args)])[0]

test('matches current localized names, aliases and explicit forms',()=>{
 for(const [word,locale,kind] of [['Spoon','en','exact'],['kasika','bs','exact'],['žlica','hr','exact'],
    ['Кашика','sr','exact'],['dzezva','en','alias'],['spoons','en','form']]){
  const result=check('kitchen',word,locale)
  assert.equal(result.reason,'listed')
  assert.equal(result.matcher,kind)
  assert.equal(result.entry.qid,discoveryMatch('kitchen',word,locale).qid)
 }
})

test('single suggestion, exclusion, bad near misses and ambiguity stay separate',()=>{
 const correction=check('kitchen','sopon')
 assert.equal(correction.reason,'confirmation-only')
 assert.equal(correction.entry.qid,'Q81895')
 for(const text of ['olive oil','the salt','sol','plane','spook','маслиново уље']){
  assert.deepEqual(check('kitchen',text),{index:0,prompt:'kitchen',locale:'en',matcher:'invalid',reason:'excluded'})
 }
 assert.equal(check('kitchen','soon').reason,'blocked')
 assert.equal(check('countries','Congo').reason,'ambiguous')
})

test('scope, cross-category conflicts and vocabulary gaps never yield a match',()=>{
 const rows=[fixture('cake','vanilla bean'),fixture('strings','flute'),fixture('kitchen','sheep'),
  fixture('workshop','hammer drill'),fixture('workshop','moonbeam'),fixture('kitchen','sopon')]
 const noMatch=()=>rows.forEach(({prompt,text,locale})=>assert.equal(discoveryMatch(prompt,text,locale),null))
 noMatch()
 const before=JSON.stringify(discoveryCatalog)
 const results=reviewJson(JSON.stringify(rows))
 const [shared,outside,conflict,near,unknown]=results
 assert.equal(shared.reason,'check-wording')
 assert.equal(shared.entry.qid,'wl:vanilla')
 assert.ok(shared.hits.some(h=>h.category==='spices'&&h.qid===shared.entry.qid))
 assert.equal(outside.reason,'outside-prompt')
 assert.ok(outside.hits.some(h=>h.category==='instruments'&&h.label==='Flute'))
 assert.equal(conflict.reason,'conflict')
 assert.deepEqual(new Set(conflict.hits.map(h=>h.qid)),new Set(['Q2934','wl:sheep']))
 assert.equal(check('horned_animals','sheep').conflictingElsewhere,true)
 assert.equal(near.reason,'unlisted')
 assert.ok(near.context.some(h=>h.label==='Drill'))
 assert.ok(near.context.some(h=>h.label==='Hammer'))
 assert.deepEqual(unknown.context,[])
 for(const [i,r] of results.entries()){
  assert.equal(r.matcher,decide(rows[i].prompt,rows[i].text,'en').kind)
  assert.ok(!('score' in r||'accept' in r))
 }
 assert.deepEqual(reviewDisputes(rows),results)
 assert.equal(JSON.stringify(discoveryCatalog),before)
 noMatch()
})

test('mixed local queue keeps indices, omits metadata and skips unsafe inputs',()=>{
 const {edition,...old}=fixture('kitchen','Spoon')
 const rows=[old,{...old,edition:'other-private'},null,{...old,locale:'xx'},fixture('unknownxyz','Spoon'),
  fixture('kitchen','private@example.org'),fixture('cake','123456789'),fixture('workshop','Secretword'),
  {...old,extra:'private'},fixture('physics','Curie'),{...old,time:-1},fixture('kitchen','x'.repeat(65))]
 const results=reviewJson('\uFEFF'+JSON.stringify(rows))
 assert.deepEqual(results.map(r=>r.index),rows.map((_,i)=>i))
 assert.deepEqual(results.map(r=>r.reason),['unstamped','other-edition','malformed','malformed','unknown-prompt',
  'filtered','filtered','unlisted','malformed','identity-review','malformed','filtered'])
 assert.doesNotMatch(JSON.stringify(results),/private|unknownxyz|123456789|secretword|1800000000000|curie|"(?:text|time|edition)"/i)
 assert.throws(()=>reviewJson('secretword'),/^Error: Invalid fixture JSON$/)
 assert.throws(()=>reviewJson(' '.repeat(524289)),/size/)
 assert.throws(()=>reviewJson('{}'),/500/)
 assert.throws(()=>reviewDisputes(Array(501).fill(old)),/500/)
 assert.equal(reviewDisputes(Array(500).fill(old)).length,500)
})
