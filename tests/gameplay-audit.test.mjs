// Serial, low memory: node --max-old-space-size=256 --test --test-concurrency=1 tests/gameplay-audit.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {registry} from '../server/registry.ts'
import {audit,nobodyPools,nobodyMatches,perfectRoutes,scaleRoutes,launchDifferences,skillTable} from '../tools/gameplay-audit.mjs'

const row=(rows,prompt,locale,text)=>rows.find(r=>r.prompt===prompt&&r.locale===locale&&r.text===text)

test('Nobody Easy Endless deals one prompt from a pool of 12',()=>{
 const p=nobodyPools({boards:300})
 for(const l of ['en','bs']){
  assert.equal(p['endless-easy/'+l].promptsPerBoard,1)
  assert.equal(p['endless-easy/'+l].distinctFirstPrompts,12)
  assert.equal(p['endless-easy/'+l].distinctBoards,12)
 }
})

test('Nobody kitchen and Bosnian probes match the reported behaviour',()=>{
 const {rows}=nobodyMatches()
 for(const t of ['air fryer','tablespoon','salt','olive oil'])assert.equal(row(rows,'kitchen','en',t).accepted,false,t)
 assert.deepEqual([row(rows,'kitchen','en','plane').as,row(rows,'kitchen','en','plane').corrected],['Plate',true])
 assert.deepEqual([row(rows,'kitchen','en','spook').as,row(rows,'kitchen','en','spook').corrected],['Spoon',true])
 for(const t of ['džezva','dzezva','fildžan'])assert.equal(row(rows,'kitchen','bs',t).accepted,false,t)
 for(const t of ['saz','frula','diple'])assert.equal(row(rows,'instruments','bs',t).accepted,false,t)
 assert.equal(row(rows,'instruments','bs','sargija').as,'Šargija')
})

test('Legacy Scale midpoint scores 79–100; sight-1 midpoint does not track the answer',()=>{
 const s=scaleRoutes({boards:200})
 const legacy=s['war-medium/legacy'],sight=s['war-medium/sight-1']
 assert.ok(legacy.tiers.fixedMidpoint.min>=79&&legacy.tiers.fixedMidpoint.max<=100,JSON.stringify(legacy.tiers.fixedMidpoint))
 assert.equal(legacy.midpointWithinQuarterOctavePct,100)
 assert.ok(sight.tiers.fixedMidpoint.mean<40,JSON.stringify(sight.tiers.fixedMidpoint))
 assert.equal(sight.tiers.truthReachable.min,100)
 assert.equal(legacy.invalid+sight.invalid,0)
})

test('Perfect fixed gesture clears 42 on most medium war boards and replays identically',()=>{
 const a=perfectRoutes({boards:150,tiers:['fixed','supplied']}),b=perfectRoutes({boards:150,tiers:['fixed','supplied']})
 assert.deepEqual(a,b)
 assert.ok(a['war-medium'].tiers.fixed.above42Pct>=80,JSON.stringify(a['war-medium'].tiers.fixed))
 assert.equal(a['war-medium'].tiers.supplied.min,100)
})

test('Guest plain Endless Scale deals a practice start; a keyed backend ticket does not',()=>{
 const {scale}=launchDifferences({boards:100})
 assert.equal(scale.guestPractice,100)
 assert.equal(scale.pieceDiffers,0)
 assert.ok(scale.startDiffers>=95)
 assert.equal(scale.backendKeyedUsesPractice,false)
})

test('Skill table covers all 8 games with ordered floors and ceilings',()=>{
 const t=skillTable({boards:20,routes:['endless-easy']})
 assert.equal(Object.keys(t).length,8)
 for(const [k,v] of Object.entries(t))assert.ok(v.tiers.supplied.mean>=v.tiers.random.mean,k)
})

test('Edition hooks reach the registry and unknown editions are refused',()=>{
 assert.throws(()=>audit({boards:5,edition:{perfect:'not-an-edition'},sections:['perfect']}),/unknown_edition/)
 const custom={...registry,nobody:registry.nobody}
 assert.equal(audit({boards:5,registry:custom,sections:['nobodyPools']}).sections.nobodyPools['endless-easy/en'].distinctFirstPrompts<=12,true)
 assert.throws(()=>audit({boards:0}),RangeError)
})
