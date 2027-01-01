// Daily revisions on the device: the finish journal, saves and archive play.
// A stand-in Nobody entry that knows 'almanac-1' deals from the stamp and board day, so the server
// part holds before and after the real registry learns the revision. No schedule ships.
import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed, rng, seedFor} from '../packages/game-core/common.ts'
import {NO_DAILY_REVS, dailySchedule} from '../packages/game-core/dailyRevision.ts'
import {nobody} from '../packages/game-core/nobody.ts'
import {archiveRound} from '../packages/game-core/plus.ts'
import {consumeDaily, init, reward} from '../packages/game-core/progress.ts'
import {scaleSchedule} from '../packages/game-core/scaleRevision.ts'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'
import {addFinish, nextFinish, readQueue, rememberFinish} from '../src/finishQueue.ts'

const FROM = '2027-02-01', UNTIL = '2027-02-08', DAY = 86_400_000
const MID = Date.parse(FROM + 'T00:00:00Z')
const SCHED = dailySchedule([{rev: 'almanac-1', from: FROM, until: UNTIL}])
const LATER = MID + 20 * DAY
const wire = v => JSON.parse(JSON.stringify(v))
const plus = () => ({...init(), owned: ['plus-year']})
const dayAt = i => new Date(MID + i * DAY).toISOString().slice(0, 10)

const almanacRound = (d, snapshot) => {
  if (d.dailyRev !== 'almanac-1' || typeof d.day !== 'string') throw new RangeError('unknown_revision')
  return nobody.generate(seedFor('test-almanac', d.day), d.difficulty, d.locale, d.mode, snapshot)
}
const knows = {...registry, nobody: {...registry.nobody, dailyRevs: ['almanac-1'],
  round: (d, snapshot) => d.dailyRev == null ? registry.nobody.round(d, snapshot) : almanacRound(d, snapshot),
  pluginFor: d => { if (d.dailyRev == null || d.dailyRev === 'almanac-1') return registry.nobody.plugin; throw new RangeError('unknown_revision') }}}
const skipAll = ids => ({answers: ids.map(id => ({id, text: null, ms: 1000}))})

// ------------------------------------------------------------ saves

test('consumeDaily: unchanged without a revision, records a Nobody revision once, never for other games', () => {
  const base = plus()
  const legacy = consumeDaily(base, 'nobody', FROM)
  assert.deepEqual(legacy, {...base, daily: {[FROM + '/nobody']: -1}})
  assert.equal('nobodyDays' in legacy, false)
  const stamped = consumeDaily(base, 'nobody', FROM, 'almanac-1')
  assert.deepEqual(stamped, {...legacy, nobodyDays: {[FROM]: 'almanac-1'}})
  for (const [game, rev] of [['lasso', 'almanac-1'], ['scale', 'almanac-1'], ['nobody', 'almanac-9'], ['nobody', null]])
    assert.deepEqual(consumeDaily(base, game, FROM, rev), {...base, daily: {[FROM + '/' + game]: -1}}, game + ' ' + rev)
  assert.throws(() => consumeDaily(stamped, 'nobody', FROM, 'almanac-1'), /Daily used/)
  assert.equal(base.nobodyDays, undefined, 'the input save is never mutated')
})

test('reward: a settled stamped Nobody Daily records its day once; everything else is as before', () => {
  const entry = {game: 'nobody', seed: dailySeed('nobody', FROM), mode: 'daily', day: FROM, score: 70, ms: 41_000}
  const base = {...plus(), scaleDays: {'2027-01-20': 'sight-1'}, wishlist: ['starter'], lastDaily: '2027-01-31', streak: 4}
  const opened = consumeDaily(base, 'nobody', FROM)
  const legacy = reward(opened, entry)
  assert.equal('nobodyDays' in legacy, false)
  const stamped = reward(opened, {...entry, dailyRev: 'almanac-1'})
  const {nobodyDays, history, ...rest} = stamped
  assert.deepEqual(nobodyDays, {[FROM]: 'almanac-1'})
  assert.deepEqual(history[0], {...entry, dailyRev: 'almanac-1'})
  const {history: lh, ...legacyRest} = legacy
  assert.deepEqual(rest, legacyRest, 'scores, streak, stats and unrelated fields match the unstamped result')
  assert.deepEqual(stamped.scaleDays, base.scaleDays)
  assert.equal(stamped.daily[FROM + '/nobody'], 70)
  // Only a Nobody Daily with a known revision is recorded.
  for (const other of [{game: 'lasso'}, {dailyRev: 'almanac-9'}, {dailyRev: null}]) {
    const e = {...entry, ...other, dailyRev: other.dailyRev === undefined ? 'almanac-1' : other.dailyRev}
    assert.equal('nobodyDays' in reward(consumeDaily(base, e.game, FROM), e), false, JSON.stringify(other))
  }
  assert.equal('nobodyDays' in reward(base, {...entry, mode: 'endless', dailyRev: 'almanac-1'}), false)
  // Opened with the stamp (an interrupted start), settled later: the first record stays.
  const early = consumeDaily(base, 'nobody', FROM, 'almanac-1')
  assert.deepEqual(reward(early, entry).nobodyDays, {[FROM]: 'almanac-1'})
  assert.deepEqual(reward(early, {...entry, dailyRev: 'almanac-1'}).nobodyDays, {[FROM]: 'almanac-1'})
  // Other days already recorded are kept.
  const older = {...consumeDaily(base, 'nobody', FROM), nobodyDays: {'2027-01-15': 'almanac-1'}}
  assert.deepEqual(reward(older, {...entry, dailyRev: 'almanac-1'}).nobodyDays, {'2027-01-15': 'almanac-1', [FROM]: 'almanac-1'})
})

// ------------------------------------------------------------ archive

test('archiveRound: recorded revision wins over any schedule, played unstamped days stay legacy, unseen days follow the host', () => {
  const base = plus(), day = dayAt(2)
  const legacyShape = {id: 'nobody', day, mode: 'daily', difficulty: 'medium', seed: dailySeed('nobody', day), locale: 'en', archive: true, unranked: true}
  // Unseen day: the host's schedule decides. No schedule, or the default sixth argument: the unchanged legacy shape.
  assert.deepEqual(archiveRound(base, 'nobody', day, LATER), legacyShape)
  assert.deepEqual(archiveRound(base, 'nobody', day, LATER, undefined, NO_DAILY_REVS), legacyShape)
  assert.deepEqual(archiveRound(base, 'nobody', day, LATER, undefined, SCHED), {dailyRev: 'almanac-1', ...legacyShape})
  assert.deepEqual(archiveRound(base, 'nobody', dayAt(-1), LATER, undefined, SCHED).dailyRev, undefined)
  assert.deepEqual(archiveRound(base, 'nobody', UNTIL, LATER, undefined, SCHED).dailyRev, undefined)
  assert.equal(archiveRound(base, 'nobody', dayAt(6), LATER, undefined, wire(SCHED)).dailyRev, 'almanac-1')
  // Other games never take it, and To Scale keeps its own rules with both arguments.
  for (const g of ['lasso', 'lockpick', 'top']) assert.equal('dailyRev' in archiveRound(base, g, day, LATER, undefined, SCHED), false)
  const scaleSched = scaleSchedule([{rev: 'sight-1', from: FROM}])
  assert.deepEqual(archiveRound(base, 'scale', day, LATER, scaleSched, SCHED), archiveRound(base, 'scale', day, LATER, scaleSched))
  assert.equal(archiveRound(base, 'scale', day, LATER, scaleSched, SCHED).scaleRev, 'sight-1')

  // Recorded: kept when the schedule is rolled back, moved or never sent.
  const played = reward(consumeDaily(base, 'nobody', day), {game: 'nobody', seed: dailySeed('nobody', day), mode: 'daily', day, score: 55, ms: 30_000, dailyRev: 'almanac-1'})
  for (const s of [NO_DAILY_REVS, undefined, dailySchedule([{rev: 'almanac-1', from: '2027-06-01', until: '2027-07-01'}])])
    assert.equal(archiveRound(played, 'nobody', day, LATER, undefined, s).dailyRev, 'almanac-1')
  // Also after a restore without history.
  assert.equal(archiveRound(wire({...played, history: []}), 'nobody', day, LATER).dailyRev, 'almanac-1')
  // An interrupted stamped start (opened, never settled) keeps its revision too.
  assert.equal(archiveRound(consumeDaily(base, 'nobody', day, 'almanac-1'), 'nobody', day, LATER).dailyRev, 'almanac-1')

  // Played or opened without a record: legacy, even on a scheduled day.
  for (const v of [-1, 0, 80]) {
    const save = {...base, daily: {[day + '/nobody']: v}}
    assert.deepEqual(archiveRound(save, 'nobody', day, LATER, undefined, SCHED), legacyShape)
  }
  // A record this build does not know is not replayed under other rules.
  assert.equal(archiveRound({...base, nobodyDays: {[day]: 'almanac-9'}}, 'nobody', day, LATER, undefined, SCHED), undefined)
  // A malformed schedule from a host counts as none.
  for (const bad of [[{rev: 'almanac-1', from: FROM}], [{rev: 'almanac-2', from: FROM, until: UNTIL}], 'almanac-1', {}, [null]])
    assert.deepEqual(archiveRound(base, 'nobody', day, LATER, undefined, bad), legacyShape, JSON.stringify(bad))
  // Existing guards still hold.
  assert.equal(archiveRound(init(), 'nobody', day, LATER, undefined, SCHED), undefined)
  assert.equal(archiveRound(base, 'nobody', day, MID + 2 * DAY, undefined, SCHED), undefined)
})

// ------------------------------------------------------------ finish journal

const at = MID + 3600_000
const issued = {id: 'nobody', kind: 'daily', mode: 'daily', difficulty: 'medium', day: FROM, locale: 'bs', seed: dailySeed('nobody', FROM),
  key: 'n'.repeat(26), dailyRev: 'almanac-1', issuedAt: at, expiresAt: at + 900_000}
const finished = (t = issued) => {
  const round = almanacRound({...t, day: t.day ?? FROM, dailyRev: 'almanac-1'})
  return {ticket: t, round, moves: skipAll(round.ids), score: -1, elapsedMs: 6000}
}

test('journal: a stamped Nobody Daily is kept exactly as issued; wrong game, day, seed, kind, stamp or cross-stamp is dropped', () => {
  const entry = rememberFinish(finished(), u.ann, at + 6000)
  assert.ok(entry)
  assert.deepEqual(entry.ticket, issued)
  const queue = readQueue(wire([entry]), undefined, at + 7000)
  assert.deepEqual(queue[0].ticket, issued)
  assert.deepEqual(nextFinish(queue, u.ann, at + 7000), queue[0])
  assert.ok(rememberFinish(finished({...issued, variant: 'day'}), u.ann, at + 6000))
  assert.ok(rememberFinish(finished({...issued, day: '2031-12-31', seed: dailySeed('nobody', '2031-12-31')}), u.ann, at + 6000))
  for (const change of [
    {id: 'lasso'}, {id: 'scale'}, {kind: 'endless', mode: 'endless', day: undefined}, {mode: 'endless'},
    {day: '2027-02-02'}, {seed: issued.seed + 1}, {seed: dailySeed('lasso', FROM)}, {difficulty: 'easy'},
    {dailyRev: 'almanac-9'}, {dailyRev: null}, {dailyRev: ''}, {scaleRev: 'sight-1'}, {variant: 'calm'}, {variant: 'four'},
    {day: '2026-12-31', seed: dailySeed('nobody', '2026-12-31')}, {day: '2032-01-01', seed: dailySeed('nobody', '2032-01-01')},
    {day: '2027-02-30', seed: dailySeed('nobody', '2027-02-30')}, {day: undefined}]) {
    const t = {...issued, ...change}
    let r
    try { r = finished(t) } catch { r = {ticket: t, round: finished().round, moves: finished().moves, score: -1, elapsedMs: 6000} }
    assert.equal(rememberFinish(r, u.ann, at + 6000), undefined, JSON.stringify(change))
    assert.equal(readQueue([{...entry, ticket: t}], undefined, at + 7000), undefined, JSON.stringify(change))
  }
  // Unstamped receipts are unchanged, including a legacy Nobody Daily with any seed the host chose.
  const {dailyRev: _, ...legacy} = issued
  assert.ok(rememberFinish({...finished(), ticket: legacy}, u.ann, at + 6000))
  assert.ok(rememberFinish({...finished(), ticket: {...legacy, seed: 7}}, u.ann, at + 6000))
})

test('end to end: issued stamped ticket, lost reply, retry after a restart with the schedule off, then save and archive agree', async () => {
  let time = at
  const store = memoryStore()
  const first = createEngine({store, registry: knows, now: () => time, random: rng(31), dailySchedule: SCHED})
  const {ticket} = (await first.handle(u.ann, {op: 'round.start', game: 'nobody', mode: 'daily', locale: 'en', supports: {daily: ['almanac-1']}})).body
  assert.equal(ticket.dailyRev, 'almanac-1')
  const round = almanacRound({...ticket, day: ticket.day, dailyRev: ticket.dailyRev}, ticket.snapshot), moves = skipAll(round.ids)
  time += 6000
  // The device journals before sending; the reply is lost.
  let journal = addFinish(undefined, rememberFinish({ticket, round, moves, score: -1, elapsedMs: 6000}, u.ann, time))
  const lost = (await first.handle(u.ann, {op: 'round.finish', key: ticket.key, moves})).body
  assert.equal(lost.ok, true)
  // Reload and a host restart with the schedule rolled back: the same receipt settles by its stamp, once.
  time += 60_000
  const again = createEngine({store, registry: knows, now: () => time, random: rng(32)})
  const r = nextFinish(readQueue(wire(journal), undefined, time), u.ann, time)
  assert.deepEqual(r.ticket, ticket)
  const retry = (await again.handle(u.ann, {op: 'round.finish', key: r.ticket.key, moves: r.moves})).body
  assert.equal(retry.repeat, true)
  assert.equal(retry.score, lost.score)
  // The device applies the verdict as Game does for an issued ticket, with the ticket's stamp.
  const opened = {...plus(), daily: {[ticket.day + '/nobody']: -1}}
  const saved = reward(opened, {game: 'nobody', score: retry.score, ms: retry.elapsedMs, mode: 'daily', day: retry.daily.day, seed: ticket.seed, dailyRev: ticket.dailyRev})
  assert.deepEqual(saved.nobodyDays, {[FROM]: 'almanac-1'})
  // Later, with no schedule from the host, the archive deals the same board as the issued ticket.
  const replay = archiveRound(saved, 'nobody', FROM, LATER)
  assert.equal(replay.dailyRev, ticket.dailyRev)
  assert.equal(replay.seed, ticket.seed)
  assert.deepEqual(almanacRound({...replay, dailyRev: replay.dailyRev}).ids, round.ids)
})
