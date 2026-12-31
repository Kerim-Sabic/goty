// To Scale trials (packages/game-core/scaleTrial.ts): trial-1 (piece references) and trial-2 (five pieces,
// one 1 m staff). Determinism, the whole input grid, legal moves, and held-out blind learners, including
// one answer per position optimised jointly. The bounds pin measured results; a sim is not human evidence.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chain, scaleScore} from '../packages/game-core/scale.ts'
import {objects} from '../packages/game-core/words.ts'
import {
  MIN_COMPARATORS, NEAR, PIECES, POOL, RANGE, SPREAD, STAFF, STAFF_PIECES, STAFF_POOL, STAFF_TRIAL, TRIAL, amountText,
  comparators, display, generateStaffTrial, generateTrial, lattice, legal, nudge, positionOf, scaleTrial, size, snap,
  trialScores, valueAt,
} from '../packages/game-core/scaleTrial.ts'
import {calibrate} from '../tools/scale-trial-calibration.mjs'

const ratio = (a, b) => Math.max(size(a) / size(b), size(b) / size(a))
const median = a => [...a].sort((x, y) => x - y)[(a.length - 1) >> 1]

test('the pool: no Moon, no thin piece, every name in all four languages through the existing ids', () => {
  const moon = chain.findIndex(t => t.id === 'moon')
  assert.equal(POOL.includes(moon), false)
  assert.equal(POOL.length, 19)
  assert.deepEqual(chain.filter((_, i) => !POOL.includes(i)).map(t => t.id).sort(), ['moon', 'tower', 'whale'])
  for (const i of POOL) {
    assert.ok(comparators(i, []).length >= MIN_COMPARATORS, chain[i].id)
    assert.ok(size(i) >= RANGE.lo && size(i) <= RANGE.hi)
    // words.ts objects are keyed by the English name the chain already carries.
    const names = objects.find(o => o[0][0] === chain[i].name)?.[0]
    assert.ok(names, chain[i].id + ' has localised names')
    assert.equal(names.length, 4)
    assert.ok(names.every(n => typeof n === 'string' && n.length > 0))
  }
})

test('boards are deterministic, distinct, spread, and referenced within 12x by a piece not on the board', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 3000; seed++) {
    const r = generateTrial(seed)
    assert.deepEqual(generateTrial(seed), r)
    assert.equal(r.version, TRIAL)
    const board = r.items.map(t => t.piece)
    assert.equal(new Set(board).size, PIECES)
    for (const [a, t] of r.items.entries()) {
      seen.add(t.piece)
      assert.equal(t.id, chain[t.piece].id)
      assert.equal(t.referenceId, chain[t.reference].id)
      assert.notEqual(t.reference, t.piece)
      assert.equal(board.includes(t.reference), false)
      assert.ok(ratio(t.piece, t.reference) <= NEAR)
      assert.ok(legal(t.start))
      for (const b of board.slice(a + 1)) assert.ok(ratio(t.piece, b) >= SPREAD)
    }
    assert.equal(scaleTrial.validate({round: r, moves: {guesses: r.items.map(t => t.start)}, elapsedMs: 0}), true)
  }
  assert.equal(seen.size, POOL.length, 'every pool piece is dealt')
  assert.notDeepEqual(generateTrial(1), generateTrial(2))
  assert.throws(() => generateTrial(1.5))
})

test('the whole input grid: 3,613 legal values, reversible positions and nudges', () => {
  const all = lattice()
  assert.equal(all.length, 3613)
  assert.equal(all[0], RANGE.lo)
  assert.equal(all.at(-1), RANGE.hi)
  for (let i = 0; i < all.length; i++) {
    const v = all[i]
    assert.ok(legal(v))
    assert.equal(snap(v), v)
    assert.equal(valueAt(positionOf(v)), v)
    if (i) assert.ok(v > all[i - 1] && positionOf(v) > positionOf(all[i - 1]))
    const up = nudge(v, 1), down = nudge(v, -1)
    assert.equal(up, all[Math.min(i + 1, all.length - 1)])
    assert.equal(down, all[Math.max(i - 1, 0)])
    if (i > 0 && i < all.length - 1) { assert.equal(nudge(up, -1), v); assert.equal(nudge(down, 1), v) }
    const coarse = nudge(v, 1, false)
    assert.ok(i === all.length - 1 ? coarse === v : coarse > v)
    assert.ok(legal(coarse) && legal(nudge(v, -1, false)))
    const d = display(v)
    assert.equal(d.unit, v < 1 ? 'cm' : 'm')
    assert.ok(Math.abs(d.amount / (d.unit === 'cm' ? 100 : 1) - v) < 1e-9)
  }
  for (let p = 0; p <= 1; p += 1 / 4096) assert.ok(legal(valueAt(p)))
  for (const bad of [RANGE.lo - 1e-4, RANGE.hi + 1, 1.234, 0, -1, NaN, Infinity, '1.5', null, undefined]) assert.equal(legal(bad), false, String(bad))
  assert.equal(display(.5).amount, 50)
  assert.equal(amountText(1.21, 'en'), '1.21')
  for (const l of ['bs', 'hr', 'sr']) assert.equal(amountText(1.21, l), '1,21')
})

test('scores are the median of the real scaleScore, and illegal moves or tampered boards score 0', () => {
  const r = generateTrial(42), truths = r.items.map(t => snap(size(t.piece)))
  const play = guesses => scaleTrial.score({round: r, moves: {guesses}, elapsedMs: 3000})
  assert.equal(play(truths), 100)
  for (const v of lattice().filter((_, i) => i % 7 === 0)) {
    const guesses = [v, truths[1], r.items[2].start]
    assert.equal(play(guesses), median(r.items.map((t, k) => scaleScore(guesses[k], size(t.piece)))))
    assert.deepEqual(trialScores(r, guesses), r.items.map((t, k) => scaleScore(guesses[k], size(t.piece))))
  }
  for (const guesses of [[1, 1], [1, 1, 1, 1], [1, 1, 1.234], [1, 1, '1'], null]) assert.equal(play(guesses), 0)
  const tamper = change => scaleTrial.score({round: change(structuredClone(r)), moves: {guesses: truths}, elapsedMs: 3000})
  const other = POOL.find(i => !r.items.some(t => t.piece === i) && ratio(i, r.items[1].piece) >= SPREAD && ratio(i, r.items[2].piece) >= SPREAD)
  assert.equal(tamper(x => (x.items[0].reference = x.items[0].piece, x.items[0].referenceId = x.items[0].id, x)), 0)
  assert.equal(tamper(x => (x.items[0].reference = x.items[1].piece, x.items[0].referenceId = x.items[1].id, x)), 0)
  assert.equal(tamper(x => (x.items[0].id = 'moon', x)), 0)
  assert.equal(tamper(x => (x.items[1] = {...x.items[0]}, x)), 0)
  assert.equal(tamper(x => (x.version = 'trial-0', x)), 0)
  assert.equal(tamper(x => (x.items[0].start = 1.234, x)), 0)
  assert.ok(other !== undefined)
  assert.equal(scaleTrial.score({round: r, moves: {guesses: truths}, elapsedMs: -1}), 0)
})

test('trial-2 boards: five shuffled spread pieces from 21, the same staff, nothing piece-specific on screen', () => {
  assert.equal(STAFF_POOL.length, 21)
  assert.deepEqual(chain.filter((_, i) => !STAFF_POOL.includes(i)).map(t => t.id), ['moon'])
  assert.ok(['tower', 'whale'].every(id => STAFF_POOL.includes(chain.findIndex(t => t.id === id))))
  for (const i of STAFF_POOL) assert.equal(objects.find(o => o[0][0] === chain[i].name)?.[0].length, 4, chain[i].id)
  const seen = new Set(), place = STAFF_POOL.map(() => [0, 0, 0, 0, 0])
  for (let seed = 1; seed <= 3000; seed++) {
    const r = generateStaffTrial(seed)
    assert.deepEqual(generateStaffTrial(seed), r)
    assert.deepEqual(Object.keys(r).sort(), ['items', 'seed', 'staff', 'version'])
    assert.equal(r.version, STAFF_TRIAL)
    assert.equal(r.staff, STAFF)
    assert.equal(r.items.length, STAFF_PIECES)
    const board = r.items.map(t => t.piece)
    assert.equal(new Set(board).size, STAFF_PIECES)
    for (const [a, t] of r.items.entries()) {
      seen.add(t.piece); place[STAFF_POOL.indexOf(t.piece)][a]++
      assert.deepEqual(Object.keys(t).sort(), ['id', 'piece', 'start'])
      assert.equal(t.id, chain[t.piece].id)
      assert.ok(legal(t.start))
      for (const b of board.slice(a + 1)) assert.ok(ratio(t.piece, b) >= SPREAD)
    }
    assert.equal(scaleTrial.validate({round: r, moves: {guesses: r.items.map(t => t.start)}, elapsedMs: 0}), true)
  }
  assert.equal(seen.size, 21, 'every piece, tower and whale included, is dealt')
  // Shuffled order: each piece lands in every position about equally (within 25% of its own mean).
  for (const row of place) { const m = row.reduce((x, y) => x + y) / 5; assert.ok(row.every(c => Math.abs(c - m) <= .25 * m), String(row)) }
  assert.deepEqual(scaleTrial.generate(7), generateStaffTrial(7))
  assert.notDeepEqual(generateStaffTrial(1), generateStaffTrial(2))
  assert.throws(() => generateStaffTrial(1.5))
})

test('trial-2 scores the median of five real scaleScores; malformed boards and moves score 0', () => {
  const r = generateStaffTrial(42), truths = r.items.map(t => snap(size(t.piece)))
  const play = guesses => scaleTrial.score({round: r, moves: {guesses}, elapsedMs: 3000})
  assert.equal(play(truths), 100)
  for (const v of lattice().filter((_, i) => i % 11 === 0)) {
    const guesses = [v, truths[1], r.items[2].start, v, truths[4]]
    assert.equal(play(guesses), median(r.items.map((t, k) => scaleScore(guesses[k], size(t.piece)))))
  }
  // Two right of five is not enough: the median is the third best.
  const two = [truths[0], truths[1], RANGE.hi, RANGE.hi, RANGE.hi]
  assert.equal(play(two), median(trialScores(r, two)))
  assert.ok(play(two) < 100)
  for (const guesses of [truths.slice(0, 3), [...truths, 1], [1, 1, 1, 1, 1.234], [1, 1, 1, 1, '1'], null]) assert.equal(play(guesses), 0)
  const tamper = change => scaleTrial.score({round: change(structuredClone(r)), moves: {guesses: truths}, elapsedMs: 3000})
  assert.equal(tamper(x => (x.staff = 10, x)), 0)
  assert.equal(tamper(x => (x.seed++, x)), 0)
  assert.equal(tamper(x => (x.items.reverse(), x)), 0)
  assert.equal(tamper(x => (x.items[1].start = nudge(x.items[1].start,1), x)), 0)
  assert.equal(tamper(x => (delete x.items[2], x)), 0)
  const sparse=truths.slice()
  delete sparse[1]
  assert.equal(scaleTrial.validate({round:r,moves:{guesses:sparse},elapsedMs:120}),false)
  assert.equal(play(sparse),0)
  assert.equal(tamper(x => (delete x.staff, x)), 0)
  assert.equal(tamper(x => (x.hint = 1, x)), 0)
  assert.equal(tamper(x => (x.seed = 1.5, x)), 0)
  assert.equal(tamper(x => (x.items[0].reference = 0, x)), 0)
  assert.equal(tamper(x => (x.items[0].referenceId = 'duck', x)), 0)
  assert.equal(tamper(x => (x.items[0].id = 'moon', x)), 0)
  assert.equal(tamper(x => (x.items[0].piece = chain.findIndex(t => t.id === 'moon'), x.items[0].id = 'moon', x)), 0)
  assert.equal(tamper(x => (x.items[1] = {...x.items[0]}, x)), 0)
  assert.equal(tamper(x => (x.items.pop(), x)), 0)
  // A real pool piece within 2.25x of another board piece breaks the spread rule.
  const board = r.items.map(t => t.piece)
  const close = STAFF_POOL.find(i => !board.includes(i) && ratio(i, board[0]) < SPREAD)
  assert.ok(close !== undefined)
  assert.equal(tamper(x => (x.items[1].piece = close, x.items[1].id = chain[close].id, x)), 0)
  assert.equal(tamper(x => (x.items[0].start = 1.234, x)), 0)
  assert.equal(tamper(x => (x.version = TRIAL, x)), 0)
  assert.equal(scaleTrial.score({round: r, moves: {guesses: truths}, elapsedMs: NaN}), 0)
})

test('held-out blind learners, incl. one answer per position optimised jointly: trial-2 meets the bar, trial-1 does not', () => {
  const a = calibrate(2000), one = a.versions['trial-1'], two = a.versions['trial-2']
  assert.deepEqual(calibrate(300), calibrate(300), 'deterministic')
  // trial-1: the joint per-position answers are the strongest leak, and the exhaustive search confirms the optimum.
  assert.equal(one.strongestBlind, 'perPosition')
  assert.deepEqual(one.exhaustiveTriple.answers, one.learned.perPosition)
  assert.ok(one.strategies.perPosition.over42 > 20, String(one.strategies.perPosition.over42))
  assert.ok(one.strategies.perReference.over42 > 15)
  assert.equal(one.strategies.constant.over42, 0)
  // trial-2: nothing on screen differs between boards, so position is all a blind player has.
  const s = two.strategies
  for (const k of ['constant', 'referenceAware', 'perReference']) assert.equal(s[k].over42, 0, k)
  assert.equal(two.strongestBlind, 'perPosition')
  assert.ok(s.perPosition.over42 <= 6, 'within the 10% bar: ' + s.perPosition.over42)
  assert.ok(s.perPosition.at80 <= .5, 'within the 2% bar: ' + s.perPosition.at80)
  // Per piece (single items, not boards): which pieces the learned answers land on shifts with the training set.
  assert.ok(Object.values(two.strongestLeakByPiece).every(v => v < 60), JSON.stringify(two.strongestLeakByPiece))
  assert.ok(s.typical.over42 >= 99 && s.skilled.over42 === 100 && s.rough.over42 > 70)
  assert.ok(s.typical.beatsTypical === undefined && s.perPosition.beatsTypical < 1)
})
