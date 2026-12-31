// Practice-only Perfect study (tools/perfect-study.mjs): variant fields, scoring rules and a small held-out run.
import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateTest, fitCircle, generate, solveTest} from '../packages/game-core/perfect.ts'
import {STUDY, honest, scoreTest, shown, study, variantOf} from '../tools/perfect-study.mjs'

const rounds = Array.from({length: 400}, (_, i) => generate(1000 + i, ['easy', 'medium', 'hard'][i % 3], 'en', 'endless'))

test('variant fields: announced goal 2-12 s in 0.5 s steps, a guide that fits a 288 px slate, deterministic', () => {
  for (const round of rounds) {
    const v = variantOf(round)
    assert.deepEqual(variantOf(round), v)
    assert.ok(v.goalMs >= 2000 && v.goalMs <= 12000 && v.goalMs % 500 === 0)
    assert.ok(v.guide.r >= .16 && v.guide.x - v.guide.r >= .02 && v.guide.x + v.guide.r <= .98 && v.guide.y - v.guide.r >= .02 && v.guide.y + v.guide.r <= .98)
    assert.ok(v.guide.r * 288 >= 46, 'guide radius at least 46 px on a 320 px screen')
  }
  assert.ok(new Set(rounds.map(r => variantOf(r).goalMs)).size === 21, 'every goal is dealt')
})

test('live scores are untouched; the variant keeps formulas and changes only goal, guide fit and colour tolerance', () => {
  for (const round of rounds.slice(0, 120)) {
    const v = variantOf(round)
    for (const t of round.tests) {
      const ideal = solveTest(t)
      assert.equal(scoreTest('live', round, v, t, ideal), evaluateTest(t, ideal, round.difficulty).score)
      if (t.kind === 'slice' || t.kind === 'angle') assert.equal(scoreTest('strict', round, v, t, ideal), evaluateTest(t, ideal, round.difficulty).score)
    }
    const watch = {kind: 'stopwatch', targetMs: 7000, hideAfterMs: 2500}
    assert.ok(scoreTest('strict', round, v, watch, {kind: 'stopwatch', stoppedMs: v.goalMs}) >= 99)
    const circle = {kind: 'circle', guideCenter: {x: .5, y: .5}, minRadius: .14, targetRadius: .3}
    const on = {kind: 'circle', points: Array.from({length: 97}, (_, i) => ({x: v.guide.x + v.guide.r * Math.cos(i / 96 * 2 * Math.PI), y: v.guide.y + v.guide.r * Math.sin(i / 96 * 2 * Math.PI)}))}
    assert.ok(scoreTest('strict', round, v, circle, on) >= 95)
  }
})

test('fresh starts are independent of the target, and only outside live', () => {
  let near = 0
  for (const round of rounds) for (const t of round.tests) if (t.kind === 'angle') {
    const s = shown(t, variantOf(round), 'strict')
    assert.equal(shown(t, variantOf(round), 'live'), t)
    assert.equal(s.targetDeg, t.targetDeg)
    if (Math.abs(s.startDeg - t.targetDeg) < 28) near++
  }
  assert.ok(STUDY.freshStarts && near > 0, 'a dealt start may fall near the target, so it carries no exclusion')
})

test('a small held-out run: blind play falls and honest play stays high under the variant', () => {
  const r = study(40, ['live', 'strict'], ['medium']).results
  assert.deepEqual(study(40, ['strict'], ['medium']).results['medium / strict'], r['medium / strict'])
  const live = r['medium / live'], v = r['medium / strict']
  assert.ok(v.fixed.over42 < live.fixed.over42 && v.fixed.mean < live.fixed.mean - 15)
  assert.ok(v.noisy.over42 >= 95 && v.skilled.at80 >= 80)
  assert.equal(v.untouched.at80, 0)
})

test('the control player aims for the original dial and pin, even after a variant run', () => {
  const rng = () => .5, fixed = honest(0, 'live'), trial = honest(0, 'strict')
  const watch = {kind:'stopwatch',targetMs:7000,hideAfterMs:2750}
  const circle = {kind:'circle',guideCenter:{x:.49,y:.51},targetRadius:.28,minRadius:.14}
  const v = {goalMs:10000,guide:{x:.4,y:.6,r:.18},starts:{angle:33}}
  assert.equal(fixed.stopwatch(watch, null, v, rng).stoppedMs, 7000)
  assert.equal(trial.stopwatch(watch, null, v, rng).stoppedMs, 10000)
  for(const [player,x,y,r] of [[fixed,.49,.51,.28],[trial,.4,.6,.18]]){
    const f = fitCircle(player.circle(circle, null, v, rng).points)
    assert.ok(Math.hypot(f.cx-x,f.cy-y,f.r-r) < 1e-6)
  }
  const dial = {kind:'angle',startDeg:99,targetDeg:30}
  assert.equal(shown(dial,v),dial)
  assert.throws(() => study(12,['strict'],['easy'],12,'train'), /Separate/)
})
