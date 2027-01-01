import test from 'node:test'
import assert from 'node:assert/strict'
import {calendar,dailyRound,describe,measure,simulate,summarize} from '../tools/daily-exposure.mjs'
import {dailySeed,ids} from '../packages/game-core/common.ts'
import {scale} from '../packages/game-core/scale.ts'
import {ALMANAC_VERSION,nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'

test('inclusive UTC calendar crosses leap day and rejects rollover or unbounded inputs',()=>{
 const dates=calendar('2027-01-01','2031-12-31')
 assert.equal(dates.length,1826)
 assert.deepEqual(dates.slice(423,426),['2028-02-28','2028-02-29','2028-03-01'])
 assert.equal(dates.at(-1),'2031-12-31')
 assert.throws(()=>calendar('2027-02-29','2027-03-01'))
 assert.throws(()=>calendar('2028-02-29','2028-02-28'))
 assert.throws(()=>calendar('2027-01-01','2033-01-01'))
 assert.throws(()=>dailyRound('scale','2027-03-01','de'))
})

test('slots count once per current occurrence, never because of another slot today',()=>{
 const rows=[['a','a'],['a','b'],['b','a'],['a','c']]
 const m=measure(rows)
 assert.deepEqual([m.unique,m.sets,m.orders,m.slots,m.repeats,m.any,m.all],[3,3,4,8,4,3,1])
 assert.deepEqual([m.newSetHits,m.oldSetRepeats,m.oldSetSlots,m.oldSetPct],[2,2,2,100])
 assert.equal(m.fullPct,null)
 assert.equal(m.frequency.max,5)
 assert.equal(m.gaps.max,0)
 assert.equal(m.longest,3)
 assert.throws(()=>measure([]))
 assert.throws(()=>measure([[]]))
 assert.throws(()=>measure(rows,0))
})

test('day seven is inclusive, day eight is stale, and a new combination can be all recent',()=>{
 const rows=[['a','b'],['c'],['d'],['e'],['f'],['g'],['h'],['a','c'],['b']]
 const m=measure(rows)
 assert.deepEqual([m.repeats,m.fullRepeats,m.fullSlots,m.fullPct],[2,2,3,66.667])
 assert.equal(m.known,3)
 assert.equal(m.newSetHits,2)
 assert.equal(m.oldSetPct,null)
 assert.equal(m.gaps.max,7)
 assert.equal(m.adjacent,0)
 assert.equal(m.all,1)
})

test('registry deals match local medium Daily selection and dated empty observations',()=>{
 const date='2028-02-29',locale='sr'
 for(const [game,plugin] of [['scale',scale],['lockpick',lockpick],['nobody',nobody]]){
   const b=dailyRound(game,date,locale)
   const ordinary=plugin.generate(dailySeed(game,date),'medium',locale,'daily')
   if(game==='nobody'){
     assert.deepEqual(b.ids,ordinary.ids)
     assert.equal(b.snapshot.cutoffMs,Date.parse(date))
     assert.deepEqual(b.ids.map(id=>b.snapshot.counts[id]),[{}, {}, {}, {}, {}])
   }else assert.deepEqual(b,ordinary)
 }
 const b=dailyRound('line',date,locale)
 const flip=i=>b.cols*b.rows-1-i
 const transformed={...b,waypoints:b.waypoints.map(flip).reverse(),walls:b.walls.map(edge=>edge.map(flip).reverse())}
 assert.deepEqual(describe('line',b).items,describe('line',transformed).items)
})

test('6888fc9 Daily exposure across all four languages, 2027–31',()=>{
 const report=simulate()
 assert.equal(report.result.length,4*ids.length)
 const expected={
   nobody:[25,7214],lockpick:[50,243,69,184,67,200,69,188],
   scale:[22,513],touchdown:[32,392],lasso:[33,4450,33,4443,33,4407,33,4441],
   line:[1792,2],perfect:[5,5464],top:[4716,650]
 }
 for(const {game,locale,windows,coverage} of report.result){
   const i=['en','bs','hr','sr'].indexOf(locale)
   const values=expected[game],start=values.length===2?0:2*i
   assert.deepEqual(Object.keys(windows),['7','30','365','1826'])
   const {primary:p,layers,signals,mix}=windows[1826]
   assert.deepEqual([p.unique,p.repeats],values.slice(start,start+2),game+' '+locale)
   assert.equal(p.oldSetRepeats+p.newSetHits,p.repeats)
   assert.equal(p.fullRepeats,p.repeats-windows[7].primary.repeats)
   if(coverage)assert.equal(coverage.size,p.unique)
   if(game==='nobody'){
     assert.deepEqual([p.slots,p.sets,p.orders,p.fullRepeats,p.all],[9130,1791,1825,7200,542])
     assert.deepEqual([coverage.day100,coverage.completeMonths],[23,1756])
     assert.equal(layers.examples.unique,25)
     assert.deepEqual(mix.tier,{medium:5493,easy:3637})
     assert.equal(mix.topic.geography,4405)
     assert.ok(signals.afterMonth.mean>98)
   }
   if(game==='lasso')assert.equal(layers.quartet.repeats,[61,32,33,38][i])
   if(game==='lockpick')assert.ok(signals.meanCandidates.mean>1)
 }
})

const stamped={almanac:true}
test('only Nobody is stamped, within the configured UTC window',()=>{
 const day='2028-02-29'
 for(const game of ids.filter(id=>id!=='nobody')){
   assert.deepEqual(dailyRound(game,day,'bs',stamped),dailyRound(game,day,'bs'))
 }
 for(const date of ['2026-12-31','2032-01-01']){
   assert.throws(()=>simulate(date,date,['nobody'],['en'],stamped),/Outside Almanac/)
   assert.throws(()=>dailyRound('nobody',date,'en',stamped))
 }
 const b=dailyRound('nobody',day,'sr',stamped)
 assert.equal(b.version,ALMANAC_VERSION)
 assert.equal(b.day,day)
 assert.equal(b.snapshot.cutoffMs,Date.parse(day))
 const row=describe('nobody',b)
 assert.deepEqual(row.items,b.ids)
 const missed=b.ids.map((_,i)=>nobodyResult(b,i,null).missed)
 assert.deepEqual(row.layers.shownQid,missed.flat().map(x=>x.qid))
 assert.deepEqual(row.layers.firstExample,missed.map(list=>list[0].qid))
 assert.ok(missed.some((list,i)=>list[0].hands>nobodyPanel(b,i).picks[0].hands))

 // Force one same-day collision of each kind. No previous day exists.
 row.layers.family[1]=row.layers.family[0]
 row.eligible[1][0]=row.eligible[0][0]
 const {overlap,warnings}=summarize([row])
 assert.deepEqual([overlap.familyCollisions,overlap.qidCollisions,overlap.recent],[1,1,0])
 assert.ok(warnings.includes('same-day-collision'))
})

test('Almanac registry schedule, timeout reveals and validated first-example recall in all locales',()=>{
 const report=simulate(undefined,undefined,['nobody'],undefined,stamped)
 assert.equal(report.result.length,4)
 for(const [i,{sequenceHash,coverage,windows}] of report.result.entries()){
   assert.equal(sequenceHash,2911837580)
   assert.deepEqual(Object.values(windows).map(({primary:p})=>[p.unique,p.repeats]),
     [[35,0],[44,18],[44,356],[44,1867]])
   assert.deepEqual([coverage.size,coverage.day90,coverage.day100,coverage.completeMonths],[44,10,15,1797])
   const {primary:p,layers:l,overlap:o,signals:s,mix,warnings}=windows[1826]
   assert.deepEqual([p.slots,p.sets,p.orders,p.all,p.adjacent,p.longest],[9130,1796,1825,20,0,29])
   assert.deepEqual([o.familyCollisions,o.qidCollisions],[0,0])
   assert.deepEqual([o.unique,o.memberships,o.recent],[2637,557158,121618])
   assert.deepEqual([l.family.unique,l.family.repeats],[18,7215])
   assert.deepEqual(mix.tier,{easy:3652,medium:3652,hard:1826})
   assert.deepEqual([l.easyPrompts.repeats,l.mediumPrompts.repeats,l.hardPrompts.repeats],[787,982,98])
   assert.deepEqual([mix.topic.games,mix.topic.language,mix.topic.sport],[261,314,310])
   assert.equal(l.examples.unique,[6935,6955,6945,6965][i])
   assert.equal(l.shownQid.slots,45650)
   assert.equal(l.shownQid.repeats,[3367,3370,3372,3381][i])
   assert.equal(windows[7].signals.recallPoints.mean,0)
   assert.equal(s.afterMonth.mean,[89.197,90.305,90.234,89.938][i])
   assert.equal(warnings.includes('recall-90'),i===1||i===2)
   assert.ok(warnings.includes('full-bank-within-month'))
 }
})
