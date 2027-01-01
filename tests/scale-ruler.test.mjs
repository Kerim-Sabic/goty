// To Scale ruler-1: sight-1 with a spaced 2027–2031 Daily (packages/game-core/scaleRevision.ts).
// Serial, low memory: node --max-old-space-size=256 --max-semi-space-size=2 --test --test-concurrency=1 tests/scale-ruler.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {dailySeed, rng, seedFor, utcDate} from '../packages/game-core/common.ts'
import {chain, meters, referenceFor, scale, scaleScore} from '../packages/game-core/scale.ts'
import {band, resetSize, tick} from '../packages/game-core/scalePresentation.ts'
import {DECK_DAYS} from '../packages/game-core/dailyDeck.ts'
import {
  CLIENT_SCALE_REVS, PREVIEW_SCALE_SCHEDULE, RULER_DAILY_GAP, SCALE_REVS, dealScale, parseClientRevs, parseScaleSchedule,
  pluginForScale, replayScale, resolveScale, revisionOn, rulerDailyPiece, rulerReference, rulerScale, scalePlugin, scaleSchedule,
  sightScale, stampScale,
} from '../packages/game-core/scaleRevision.ts'
import {deal, pluginOf, registry} from '../server/registry.ts'

const LEVELS = ['easy', 'medium', 'hard'], LOCALES = ['en', 'bs', 'hr', 'sr'], MODES = ['daily', 'endless', 'duel', 'war']
const DAYS = Array.from({length: DECK_DAYS}, (_, i) => utcDate(Date.UTC(2027, 0, 1 + i)))
const wire = v => JSON.parse(JSON.stringify(v))
const ticket = (day, extra = {}) => ({game: 'scale', seed: dailySeed('scale', day), difficulty: 'medium', locale: 'en', mode: 'daily',
  variant: null, day, dailyRev: null, edition: null, scaleRev: 'ruler-1', ...extra})
const fair = (piece, ref) => {
  if (ref === piece || !chain[ref]) return false
  const ratio = meters(chain[piece]) / meters(chain[ref])
  return ref === referenceFor(piece) || ratio >= .4 && ratio <= 3.35
}
const exact = round => { const t = chain[round.piece], {lo, hi, step} = band(t.unit); return tick(t.truth, lo, hi, step) }
const input = (round, guess, elapsedMs = 4000) => ({round: wire(round), moves: {guess}, elapsedMs})
const daily = DAYS.map(day => rulerScale.generate(dailySeed('scale', day), 'medium', 'en', 'daily'))

// ------------------------------------------------------------ the revision and its schedule

test('ruler-1 is a known revision beside sight-1, routed by every selector; the preview starts it on 2027-01-02', () => {
  assert.deepEqual([...SCALE_REVS], ['sight-1', 'ruler-1'])
  assert.deepEqual([...CLIENT_SCALE_REVS], ['sight-1', 'ruler-1'])
  assert.deepEqual(parseClientRevs(['ruler-1', 'ruler-2', 'sight-1']), ['ruler-1', 'sight-1'])
  assert.deepEqual(resolveScale({game: 'scale', scaleRev: 'ruler-1'}), {ok: true, rules: 'ruler-1'})
  assert.deepEqual(resolveScale({game: 'scale', scaleRev: 'ruler-1', variant: 'step-2'}), {ok: false, reason: 'unknown_revision'})
  assert.deepEqual(resolveScale({game: 'lasso', scaleRev: 'ruler-1'}), {ok: false, reason: 'unknown_revision'})
  assert.equal(scalePlugin('ruler-1'), rulerScale)
  assert.equal(pluginForScale({game: 'scale', scaleRev: 'ruler-1'}), rulerScale)
  assert.equal(pluginForScale({game: 'scale', scaleRev: 'sight-1'}), sightScale)
  assert.equal(pluginForScale({game: 'scale'}), scale)
  assert.equal(pluginOf(registry.scale, ticket('2028-03-03')), rulerScale)
  assert.throws(() => scalePlugin('ruler-2'), RangeError)
  // The preview: today stays sight-1, ruler-1 from tomorrow. Production reads SCALE_REV_SCHEDULE and is not touched here.
  assert.deepEqual(PREVIEW_SCALE_SCHEDULE, parseScaleSchedule('sight-1@2027-01-01,ruler-1@2027-01-02'))
  assert.ok(Object.isFrozen(PREVIEW_SCALE_SCHEDULE))
  assert.equal(revisionOn(PREVIEW_SCALE_SCHEDULE, '2026-12-31'), undefined)
  assert.equal(revisionOn(PREVIEW_SCALE_SCHEDULE, '2027-01-01'), 'sight-1')
  assert.equal(revisionOn(PREVIEW_SCALE_SCHEDULE, '2027-01-02'), 'ruler-1')
  assert.equal(revisionOn(PREVIEW_SCALE_SCHEDULE, '2031-12-31'), 'ruler-1')
  const stamp = (day, client) => stampScale({game: 'scale', kind: 'daily', day, issuedAt: Date.parse(day) + 1000, client}, PREVIEW_SCALE_SCHEDULE)
  assert.deepEqual(stamp('2027-01-01', ['sight-1', 'ruler-1']), {ok: true, scaleRev: 'sight-1'})
  assert.deepEqual(stamp('2027-01-02', ['sight-1', 'ruler-1']), {ok: true, scaleRev: 'ruler-1'})
  assert.deepEqual(stamp('2027-01-02', ['sight-1']), {ok: false, reason: 'upgrade', need: 'ruler-1'}, 'a sight-only client is refused, not downgraded')
  assert.throws(() => scaleSchedule([{rev: 'ruler-1', from: '2027-01-02'}, {rev: 'sight-1', from: '2027-01-01'}]), RangeError)
})

test('legacy and sight-1 are byte-identical: the five-year sight-1 Daily hash predates ruler-1', () => {
  // Recorded by tools/current-runway.mjs on 2027-01-01, before ruler-1 existed (the same value in every locale).
  const before = 'c412a0ffac0b04e67cb49238216b84867c8aeab8e3c7fc2b5b7aa1a417bdecd4'
  for (const locale of LOCALES) {
    const h = createHash('sha256')
    for (const day of DAYS) h.update(JSON.stringify(dealScale(ticket(day, {locale, scaleRev: 'sight-1'}))) + '\n')
    assert.equal(h.digest('hex'), before, locale)
  }
  const r = rng(464)
  for (let i = 0; i < 600; i++) {
    const seed = Math.floor(r() * 4294967296) >>> 0 || 1, d = {game: 'scale', seed, difficulty: LEVELS[i % 3], locale: LOCALES[i % 4], mode: MODES[i % 4], variant: null}
    assert.deepEqual(dealScale(d), scale.generate(seed, d.difficulty, d.locale, d.mode))
    assert.deepEqual(dealScale({...d, scaleRev: 'sight-1'}), sightScale.generate(seed, d.difficulty, d.locale, d.mode))
    assert.deepEqual(deal(registry.scale, {...d, scaleRev: 'sight-1'}), sightScale.generate(seed, d.difficulty, d.locale, d.mode))
  }
})

// ------------------------------------------------------------ equal to sight-1 everywhere but the spaced Daily

test('outside the spaced calendar, preserve sight-1 boards and scores, with the Daily seed for validation', () => {
  const r = rng(11), seeds = [...Array.from({length: 400}, () => Math.floor(r() * 4294967296) >>> 0 || 1),
    dailySeed('scale', '2026-12-31'), dailySeed('scale', '2032-01-01'), dailySeed('lasso', '2028-01-01'), dailySeed('touchdown', '2029-06-06')]
  const inWindow = [dailySeed('scale', '2027-01-01'), dailySeed('scale', '2029-09-09'), dailySeed('scale', '2031-12-31')]
  let n = 0
  for (const seed of seeds) for (const level of LEVELS) for (const mode of MODES) {
    const a = rulerScale.generate(seed, level, LOCALES[n % 4], mode), b = sightScale.generate(seed, level, LOCALES[n % 4], mode)
    assert.deepEqual(a, mode==='daily'?{...b,seed}:b, `${seed} ${level} ${mode}`)
    for (const guess of [a.start, exact(a), band(chain[a.piece].unit).lo, a.start + band(chain[a.piece].unit).step / 2]) {
      assert.equal(rulerScale.validate(input(a, guess)), sightScale.validate(input(a, guess)))
      assert.equal(rulerScale.score(input(a, guess)), sightScale.score(input(a, guess)))
    }
    n++
  }
  // A Daily seed of the window is an ordinary seed in every other mode.
  for (const seed of inWindow) for (const level of LEVELS) for (const mode of ['endless', 'duel', 'war'])
    assert.deepEqual(rulerScale.generate(seed, level, 'hr', mode), sightScale.generate(seed, level, 'hr', mode))
  assert.ok(n >= 4800)
})

// ------------------------------------------------------------ the spaced Daily

test('the ruler-1 Daily: all 22 targets once per cycle, none within 10 days, original seed and sight start', () => {
  const pieces = daily.map(r => r.piece)
  for (let c = 0; c + 22 <= pieces.length; c += 22) assert.deepEqual([...new Set(pieces.slice(c, c + 22))].sort((a, b) => a - b), [...chain.keys()])
  const last = new Map()
  let shortest = Infinity
  pieces.forEach((p, i) => { if (last.has(p)) shortest = Math.min(shortest, i - last.get(p)); last.set(p, i) })
  assert.ok(shortest > RULER_DAILY_GAP, 'shortest return ' + shortest)
  assert.equal(RULER_DAILY_GAP, 10)
  for (const [k, day] of DAYS.entries()) {
    const seed = dailySeed('scale', day), round = daily[k]
    assert.deepEqual(Object.keys(round), ['piece', 'reference', 'start', 'mode', 'seed'])
    assert.equal(round.seed, seed, 'the original Daily seed')
    assert.equal(round.piece, rulerDailyPiece(k))
    assert.equal(round.start, resetSize(seed, chain[round.piece].unit), 'the sight start of the original seed')
    assert.ok(fair(round.piece, round.reference), 'the same pair rule as every revision')
    assert.equal(round.reference, rulerReference(k, seed))
  }
})

test('2027-01-01 keeps the sight-1 target, and 2027-01-02 is not revealed by the reference shown the day before', () => {
  const first = dailySeed('scale', '2027-01-01'), sight = sightScale.generate(first, 'medium', 'en', 'daily')
  assert.equal(daily[0].piece, sight.piece, 'day one keeps the old sight-1 target')
  assert.equal(daily[0].start, sight.start)
  assert.notEqual(daily[1].piece, sight.reference, 'sight-1 shows 2027-01-01 in the preview; its reference is not the next target')
  assert.notEqual(daily[1].piece, daily[0].reference)
})

test('a labelled reference gives away a later target only when no other fair, close reference exists', () => {
  let tomorrow = 0, soon = 0
  for (const [k, round] of daily.entries()) {
    const next = k + 1 < daily.length ? daily[k + 1].piece : null
    const ahead = new Set(daily.slice(k + 1, k + 1 + RULER_DAILY_GAP).map(r => r.piece))
    const others = [...chain.keys()].filter(i => fair(round.piece, i))
    if (round.reference === next) {
      tomorrow++
      assert.ok(others.every(i => i === next), `day ${k}: reveals tomorrow although ${others} exist`)
    }
    if (ahead.has(round.reference)) {
      soon++
      // Only when every fair reference is a target of the next ten days.
      assert.ok(others.every(i => ahead.has(i)), `day ${k}: reveals a near target although ${others.filter(i => !ahead.has(i))} exist`)
    }
  }
  // Measured: sight-1 Dailies revealed the next day's target 81 times and a target of the next 10 days 673 times.
  assert.equal(tomorrow, 0, 'never show the next target on the reference card')
  assert.ok(soon < 200, 'next ten days ' + soon)
})

test('every tier, locale and replay settles from the seed through the registry', () => {
  for (const [k, day] of DAYS.entries()) {
    if (k % 45 && k !== DAYS.length - 1) continue
    const seed = dailySeed('scale', day), round = daily[k]
    for (const level of LEVELS) for (const locale of LOCALES) {
      const t = ticket(day, {difficulty: level, locale})
      assert.deepEqual(rulerScale.generate(seed, level, locale, 'daily'), round, 'the Daily is one board for every tier and locale')
      assert.deepEqual(deal(registry.scale, t), round)
      const best = exact(round)
      assert.deepEqual(replayScale(t, {guess: best}, 5000), {ok: true, rules: 'ruler-1', round, score: scaleScore(best, chain[round.piece].truth)})
      assert.deepEqual(replayScale(t, {guess: round.start}, 5000).score, rulerScale.score(input(round, round.start, 5000)))
      assert.deepEqual(replayScale(t, {guess: best + band(chain[round.piece].unit).step / 3}, 5000), {ok: false, reason: 'invalid'})
    }
  }
})

// ------------------------------------------------------------ refusals

test('ruler-1 refuses wrong modes and forged boards, guesses and times', () => {
  const round = daily[400], good = input(round, exact(round))
  assert.ok(rulerScale.validate(good))
  assert.ok(rulerScale.score(good) > 0)
  assert.throws(() => rulerScale.generate(round.seed, 'medium', 'en', 'raid'), RangeError)
  assert.throws(() => rulerScale.generate(round.seed, 'medium', 'en', 'practice'), RangeError)
  const other = daily.find(r => r.piece !== round.piece && fair(r.piece, round.reference) && fair(round.piece, r.reference))
  const forged = [
    {...round, seed:undefined},
    {...round, mode: 'endless'}, {...round, mode: 'duel'}, {...round, mode: 'war'}, {...round, mode: 'raid'},
    {...round, seed: dailySeed('scale', '2032-01-01')}, {...round, seed: dailySeed('lasso', DAYS[400])}, {...round, seed: round.seed + 1},
    {...round, seed: String(round.seed)}, {...round, piece: other.piece}, {...round, reference: (round.reference + 1) % chain.length},
    {...round, start: round.start + band(chain[round.piece].unit).step}, {...round, extra: 1},
    {piece: round.piece, reference: round.reference, start: round.start, seed: round.seed},
  ]
  for (const r of forged) {
    const x = {round: wire(r), moves: {guess: exact(round)}, elapsedMs: 4000}
    assert.equal(rulerScale.validate(x), false, JSON.stringify(r))
    assert.equal(rulerScale.score(x), 0)
  }
  for (const guess of [NaN, Infinity, -1, 0, exact(round) + band(chain[round.piece].unit).step / 3, 1e9, '12'])
    assert.equal(rulerScale.validate(input(round, guess)), false, String(guess))
  for (const elapsedMs of [-1, NaN]) assert.equal(rulerScale.validate({...good, elapsedMs}), false)
  for (const moves of [null, {}, {guess: null}]) assert.equal(rulerScale.validate({...good, moves}), false)
  assert.equal(rulerScale.validate({round: null, moves: {guess: 1}, elapsedMs: 1}), false)
  // The registry refuses a ruler-1 stamp on anything but To Scale, and a stamp with a ladder variant.
  assert.throws(() => dealScale({...ticket(DAYS[400]), variant: 'step-1'}), RangeError)
  assert.throws(() => dealScale({...ticket(DAYS[400]), scaleRev: 'ruler-2'}), RangeError)
  assert.throws(() => dealScale({...ticket(DAYS[400]), game: 'lasso'}), RangeError)
})

test('cost: five years of ruler-1 Dailies deal in milliseconds; a cold process can start at the last day', async t => {
  const at = performance.now()
  for (const day of DAYS) dealScale(ticket(day))
  const ms = performance.now() - at
  t.diagnostic('five warm years: ' + ms.toFixed(1) + ' ms')
  assert.ok(ms < 500)
  const fresh = await import('../packages/game-core/scaleRevision.ts?cold')
  const last = fresh.rulerScale.generate(dailySeed('scale', DAYS.at(-1)), 'medium', 'en', 'daily')
  assert.deepEqual(last, daily.at(-1), 'a cold load asked for 2031-12-31 first deals the same board')
  void seedFor
})
