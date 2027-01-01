// Daily revisions through the real engine on isolated memory stores, with a manual clock.
// A stand-in Nobody entry that knows 'almanac-1' deals its own board from the stamp and the board day,
// so these tests hold before and after the real registry learns the revision. No schedule ships.
import test from 'node:test'
import assert from 'node:assert/strict'
import {rng, seedFor, utcDate} from '../packages/game-core/common.ts'
import {CLIENT_DAILY_REVS, DAILY_REVS, FIRST_DAY, LAST_DAY, NO_DAILY_REVS, dailyClientSupports, dailyRevisionOn, dailyRevsOf,
  dailySchedule, parseClientDailyRevs, readDailySchedule, startedDailyEntries} from '../packages/game-core/dailyRevision.ts'
import {nobody} from '../packages/game-core/nobody.ts'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const FROM = '2027-02-01', UNTIL = '2027-02-08', DAY = 86_400_000, HOUR = 3_600_000
const MID = Date.parse(FROM + 'T00:00:00Z'), END = Date.parse(UNTIL + 'T00:00:00Z')
const SCHED = dailySchedule([{rev: 'almanac-1', from: FROM, until: UNTIL}])
const NEW = {supports: {daily: ['almanac-1']}}
const UPGRADE = {ok: false, error: 'upgrade', need: 'daily:almanac-1'}
const UNAVAILABLE = {ok: false, error: 'game', reason: 'Daily revision unavailable'}
const OLD_ASKS = [{}, {supports: {}}, {supports: {daily: []}}, {supports: {daily: 'almanac-1'}}, {supports: {daily: ['almanac-2']}},
  {supports: {daily: [{rev: 'almanac-1'}]}}, {supports: {daily: Array(9).fill('almanac-1')}}, {supports: {scale: ['sight-1']}},
  {supports: ['almanac-1']}, {dailyRev: 'almanac-1'}]
const wire = v => JSON.parse(JSON.stringify(v ?? null))
const dayOf = ms => utcDate(ms)

// ------------------------------------------------------------ stand-in registries

/** Every deal the stand-in saw, to prove what the engine passes. */
const seen = []
const almanacSeed = d => {
  if (d.dailyRev !== 'almanac-1' || typeof d.day !== 'string' || d.mode !== 'daily') throw new RangeError('unknown_revision')
  return seedFor('test-almanac', d.day)
}
const almanacRound = (d, snapshot) => nobody.generate(almanacSeed(d), d.difficulty, d.locale, d.mode, snapshot)
/** Knows the stamp: legacy deals go to the real entry untouched. */
const knows = {...registry, nobody: {...registry.nobody, dailyRevs: ['almanac-1'],
  round: (d, snapshot) => {
    seen.push({kind: d.day === null ? 'other' : 'daily', day: d.day, dailyRev: d.dailyRev})
    return d.dailyRev == null ? registry.nobody.round(d, snapshot) : almanacRound(d, snapshot)
  },
  pluginFor: d => { if (d.dailyRev == null || d.dailyRev === 'almanac-1') return registry.nobody.plugin; throw new RangeError('unknown_revision') }}}
/** A registry from before the revision, whatever the real one declares by now. */
const { dailyRevs: _drop, ...oldNobody } = registry.nobody
const old = {...registry, nobody: oldNobody}

function server({schedule, at, store = memoryStore(), reg = knows, seed = 5} = {}) {
  const clock = {at}, errors = []
  const engine = createEngine({store, now: () => clock.at, random: rng(seed), registry: reg, small: true, onError: e => errors.push(e),
    ...(schedule ? {dailySchedule: schedule} : {})})
  const as = user => async ask => {
    const {status, body} = await engine.handle(user, wire(ask))
    return {...wire(body), status}
  }
  return {store, clock, errors, as}
}
const refused = (r, want) => {
  const {now: _, status, ...rest} = r
  assert.equal(status, 200)
  assert.deepEqual(rest, want)
}
const start = (call, ask = {}, game = 'nobody', mode = 'daily') => call({op: 'round.start', game, mode, locale: 'en', ...ask})
/** Skip every prompt: valid for exactly the prompts that were dealt. */
const skipAll = ids => ({answers: ids.map(id => ({id, text: null, ms: 1000}))})
const legacyIds = t => nobody.generate(t.seed, t.difficulty, t.locale, t.mode).ids
const stampedIds = t => almanacRound({...t, dailyRev: t.dailyRev, day: t.day}).ids
async function finish(s, user, ticket, ids) {
  s.clock.at += 6000
  return s.as(user)({op: 'round.finish', key: ticket.key, moves: skipAll(ids)})
}
const expected = (round, ids, elapsedMs) => registry.nobody.plugin.score({round, moves: skipAll(ids), elapsedMs})

// ------------------------------------------------------------ the schedule itself

test('schedule: off unless configured, only valid almanac entries inside [2027-01-01, 2032-01-01), until exclusive', () => {
  assert.deepEqual(DAILY_REVS, ['almanac-1'])
  assert.deepEqual(CLIENT_DAILY_REVS, ['almanac-1'])
  assert.deepEqual(NO_DAILY_REVS, [])
  assert.ok(Object.isFrozen(NO_DAILY_REVS) && Object.isFrozen(SCHED) && Object.isFrozen(SCHED[0]))
  assert.equal(FIRST_DAY, '2027-01-01')
  assert.equal(LAST_DAY, '2032-01-01')
  for (const env of [undefined, {}, {DAILY_REV_SCHEDULE: undefined}, {DAILY_REV_SCHEDULE: ''}]) assert.equal(readDailySchedule(env), NO_DAILY_REVS)
  assert.deepEqual(readDailySchedule({DAILY_REV_SCHEDULE: 'almanac-1@2027-02-01/2027-02-08, almanac-1@2027-03-01/2027-04-01'}),
    [{rev: 'almanac-1', from: '2027-02-01', until: '2027-02-08'}, {rev: 'almanac-1', from: '2027-03-01', until: '2027-04-01'}])
  assert.deepEqual(dailySchedule([{rev: 'almanac-1', from: '2027-01-01', until: '2032-01-01'}]).length, 1)
  for (const text of [' ', 'almanac-1', 'almanac-1@2027-02-01', 'almanac-1@2027-02-01..2027-02-08', 'almanac-2@2027-02-01/2027-02-08',
    'sight-1@2027-02-01/2027-02-08', 'almanac-1@2027-02-01/2027-02-08,', 'almanac-1@2027-2-01/2027-02-08'])
    assert.throws(() => readDailySchedule({DAILY_REV_SCHEDULE: text}), RangeError, text)
  const bad = [
    {rev: 'almanac-2', from: FROM, until: UNTIL}, {rev: 'almanac-1', from: FROM}, {rev: 'almanac-1', until: UNTIL},
    {rev: 'almanac-1', from: FROM, until: FROM}, {rev: 'almanac-1', from: UNTIL, until: FROM},
    {rev: 'almanac-1', from: '2026-12-31', until: UNTIL}, {rev: 'almanac-1', from: FROM, until: '2032-01-02'},
    {rev: 'almanac-1', from: '2027-02-30', until: '2027-03-05'}, {rev: 'almanac-1', from: '2027-02-01T00:00:00Z', until: UNTIL},
    {rev: 'almanac-1', from: FROM, until: UNTIL, game: 'lasso'}, {rev: 'almanac-1', from: 20270201, until: UNTIL}, null, 'almanac-1']
  for (const e of bad) assert.throws(() => dailySchedule([e]), RangeError, JSON.stringify(e))
  assert.throws(() => dailySchedule([{rev: 'almanac-1', from: FROM, until: '2027-02-10'}, {rev: 'almanac-1', from: '2027-02-09', until: '2027-02-20'}]), /order/)
  assert.throws(() => dailySchedule([{rev: 'almanac-1', from: '2027-03-01', until: '2027-03-02'}, {rev: 'almanac-1', from: FROM, until: UNTIL}]), /order/)
  assert.throws(() => dailySchedule(Array.from({length: 17}, (_, i) => ({rev: 'almanac-1', from: dayOf(MID + 2 * i * DAY), until: dayOf(MID + (2 * i + 1) * DAY)}))))
  assert.throws(() => dailySchedule('almanac-1@2027-02-01/2027-02-08'))
  // Adjacent entries touch without overlap.
  assert.equal(dailySchedule([{rev: 'almanac-1', from: FROM, until: UNTIL}, {rev: 'almanac-1', from: UNTIL, until: '2027-02-09'}]).length, 2)
})

test('schedule: the board day decides; Nobody only; clients declare capabilities, never rules', () => {
  assert.equal(dailyRevisionOn(SCHED, 'nobody', dayOf(MID - 1)), undefined)
  assert.equal(dailyRevisionOn(SCHED, 'nobody', FROM), 'almanac-1')
  assert.equal(dailyRevisionOn(SCHED, 'nobody', dayOf(END - 1)), 'almanac-1')
  assert.equal(dailyRevisionOn(SCHED, 'nobody', UNTIL), undefined)
  for (const g of ['lasso', 'scale', 'lockpick', 'perfect', 'line', 'top', 'touchdown']) assert.equal(dailyRevisionOn(SCHED, g, FROM), undefined)
  assert.equal(dailyRevisionOn(NO_DAILY_REVS, 'nobody', FROM), undefined)
  for (const day of ['2027-2-1', '2027-02-30', '', null]) assert.throws(() => dailyRevisionOn(SCHED, 'nobody', day), RangeError)
  assert.deepEqual(parseClientDailyRevs(['almanac-1', 'almanac-1', 'x', 3]), ['almanac-1'])
  for (const v of [undefined, null, 'almanac-1', {}, Array(9).fill('almanac-1')]) assert.deepEqual(parseClientDailyRevs(v), [])
  assert.equal(dailyClientSupports([], undefined), true)
  assert.equal(dailyClientSupports([], 'almanac-1'), false)
  assert.equal(dailyClientSupports(['almanac-1'], 'almanac-9'), false)
  assert.deepEqual(dailyRevsOf(old.nobody), [])
  assert.deepEqual(dailyRevsOf(knows.nobody), ['almanac-1'])
  assert.deepEqual(dailyRevsOf({dailyRevs: ['almanac-9']}), [])
  // Rollback check: removing or moving an entry that has begun would split those days.
  assert.deepEqual(startedDailyEntries(NO_DAILY_REVS, SCHED, MID + HOUR), ['nobody@' + FROM])
  assert.deepEqual(startedDailyEntries(NO_DAILY_REVS, SCHED, MID - 1), [])
  assert.deepEqual(startedDailyEntries(dailySchedule([{rev: 'almanac-1', from: FROM, until: '2027-02-03'}]), SCHED, MID + 3 * DAY),
    ['nobody@2027-02-03', 'nobody@2027-02-04'])
  assert.deepEqual(startedDailyEntries(SCHED, SCHED, MID + 3 * DAY), [])
})

// ------------------------------------------------------------ engine

test('off by default: nothing stamped, forged stamps and capabilities ignored, tickets and scores as before', async () => {
  // The real registry with no schedule is the baseline. A knowing registry, or a schedule for other days, changes nothing.
  const runs = []
  for (const opt of [{reg: registry}, {reg: knows}, {reg: knows, schedule: NO_DAILY_REVS},
    {reg: knows, schedule: dailySchedule([{rev: 'almanac-1', from: '2027-06-01', until: '2027-07-01'}])}]) {
    const s = server({...opt, at: MID + HOUR}), ann = s.as(u.ann), out = []
    const hello = await ann({op: 'hello'})
    // Announced only when configured and dealable, so a client can place a day it deals offline or in the archive.
    assert.deepEqual(hello.dailySchedule, opt.schedule?.length ? wire(opt.schedule) : undefined)
    const d = await start(ann, {...NEW, dailyRev: 'almanac-1'})
    assert.equal('dailyRev' in d.ticket, false)
    assert.equal(d.ticket.day, FROM)
    const f = await finish(s, u.ann, d.ticket, legacyIds(d.ticket))
    assert.equal(f.ok, true, JSON.stringify(f))
    assert.equal(f.score, expected(nobody.generate(d.ticket.seed, 'medium', 'en', 'daily', d.ticket.snapshot), legacyIds(d.ticket), f.elapsedMs))
    const e = await start(ann, NEW, 'nobody', 'endless')
    assert.equal('dailyRev' in e.ticket, false)
    const l = await start(ann, NEW, 'lockpick')
    assert.equal('dailyRev' in l.ticket, false)
    out.push(wire({d: d.ticket, f, e: e.ticket, l: l.ticket}))
    assert.deepEqual(s.errors, [])
    runs.push(out)
  }
  for (const r of runs.slice(1)) assert.deepEqual(r, runs[0])
})

test('scheduled: stamped by the board day, old clients refused before the day is used, rebuilt by the stamp alone', async () => {
  seen.length = 0
  const s = server({schedule: SCHED, at: MID - 3000}), ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
  assert.deepEqual((await ann({op: 'hello'})).dailySchedule, [{rev: 'almanac-1', from: FROM, until: UNTIL}])

  // The last instant of the day before: legacy, and still legacy when finished after midnight.
  const late = await start(bob, NEW)
  assert.equal(late.ticket.day, '2027-01-31')
  assert.equal('dailyRev' in late.ticket, false)
  const lf = await finish(s, u.bob, late.ticket, legacyIds(late.ticket))
  assert.ok(s.clock.at > MID)
  assert.equal(lf.ok, true, JSON.stringify(lf))
  assert.equal(lf.daily.day, '2027-01-31')

  // On the day: every client without the capability is refused, and nothing was written.
  s.clock.at = MID
  for (const ask of OLD_ASKS) refused(await start(ann, ask), UPGRADE)
  assert.deepEqual(await s.store.dailies(u.ann, FROM), [])
  assert.deepEqual((await ann({op: 'daily.status'})).games.nobody, {state: 'open'})

  // A build that can play it gets the stamp, then the same ticket on every retry, even concurrent ones.
  const [d, again] = await Promise.all([start(ann, NEW), start(ann, NEW)])
  assert.equal(d.ticket.dailyRev, 'almanac-1')
  assert.equal(d.ticket.day, FROM)
  assert.equal(again.ticket.key, d.ticket.key)
  assert.equal((await s.store.ticket(d.ticket.key)).dailyRev, 'almanac-1')
  assert.notDeepEqual(stampedIds(d.ticket), legacyIds(d.ticket), 'the stand-in board must differ from legacy for this test to bite')
  // Handing the dealt stamped ticket to an old build of the same player is refused too. The day stays unspent.
  for (const ask of OLD_ASKS) refused(await start(ann, ask), UPGRADE)
  assert.deepEqual((await ann({op: 'daily.status'})).games.nobody, {state: 'started'})

  // Moves for the legacy board are never scored on a stamped ticket.
  s.clock.at += 6000
  const wrong = await ann({op: 'round.finish', key: d.ticket.key, moves: skipAll(legacyIds(d.ticket))})
  assert.equal(wrong.error, 'invalid_moves')
  const f = await finish(s, u.ann, d.ticket, stampedIds(d.ticket))
  assert.equal(f.ok, true, JSON.stringify(f))
  assert.equal(f.daily.day, FROM)
  assert.equal(f.score, expected(almanacRound(d.ticket, d.ticket.snapshot), stampedIds(d.ticket), f.elapsedMs))
  const repeat = await finish(s, u.ann, d.ticket, stampedIds(d.ticket))
  assert.equal(repeat.repeat, true)
  assert.equal(repeat.score, f.score)
  refused(await start(ann, NEW), {ok: false, error: 'daily_used'})
  refused(await start(ann, {}), {ok: false, error: 'daily_used'})

  // The engine hands the registry the board day and the stamp for a Daily, and neither for anything else.
  assert.ok(seen.some(x => x.kind === 'daily' && x.day === FROM && x.dailyRev === 'almanac-1'))
  assert.ok(seen.some(x => x.kind === 'daily' && x.day === '2027-01-31' && x.dailyRev === null))
  const before = seen.length
  const e = await start(cy, {}, 'nobody', 'endless')
  assert.equal('dailyRev' in e.ticket, false)
  const ef = await finish(s, u.cy, e.ticket, nobody.generate(e.ticket.seed, e.ticket.difficulty, 'en', 'endless').ids)
  assert.equal(ef.ok, true, JSON.stringify(ef))
  assert.ok(seen.slice(before).length > 0 && seen.slice(before).every(x => x.kind === 'other' && x.dailyRev === null))

  // Other games and other Nobody modes need nothing.
  for (const game of ['lockpick', 'lasso', 'scale', 'perfect', 'line', 'top', 'touchdown']) {
    const t = await start(cy, {}, game)
    assert.equal(t.ok, true, game)
    assert.equal('dailyRev' in t.ticket, false)
  }
  const duel = await cy({op: 'duel.create', game: 'nobody', locale: 'en'})
  assert.equal(duel.ok, true)
  assert.equal('dailyRev' in duel.duel, false)

  // The last instant inside the window is stamped, the until day is legacy again for every client.
  s.clock.at = END - 1
  assert.equal((await start(s.as(u.dee), NEW)).ticket.dailyRev, 'almanac-1')
  s.clock.at = END
  const after = await start(s.as(u.eve), {})
  assert.equal(after.ticket.day, UNTIL)
  assert.equal('dailyRev' in after.ticket, false)
  assert.deepEqual(s.errors, [])
})

test('restarts and rollback: an issued stamp is kept, handed only to capable builds and scored only by a registry that knows it', async () => {
  const store = memoryStore(), at = MID + 2 * HOUR
  const a = server({schedule: SCHED, at, store})
  const d = await start(a.as(u.ann), NEW)
  assert.equal(d.ticket.dailyRev, 'almanac-1')

  // Schedule rolled back (restart with it off): the dealt ticket keeps its stamp and its board.
  const b = server({at: at + 60_000, store, seed: 6})
  assert.equal('dailySchedule' in await b.as(u.ann)({op: 'hello'}), false)
  refused(await start(b.as(u.ann), {}), UPGRADE)
  const same = await start(b.as(u.ann), NEW)
  assert.equal(same.ticket.key, d.ticket.key)
  assert.equal(same.ticket.dailyRev, 'almanac-1')
  // New boards that day are legacy: the split the operator check warns about.
  assert.deepEqual(startedDailyEntries(NO_DAILY_REVS, SCHED, b.clock.at), ['nobody@' + FROM])
  assert.equal('dailyRev' in (await start(b.as(u.bob), {})).ticket, false)

  // Code rolled back (a registry that cannot deal it): never handed over, never scored, nothing settled.
  const c = server({schedule: SCHED, at: at + 120_000, store, reg: old, seed: 7})
  assert.equal(c.errors.length, 1)
  assert.match(String(c.errors[0]), /cannot deal: almanac-1@2027-02-01\/2027-02-08/)
  assert.equal('dailySchedule' in await c.as(u.ann)({op: 'hello'}), false)
  refused(await start(c.as(u.ann), NEW), UNAVAILABLE)
  c.clock.at += 6000
  const lost = await c.as(u.ann)({op: 'round.finish', key: d.ticket.key, moves: skipAll(stampedIds(d.ticket))})
  assert.equal(lost.status, 500)
  assert.equal(lost.error, 'server')
  assert.match(String(c.errors[1]), /unknown_revision/)
  assert.equal((await store.ticket(d.ticket.key)).settledAt, null)

  // Restored within the round's time: it finishes by its stamp, exactly once.
  const r = server({at: at + 180_000, store, seed: 8})
  const f = await finish(r, u.ann, d.ticket, stampedIds(d.ticket))
  assert.equal(f.ok, true, JSON.stringify(f))
  assert.equal(f.score, expected(almanacRound(d.ticket, d.ticket.snapshot), stampedIds(d.ticket), f.elapsedMs))
  assert.equal((await finish(r, u.ann, d.ticket, stampedIds(d.ticket))).repeat, true)
  assert.deepEqual(r.errors, [])
})

test('a registry that cannot deal the revision refuses the scheduled day for everyone before anything is written', async () => {
  const s = server({schedule: SCHED, at: MID + HOUR, reg: old})
  assert.match(String(s.errors[0]), /cannot deal/)
  for (const ask of [NEW, ...OLD_ASKS]) refused(await start(s.as(u.ann), ask), UNAVAILABLE)
  assert.deepEqual(await s.store.dailies(u.ann, FROM), [])
  // Legacy days, other modes and other games are untouched.
  assert.equal((await start(s.as(u.ann), {}, 'nobody', 'endless')).ok, true)
  assert.equal((await start(s.as(u.ann), {}, 'lockpick')).ok, true)
  s.clock.at = END
  const next = await start(s.as(u.ann), {})
  assert.equal(next.ok, true)
  assert.equal('dailyRev' in next.ticket, false)
})

test('a stored stamp nobody knows is never handed over or scored', async () => {
  const s = server({schedule: SCHED, at: MID + HOUR})
  const d = await start(s.as(u.ann), NEW)
  const row = await s.store.ticket(d.ticket.key)
  const alien = {...row, key: 'alienstampeddaily000000001', user: u.bob, dailyRev: 'almanac-9'}
  assert.equal(await s.store.commit({issue: [alien]}), 'ok')
  refused(await start(s.as(u.bob), {supports: {daily: ['almanac-1', 'almanac-9']}}), UNAVAILABLE)
  s.clock.at += 6000
  const r = await s.as(u.bob)({op: 'round.finish', key: alien.key, moves: skipAll(stampedIds(d.ticket))})
  assert.equal(r.status, 500)
  assert.match(String(s.errors.at(-1)), /unknown_revision/)
  assert.equal((await s.store.ticket(alien.key)).settledAt, null)
})

test('the real registry: refuses the stamp until its Nobody entry declares it, then deals and scores it through the engine', async () => {
  const s = server({schedule: SCHED, at: MID + HOUR, reg: registry})
  if (!dailyRevsOf(registry.nobody).includes('almanac-1')) {
    assert.match(String(s.errors[0]), /cannot deal/)
    refused(await start(s.as(u.ann), NEW), UNAVAILABLE)
    assert.deepEqual(await s.store.dailies(u.ann, FROM), [])
    return
  }
  assert.deepEqual(s.errors, [])
  refused(await start(s.as(u.ann), {}), UPGRADE)
  const d = await start(s.as(u.ann), NEW)
  assert.equal(d.ticket.dailyRev, 'almanac-1')
  const round = registry.nobody.round({game: 'nobody', seed: d.ticket.seed, difficulty: 'medium', locale: 'en', mode: 'daily', variant: null,
    day: FROM, dailyRev: 'almanac-1'}, d.ticket.snapshot)
  const f = await finish(s, u.ann, d.ticket, round.ids)
  assert.equal(f.ok, true, JSON.stringify(f))
  const plugin = registry.nobody.pluginFor ? registry.nobody.pluginFor({game: 'nobody', dailyRev: 'almanac-1', day: FROM}) : registry.nobody.plugin
  assert.equal(f.score, plugin.score({round, moves: skipAll(round.ids), elapsedMs: f.elapsedMs}))
})
