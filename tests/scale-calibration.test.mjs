import test from 'node:test'
import assert from 'node:assert/strict'
import {RULES,STRATEGIES,LEVELS,deal,fit,leak,rulesFor,stampFor} from '../tools/scale-calibration.mjs'
import {scale,chain} from '../packages/game-core/scale.ts'
import {scalePractice} from '../packages/game-core/scalePresentation.ts'
import {rng} from '../packages/game-core/common.ts'

const input=(round,guess)=>({round,moves:{guess},elapsedMs:5000})

test('both rule sets deal the same piece and reference from the same seed',()=>{
 for(const d of LEVELS){
  const a=deal('legacy','hold',d,2000),b=deal('sight-1','hold',d,2000)
  assert.ok(a.every((r,i)=>r.seed===b[i].seed&&r.round.piece===b[i].round.piece&&r.round.reference===b[i].round.reference),d)
 }
 const train=new Set(deal('legacy','train','hard',3000).map(r=>r.seed))
 assert.equal(deal('legacy','hold','hard',3000).filter(r=>train.has(r.seed)).length,0,'held-out seeds are never trained on')
})

test('every strategy submits an input the real plugin accepts, and the expert scores 100',()=>{
 for(const rule of Object.keys(RULES)){
  const plugin=RULES[rule].plugin
  for(const {seed,round} of deal(rule,'hold','hard',300)){
   const t=RULES[rule].track(round)
   for(const [name,S] of Object.entries(STRATEGIES))for(const p of S.params.slice(0,101)){
    const param=S.perUnit?{cm:p,m:p,km:p}[t.unit]:p
    const guess=S.guess(round,t,rng(seed),param)
    assert.ok(plugin.validate(input(round,guess)),rule+' '+name+' '+p+' '+guess+' on '+chain[round.piece].id)
   }
   assert.equal(plugin.score(input(round,STRATEGIES.expert.guess(round,t))),100,rule+' expert '+chain[round.piece].id)
  }
 }
 assert.equal(STRATEGIES.position.params.length,101)
 assert.ok(RULES.legacy.plugin===scale&&RULES['sight-1'].plugin===scalePractice)
})

test('the sight-1 start leaks nothing about the piece; the legacy start does',()=>{
 const l=leak(10000)
 assert.equal(l.startDependsOnlyOnSeedAndUnit.moved,0)
 // Within three standard errors of no correlation for each unit's sample.
 for(const u of ['cm','m']){const {n,corr}=l.startVsTruth['sight-1'][u];assert.ok(Math.abs(corr)<3/Math.sqrt(n),u+' '+corr+' n='+n)}
 for(const u of ['cm','m'])assert.ok(l.startVsTruth.legacy[u].corr>.9,u)
 assert.ok(Math.abs(l.untouchedVsForeignStart.own-l.untouchedVsForeignStart.foreign)<2)
 assert.deepEqual(l.untouchedVsForeignStart.positionRange.map(x=>Math.round(x*10)/10),[.2,.8])
 // The remaining leak is the pool: one km answer.
 assert.equal(l.units.km.distinctTruths,1)
})

test('held-out blind results: legacy is solved, sight-1 is not, and the run is deterministic',()=>{
 const T=deal('legacy','train','hard',800),H=deal('legacy','hold','hard',800)
 const legacy=fit('legacy','unitConstant',T,H)
 assert.equal(legacy.hold.over42,100);assert.equal(legacy.hold.at80,100)
 assert.deepEqual(fit('legacy','unitConstant',T,H).hold,legacy.hold)
 const ST=deal('sight-1','train','hard',800),SH=deal('sight-1','hold','hard',800)
 for(const name of ['position','untouched','startScaled','unitConstant','referenceAware']){
  const f=fit('sight-1',name,ST,SH,s=>s.filter(x=>x>42).length)
  assert.ok(f.hold.over42<45&&f.hold.mean<40,name+' '+JSON.stringify(f.hold))
 }
})

test('rules follow the ticket: history, stored results and archived links keep legacy',()=>{
 const from='2027-01-04',at=d=>Date.parse(d+'T00:00:00Z'),A={rev:'sight-1',fromDay:from}
 // Unstamped tickets of any age or kind, archived links included, are legacy forever.
 for(const t of [{id:'scale',mode:'daily'},{id:'scale',mode:'war',kind:'war'},{id:'scale',archive:true,day:'2026-12-31'},{id:'scale',kind:'duel'}])
  assert.equal(rulesFor(t,A),'legacy')
 assert.equal(rulesFor({id:'scale',scaleRev:'sight-1'},A),'sight-1')
 assert.equal(rulesFor({id:'scale',scaleRev:'sight-2'},A),'refuse')
 assert.equal(rulesFor({id:'top'},A),undefined)
 // Ranked kinds switch on a whole UTC day; the last millisecond before stays legacy.
 for(const kind of ['daily','war','raid','duel']){
  assert.equal(stampFor(kind,at(from)-1,A),undefined,kind)
  assert.equal(stampFor(kind,at(from),A),'sight-1',kind)
 }
 assert.equal(stampFor('daily',Date.now(),{rev:'sight-1',fromDay:null}),undefined,'no activation day, no ranked change')
 assert.equal(stampFor('endless',0,A),'sight-1')
 // A stored legacy result re-scores the same after activation: its ticket carries no stamp.
 const [{round}]=deal('legacy','hold','medium',1),guess=round.start
 const stored={ticket:{id:'scale',mode:'daily'},score:scale.score(input(round,guess))}
 const plugin=RULES[rulesFor(stored.ticket,A)].plugin
 assert.equal(plugin.score(input(round,guess)),stored.score)
})
