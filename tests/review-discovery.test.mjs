import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewDisputes,reviewJson} from '../tools/review-discovery.mjs'
import {decide,discoveryCatalog,discoveryMatch,DISCOVERY} from '../packages/game-core/rare.ts'
import {discoveryReportKey} from '../packages/game-core/playEdition.ts'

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

test('stored prompt keys and device records use the same vocabulary without offering future answers',()=>{
 const row=(variant,prompt='instruments',text='Qanun')=>({...fixture(prompt,text),variant})
 const saved={prompt:'d1.field-2.instruments',locale:'en',time:100,text:'Qanun'}
 const probe=[fixture('instruments','Qanun'),row('field-1'),row('field-2'),saved,
    row('field-2','instruments','bisernica'),row('field-2','elements','no'),row('field-2','elements','No'),
    row('field-4'),{...saved,variant:'field-1'},{...saved,edition:DISCOVERY},{...saved,prompt:'d1.field-4.instruments'},
    row('field-1','kitchen','kuvalo'),{...saved,prompt:'d1.instruments'}]
 const results=reviewJson(JSON.stringify(probe))
 assert.deepEqual(results.map(x=>x.reason),['unlisted','unlisted','listed','listed','confirmation-only','confirmation-only',
  'listed','other-variant','malformed','malformed','other-variant','listed','unlisted'])
 assert.deepEqual(results[3],{...results[2],index:3})
 assert.equal(results[3].entry.qid,'wl:qanun')
 const kits=reviewDisputes([fixture('balkan_music','drum kit'),row('field-1','balkan_music','drum kit'),
  row('field-2','balkan_music','drum kit')])
 assert.deepEqual(kits.map(x=>x.reason),['listed','excluded','excluded'])
 assert.equal(results[4].entry.qid,'Q1423158')
 assert.equal(results[5].entry.qid,results[6].entry.qid)
 assert(!JSON.stringify(results.slice(0,2)).includes('wl:qanun'))
 assert.doesNotMatch(JSON.stringify(results),/"(?:text|time|score|edition|user)":/)
})

const dive=(...args)=>({...fixture(...args),variant:'dive-1'})
const stored=({prompt,variant,locale,text,time})=>({prompt:discoveryReportKey(prompt,variant),locale,text,time})

test('Oddsea keeps its own stamp while both report shapes resolve field-3 names, aliases and forms',()=>{
 const examples=[
  ['workshop','digital multimeter','en','alias','wl:multimeter','Multimeter'],
  ['workshop','klještima','bs','form','wl:pliers','Kliješta'],
  ['bicycle','Traka za obruč','hr','exact','wl:rim_tape','Traka za obruč'],
  ['freshwater_fish','укљева','sr','alias','wl:bleak','Уклија'],
 ]
 for(const [prompt,text,locale,kind,qid,label] of examples){
  const row=dive(prompt,text,locale)
  assert.equal(stored(row).prompt,'d1.dive-1.'+prompt)
  const [device,exported,field]=reviewJson(JSON.stringify([row,stored(row),{...row,variant:'field-3'}]))
  assert.equal(device.reason,'listed')
  assert.equal(device.variant,'dive-1')
  const next={...row,variant:'dive-2'}
  const reviewed=reviewJson(JSON.stringify([next,stored(next)]))
  for(const item of reviewed){
    assert.equal(item.variant,'dive-2')
    assert.deepEqual(item.entry,device.entry)
  }
  assert.equal(device.matcher,kind)
  assert.deepEqual(device.entry,{category:prompt,qid,label})
  assert.equal(discoveryMatch(prompt,text,locale,row.variant)?.qid,qid)
  assert.deepEqual(exported,{...device,index:1})
  assert.deepEqual(field,{...device,index:2,variant:'field-3'})
 }
})

test('Oddsea uses the same scoped index for cross-references, confirmations and context',()=>{
 const rows=[dive('kitchen','multimeter'),dive('workshop','multimeter probe'),dive('workshop','multimetre'),
  dive('instruments','bisernica'),dive('balkan_music','drum kit'),dive('countries','Congo')]
 const results=reviewDisputes(rows.map(stored))
 assert.deepEqual(results.map(r=>r.reason),['outside-prompt','unlisted','confirmation-only',
  'confirmation-only','excluded','ambiguous'])
 assert.ok(results[0].hits.some(h=>h.category==='workshop'&&h.qid==='wl:multimeter'))
 assert.ok(results[1].context.some(h=>h.qid==='wl:multimeter'))
 assert.equal(results[2].entry.qid,'wl:multimeter')
 assert.equal(results[3].entry.qid,'Q1423158')
 for(const {prompt,text,locale,variant} of rows)assert.equal(discoveryMatch(prompt,text,locale,variant),null)
 // A warmed dive index must not expand older tickets in the same batch.
 const earlier=rows.slice(0,3).flatMap(({variant,...base})=>[base,{...base,variant:'field-1'},{...base,variant:'field-2'}])
 const history=reviewDisputes(earlier)
 assert.ok(history.every(r=>r.reason==='unlisted'&&r.context.length===0))
 assert.doesNotMatch(JSON.stringify(history),/multimeter/)
 assert.deepEqual(reviewDisputes(rows),results)
})

test('Oddsea rejects unknown or mixed stamps and keeps private fields out of triage',()=>{
 const row=dive('workshop','privateword'),saved=stored(row)
 const {edition,...unstamped}=row
 const rows=[unstamped,{...row,edition:'discovery-2'},{...row,variant:'dive-3'},
  {...saved,prompt:'d1.dive-3.workshop'},{...saved,edition},{...saved,variant:'dive-1'},
  {...row,variant:null},{...row,user:'private-id'},{...saved,prompt:'d1.dive-1.secretprompt'},
  {...saved,text:'private@example.org'},{...row,text:'0123456789'},dive('physics','Curie'),saved]
 const results=reviewJson(JSON.stringify(rows))
 const skips=['unstamped','other-edition','other-variant','other-variant','malformed','malformed',
  'other-variant','malformed','unknown-prompt','filtered','filtered']
 assert.deepEqual(results.slice(0,skips.length),skips.map((reason,index)=>({index,reason})))
 assert.equal(results.at(-2).reason,'identity-review')
 assert.equal(results.at(-1).reason,'unlisted')
 assert.doesNotMatch(JSON.stringify(results),/private|secretprompt|0123456789|1800000000000|curie|"(?:text|time|edition|score|accept|user)":/i)
})
