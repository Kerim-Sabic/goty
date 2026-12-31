import test from 'node:test'
import assert from 'node:assert/strict'
import {relative,category,study} from '../tools/skill-lab.mjs'
import {ids} from '../packages/game-core/common.ts'
import {chain,meters,scale} from '../packages/game-core/scale.ts'

test('reference control uses only reference and category, reverses and clamps',()=>{
 for(const unit of ['cm','m','km']){
  const r=relative(.31,unit)
  assert.equal(r.at(0),r.lo)
  assert.equal(r.at(1),r.hi)
  assert.equal(r.at(.5),r.start)
  assert.equal(r.fine(r.start,164),r.start*2)
  assert.equal(r.fine(r.start,-164),r.start/2)
  assert.equal(r.drag(-100),r.lo)
  assert.equal(r.drag(100),r.hi)
  assert.equal(r.start,relative(.62,unit).start/2)
  assert.equal(category(unit).start,category(unit).at(.5))
 }
 assert.throws(()=>relative(0,'m'),RangeError)
 assert.throws(()=>relative(1,'mm'),RangeError)
})

test('every legal pair can reach the target, including canonical extreme jumps',()=>{
 let pairs=0
 for(const [piece,t] of chain.entries())for(const [reference,ref] of chain.entries()){
  const round={piece,reference,start:t.truth,mode:'daily'}
  if(!scale.validate({round,moves:{guess:t.truth},elapsedMs:5000}))continue
  pairs++
  const x=meters(t)
  for(const r of [relative(meters(ref),t.unit),category(t.unit)]){
   assert.ok(x>=r.lo&&x<=r.hi,t.id+' against '+ref.id)
   const f=Math.log(x/r.lo)/Math.log(r.hi/r.lo)
   assert.ok(Math.abs(r.at(f)/x-1)<1e-9)
  }
 }
 assert.ok(pairs>=chain.length)
})

test('paired replay is deterministic, includes censored attempts, and accounts for server clock floors',()=>{
 const days=32,lab=study(days)
 assert.deepEqual(study(days),lab)
 assert.throws(()=>study(-1),RangeError)
 assert.throws(()=>study(1.5),RangeError)
 assert.deepEqual(Object.keys(lab.games),ids)
 for(const [id,g] of Object.entries(lab.games)){
  assert.equal(g.edge.negativeTime.accepted,0)
  assert.equal(g.edge.zeroTime.aboveFloor,0)
  assert.equal(Object.keys(g.scores).length,7)
  assert.equal(g.unfinished.supplied,undefined)
  const n=days*Object.keys(g.content).length
  for(const [k,s] of Object.entries(g.scores)){
   const {wins,ties,losses}=g.vsFixed[k]
   assert.equal(wins+ties+losses,n)
   assert.equal(s.n,n,id)
   assert.ok(s.mean>=0&&s.mean<=100)
   assert.ok(s.p10<=s.median&&s.median<=s.p90)
  }
 }
 for(const [id,key] of Object.entries({top:'excess',line:'repeatedCell',lasso:'repeatedPull',touchdown:'outside',scale:'halfStep',perfect:'missing',nobody:'deadline'})){
  assert.equal(lab.games[id].edge[key].accepted,0,id)
 }
 assert.equal(lab.games.touchdown.edge.antimeridian.accepted,days)
 assert.equal(lab.games.lockpick.edge.sameWord.accepted,days)
 assert.equal(lab.games.line.unfinished.fixed,days)
 assert.equal(lab.rulers['relative.reachable'].mean,100)
 assert.equal(lab.rulers['category.reachable'].mean,100)
 assert.equal(lab.rulers['shipped.blind48'].mean,lab.games.scale.scores.fixed.mean)
 assert.equal(lab.recall.en.week1.n,7)
 assert.equal(lab.recall.en.days8to28.n,21)
 assert.equal(lab.recall.en.laterConcentrated200.n,4)
 assert.ok(lab.recall.en.laterConcentrated200.mean<lab.recall.en.later.mean)
 assert.equal(lab.rulers['linearRef.unchanged'].mean,lab.rulers['relative.unchanged'].mean)
 assert.ok(lab.rulers['relative.fineTwoPixelOvershoot'].mean>lab.rulers['relative.twoPixelOvershoot'].mean)
 for(const g of ['nobody','lockpick','lasso'])assert.deepEqual(Object.keys(lab.games[g].localeMeans),['en','bs','hr','sr'])
 assert.equal(Object.values(lab.fixedCraft).reduce((s,x)=>s+x.n,0),3*days)
})
