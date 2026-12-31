// The rules of the canal crossing: node --test tests/crossing.test.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CROSSING_LIFETIME, CROSSING_REVISION, GUESS_MAX, GUESS_MIN, GUESS_START, closer, crossing, crossingToken, estimate, freshCrossing,
  parseCrossing, readCrossingReply, scoreCrossing, validGuess, validSeed, validToken} from '../packages/game-core/crossing.ts'
import {scaleScore} from '../packages/game-core/scale.ts'

const tenth = x => Math.round(x * 10)
const ranges = [[0, 60000], [2 ** 32, 2 ** 32 + 4000], [2 ** 45 + 1, 2 ** 45 + 4001], [Number.MAX_SAFE_INTEGER - 4000, Number.MAX_SAFE_INTEGER]]
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_'

test('the story crossing is a 2 m rail and a 5 m gap, measured from 1.0 to 8.5 m starting at 3.0', () => {
  assert.deepEqual(crossing(0), {seed: 0, reference: 2, span: 5})
  assert.deepEqual([GUESS_MIN, GUESS_MAX, GUESS_START], [1, 8.5, 3])
  assert.equal(CROSSING_REVISION, 1)
})

test('every other seed is a canal in tenths of a metre that the ruler and the picture can hold', () => {
  for (const [from, to] of ranges) for (let n = Math.max(1, from); n <= to; n++) {
    const c = crossing(n), r = tenth(c.reference), s = tenth(c.span)
    assert.equal(c.seed, n)
    assert.deepEqual([c.reference, c.span], [r / 10, s / 10], 'whole tenths, seed ' + n)
    assert.ok(s >= 20 && s <= 75 && s !== 50, 'gap of seed ' + n + ' is ' + c.span)
    assert.ok(r * 100 >= s * 25 && r * 100 <= s * 65, 'rail of seed ' + n + ' is ' + c.reference + ' for ' + c.span)
    assert.ok(validGuess(c.span))
  }
})

test('a replay is a fresh canal: gap, rail and rails across all change, and the last answer scores 80 at most', () => {
  let worst = 0, worstInRails = 0
  for (const [from, to] of ranges) for (let n = from; n < to; n++) {
    const a = crossing(n), b = crossing(n + 1)
    assert.ok(freshCrossing(a, b), n + ' then ' + (n + 1))
    assert.ok(Math.max(a.span, b.span) / Math.min(a.span, b.span) >= 1.15 - 1e-9)
    const rails = (a.span / a.reference) / (b.span / b.reference)
    assert.ok(Math.max(rails, 1 / rails) >= 1.15 - 1e-9)
    assert.ok(Math.abs(tenth(a.reference) - tenth(b.reference)) >= 2)
    worst = Math.max(worst, scoreCrossing(n + 1, a.span))
    const counted = tenth(a.span / a.reference * b.reference) / 10      // "it was 2.5 rails last time"
    if (validGuess(counted)) worstInRails = Math.max(worstInRails, scoreCrossing(n + 1, counted))
  }
  assert.equal(worst, 80)
  assert.ok(worstInRails <= 84, 'rounded to the ruler: ' + worstInRails)
  assert.deepEqual([crossing(1).reference !== 2, crossing(1).span !== 5], [true, true])
})

test('between any two canals a fresh one exists, so no seed is left without one', () => {
  const all = [crossing(0)]
  for (let s = 20; s <= 75; s++) if (s !== 50) for (let r = Math.ceil(s * 25 / 100); r <= Math.floor(s * 65 / 100); r++) all.push({seed: 0, reference: r / 10, span: s / 10})
  assert.equal(all.length, 1053)
  for (const a of all) for (const b of all) assert.ok(all.some(c => freshCrossing(a, c) && freshCrossing(c, b)), JSON.stringify([a, b]))
})

test('the same seed is the same canal, pinned to this revision', () => {
  let h = 2166136261
  for (let n = 0; n < 512; n++) {
    const c = crossing(n)
    assert.deepEqual(crossing(n), c)
    for (const ch of c.reference + '/' + c.span + ';') h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  }
  // A different number here means the canals changed: raise CROSSING_REVISION with it, so open invites are refused.
  assert.equal((h >>> 0).toString(16), '6a64a8d4')
  assert.deepEqual([1, 2, 3].map(n => [crossing(n).reference, crossing(n).span]), [[4.7, 7.3], [2.1, 5.6], [0.9, 3]])
})

test('a seed that is not a whole number from 0 up is the story crossing', () => {
  for (const seed of [-1, 1.5, NaN, Infinity, 2 ** 53, '3', null, undefined, {}]) {
    assert.equal(validSeed(seed), false)
    assert.deepEqual(crossing(seed), crossing(0))
  }
  assert.ok(validSeed(0) && validSeed(Number.MAX_SAFE_INTEGER))
})

test('an estimate scores as To Scale does, with its signed error in metres', () => {
  for (const seed of [0, 1, 2, 7, 2 ** 40 + 3]) for (let t = 10; t <= 85; t++) {
    const guess = t / 10, {span} = crossing(seed)
    assert.equal(scoreCrossing(seed, guess), scaleScore(guess, span))
    assert.deepEqual(estimate(seed, guess), {guess, score: scaleScore(guess, span), delta: (t - tenth(span)) / 10})
  }
  assert.deepEqual(estimate(0, 4.6), {guess: 4.6, score: 88, delta: -0.4})
  assert.deepEqual(estimate(0, 5), {guess: 5, score: 100, delta: 0})
  for (const guess of [0.9, 8.6, 4.65, 0, -3, NaN, Infinity, '5', null, undefined]) {
    assert.equal(validGuess(guess), false)
    assert.equal(scoreCrossing(0, guess), 0)
    assert.equal(estimate(0, guess), undefined)
  }
  assert.ok(validGuess(0.1 + 0.2 + 2.7), 'a tenth that arrives as 3.0000000000000004 is still 3.0')
})

test('closer is decided in metres, and the same distance is a tie', () => {
  const e = guess => estimate(0, guess)
  assert.deepEqual([e(4.6).score, e(5.4).score], [88, 89], 'not the same score')
  assert.equal(closer(e(4.6), e(5.4)), 'tie', 'but the same distance: one 0.4 short, one 0.4 long')
  assert.equal(closer(e(5), e(5)), 'tie')
  assert.equal(closer(e(4.7), e(5.4)), 'mine')
  assert.equal(closer(e(4.1), e(5.4)), 'theirs')
  assert.equal(closer(e(5), e(5.1)), 'mine')
})

test('a request is exactly one of five shapes', () => {
  const create = {op: 'create', attempt: 'a1b2c3d4e5f6g7h8', seed: 0, guess: 4.6, locale: 'sr'}
  assert.deepEqual(parseCrossing(create), create)
  assert.deepEqual(parseCrossing({...create, guess: 4.6000000001}), create)
  for (const op of ['state', 'join', 'rematch']) assert.deepEqual(parseCrossing({op, token: TOKEN}), {op, token: TOKEN})
  assert.deepEqual(parseCrossing({op: 'lock', token: TOKEN, guess: 8.5}), {op: 'lock', token: TOKEN, guess: 8.5})
  for (const bad of [null, undefined, 3, 'state', [], [create], {}, {op: 'state'}, {op: 'state', token: TOKEN, guess: 3}, {op: 'lock', token: TOKEN},
    {op: 'lock', token: TOKEN, guess: 4.65}, {op: 'lock', token: TOKEN, guess: '4'}, {op: 'lock', token: TOKEN.slice(1), guess: 4}, {op: 'open', token: TOKEN},
    {op: 'state', token: TOKEN + 'A'}, {op: 'state', token: TOKEN.replace('-', '.')}, {...create, extra: 1}, {...create, attempt: 'short'}, {...create, attempt: 'x'.repeat(65)},
    {...create, attempt: 'has space 1234567'}, {...create, seed: -1}, {...create, seed: 1.5}, {...create, seed: '0'}, {...create, guess: 9}, {...create, locale: 'de'},
    {op: 'create', attempt: create.attempt, seed: 0, guess: 4.6}, {...create, name: 'Mallory', locale: undefined}, {op: 'rematch', token: TOKEN, seed: 5}]) {
    assert.equal(parseCrossing(bad), undefined, JSON.stringify(bad))
  }
})

test('an invite is read from a link or a pasted code, and from nothing else', () => {
  assert.equal(crossingToken('http://127.0.0.1:8333/?crossing=' + TOKEN), TOKEN)
  assert.equal(crossingToken('?large=1&crossing=' + TOKEN + '&locale=sr'), TOKEN)
  assert.equal(crossingToken('  ' + TOKEN + '\n'), TOKEN)
  for (const bad of ['', TOKEN + 'A', TOKEN.slice(1), '?crossing=' + TOKEN + 'A', '?crossing=', '?room=' + TOKEN, 'x'.repeat(3000), null, 5, undefined]) {
    assert.equal(crossingToken(bad), undefined, String(bad).slice(0, 40))
  }
  assert.ok(validToken(TOKEN) && !validToken(TOKEN + '\n'))
})

test('what a host answers is read as numbers and known words, and worked out again', () => {
  const view = {token: TOKEN, revision: 1, locale: 'hr', expires: 1e12, round: 2, role: 'friend', joined: true, seed: 0, reference: 2, answered: true}
  const read = crossing => readCrossingReply({ok: true, test: true, crossing})
  assert.deepEqual(read(view), {ok: true, test: true, crossing: view})
  // A host that lies about a score or a difference is not believed: both come from the estimates.
  assert.deepEqual(read({...view, span: 99, mine: {guess: 4.6, score: 100, delta: 0, name: 'x'}, theirs: {guess: 5.4, score: 1, delta: 9}, note: '<b>hi</b>', next: TOKEN}).crossing,
    {...view, span: 5, mine: {guess: 4.6, score: 88, delta: -0.4}, theirs: {guess: 5.4, score: 89, delta: 0.4}, next: TOKEN})
  assert.equal(read({...view, next: TOKEN, nextDone: true}).crossing.nextDone, true)
  assert.deepEqual(read({...view, next: TOKEN, nextDone: 'yes'}).crossing, {...view, next: TOKEN})
  assert.deepEqual(read({...view, nextDone: true}).crossing, view, 'no rematch, nothing done in it')
  // Nobody's estimate is shown before the reader's own.
  assert.deepEqual(read({...view, theirs: {guess: 5.4}, span: 5}).crossing, view)
  // A visitor is told that the invite exists, and nothing of the canal.
  assert.deepEqual(read({...view, role: 'visitor', joined: false, seed: 0, reference: 2, mine: {guess: 4}}).crossing,
    {token: TOKEN, revision: 1, locale: 'hr', expires: 1e12, round: 2, role: 'visitor', joined: false})
  // Another rule set, or a rail these rules do not give for the seed: nothing to compare.
  assert.deepEqual(read({...view, revision: 2, mine: {guess: 4.6}}).crossing, {...view, revision: 2})
  assert.deepEqual(read({...view, reference: 2.1, mine: {guess: 4.6}}).crossing, {...view, reference: 2.1})
  for (const error of ['login', 'invalid', 'missing', 'expired', 'full', 'forbidden', 'early', 'limit', 'stale', 'revision', 'offline']) {
    assert.deepEqual(readCrossingReply({ok: false, error}), {ok: false, error})
  }
  const offline = {ok: false, error: 'offline'}
  for (const bad of [null, 'ok', 7, {}, {ok: false, error: 'pay now'}, {ok: true, crossing: view}, {ok: true, test: true}, read({...view, token: 'short'}), read({...view, role: 'admin'}),
    {ok: true, test: true, crossing: {...view, locale: 'xx'}}, {ok: true, test: true, crossing: {...view, seed: -4}}, {ok: true, test: true, crossing: {...view, round: 1.5}},
    {ok: true, test: true, crossing: {...view, joined: 'yes'}}, {ok: true, test: true, crossing: {...view, expires: 'soon'}}]) {
    assert.deepEqual(readCrossingReply(bad), offline, JSON.stringify(bad))
  }
})

test('an invite lasts seven days, as its screen says', () => {
  assert.equal(CROSSING_LIFETIME, 7 * 24 * 60 * 60 * 1000)
})
