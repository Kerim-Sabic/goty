// Offline regressions for stored To Scale history across rule revisions.
// Real modules only: the engine on a memory store, plus.ts archives, the URL parser.
import {init,consumeDaily,reward} from '../packages/game-core/progress.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {rng} from '../packages/game-core/common.ts'
import {chain} from '../packages/game-core/scale.ts'
import {archiveRound} from '../packages/game-core/plus.ts'
import {band, parseScaleRevision, tick, usesScalePractice} from '../packages/game-core/scalePresentation.ts'
import {OFF, dealScale, scaleSchedule} from '../packages/game-core/scaleRevision.ts'
import {createEngine} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const FROM = '2027-02-01', MID = Date.parse(FROM + 'T00:00:00Z')
const SCHED = scaleSchedule([{rev: 'sight-1', from: FROM}]), NEW = {supports: {scale: ['sight-1']}}
const wire = v => JSON.parse(JSON.stringify(v))
function server(scaleSchedule, at, store = memoryStore()) {
  const clock = {at}
  const e = createEngine({store, now: () => clock.at, random: rng(5), registry, small: true, scaleSchedule})
  return {store, clock, as: user => async ask => wire((await e.handle(user, wire(ask))).body)}
}

test('a settled stamped result is returned as stored on retry, even after a restart with the schedule removed', async () => {
  const store = memoryStore(), s = server(SCHED, MID + 1000, store)
  const t = (await s.as(u.ann)({op: 'round.start', game: 'scale', mode: 'daily', locale: 'en', ...NEW})).ticket
  assert.equal(t.scaleRev, 'sight-1')
  const round = dealScale(await store.ticket(t.key)), p = chain[round.piece], {lo, hi, step} = band(p.unit)
  s.clock.at += 5000
  const first = await s.as(u.ann)({op: 'round.finish', key: t.key, moves: {guess: tick(p.truth * 1.2, lo, hi, step)}, ...NEW})
  assert.equal(first.ok, true)
  const r = server(OFF, MID + 9000, store)
  // A lost reply retried from a new process, with other moves: the stored score stands.
  const again = await r.as(u.ann)({op: 'round.finish', key: t.key, moves: {guess: p.truth}})
  assert.equal(again.score, first.score)
  assert.equal(again.elapsedMs, first.elapsedMs)
  assert.equal((await store.ticket(t.key)).scaleRev, 'sight-1')
})

test('a URL cannot put a stamp on a keyed, daily, duel, archive or war round', () => {
  for (const extra of ['key=abc', 'day=2027-02-01', 'duel=x', 'archive=1', 'hex=3', 'kind=daily', 'variant=step-1', 'target=50'])
    assert.equal(parseScaleRevision(new URLSearchParams(`game=scale&mode=endless&seed=9&scaleRev=sight-1&${extra}`)), undefined, extra)
  assert.equal(parseScaleRevision(new URLSearchParams('game=scale&mode=daily&seed=9&scaleRev=sight-1')), undefined)
  assert.equal(parseScaleRevision(new URLSearchParams('game=scale&mode=endless&seed=9&scaleRev=sight-1')), 'sight-1')
  // An old challenge link (no scaleRev) still opens the legacy round its sender played.
  assert.equal(usesScalePractice({id: 'scale', mode: 'endless', seed: 9, challenge: true}), false)
})

test('the host supplies the archive rules for an unplayed day and local history takes precedence', async () => {
  const s = server(SCHED, MID + 1000)
  const {scaleSchedule:published} = await s.as(u.ann)({op:'hello'})
  assert.deepEqual(published,SCHED)
  const live = (await s.as(u.ann)({op:'round.start',game:'scale',mode:'daily',locale:'en',...NEW})).ticket
  const base = {...init(),owned:['plus-year']}
  const later = MID + 2 * 86_400_000
  const replay = archiveRound(base,'scale',FROM,later,published)
  assert.equal(replay.scaleRev,'sight-1')
  assert.deepEqual(dealScale(replay),dealScale(live))
  assert.equal(archiveRound(base,'scale','2027-01-31',later,published).scaleRev,undefined)
  assert.equal(archiveRound(base,'line',FROM,later,published).scaleRev,undefined)
  assert.equal(archiveRound(init(),'scale',FROM,later,published),undefined)

  const record={game:'scale',score:80,ms:1500,mode:'daily',day:FROM,seed:live.seed}
  const played=r=>reward(consumeDaily(base,'scale',FROM),r)
  const legacy=played(record),stamped=played({...record,scaleRev:live.scaleRev})
  assert.equal(archiveRound(legacy,'scale',FROM,later,published).scaleRev,undefined)
  assert.equal(archiveRound(stamped,'scale',FROM,later,OFF).scaleRev,live.scaleRev)
  const interrupted=wire(consumeDaily(base,'scale',FROM,undefined,undefined,'sight-1'))
  assert.equal(interrupted.daily[FROM+'/scale'],-1)
  assert.equal(archiveRound(interrupted,'scale',FROM,later,OFF).scaleRev,'sight-1')
  assert.equal(archiveRound(consumeDaily(base,'scale',FROM),'scale',FROM,later,published).scaleRev,undefined)
  const restored=wire({...stamped,history:[]})
  assert.equal(archiveRound(restored,'scale',FROM,later).scaleRev,'sight-1')
  assert.equal(restored.daily[FROM+'/scale'],80)
  assert.equal(stamped.xp,legacy.xp)
})
