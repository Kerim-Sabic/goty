// Perfect blind-score calibration (tools/perfect-calibration.mjs): real deals, UI transforms, real validator.
// Small and fast; the full run is `node tools/perfect-calibration.mjs 1500`.
import test from 'node:test'
import assert from 'node:assert/strict'
import {generate} from '../packages/game-core/perfect.ts'
import {sliceOffset} from '../packages/game-core/slicePresentation.ts'
import {SCENARIOS, calibrate, groupOfStart, slateEverywhere} from '../tools/perfect-calibration.mjs'

const ONLY = ['ranked war (attack)', 'endless medium']
const live = calibrate(150, sliceOffset, ONLY), proto = calibrate(150, slateEverywhere, ONLY)
const war = live.scenarios['ranked war (attack)'], endless = live.scenarios['endless medium']

test('scenarios match how rounds are dealt: ranked tickets are medium war/duel, practice is endless incl. Calm', () => {
  assert.deepEqual(SCENARIOS.filter(s => s.mode !== 'endless').map(s => [s.mode, s.difficulty]), [['war', 'medium'], ['duel', 'medium']])
  assert.equal(SCENARIOS.filter(s => s.variant === 'calm').length, 3)
  const r = generate(77, 'medium', 'en', 'war'), slice = r.tests.find(t => t.kind === 'slice') ?? generate(78, 'medium', 'en', 'war', 'slice').tests[0]
  assert.deepEqual(sliceOffset(slice, {seed: 77, mode: 'war'}), {x: 0, y: 0}, 'ranked slate is static today')
  assert.notDeepEqual(slateEverywhere(slice, {seed: 77, mode: 'war'}), {x: 0, y: 0}, 'the prototype moves it')
  assert.deepEqual(calibrate(40, sliceOffset, ['endless medium']), calibrate(40, sliceOffset, ['endless medium']), 'deterministic')
})

test('moving the slate reduces the average score of a fixed cut', () => {
  assert.equal(war.untouched.over42, 0)
  assert.ok(war.fixedByKind.slice > 75, String(war.fixedByKind.slice))
  assert.ok(endless.fixedByKind.slice < 45, String(endless.fixedByKind.slice))
  assert.ok(proto.scenarios['ranked war (attack)'].fixedByKind.slice < 45)
  // Circle and stopwatch have no hidden answer: a scripted perfect circle and a 7000 ms stop score near 100 anywhere.
  for (const s of [war, endless]) { assert.ok(s.fixedByKind.circle >= 95); assert.ok(s.fixedByKind.stopwatch >= 95) }
  assert.ok(war.fixedFractions.over42 > 80 && proto.scenarios['ranked war (attack)'].fixedFractions.over42 < war.fixedFractions.over42)
})

test('single offsets from the starting controls give little advantage in the small sample', () => {
  for (const s of [war, endless]) for (const k of ['angle', 'color']) assert.ok(s.startAwareByKind[k] - s.fixedByKind[k] <= 2, k)
  assert.ok(war.estimateGood.over42 >= 95 && endless.estimateGood.over42 >= 95)
})

test('an initial dial sector is informative even when the simulated player never reads the target', () => {
  for (const s of [war, endless]) {
    assert.ok(s.groupedByKind.angle > s.fixedByKind.angle + 5)
    for (const kind of ['circle', 'slice', 'stopwatch']) assert.equal(s.groupedByKind[kind], s.fixedByKind[kind])
  }
  const allowed = ['kind', 'startDeg', 'start']
  const guard = obj => new Proxy(obj,{get(t,k) {
    assert.ok(allowed.includes(k), 'used a hidden field')
    return t[k]
  }})
  assert.equal(groupOfStart(guard({kind:'angle', startDeg:88})),1)
  assert.equal(groupOfStart(guard({kind:'color', start:{l:67,h:251}})),9)
  assert.throws(()=>calibrate(0),/positive integer/)
  const quick = calibrate(25,sliceOffset,['endless calm easy'],'new-sample')
  assert.ok(!('stopwatch' in quick.scenarios['endless calm easy'].learned))
  assert.deepEqual(quick,calibrate(25,sliceOffset,['endless calm easy'],'new-sample'))
})
