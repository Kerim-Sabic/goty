// To Scale revisions through the real engine and rooms, on isolated memory stores.
// Every competitive and solo issue path: daily, endless, duel, war, raid, rooms.
import test from 'node:test'
import assert from 'node:assert/strict'
import {rng} from '../packages/game-core/common.ts'
import {chain} from '../packages/game-core/scale.ts'
import {band, tick} from '../packages/game-core/scalePresentation.ts'
import {OFF, dealScale, replayScale, scaleSchedule, sightScale} from '../packages/game-core/scaleRevision.ts'
import {attackTicket} from '../packages/game-core/world.ts'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {createRooms} from '../server/rooms.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const FROM = '2027-02-01', MID = Date.parse(FROM + 'T00:00:00Z'), HOUR = 3600_000
const SCHED = scaleSchedule([{rev: 'sight-1', from: FROM}])
const NEW = {supports: {scale: ['sight-1']}}
const UPGRADE = {ok: false, error: 'upgrade', need: 'scale:sight-1'}
const wire = v => JSON.parse(JSON.stringify(v ?? null))

/** One engine over a store. A second engine over the same store is a restart with another configuration. */
function server(scaleSchedule, at, store = memoryStore(), seed = 3) {
  const clock = {at}, errors = []
  const engine = createEngine({store, now: () => clock.at, random: rng(seed), registry, small: true, onError: e => errors.push(e),
    ...(scaleSchedule ? {scaleSchedule} : {})})
  const as = user => async ask => {
    const {status, body} = await engine.handle(user, wire(ask))
    return {...wire(body), status}
  }
  return {store, clock, errors, as}
}
const refused = (r, want = UPGRADE) => {
  const {now: _, status, ...rest} = r
  assert.equal(status, 200)
  assert.deepEqual(rest, want)
}
/** A guess on the lattice of the ticket's own rules. */
function honest(round, stamped) {
  const t = chain[round.piece], {lo, hi, step} = stamped ? band(t.unit) : t
  return tick(t.truth * 1.15, lo, hi, step)
}
async function play(s, user, ticket, ask = {}) {
  const row = await s.store.ticket(ticket.key)
  assert.equal(row.scaleRev, ticket.scaleRev)
  const round = dealScale(row), guess = honest(round, !!row.scaleRev)
  s.clock.at += 4000
  const done = await s.as(user)({op: 'round.finish', key: ticket.key, moves: {guess}, ...ask})
  assert.equal(done.ok, true, JSON.stringify(done))
  const want = replayScale(row, {guess}, done.elapsedMs)
  assert.equal(want.ok, true)
  assert.equal(done.score, want.score)
  assert.equal(want.rules, row.scaleRev ?? 'legacy')
  return {row, round, guess, done}
}

test('off by default: nothing stamped, forged revisions ignored, legacy replays unchanged', async () => {
  for (const s of [server(undefined, MID + HOUR), server(OFF, MID + HOUR)]) {
    const ann = s.as(u.ann)
    for (const ask of [{}, NEW, {scaleRev: 'sight-1'}, {...NEW, scaleRev: 'sight-1'}]) {
      const e = await ann({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en', ...ask})
      assert.equal('scaleRev' in e.ticket, false)
      await play(s, u.ann, e.ticket)
      const d = await ann({op: 'duel.create', game: 'scale', locale: 'en', ...ask})
      assert.equal('scaleRev' in d.duel, false)
    }
    const daily = await ann({op: 'round.start', game: 'scale', mode: 'daily', locale: 'bs', scaleRev: 'sight-1'})
    assert.equal('scaleRev' in daily.ticket, false)
    await play(s, u.ann, daily.ticket)
    assert.deepEqual(s.errors, [])
  }
})

test('endless and daily: stamped from the scheduled day, unsupported clients refused, other games untouched', async () => {
  const s = server(SCHED, MID - 4000), ann = s.as(u.ann), bob = s.as(u.bob)
  // The last instant before the day: legacy for everyone, and it stays legacy when finished after midnight.
  const late = await bob({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en'})
  assert.equal('scaleRev' in late.ticket, false)
  const lateDaily = await bob({op: 'round.start', game: 'scale', mode: 'daily', locale: 'en'})
  assert.equal(lateDaily.ticket.day, '2027-01-31')
  assert.equal('scaleRev' in lateDaily.ticket, false)
  await play(s, u.bob, late.ticket)
  assert.ok(s.clock.at >= MID)

  s.clock.at = MID
  for (const ask of [{}, {supports: {}}, {supports: {scale: []}}, {supports: {scale: 'sight-1'}}, {supports: {scale: ['sight-2']}},
    {scaleRev: 'sight-1'}, {supports: ['sight-1']}]) {
    refused(await ann({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en', ...ask}))
    refused(await ann({op: 'round.start', game: 'scale', mode: 'daily', locale: 'en', ...ask}))
  }
  // A forged revision does not stop a declared capability, and changes nothing.
  const e = await ann({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en', ...NEW, scaleRev: 'legacy'})
  assert.equal(e.ticket.scaleRev, 'sight-1')
  const r = await play(s, u.ann, e.ticket)
  assert.deepEqual(r.round, sightScale.generate(r.row.seed, r.row.difficulty, 'en', 'endless'))
  // Off-lattice moves are invalid under the stamp, never rescored as legacy.
  const e2 = await ann({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en', ...NEW})
  const row2 = await s.store.ticket(e2.ticket.key), round2 = dealScale(row2)
  s.clock.at += 4000
  const off = await ann({op: 'round.finish', key: e2.ticket.key, moves: {guess: round2.start + band(chain[round2.piece].unit).step / 3}})
  assert.equal(off.error, 'invalid_moves')

  // The daily: stamped once, handed back only to a build that can play it.
  const d = await ann({op: 'round.start', game: 'scale', mode: 'daily', locale: 'en', ...NEW})
  assert.equal(d.ticket.scaleRev, 'sight-1')
  assert.equal(d.ticket.day, FROM)
  refused(await ann({op: 'round.start', game: 'scale', mode: 'daily', locale: 'en'}))
  const again = await ann({op: 'round.start', game: 'scale', mode: 'daily', locale: 'en', ...NEW})
  assert.equal(again.ticket.key, d.ticket.key)
  await play(s, u.ann, d.ticket)

  // Other games, and the separate step ladder alone, need nothing.
  const lasso = await ann({op: 'round.start', game: 'lasso', mode: 'endless', locale: 'en'})
  assert.equal(lasso.ok, true)
  assert.equal('scaleRev' in lasso.ticket, false)
  const ladder = await ann({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en', variant: 'step-3'})
  assert.equal(ladder.ticket.variant, 'step-3')
  assert.equal('scaleRev' in ladder.ticket, false)
  await play(s, u.ann, ladder.ticket)
  assert.deepEqual(s.errors, [])
})

test('duels: stamped at creation, kept across a restart with another schedule, historic duels legacy forever', async () => {
  const store = memoryStore()
  // Created one millisecond before the day: legacy, even for seats that join and start after midnight.
  let s = server(SCHED, MID - 1, store, 11)
  const a = (await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en', ...NEW})).duel
  assert.equal('scaleRev' in a, false)
  s.clock.at = MID + HOUR
  assert.equal((await s.as(u.bob)({op: 'duel.join', code: a.code})).ok, true)
  for (const user of [u.bob, u.ann]) {
    const st = await s.as(user)({op: 'duel.start', duel: a.id})
    assert.equal(st.ok, true, JSON.stringify(st))
    assert.equal('scaleRev' in st.ticket, false)
    await play(s, user, st.ticket)
  }

  // Created at midnight: stamped. Unsupported builds cannot create, join or start it.
  s.clock.at = MID
  refused(await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en'}))
  refused(await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en', scaleRev: 'sight-1'}))
  const b = (await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en', attempt: 'attempt-scale-0001', ...NEW})).duel
  assert.equal(b.scaleRev, 'sight-1')
  refused(await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en', attempt: 'attempt-scale-0001'}))
  refused(await s.as(u.cy)({op: 'duel.join', code: b.code}))

  // Restart with the schedule removed: the stored stamp still rules this duel.
  s = server(OFF, MID + 2 * HOUR, store, 12)
  refused(await s.as(u.cy)({op: 'duel.join', code: b.code}))
  assert.equal((await s.as(u.cy)({op: 'duel.join', code: b.code, ...NEW})).duel.scaleRev, 'sight-1')
  refused(await s.as(u.cy)({op: 'duel.start', duel: b.id}))
  const seats = []
  for (const user of [u.cy, u.ann]) {
    const st = await s.as(user)({op: 'duel.start', duel: b.id, ...NEW})
    assert.equal(st.ticket.scaleRev, 'sight-1')
    refused(await s.as(user)({op: 'duel.start', duel: b.id}))
    seats.push(await play(s, user, st.ticket))
  }
  assert.deepEqual(seats[0].round, seats[1].round)
  assert.deepEqual(seats[0].round, sightScale.generate(seats[0].row.seed, 'medium', 'en', 'duel'))

  // A duel made while no schedule was set stays legacy after the schedule returns, for old builds too.
  const c = (await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en'})).duel
  assert.equal('scaleRev' in c, false)
  s = server(SCHED, MID + 3 * HOUR, store, 13)
  assert.equal((await s.as(u.dee)({op: 'duel.join', code: c.code})).ok, true)
  const old = await s.as(u.dee)({op: 'duel.start', duel: c.id})
  assert.equal('scaleRev' in old.ticket, false)
  await play(s, u.dee, old.ticket)

  // Live duels check again at ready. The ladder is never a stamped duel.
  const live = (await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en', sync: true, ...NEW})).duel
  await s.as(u.eve)({op: 'duel.join', code: live.code, ...NEW})
  refused(await s.as(u.eve)({op: 'duel.ready', duel: live.id}))
  assert.equal((await s.as(u.eve)({op: 'duel.ready', duel: live.id, ...NEW})).ok, true)
  const ladder = await s.as(u.ann)({op: 'duel.create', game: 'scale', locale: 'en', variant: 'step-2', ...NEW})
  assert.equal(ladder.error, 'rule')
  assert.deepEqual(s.errors, [])
})

/** A realm with one attackable Scale hex and one scouted Scale ruin. */
async function realm(s, user) {
  assert.equal((await s.as(user)({op: 'war.join'})).ok, true)
  const player = (await s.store.doc('player', user)).data, rdoc = await s.store.doc('realm', player.realm)
  const w = structuredClone(rdoc.data.world)
  const hex = w.tiles.findIndex((_, id) => { try { attackTicket(w, user, id, s.clock.at); return true } catch { return false } })
  assert.ok(hex >= 0, 'an attackable hex')
  const ruin = w.tiles.findIndex((t, id) => id !== hex && t.owner === null)
  assert.ok(ruin >= 0, 'a free tile')
  w.tiles[hex] = {...w.tiles[hex], game: 'scale'}
  w.tiles[ruin] = {...w.tiles[ruin], game: 'scale', feature: 'ruins'}
  for (const c of w.crews) { c.visible = [...new Set([...c.visible, ruin])]; c.cleared = c.cleared.filter(x => x !== ruin) }
  assert.equal(await s.store.commit({docs: [{...rdoc, data: {...rdoc.data, world: w}}]}), 'ok')
  return {hex, ruin}
}

test('war attacks and raids refuse unsupported builds while a revision applies', async () => {
  const s = server(SCHED, MID + HOUR), {hex, ruin} = await realm(s, u.ann)
  for (const ask of [{}, {scaleRev: 'sight-1'}, {supports: {scale: 'sight-1'}}]) {
    refused(await s.as(u.ann)({op: 'war.attack', hex, ...ask}))
    refused(await s.as(u.ann)({op: 'war.raid', hex: ruin, ...ask}))
  }
  const atk = await s.as(u.ann)({op: 'war.attack', hex, ...NEW})
  assert.equal(atk.ticket.scaleRev, 'sight-1', JSON.stringify(atk))
  assert.equal(atk.ticket.kind, 'war')
  // The open round is handed back only to a build that can play it.
  refused(await s.as(u.ann)({op: 'war.attack', hex}))
  assert.equal((await s.as(u.ann)({op: 'war.attack', hex, ...NEW})).ticket.key, atk.ticket.key)
  await play(s, u.ann, atk.ticket)
  const rd = await s.as(u.ann)({op: 'war.raid', hex: ruin, ...NEW})
  assert.equal(rd.ticket.scaleRev, 'sight-1', JSON.stringify(rd))
  assert.equal(rd.ticket.kind, 'raid')
  await play(s, u.ann, rd.ticket)
  assert.deepEqual(s.errors, [])

  // Off: the same attack is legacy for an old build.
  const o = server(OFF, MID + HOUR), h = await realm(o, u.ann)
  const plain = await o.as(u.ann)({op: 'war.attack', hex: h.hex})
  assert.equal('scaleRev' in plain.ticket, false)
  await play(o, u.ann, plain.ticket)
})

test('a stored stamp this build does not know is never scored', async () => {
  const s = server(SCHED, MID + HOUR)
  const e = await s.as(u.ann)({op: 'round.start', game: 'scale', mode: 'endless', locale: 'en', ...NEW})
  const row = await s.store.ticket(e.ticket.key)
  const alien = {...row, key: 'alienstampedticket0000001', scaleRev: 'sight-9'}
  assert.equal(await s.store.commit({issue: [alien]}), 'ok')
  s.clock.at += 4000
  const r = await s.as(u.ann)({op: 'round.finish', key: alien.key, moves: {guess: dealScale(row).start}})
  assert.equal(r.status, 500)
  assert.equal(r.error, 'server')
  assert.match(String(s.errors[0]), /unknown_revision/)
  assert.equal((await s.store.ticket(alien.key)).settledAt, null)
})

// ------------------------------------------------------------------ rooms

function rooms(scaleSchedule, at, store) {
  const clock = {at}
  const r = createRooms({now: () => clock.at, ...(scaleSchedule ? {scaleSchedule} : {}), ...(store ? {store} : {})})
  return {clock, call: (user, ask) => r.call(user, wire(ask))}
}
async function roomRound(r, user, code, ask = {}) {
  const p = await r.call(user, {op: 'play', code, ...ask})
  assert.equal(p.ok, true, JSON.stringify(p))
  const t = p.ticket, round = dealScale({game: t.id, seed: t.seed, difficulty: t.difficulty, locale: t.locale, mode: t.mode,
    variant: null, ...(t.scaleRev ? {scaleRev: t.scaleRev} : {})})
  return {ticket: t, round}
}
async function roomFinish(r, user, code, ticket, round, ask = {}) {
  const guess = honest(round, !!ticket.scaleRev)
  r.clock.at += 2000
  const f = await r.call(user, {op: 'finish', code, moves: {guess}, ...ask})
  assert.equal(f.ok, true, JSON.stringify(f))
  const me = f.room.standings.find(x => x.seat === f.room.me)
  const want = replayScale({game: 'scale', seed: ticket.seed, difficulty: 'medium', locale: ticket.locale, mode: 'duel', variant: null,
    ...(ticket.scaleRev ? {scaleRev: ticket.scaleRev} : {})}, {guess}, 2000)
  assert.equal(me.score, want.score)
  return me.score
}

test('rooms: off by default and old rooms stay playable by old builds', async () => {
  const r = rooms(undefined, MID + HOUR)
  const made = await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5, scaleRev: 'sight-1'})
  assert.equal(made.ok, false)       // unknown fields are still refused, as before
  const room = (await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5})).room
  assert.equal((await r.call(u.bob, {op: 'join', code: room.code})).ok, true)
  assert.equal((await r.call(u.ann, {op: 'start', code: room.code})).ok, true)
  const {ticket, round} = await roomRound(r, u.bob, room.code)
  assert.equal('scaleRev' in ticket, false)
  await roomFinish(r, u.bob, room.code, ticket, round)

  // A room made the instant before the day: legacy, and old builds play it after midnight.
  const s = rooms(SCHED, MID - 1)
  const early = (await s.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5})).room
  s.clock.at = MID + HOUR
  assert.equal((await s.call(u.bob, {op: 'join', code: early.code})).ok, true)
  assert.equal((await s.call(u.ann, {op: 'start', code: early.code})).ok, true)
  for (const user of [u.ann, u.bob]) {
    const x = await roomRound(s, user, early.code)
    assert.equal('scaleRev' in x.ticket, false)
    await roomFinish(s, user, early.code, x.ticket, x.round)
  }
})

test('rooms: stamped at creation; join, start, play and finish need a build that can play it', async () => {
  const r = rooms(SCHED, MID)
  assert.deepEqual(await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5}), {ok: false, error: 'upgrade'})
  assert.deepEqual(await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5, supports: 'sight-1'}), {ok: false, error: 'invalid'})
  assert.deepEqual(await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5, supports: {scale: 'sight-1'}}), {ok: false, error: 'upgrade'})
  const lasso = await r.call(u.ann, {op: 'create', game: 'lasso', locale: 'en', capacity: 5})
  assert.equal(lasso.ok, true)
  const room = (await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5, attempt: 'room-attempt-0001', ...NEW})).room
  assert.deepEqual(await r.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5, attempt: 'room-attempt-0001'}), {ok: false, error: 'upgrade'})
  assert.deepEqual(await r.call(u.bob, {op: 'join', code: room.code}), {ok: false, error: 'upgrade'})
  assert.equal((await r.call(u.bob, {op: 'join', code: room.code, ...NEW})).ok, true)
  assert.deepEqual(await r.call(u.ann, {op: 'start', code: room.code}), {ok: false, error: 'upgrade'})
  assert.equal((await r.call(u.ann, {op: 'start', code: room.code, ...NEW})).ok, true)
  assert.equal((await r.call(u.bob, {op: 'state', code: room.code})).ok, true)   // standings stay visible
  assert.deepEqual(await r.call(u.bob, {op: 'play', code: room.code}), {ok: false, error: 'upgrade'})
  const a = await roomRound(r, u.ann, room.code, NEW), b = await roomRound(r, u.bob, room.code, NEW)
  assert.equal(a.ticket.scaleRev, 'sight-1')
  assert.deepEqual(a.round, b.round)
  assert.deepEqual(a.round, sightScale.generate(a.ticket.seed, 'medium', 'en', 'duel'))
  r.clock.at += 2000
  assert.deepEqual(await r.call(u.ann, {op: 'finish', code: room.code, moves: {guess: honest(a.round, true)}}), {ok: false, error: 'upgrade'})
  // Off-lattice moves are invalid under the stamp.
  const off = await r.call(u.bob, {op: 'finish', code: room.code, moves: {guess: b.round.start + band(chain[b.round.piece].unit).step / 3}, ...NEW})
  assert.deepEqual(off, {ok: false, error: 'moves'})
  await roomFinish(r, u.ann, room.code, a.ticket, a.round, NEW)
})

test('rooms: a stored stamp this build does not know is never played or scored', async () => {
  const doc = {code: 'ABCDEFGH', game: 'scale', locale: 'en', capacity: 5, expires: MID + 86_400_000, seed: 77, running: true, version: 1,
    seats: [{user: u.ann, seat: 1, start: MID, score: null, ms: null}, {user: u.bob, seat: 2, start: null, score: null, ms: null}], scaleRev: 'sight-9'}
  let commits = 0
  const store = {read: async () => structuredClone(doc), recent: async () => [], commit: async () => { commits++; return 'ok' }}
  const r = rooms(OFF, MID + 5000, store)
  for (const ask of [{}, NEW, {supports: {scale: ['sight-9']}}]) {
    assert.deepEqual(await r.call(u.ann, {op: 'finish', code: doc.code, moves: {guess: 50}, ...ask}), {ok: false, error: 'upgrade'})
    assert.deepEqual(await r.call(u.bob, {op: 'play', code: doc.code, ...ask}), {ok: false, error: 'upgrade'})
  }
  assert.equal(commits, 0)
})
