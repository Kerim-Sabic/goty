// tools/frontier-experiment.mjs: the gates and versions it compares, reproduced on held-out boards.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chain, meters} from '../packages/game-core/scale.ts'
import {BOSS} from '../packages/game-core/world.ts'
import {ABSOLUTE, FAIR, VERSIONS, experiment, fair, sight2u, sight2w} from '../tools/frontier-experiment.mjs'

const run = experiment({n: 6000, ks: [1, 3]})

test('deterministic, held-out and at the repository gates', () => {
  assert.deepEqual(experiment({n: 300, ks: [1, 3]}), experiment({n: 300, ks: [1, 3]}))
  assert.equal(run.difficulty, 'medium')
  assert.equal(BOSS, 65)
  assert.deepEqual(Object.keys(run.versions), ['legacy', 'sight-1', 'sight-1w', 'sight-2u', 'sight-2w'])
  assert.equal(run.versions['sight-2w'].median3.boards, 1903)
  assert.deepEqual(run.content.sizesPerUnit, {cm: 17, m: 3, km: 1})
  assert.deepEqual(run.content.lonelyWithin12x, ['moon'])
})

test('shipped versions fail the frontier bar at every board size tried', () => {
  for (const v of ['legacy', 'sight-1', 'sight-1w', 'sight-2u'])
    for (const k of ['1', '3', 'median3']) assert.equal(fair(run.versions[v][k]), false, `${v} ${k}`)
  assert.equal(run.versions.legacy['1'].bestBlind.over42, 100)
  assert.ok(run.versions['sight-1']['1'].bestBlind.over42 > 30)
})

test('hidden unit, wide reference and a median of three pieces meets the bar without penalising honest play', () => {
  const r = run.versions['sight-2w']
  assert.equal(fair(r.median3), true)
  assert.ok(r.median3.bestBlind.over42 <= FAIR.blindOver42 && r.median3.bestBlind.at80 <= FAIR.blindAt80)
  assert.ok(r.median3.bestBlind.beatsTypical < 2)
  // Honest players lose nothing: a typical estimate captures at least as often, a rough one more often.
  assert.ok(r.median3.honest.typical.over42 >= r['1'].honest.typical.over42)
  assert.ok(r.median3.honest.rough.over42 > r['1'].honest.rough.over42)
  assert.equal(run.minimumFairBoard['sight-2w'].median, 3)
})

test('prototype rules validate their own lattice and score with the real curve', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = sight2u.deal(seed, 'medium')
    assert.ok(r.start >= ABSOLUTE.lo && r.start <= ABSOLUTE.hi)
    assert.equal(sight2u.plugin.validate({round: r, moves: {guess: r.start}}), true)
    assert.equal(sight2u.plugin.validate({round: r, moves: {guess: r.start * 1.0001}}), false)
    assert.equal(sight2u.plugin.score({round: r, moves: {guess: meters(chain[r.piece])}}), 100)
    const w = sight2w.deal(seed, 'medium'), ratio = meters(chain[w.reference]) / meters(chain[w.piece])
    assert.notEqual(w.reference, w.piece)
    assert.ok(w.narrow || Math.max(ratio, 1 / ratio) <= 12)
  }
  for (const v of Object.values(VERSIONS)) assert.equal(typeof v.track, 'function')
})
