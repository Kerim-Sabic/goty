// The To Scale revision contract: legacy forever for unstamped tickets, one
// stamp per ticket, unknown stamps refused, nothing stamped unless scheduled.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rng} from '../packages/game-core/common.ts'
import {chain, newComparison, scale} from '../packages/game-core/scale.ts'
import {band, scalePractice, tick} from '../packages/game-core/scalePresentation.ts'
import {
  OFF, CLIENT_SCALE_REVS, clientSupports, dealScale, decidingDay, parseClientRevs, parseScaleSchedule, pluginForScale,
  readScaleSchedule, replayScale, resolveScale, revisionOn, scaleSchedule, sightScale, stampScale, startedEntries,
} from '../packages/game-core/scaleRevision.ts'
import {deal, pluginOf, registry} from '../server/registry.ts'

const FROM = '2027-02-01', MID = Date.parse(FROM + 'T00:00:00Z')
const SCHED = scaleSchedule([{rev: 'sight-1', from: FROM}])
const YES = ['sight-1']
const levels = ['easy', 'medium', 'hard'], locales = ['en', 'bs', 'hr', 'sr'], modes = ['daily', 'endless', 'duel', 'war']

/** The registry's scale round before revisions existed, copied verbatim from server/registry.ts. */
const before = d => d.variant ? newComparison(+d.variant.slice(-1), d.seed, d.difficulty, d.mode)
  : scale.generate(d.seed, d.difficulty, d.locale, d.mode)

function deals(n) {
  const r = rng(110), out = []
  for (let i = 0; i < n; i++) {
    out.push({game: 'scale', seed: Math.floor(r() * 4294967296) >>> 0 || 1, difficulty: levels[i % 3], locale: locales[i % 4],
      mode: modes[i % 4], variant: i % 5 === 0 ? `step-${i % 7}` : null})
  }
  return out.concat([{game: 'scale', seed: 0, difficulty: 'medium', locale: 'en', mode: 'daily', variant: null}])
}
const guesses = (round) => {
  const t = chain[round.piece]
  return [round.start, t.truth, t.lo, t.hi, Math.round((t.truth * 1.3) / t.step) * t.step]
}

test('unstamped tickets deal and score exactly as before revisions, through the contract and the registry', () => {
  let rounds = 0, scores = 0
  for (const d of deals(3000)) {
    const old = before(d)
    for (const t of [d, {...d, scaleRev: undefined}, {...d, scaleRev: null}]) {
      assert.deepEqual(dealScale(t), old)
      assert.deepEqual(deal(registry.scale, t), old)
      assert.equal(pluginOf(registry.scale, t), scale)
      rounds++
    }
    for (const guess of guesses(old)) {
      const input = {round: old, moves: {guess}, elapsedMs: 4000}
      const r = replayScale(d, {guess}, 4000)
      if (scale.validate(input)) assert.deepEqual(r, {ok: true, rules: 'legacy', round: old, score: scale.score(input)})
      else assert.deepEqual(r, {ok: false, reason: 'invalid'})
      scores++
    }
  }
  assert.ok(rounds >= 9000 && scores >= 15000)
  // Other games keep their single plugin.
  assert.equal(pluginOf(registry.lasso, {game: 'lasso'}), registry.lasso.plugin)
})

test('sight-1 on Endless equals offline practice and also deals the ranked modes', () => {
  const r = rng(7)
  for (let i = 0; i < 2000; i++) {
    const seed = Math.floor(r() * 4294967296) >>> 0 || 1, level = levels[i % 3], loc = locales[i % 4]
    const a = sightScale.generate(seed, level, loc, 'endless'), b = scalePractice.generate(seed, level, loc, 'endless')
    assert.deepEqual(a, b)
    const {lo, hi, step} = band(chain[a.piece].unit)
    for (const guess of [a.start, tick(chain[a.piece].truth, lo, hi, step), lo, hi, a.start + step / 2]) {
      const input = {round: a, moves: {guess}, elapsedMs: 3000}
      assert.equal(sightScale.validate(input), scalePractice.validate(input))
      assert.equal(sightScale.score(input), scalePractice.score(input))
    }
    for (const mode of ['daily', 'duel', 'war']) {
      const round = sightScale.generate(seed, level, loc, mode)
      assert.deepEqual({...round, mode: 'endless'}, a)
      assert.equal(sightScale.validate({round, moves: {guess: round.start}, elapsedMs: 0}), true)
      assert.throws(() => scalePractice.generate(seed, level, loc, mode))
    }
  }
  assert.throws(() => sightScale.generate(1, 'easy', 'en', 'raid'))
})

test('the schedule is off unless configured, and a set but malformed schedule refuses to load', () => {
  assert.equal(readScaleSchedule(undefined), OFF)
  assert.equal(readScaleSchedule({}), OFF)
  assert.equal(readScaleSchedule({SCALE_REV_SCHEDULE: ''}), OFF)
  assert.equal(readScaleSchedule({NODE_ENV: 'production', SCALE_REV: 'sight-1', SCALE_REV_FROM: FROM}), OFF)
  assert.deepEqual(readScaleSchedule({SCALE_REV_SCHEDULE: 'sight-1@' + FROM}), [{rev: 'sight-1', from: FROM}])
  assert.deepEqual(parseScaleSchedule(' sight-1@2027-02-01 '), [{rev: 'sight-1', from: FROM}])
  for (const text of ['sight-1', 'sight-2@2027-02-01', 'Sight-1@2027-02-01', 'sight-1@2027-02-30', 'sight-1@2027-2-1',
    'sight-1@2027-02-01T00:00:00Z', 'sight-1@2027-02-01,sight-1@2027-01-01', 'sight-1@2027-02-01,sight-1@2027-02-01',
    'sight-1@2027-02-01,', ' ', 'true', 'legacy@2027-02-01'])
    assert.throws(() => readScaleSchedule({SCALE_REV_SCHEDULE: text}), RangeError, text)
  assert.throws(() => scaleSchedule([{rev: 'sight-1', from: '2027-13-01'}]))
  assert.throws(() => scaleSchedule('sight-1@2027-02-01'))
  assert.ok(Object.isFrozen(OFF) && Object.isFrozen(SCHED) && Object.isFrozen(SCHED[0]))
  assert.equal(revisionOn(SCHED, '2027-01-31'), undefined)
  assert.equal(revisionOn(SCHED, FROM), 'sight-1')
  assert.equal(revisionOn(OFF, '2099-01-01'), undefined)
  // Operator check: adding an entry whose day has begun would split that day.
  assert.deepEqual(startedEntries(SCHED, OFF, MID - 1), [])
  assert.deepEqual(startedEntries(SCHED, OFF, MID), [{rev: 'sight-1', from: FROM}])
  assert.deepEqual(startedEntries(SCHED, SCHED, MID + 9e9), [])
  // Off: nothing is ever stamped, whatever the client says.
  for (const kind of ['daily', 'endless', 'duel', 'war', 'raid'])
    assert.deepEqual(stampScale({game: 'scale', kind, issuedAt: MID + 1e9, createdAt: MID + 1e9, client: YES}), {ok: true})
})

test('daily and duel boundaries are decided by the instant every player shares', () => {
  const stamp = (i) => stampScale({game: 'scale', client: YES, ...i}, SCHED)
  const on = {ok: true, scaleRev: 'sight-1'}
  assert.deepEqual(stamp({kind: 'daily', day: '2027-01-31', issuedAt: MID + 5000}), {ok: true})
  assert.deepEqual(stamp({kind: 'daily', day: FROM, issuedAt: MID + 5000}), on)
  assert.deepEqual(stamp({kind: 'daily', issuedAt: MID - 1}), {ok: true})
  assert.deepEqual(stamp({kind: 'daily', issuedAt: MID}), on)
  for (const startAt of [MID - 1, MID, MID + 3600_000, MID + 86_400_000]) {
    assert.deepEqual(stamp({kind: 'duel', createdAt: MID - 1, issuedAt: startAt}), {ok: true})
    assert.deepEqual(stamp({kind: 'duel', createdAt: MID, issuedAt: startAt}), on)
  }
  assert.throws(() => stamp({kind: 'duel', issuedAt: MID}))
  assert.throws(() => stamp({kind: 'daily', day: '2027-02-31', issuedAt: MID}))
  assert.equal(decidingDay({kind: 'duel', createdAt: MID - 1, issuedAt: MID + 1}), '2027-01-31')
  for (const kind of ['endless', 'war', 'raid']) {
    assert.deepEqual(stamp({kind, issuedAt: MID - 1}), {ok: true})
    assert.deepEqual(stamp({kind, issuedAt: MID}), on)
  }
  assert.deepEqual(stamp({game: 'lasso', kind: 'daily', issuedAt: MID}), {ok: true})
  // The step ladder stays a separate legacy mode: allowed alone, never against others.
  assert.deepEqual(stamp({kind: 'endless', variant: 'step-2', issuedAt: MID, client: []}), {ok: true})
  assert.deepEqual(stamp({kind: 'duel', variant: 'step-2', issuedAt: MID, createdAt: MID}), {ok: false, reason: 'ladder'})
  assert.deepEqual(stamp({kind: 'duel', variant: 'step-2', issuedAt: MID, createdAt: MID - 1}), {ok: true})

  const seat = {game: 'scale', seed: 90210, difficulty: 'medium', locale: 'en', mode: 'duel', variant: null}
  assert.deepEqual(dealScale(seat), before(seat))
  assert.deepEqual(dealScale({...seat, scaleRev: 'sight-1'}), sightScale.generate(seat.seed, 'medium', 'en', 'duel'))
  let moved = 0
  for (let seed = 1; seed <= 500; seed++) {
    const a = dealScale({...seat, seed}), b = dealScale({...seat, seed, scaleRev: 'sight-1'})
    assert.equal(a.piece, b.piece)
    assert.equal(a.reference, b.reference)
    if (a.start !== b.start) moved++
  }
  assert.ok(moved > 450, `sight-1 start differs from legacy in ${moved}/500`)
})

test('while a revision applies, every kind refuses a client that does not declare it', () => {
  const stamp = (kind, client) => stampScale({game: 'scale', kind, issuedAt: MID, createdAt: MID, client}, SCHED)
  for (const client of [undefined, [], ['sight-2'], ['SIGHT-1']])
    for (const kind of ['daily', 'duel', 'endless', 'war', 'raid'])
      assert.deepEqual(stamp(kind, client), {ok: false, reason: 'upgrade', need: 'sight-1'}, `${kind} ${client}`)
  // Capabilities are a list. A bare string, or a revision named anywhere else, declares nothing.
  assert.deepEqual(parseClientRevs(['sight-1']), ['sight-1'])
  assert.deepEqual(parseClientRevs(['sight-1', 3, null, 'sight-9', 'sight-1']), ['sight-1'])
  for (const bad of [undefined, null, 1, {}, '', 'sight-1', {scale: ['sight-1']}, Array(9).fill('sight-1')])
    assert.deepEqual(parseClientRevs(bad), [])
  assert.deepEqual([...CLIENT_SCALE_REVS], ['sight-1', 'ruler-1'])
  assert.equal(clientSupports(undefined, undefined), true)
  assert.equal(clientSupports(undefined, null), true)
  assert.equal(clientSupports(undefined, 'sight-1'), false)
  assert.equal(clientSupports([], 'sight-1'), false)
  assert.equal(clientSupports(['sight-1'], 'sight-1'), true)
  assert.equal(clientSupports(['sight-2'], 'sight-2'), false)
})

test('an unknown stamp is refused and never replayed under another rule', () => {
  const base = {game: 'scale', seed: 5, difficulty: 'easy', locale: 'en', mode: 'daily', variant: null}
  for (const scaleRev of ['sight-2', 'SIGHT-1', 'sight-1 ', '', 'legacy', 0, false, 1, {}, ['sight-1']]) {
    const t = {...base, scaleRev}
    assert.deepEqual(resolveScale(t), {ok: false, reason: 'unknown_revision'}, String(scaleRev))
    assert.deepEqual(replayScale(t, {guess: dealScale(base).start}, 3000), {ok: false, reason: 'unknown_revision'})
    assert.throws(() => dealScale(t), /unknown_revision/)
    assert.throws(() => pluginForScale(t), /unknown_revision/)
    assert.throws(() => pluginOf(registry.scale, t), /unknown_revision/)
    assert.throws(() => deal(registry.scale, t), /unknown_revision/)
  }
  assert.equal(resolveScale({...base, game: 'lasso', scaleRev: 'sight-1'}).ok, false)
  assert.equal(resolveScale({id: 'lasso', scaleRev: 'sight-1'}).ok, false)
  assert.equal(resolveScale({...base, variant: 'step-1', scaleRev: 'sight-1'}).ok, false)
  assert.deepEqual(resolveScale({...base, scaleRev: 'sight-1'}), {ok: true, rules: 'sight-1'})
  assert.equal(pluginForScale({...base, scaleRev: 'sight-1'}), sightScale)
  const stamped = {...base, scaleRev: 'sight-1'}, r = dealScale(stamped), {step} = band(chain[r.piece].unit)
  assert.deepEqual(replayScale(stamped, {guess: r.start + step / 3}, 3000), {ok: false, reason: 'invalid'})
})

test('the contract has no server dependency and reads no clock or environment', () => {
  const src = readFileSync(new URL('../packages/game-core/scaleRevision.ts', import.meta.url), 'utf8')
  const from = [...src.matchAll(/from\s+'([^']+)'/g)].map(m => m[1])
  assert.deepEqual(from.sort(), ['./common.ts', './dailyDeck.ts', './scale.ts', './scalePresentation.ts'])
  assert.equal(/process\.env|Deno\.env|Date\.now\(|new Date\(\)/.test(src), false)
  // ruler-1 deals through dailyDeck.ts, which must stay as clean.
  const deck = readFileSync(new URL('../packages/game-core/dailyDeck.ts', import.meta.url), 'utf8')
  assert.deepEqual([...deck.matchAll(/from\s+'([^']+)'/g)].map(m => m[1]), ['./common.ts'])
  assert.equal(/process\.env|Deno\.env|Date\.now\(|new Date\(\)/.test(deck), false)
})
