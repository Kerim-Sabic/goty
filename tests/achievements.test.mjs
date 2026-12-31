import test from 'node:test'
import assert from 'node:assert/strict'
import {init,reward} from '../packages/game-core/progress.ts'
import {settleSeason,mayWear,worn,frontierScore,takeIsland,goals,hasPlus,hasPass} from '../packages/game-core/achievements.ts'
import {seasonSku} from '../packages/game-core/seasons.ts'
import {reviewedRoster} from '../packages/game-core/nobody.ts'
import {tiers} from '../packages/game-core/catalog.ts'
test('solo map requires a strict win, never loses a record to a lower score',()=>{
 let records={}
 for(const [i,baseline] of goals.entries()){
  assert.equal(frontierScore(i,records),baseline)
  for(const n of [0,baseline-1,baseline])assert.equal(takeIsland(i,records,n),records)
  records=takeIsland(i,records,baseline+1)
  assert.equal(frontierScore(i,records),baseline+1)
  assert.equal(takeIsland(i,records,baseline),records)
  assert.throws(()=>takeIsland(i,records,101))
 }
})
test('season XP, earned pin persistence, refund and roster-specific daily prizes',()=>{
 const world={start:Date.parse('2026-12-30'),awards:[{day:20800,members:['A']},{day:20801,members:['B']}]}
 const pass=seasonSku(world.start)
 let s=init()
 s.keepsakes=settleSeason(s,world,'A')
 assert.ok(!mayWear(s,1)&&mayWear(s,-20800)&&!mayWear(s,-20801))
 for(let i=0;i<35;i++)s=reward(s,{game:'scale',mode:'endless',score:100,day:'2026-12-31',seed:i,ms:3520})
 s.keepsakes=settleSeason(s,world,'A')
 assert.equal(s.keepsakes.xp,2450)
 assert.equal(tiers.length,40)
 for(const tier of tiers)assert.equal(mayWear(s,tier.id),tier.free)
 // An undated pass opens nothing. The dated pass of this season opens every tier reached.
 s.owned=['deluxe','season','plus-month']
 for(const tier of tiers)assert.equal(mayWear(s,tier.id),tier.free)
 s.owned=[pass,'plus-month']
 s.keepsakes.pin=5
 assert.ok(hasPlus(s)&&hasPass(s,world.start)&&worn(s)?.id===5)
 for(const tier of tiers)assert.equal(mayWear(s,tier.id),true)
 s.owned=[];assert.equal(worn(s),undefined)
 s.keepsakes.pin=40
 s.keepsakes=settleSeason(s,{...world,start:world.start+28*86400000},'A')
 assert.equal(s.keepsakes.xp,0)
 assert.equal(worn(s).id,40)
 // The pass of the finished season still opens what that season reached.
 s.owned=[pass];s.keepsakes.pin=5
 assert.equal(worn(s).id,5)
})
test('approved corrections start tomorrow, have a locale, can expire and never override another answer',()=>{
 const sample={prompt:'flightless',locale:'en',from:'2027-01-02',until:'2027-01-04',qid:'Q17592',text:'wild desert runner'}
 const check=(d,l='en')=>reviewedRoster('flightless',l,d,[sample]).find(a=>a.qid===sample.qid).aliases?.includes(sample.text)??false
 assert.equal(check('2027-01-01'),false)
 assert.equal(check('2027-01-02'),true)
 assert.equal(check('2027-01-03','hr'),false)
 assert.equal(check('2027-01-04'),false)
 for(const text of ['emu','Congo'])assert.throws(()=>reviewedRoster('flightless','en','2027-01-02',[{...sample,text}]))
})
