// The in-memory host of private crossing invites: node --test tests/crossing-server.test.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCrossings, crossingLimits} from '../server/crossing.ts'
import {CROSSING_LIFETIME, crossing, freshCrossing, readCrossingReply, validToken} from '../packages/game-core/crossing.ts'

const DAY = 24 * 60 * 60 * 1000, ANN = 'guest-ann-7f3a', BEN = 'guest-ben-91c2', CY = 'guest-cy-55d0'
let attempts = 0
const attempt = () => 'attempt-' + String(++attempts).padStart(12, '0')
function host(options = {}) {
  const clock = {at: 1_800_000_000_000}
  const crossings = createCrossings({now: () => clock.at, ...options})
  const call = (user, ask) => crossings.call(user, ask)
  const view = async (user, ask) => {
    const r = await call(user, ask)
    assert.equal(r.ok, true, JSON.stringify([ask, r]))
    return r.crossing
  }
  const fault = async (user, ask) => {
    const r = await call(user, ask)
    assert.equal(r.ok, false, JSON.stringify([ask, r]))
    return r.error
  }
  const create = (user = ANN, guess = 4.6, seed = 0, locale = 'en') => view(user, {op: 'create', attempt: attempt(), seed, guess, locale})
  return {clock, crossings, call, view, fault, create}
}
/** Nothing in a reply names the gap, or anybody's estimate. */
const blind = v => !('span' in v) && !('mine' in v) && !('theirs' in v) && !/span|guess|score|delta/.test(JSON.stringify(v))

test('an invite exists only once asked for, and a lost reply is asked for again', async () => {
  const {crossings, call, view} = host()
  assert.equal(crossings.size(), 0)
  const ask = {op: 'create', attempt: attempt(), seed: 0, guess: 4.6, locale: 'sr'}
  const first = await view(ANN, ask)
  assert.ok(validToken(first.token))
  assert.deepEqual(first, {token: first.token, revision: 1, locale: 'sr', expires: 1_800_000_000_000 + CROSSING_LIFETIME, round: 0, joined: false,
    role: 'sender', seed: 0, reference: 2, answered: false, span: 5, mine: {guess: 4.6, score: 88, delta: -0.4}})
  assert.deepEqual(await view(ANN, ask), first, 'the same attempt is the same invite')
  assert.equal(crossings.size(), 1)
  assert.deepEqual(await call(ANN, {...ask, guess: 4.7}), {ok: false, error: 'stale'}, 'one attempt never becomes another estimate')
  assert.deepEqual(await call(ANN, {...ask, seed: 1}), {ok: false, error: 'stale'})
  assert.notEqual((await view(BEN, ask)).token, first.token, 'an attempt belongs to the player who made it')
  assert.notEqual((await view(ANN, {...ask, attempt: attempt()})).token, first.token)
})

test('the friend measures the same canal and is told nothing before their own estimate is locked', async () => {
  const {view, create} = host()
  const {token} = await create(ANN, 4.6)
  const seen = await view(BEN, {op: 'state', token})
  assert.deepEqual(Object.keys(seen).sort(), ['expires', 'joined', 'locale', 'revision', 'role', 'round', 'token'], 'a visitor learns that the invite exists')
  assert.equal(seen.role, 'visitor')
  const joined = await view(BEN, {op: 'join', token})
  assert.deepEqual(joined, {token, revision: 1, locale: 'en', expires: seen.expires, round: 0, joined: true, role: 'friend', seed: 0, reference: 2, answered: true})
  assert.ok(blind(seen) && blind(joined) && blind(await view(BEN, {op: 'state', token})) && blind(await view(BEN, {op: 'join', token})))
  assert.deepEqual([crossing(joined.seed).reference, crossing(joined.seed).span], [2, 5], 'the same seed draws the same canal for both')
  // The sender sees that the friend arrived, and still only the sender's own estimate.
  const waiting = await view(ANN, {op: 'state', token})
  assert.deepEqual([waiting.joined, waiting.answered, waiting.theirs, waiting.mine.guess], [true, false, undefined, 4.6])
})

test('both estimates appear after the lock, in signed metres, and equal distances tie', async () => {
  const {view, create} = host()
  const {token} = await create(ANN, 4.6)
  await view(BEN, {op: 'join', token})
  const mine = {guess: 5.4, score: 89, delta: 0.4}, theirs = {guess: 4.6, score: 88, delta: -0.4}
  const locked = await view(BEN, {op: 'lock', token, guess: 5.4})
  assert.deepEqual([locked.span, locked.mine, locked.theirs], [5, mine, theirs])
  assert.equal(Math.abs(locked.mine.delta), Math.abs(locked.theirs.delta), '0.4 m long and 0.4 m short: a tie, though the scores differ')
  assert.deepEqual([(await view(ANN, {op: 'state', token})).mine, (await view(ANN, {op: 'state', token})).theirs], [theirs, mine])
  // The first estimate stands: asking again, or with another number, answers the same.
  assert.deepEqual(await view(BEN, {op: 'lock', token, guess: 5.4}), locked)
  assert.deepEqual(await view(BEN, {op: 'lock', token, guess: 5}), locked)
  assert.deepEqual((await view(ANN, {op: 'lock', token, guess: 5})).mine, theirs, 'the sender cannot improve the estimate the invite was made with')
  assert.deepEqual(readCrossingReply({ok: true, test: true, crossing: locked}).crossing, locked, 'and the screen reads it as sent')
})

test('an invite is for one friend, and nobody else can estimate on it', async () => {
  const {view, fault, create} = host()
  const {token} = await create()
  assert.equal(await fault(CY, {op: 'lock', token, guess: 5}), 'forbidden', 'not without joining')
  assert.equal(await fault(CY, {op: 'rematch', token}), 'forbidden')
  await view(BEN, {op: 'join', token})
  for (const ask of [{op: 'state', token}, {op: 'join', token}, {op: 'lock', token, guess: 5}, {op: 'rematch', token}]) assert.equal(await fault(CY, ask), 'full')
  assert.equal((await view(ANN, {op: 'join', token})).role, 'sender', 'the sender opening the own link stays the sender')
  assert.equal((await view(BEN, {op: 'state', token})).answered, true)
})

test('a rematch is a fresh canal that both measure blind', async () => {
  const {view, fault, create, crossings} = host()
  const {token} = await create(ANN, 4.6)
  await view(BEN, {op: 'join', token})
  assert.equal(await fault(ANN, {op: 'rematch', token}), 'early', 'not before both estimates are in')
  assert.equal(await fault(BEN, {op: 'rematch', token}), 'early')
  await view(BEN, {op: 'lock', token, guess: 5.4})
  const next = await view(BEN, {op: 'rematch', token})
  assert.ok(validToken(next.token) && next.token !== token)
  assert.deepEqual([next.round, next.role, next.joined, next.answered, next.locale], [1, 'friend', true, false, 'en'])
  assert.ok(next.seed >= 2 ** 32, 'no canal of anybody\'s own replays, which count up from 0')
  assert.ok(freshCrossing(crossing(0), crossing(next.seed)), JSON.stringify(crossing(next.seed)))
  assert.equal(next.reference, crossing(next.seed).reference)
  assert.ok(blind(next))
  // Asked again by either player, it is the same rematch, and the old invite points at it.
  const other = await view(ANN, {op: 'rematch', token})
  assert.deepEqual([other.token, other.role, other.seed], [next.token, 'sender', next.seed])
  assert.ok(blind(other))
  assert.equal((await view(BEN, {op: 'rematch', token})).token, next.token)
  assert.equal((await view(ANN, {op: 'state', token})).next, next.token)
  assert.equal((await view(ANN, {op: 'state', token})).nextDone, undefined, 'the rematch still waits for this player')
  assert.equal(crossings.size(), 2)
  // The first to lock sees the gap and waits; the second sees both.
  const span = crossing(next.seed).span
  const early = await view(ANN, {op: 'lock', token: next.token, guess: 3})
  assert.deepEqual([(await view(ANN, {op: 'state', token})).nextDone, (await view(BEN, {op: 'state', token})).nextDone], [true, undefined])
  assert.deepEqual([early.span, early.mine.guess, early.answered, early.theirs], [span, 3, false, undefined])
  assert.ok(blind(await view(BEN, {op: 'state', token: next.token})), 'which tells the other player nothing')
  const late = await view(BEN, {op: 'lock', token: next.token, guess: 3.2})
  assert.deepEqual([late.span, late.mine.guess, late.theirs.guess], [span, 3.2, 3])
  assert.equal((await view(ANN, {op: 'state', token: next.token})).theirs.guess, 3.2)
  // The old invite says who has already measured the rematch, and nothing of what was measured.
  const old = await view(ANN, {op: 'state', token})
  assert.deepEqual([old.next, old.nextDone, old.span, old.theirs.guess], [next.token, true, 5, 5.4])
  assert.equal((await view(BEN, {op: 'state', token})).nextDone, true)
})

test('every rematch in a chain is fresh after the canal before it, up to the cap', async () => {
  const {view, fault, create} = host({limits: {rounds: 6, daily: 100}})
  let {token} = await create(ANN, 5)
  await view(BEN, {op: 'join', token})
  await view(BEN, {op: 'lock', token, guess: 5})
  let before = crossing(0)
  const seeds = new Set([0])
  for (let round = 1; round <= 6; round++) {
    const next = await view(round % 2 ? BEN : ANN, {op: 'rematch', token})
    assert.equal(next.round, round)
    assert.ok(freshCrossing(before, crossing(next.seed)), 'round ' + round)
    seeds.add(next.seed)
    before = crossing(next.seed)
    token = next.token
    await view(ANN, {op: 'lock', token, guess: 4})
    await view(BEN, {op: 'lock', token, guess: 4.1})
  }
  assert.equal(seeds.size, 7)
  assert.equal(await fault(ANN, {op: 'rematch', token}), 'limit')
})

test('an invite expires after seven days, and is gone a day later', async () => {
  const {clock, crossings, view, fault, create} = host()
  const {token, expires} = await create()
  await view(BEN, {op: 'join', token})
  clock.at = expires - 1
  assert.equal((await view(BEN, {op: 'state', token})).role, 'friend')
  clock.at = expires
  for (const ask of [{op: 'state', token}, {op: 'join', token}, {op: 'lock', token, guess: 5}, {op: 'rematch', token}]) {
    assert.equal(await fault(BEN, ask), 'expired')
    assert.equal(await fault(ANN, ask), 'expired')
  }
  assert.equal(crossings.size(), 1)
  clock.at = expires + DAY
  assert.equal(await fault(ANN, {op: 'state', token}), 'missing')
  assert.equal(crossings.size(), 0)
})

test('one player cannot pile up invites', async () => {
  const {clock, view, fault, create} = host()
  const tokens = []
  for (let i = 0; i < crossingLimits.active; i++) tokens.push((await create(ANN)).token)
  assert.equal(await fault(ANN, {op: 'create', attempt: attempt(), seed: 0, guess: 5, locale: 'en'}), 'limit', crossingLimits.active + ' may wait at once')
  await view(BEN, {op: 'join', token: tokens[0]})
  await view(BEN, {op: 'lock', token: tokens[0], guess: 5})
  await create(ANN)                                       // a finished one makes room
  assert.equal(await fault(ANN, {op: 'create', attempt: attempt(), seed: 0, guess: 5, locale: 'en'}), 'limit')
  assert.equal((await create(BEN)).role, 'sender', 'another player is not held back by it')
  // A day's worth: finished invites free a place, but not the day's count.
  const day = host()
  for (let i = 0; i < crossingLimits.daily; i++) {
    const {token} = await day.create(ANN)
    await day.view(BEN, {op: 'join', token})
    await day.view(BEN, {op: 'lock', token, guess: 5})
    day.clock.at += 61_000
  }
  assert.equal(await day.fault(ANN, {op: 'create', attempt: attempt(), seed: 0, guess: 5, locale: 'en'}), 'limit')
  day.clock.at += DAY
  assert.equal((await day.create(ANN)).round, 0)
  assert.equal(clock.at, 1_800_000_000_000)
})

test('guessing links is slowed, and never answers more than "missing"', async () => {
  const {clock, view, fault, create, call} = host()
  const mine = (await create(ANN)).token, theirs = (await create(BEN)).token
  const guesses = Array.from({length: crossingLimits.misses}, (_, i) => 'x'.repeat(20) + String(i).padStart(2, '0'))
  for (const token of guesses) assert.deepEqual(await call(CY, {op: 'state', token}), {ok: false, error: 'missing'})
  assert.equal(await fault(CY, {op: 'state', token: guesses[0]}), 'limit')
  assert.equal(await fault(CY, {op: 'join', token: theirs}), 'limit', 'also for a real link, for the rest of the minute')
  assert.equal((await view(ANN, {op: 'state', token: mine})).role, 'sender', 'one player guessing does not slow another')
  clock.at += 60_000
  assert.equal((await view(CY, {op: 'join', token: theirs})).role, 'friend')
  // The own invites never count as guesses.
  for (let i = 0; i < 40; i++) assert.equal((await view(ANN, {op: 'state', token: mine})).role, 'sender')
})

test('requests are capped per player and per minute, and the memory in total', async () => {
  const quick = host({limits: {calls: 5}})
  const {token} = await quick.create(ANN)
  for (let i = 0; i < 4; i++) await quick.view(ANN, {op: 'state', token})
  assert.equal(await quick.fault(ANN, {op: 'state', token}), 'limit')
  assert.equal((await quick.view(BEN, {op: 'state', token})).role, 'visitor')
  quick.clock.at += 60_000
  assert.equal((await quick.view(ANN, {op: 'state', token})).role, 'sender')

  const small = host({limits: {total: 2}})
  const kept = await small.create(ANN)
  await small.create(BEN)
  assert.equal(await small.fault(CY, {op: 'create', attempt: attempt(), seed: 0, guess: 5, locale: 'en'}), 'limit')
  small.clock.at = kept.expires + DAY
  assert.equal((await small.create(CY)).role, 'sender', 'room again once the old ones are gone')
  assert.equal(small.crossings.size(), 1)
})

test('links are 22 characters that cannot be guessed or listed', async () => {
  const {create} = host()
  const tokens = new Set()
  for (let u = 0; u < 60; u++) for (let i = 0; i < 5; i++) tokens.add((await create('guest-' + u)).token)
  assert.equal(tokens.size, 300)
  for (const token of tokens) assert.match(token, /^[A-Za-z0-9_-]{22}$/)
  const used = new Set([...tokens].join(''))
  assert.ok(used.size > 56, 'drawn from 64 characters: ' + used.size)
  // With chosen bytes the link is exactly those bytes, six bits each: 132 bits, nothing derived from a player or a clock.
  const fixed = createCrossings({bytes: n => Uint8Array.from({length: n}, (_, i) => i * 3)})
  const made = await fixed.call(ANN, {op: 'create', attempt: attempt(), seed: 0, guess: 5, locale: 'en'})
  assert.equal(made.crossing.token, 'ADGJMPSVYbehknqtwz258_')
})

test('no reply names a player', async () => {
  const {call, create} = host()
  const {token} = await create(ANN)
  const replies = [await call(BEN, {op: 'state', token}), await call(BEN, {op: 'join', token}), await call(BEN, {op: 'lock', token, guess: 5.1}),
    await call(ANN, {op: 'state', token}), await call(ANN, {op: 'rematch', token}), await call(BEN, {op: 'rematch', token}), await call(CY, {op: 'state', token})]
  const text = JSON.stringify(replies)
  for (const id of [ANN, BEN, CY, 'guest']) assert.ok(!text.includes(id), id)
  assert.deepEqual(replies.map(r => r.ok), [true, true, true, true, true, true, false])
})

test('a request without a player, or one that is not a request, changes nothing and never throws', async () => {
  const {crossings, call} = host()
  const ask = {op: 'create', attempt: attempt(), seed: 0, guess: 5, locale: 'en'}
  for (const user of [null, undefined, '', 'x'.repeat(129), 7, {}]) assert.deepEqual(await call(user, ask), {ok: false, error: 'login'})
  for (const bad of [null, undefined, 'state', 7, [], {}, {op: 'state'}, {op: 'state', token: 'short'}, {...ask, guess: 9}, {...ask, seed: -1}, {...ask, locale: 'de'},
    {...ask, name: 'x'}, {op: 'lock', token: 'A'.repeat(22)}, {op: 'delete', token: 'A'.repeat(22)}, {op: 'create'}]) {
    assert.deepEqual(await call(ANN, bad), {ok: false, error: 'invalid'}, JSON.stringify(bad))
  }
  assert.equal(crossings.size(), 0)
  const broken = createCrossings({now: () => { throw Error('clock') }})
  assert.deepEqual(await broken.call(ANN, ask), {ok: false, error: 'offline'})
})

test('an invite made under other rules is refused, not replayed on another canal', async () => {
  const old = host({revision: 0})
  const made = await old.view(ANN, {op: 'create', attempt: attempt(), seed: 0, guess: 4.6, locale: 'en'})
  assert.equal(made.revision, 0)
  for (const ask of [{op: 'state', token: made.token}, {op: 'join', token: made.token}, {op: 'lock', token: made.token, guess: 5}]) {
    assert.equal(await old.fault(BEN, ask), 'revision')
  }
  assert.equal(await old.fault(ANN, {op: 'state', token: made.token}), 'revision')
})
