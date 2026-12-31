// Only the private practice board uses these goals and marks.
import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,solveTest,evaluateRound,validate,evaluateTest,evaluateCircle} from '../packages/game-core/perfect.ts'
import {generatePrecision,precisionEvaluation,precisionReview,precisionScore,gradePrecision,circleFit} from '../packages/game-core/precision.ts'
import {threshold} from '../tools/perfect-threshold.mjs'

test('practice is deterministic, varied and isolated from the original deal',()=>{
  const goals=new Set(),kinds=new Set()
  for(let seed=1;seed<=1000;seed++)for(const calm of [true,false]){
    const {source,tests}=generatePrecision(seed,calm)
    assert.deepEqual(generatePrecision(seed,calm),{source,tests})
    assert.deepEqual(source,generate(seed,'medium','en','endless',calm?'calm':undefined))
    assert.deepEqual(tests.map(t=>t.kind),source.tests.map(t=>t.kind))
    assert.equal(new Set(tests.map(t=>t.kind)).size,3)
    for(const [i,t] of tests.entries()){
      kinds.add(t.kind)
      if(t.kind==='stopwatch'){
        assert.ok(!calm && t.hideAfterMs===1250 && t.targetMs>=2000 && t.targetMs<=12000 && t.targetMs%500===0)
        goals.add(t.targetMs)
        assert.equal(source.tests[i].targetMs,7000)
      }
      if(t.kind==='circle'){
        const r=t.targetRadius
        assert.ok(r>=.20 && r<=.29)
        for(const p of Object.values(t.guideCenter)) assert.ok(p-r>=.04499 && p+r<=.95501)
      }
      if(t.kind==='angle'||t.kind==='color')assert.deepEqual(t.targetDeg??t.target,source.tests[i].targetDeg??source.tests[i].target)
    }
  }
  assert.equal(goals.size,21)
  assert.equal(kinds.size,5)
})

test('all three crafts agree with the final mark, including Calm, zeroes and ties',()=>{
  for(let seed=1;seed<=150;seed++)for(const calm of [true,false]){
    const {source,tests}=generatePrecision(seed,calm)
    const moves={calm,tests:tests.map(solveTest)}
    const review=precisionReview(seed,calm,moves)
    assert.equal(review.score,100)
    for(const [i,t] of tests.entries()){
      assert.deepEqual(precisionEvaluation(t,moves.tests[i]),review.marks[i])
      const old={round:source,moves:{calm,tests:source.tests.map(solveTest)},elapsedMs:30000}
      assert.equal(evaluateRound(old).score,100)
      if(t.kind==='stopwatch'&&t.targetMs!==7000)assert.ok(!validate({...old,round:{...source,tests}}))
    }
    assert.equal(precisionReview(seed,!calm,moves),null)
    assert.equal(precisionReview(seed,calm,{calm,tests:moves.tests.slice(1)}),null)
    assert.equal(precisionReview(seed,calm,{calm,tests:moves.tests.toReversed()}),null)
  }
  assert.equal(precisionScore(0,100,100),50)
  assert.equal(precisionScore(100,0,100),50)
  assert.equal(precisionScore(52,52,95),63)
  assert.equal(precisionScore(30,50,60),43)
  assert.equal(precisionScore(30,50,59),42)
  assert.equal(precisionScore(68,82,100),80)
  assert.equal(precisionScore(68,81,100),79)
})

test('a smooth loop can miss its guide and a late stop is worth less than an exact one',()=>{
  const circle={kind:'circle',guideCenter:{x:.3,y:.4},minRadius:.14,targetRadius:.24}
  const miss=precisionEvaluation(circle,solveTest({...circle,guideCenter:{x:.7,y:.6}}))
  assert.equal(miss.score,0)
  assert.ok(miss.roundness>=99 && miss.guideMiss>1)
  const clock={kind:'stopwatch',targetMs:10500,hideAfterMs:1250}
  const tries=[10500,10600,10800,11000,11200,11500,12000,13000].map(stoppedMs=>precisionEvaluation(clock,{kind:'stopwatch',stoppedMs}).score)
  assert.equal(tries[0],100)
  assert.equal(tries.at(-1),0)
  assert.deepEqual(tries,tries.toSorted((a,b)=>b-a))
})

test('the feedback chip and a replay agree on an off-centre stroke and all other crafts',()=>{
  const kinds=new Set()
  for(let seed=1;seed<=150;seed++){
    for(const t of generatePrecision(seed,false).tests){
      const move=solveTest(t)
      if(t.kind==='circle'){
        for(const p of move.points)p.x+=.047
      }else if(t.kind==='stopwatch')move.stoppedMs+=730
      else if(t.kind==='angle')move.angleDeg=Math.max(1,t.targetDeg-10)
      else if(t.kind==='color')move.guess={...move.guess,h:(move.guess.h+20)%360}
      else move.a={...move.a,y:move.a.y+.05}
      const original=evaluateTest(t,move,'medium')
      const grade=gradePrecision(t,original)
      assert.deepEqual(grade,precisionEvaluation(t,move))
      assert.ok(grade.score>=0&&grade.score<=100)
      if(t.kind==='circle'){
        assert.ok(grade.guideMiss>.15 && grade.guideMiss<.24)
        assert.equal(grade.score,Math.round(original.score*circleFit(grade.guideMiss)))
        assert.deepEqual(original,evaluateCircle(t,move,'medium'))
      }
      kinds.add(t.kind)
    }
  }
  assert.equal(kinds.size,5)
  assert.equal(circleFit(0),1)
  assert.equal(circleFit(.46),0)
  assert.equal(circleFit(3),0)
  assert.throws(()=>gradePrecision({kind:'angle'},{kind:'slice'}),/Wrong craft/)
})

test('the threshold learner uses complete boards and scores a separate sample',()=>{
  for(const calm of [false,true]){
    const {policies:{average,gate,high},noisy}=threshold('practice',calm,45,1000,2)
    assert.ok(gate.train.over42>=average.train.over42)
    assert.ok(high.train.at80>=average.train.at80)
    assert.ok(noisy.over42>90 && noisy.at80>55)
    assert.ok(gate.held.over42<16 && high.held.at80<4)
    assert.equal('stopwatch' in gate.p,!calm)
  }
})
