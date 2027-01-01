// The current gameplay editions settled by the real engine from issued tickets, through the real
// server/registry.ts (no stand-in plugins), on a memory store with a manual clock.
// Serial, low memory: node --max-old-space-size=256 --test --test-concurrency=1 tests/current-editions.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {rng} from '../packages/game-core/common.ts'
import {readyEditions, localSchedule} from '../packages/game-core/currentPlay.ts'
import {CLIENT_EDITIONS, EDITION_OF, editionSchedule} from '../packages/game-core/playEdition.ts'
import {CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision.ts'
import {LASSO_RECEIPT, lassoBoard} from '../packages/game-core/lassoReceipt.ts'
import {lockpickLetters} from '../packages/game-core/lockpick.ts'
import {dailyWord} from '../packages/game-core/wordEdition.ts'
import {solveRound} from '../packages/game-core/perfect.ts'
import {atlasPlace} from '../packages/game-core/atlasEdition.ts'
import {touchdownPlace} from '../packages/game-core/touchdown.ts'
import {sessionOffer, sessionPanel, sessionResult} from '../packages/game-core/answerSession.ts'
import {chain} from '../packages/game-core/scale.ts'
import {band, tick} from '../packages/game-core/scalePresentation.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {compareTurns} from '../packages/game-core/compareEdition.ts'
import {lassoSolution, lassoSpeed, LASSO_GROUP} from '../packages/game-core/lasso.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {targets} from '../packages/game-core/world.ts'
import {attempt} from '../tools/gameplay-calibration.mjs'
import {readQueue, rememberFinish, nextFinish, addFinish} from '../src/finishQueue.ts'
import {createEngine} from '../server/engine.ts'
import {deal, floorOf, offeredEdition, pluginOf, registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const AT = Date.UTC(2027, 1, 1, 10)             // 2027-02-01 10:00 UTC
const LOCALES = ['en', 'bs', 'hr', 'sr']
const SIGHT = [{rev: 'sight-1', from: '2027-01-01'}]
// What the current client sends (src/service.ts): every ready edition, every client To Scale revision, the Lasso receipt.
const NEW = {supports: {editions: [...readyEditions], scale: [...CLIENT_SCALE_REVS], lasso: LASSO_RECEIPT}}
const OLD = {}
const READY = ['discovery-1', 'atlas-1', 'instinct-1', 'words-1', 'links-1', 'compare-1']
// Every game with a current rule set: the six editions, and To Scale through its sight-1 revision.
const GAMES = ['nobody', 'lockpick', 'touchdown', 'perfect', 'lasso', 'top', 'scale']
const gameOf = e => Object.keys(EDITION_OF).find(g => EDITION_OF[g] === e)
const wire = v => JSON.parse(JSON.stringify(v ?? null))
const strip = r => { const {now: _, status: __, ...rest} = r; return rest }

function server({at = AT, schedule, scale, dice = 5, store = memoryStore()} = {}) {
  const clock = {at}, errors = []
  const engine = createEngine({store, now: () => clock.at, random: rng(dice), registry, small: true, onError: e => errors.push(e),
    ...(schedule ? {editionSchedule: schedule} : {}), ...(scale ? {scaleSchedule: scale} : {})})
  const as = user => async ask => { const {status, body} = await engine.handle(user, wire(ask)); return {...wire(body), status} }
  return {store, clock, errors, as, engine}
}

// ------------------------------------------------------------ the client's view of an issued ticket

/** The deal a client makes from the ticket it was handed: only the ticket's own fields. */
const dealOfTicket = t => ({game: t.id, seed: t.seed, difficulty: t.difficulty, locale: t.locale, mode: t.mode, variant: t.variant ?? null,
  day: t.kind === 'daily' ? t.day : null, edition: t.edition ?? null, scaleRev: t.scaleRev ?? null, dailyRev: t.dailyRev ?? null})
const roundOf = t => deal(registry[t.id], dealOfTicket(t), t.snapshot)

/** The best moves a player can make on this round, from the round alone. */
function perfectMoves(t, round) {
  switch (t.id) {
    case 'lockpick': return {guesses: round.secrets.map(w => lockpickLetters(w, round.locale))}
    case 'perfect': return t.edition ? {tests: round.trials.map(x => attempt(x, 'perfect'))} : solveRound(round)
    case 'touchdown': { const p = t.edition ? atlasPlace(round) : touchdownPlace(round); return {lat: p.lat, lon: p.lon} }
    case 'nobody': return {answers: round.ids.map((id, i) => {
      const pick = sessionPanel(round, i).picks.filter(p => p.name.length <= 64 && sessionResult(round, i, p.name))
        .reduce((a, b) => b.hands < a.hands ? b : a)
      return {id, text: pick.name, ms: 4000}
    })}
    case 'scale': {
      const item = chain[round.piece]
      if (t.scaleRev) { const b = band(item.unit); return {guess: tick(item.truth, b.lo, b.hi, b.step)} }
      return {guess: +Math.min(item.hi, Math.max(item.lo, Math.round(item.truth / item.step) * item.step)).toFixed(2)}
    }
    case 'top': return {picks: (t.edition ? compareTurns(round) : topTurns(round)).map(x => x.winner)}
    case 'lasso': return {...lassoSolution(round), board: lassoBoard(round)}
    case 'line': return {path: solveLine(round, 1000000)}
  }
  throw new Error('no solver for ' + t.id)
}
/** The score the ticket's own rules give these moves, replayed locally from the ticket. */
const localScore = (t, round, moves, elapsedMs) => pluginOf(registry[t.id], dealOfTicket(t)).score({round, moves, elapsedMs})
const expectedEdition = (game, client) => client === NEW ? offeredEdition(registry[game], game) : undefined

/**
 * Play one issued ticket the way a client does, with the failure modes on the way:
 * too fast, malformed moves, then the perfect moves, then a lost reply retried twice
 * (once with the original moves, once with different ones). Checks every answer.
 */
async function settle(s, user, t, {ms = 60_000, label = t.id, submitted} = {}) {
  const me = s.as(user), round = roundOf(t), moves = submitted ?? perfectMoves(t, round)
  // Moves sent before the shortest honest time of these moves are refused and settle nothing.
  if (s.clock.at - t.issuedAt < floorOf(registry[t.id], dealOfTicket(t), moves))
    assert.equal(strip(await me({op: 'round.finish', key: t.key, moves})).error, 'too_fast', label + ' too fast')
  s.clock.at += ms
  // Lasso checks its board receipt first: moves without it are a retriable upgrade, not a miss.
  // The engine stamps a board receipt only for clients that declare lasso:positions-1; an old client's
  // ticket carries none and settles on pulls alone, as before.
  if (t.id === 'lasso' && t.lassoBoard === undefined) assert.equal(t.kind === 'endless' || t.kind === 'duel', true, label + ' only casual old tickets lack a board')
  if (t.id === 'lasso' && t.lassoBoard !== undefined) assert.deepEqual(strip(await me({op: 'round.finish', key: t.key, moves: {pulls: moves.pulls}})),
    {ok: false, error: 'upgrade', need: 'lasso:' + LASSO_RECEIPT}, label + ' no receipt')
  const junk = t.id === 'lasso' ? {pulls: 'x', board: moves.board} : {nope: 1}
  assert.deepEqual(strip(await me({op: 'round.finish', key: t.key, moves: junk})), {ok: false, error: 'invalid_moves'}, label + ' junk')
  const done = await me({op: 'round.finish', key: t.key, moves})
  assert.equal(done.ok, true, label + ' ' + JSON.stringify(done))
  assert.equal(done.repeat, undefined, label)
  assert.equal(done.elapsedMs, s.clock.at - t.issuedAt, label + ' elapsed is the server\'s')
  assert.equal(done.score, localScore(t, round, moves, done.elapsedMs), label + ' settled score equals the local replay')
  const again = await me({op: 'round.finish', key: t.key, moves})
  assert.deepEqual([again.repeat, again.score, again.elapsedMs], [true, done.score, done.elapsedMs], label + ' retry')
  const other = await me({op: 'round.finish', key: t.key, moves: {nope: 2}})
  assert.deepEqual([other.repeat, other.score], [true, done.score], label + ' a retry never rescores')
  return {done, round, moves}
}
const best = {lockpick: 100, perfect: 100, touchdown: 100, scale: 100, top: 100, lasso: 100, line: 100}
// A timed Lasso round pays its speed bonus by the server's elapsed time (full at 30 s, none at 120 s),
// so a perfect timed finish at 60 s is 4 groups + round(20 * 60/90) = 93, a calm round always 100.
const bestOf = (t, done) => t.id === 'lasso' && roundOf(t).timed ? 4 * LASSO_GROUP + lassoSpeed(done.elapsedMs) : best[t.id]
const assertBest = (t, done, label) => {
  const score = done.score
  if (best[t.id] !== undefined) assert.equal(score, bestOf(t, done), label + ' perfect moves')
  else assert.ok(score > 0 && score <= 100, label + ' ' + score)
}

// ------------------------------------------------------------ what is offered

test('the registry offers all six editions, the client declares exactly those, and To Scale offers sight-1', () => {
  const offered = Object.keys(EDITION_OF).map(g => offeredEdition(registry[g], g)).filter(Boolean).sort()
  assert.deepEqual(offered, [...READY].sort())
  assert.deepEqual([...readyEditions].sort(), [...READY].sort())
  assert.deepEqual([...CLIENT_EDITIONS].sort(), [...READY].sort())
  for (const e of READY) assert.notEqual(registry[gameOf(e)].editionPlugin, registry[gameOf(e)].plugin, e)
  assert.ok(CLIENT_SCALE_REVS.includes('sight-1'))
})

// ------------------------------------------------------------ Endless

test('Endless: current clients are dealt each ready edition in every locale and settle it exactly; old clients get legacy', async () => {
  const s = server({scale: SIGHT})
  for (const game of GAMES)for (const locale of LOCALES)for (const client of [NEW, OLD]) {
    const label = `${game}/${locale}/${client === NEW ? 'new' : 'old'}`
    const r = await s.as(u.ann)({op: 'round.start', game, mode: 'endless', locale, ...client})
    if (game === 'scale' && client === OLD) { assert.deepEqual(strip(r), {ok: false, error: 'upgrade', need: 'scale:sight-1'}, label); continue }
    const t = r.ticket
    assert.equal(t.edition, expectedEdition(game, client), label)
    assert.equal(t.scaleRev, game === 'scale' ? 'sight-1' : undefined, label)
    assert.equal(t.locale, locale)
    const {done} = await settle(s, u.ann, t, {label})
    assertBest(t, done, label)
  }
  assert.deepEqual(s.errors, [])
})

test('Endless variants keep the edition: Lockpick four locks, both Instinct draws, Atlas regions', async () => {
  const s = server()
  for (const [game, variant] of [['lockpick', 'four'], ['perfect', 'calm'], ['perfect', 'range-1'], ['perfect', 'range-1-calm'], ['lasso', 'calm'], ['touchdown', 'europe'], ['touchdown', 'oceania']]) {
    const t = (await s.as(u.bob)({op: 'round.start', game, mode: 'endless', locale: 'hr', variant, ...NEW})).ticket
    assert.deepEqual([t.edition, t.variant], [EDITION_OF[game], variant], game + ' ' + variant)
    const round = roundOf(t)
    if (game === 'lockpick') assert.equal(round.secrets.length, 4)
    if (game === 'perfect') {
      assert.equal(round.calm, variant.endsWith('calm'))
      assert.equal(round.range, variant.startsWith('range-') ? 'range-1' : undefined)
    }
    if (game === 'lasso') assert.equal(round.timed, false)
    if (game === 'touchdown') assert.equal(round.region, variant)
    const {done} = await settle(s, u.bob, t, {label: game + '/' + variant})
    assertBest(t, done, game + '/' + variant)
  }
  assert.deepEqual(s.errors, [])
})

// ------------------------------------------------------------ shared Daily

test('shared Daily on the local schedule: one board per game and day for everyone, old clients refused before anything is dealt', async () => {
  const s = server({schedule: localSchedule, scale: SIGHT}), day = '2027-02-01'
  for (const game of GAMES) {
    const want = game === 'scale' ? undefined : EDITION_OF[game]
    const old = strip(await s.as(u.cy)({op: 'round.start', game, mode: 'daily', locale: 'en', ...OLD}))
    assert.deepEqual(old, {ok: false, error: 'upgrade', need: want ? 'edition:' + want : 'scale:sight-1'}, game + ' old client')
    const seeds = []
    for (const [user, locale] of [[u.ann, 'en'], [u.bob, 'sr']]) {
      const t = (await s.as(user)({op: 'round.start', game, mode: 'daily', locale, ...NEW})).ticket
      assert.deepEqual([t.kind, t.day, t.difficulty, t.edition, t.scaleRev], [ 'daily', day, 'medium', want, game === 'scale' ? 'sight-1' : undefined], game)
      seeds.push(t.seed)
      if (game === 'lockpick') {
        assert.deepEqual(roundOf(t).secrets, [dailyWord(day, 'medium', locale)], 'words-1 Daily deals the spaced word of its day')
        assert.equal(roundOf(t).day, day)
      }
      const {done} = await settle(s, user, t, {label: game + ' daily ' + locale})
      assertBest(t, done, game + ' daily')
      assert.equal(done.daily.day, day)
    }
    assert.equal(seeds[0], seeds[1], game + ' one seed for the day')
    assert.deepEqual(strip(await s.as(u.ann)({op: 'round.start', game, mode: 'daily', locale: 'en', ...NEW})), {ok: false, error: 'daily_used'})
  }
  assert.deepEqual(s.errors, [])
})

test('Daily without a schedule stays legacy for every client, and the legacy board settles by legacy rules', async () => {
  const s = server()
  for (const game of GAMES.filter(g => g !== 'scale')) {
    const t = (await s.as(u.dee)({op: 'round.start', game, mode: 'daily', locale: 'bs', ...NEW})).ticket
    assert.equal(t.edition, undefined, game)
    const {done} = await settle(s, u.dee, t, {label: game + ' legacy daily'})
    assertBest(t, done, game + ' legacy daily')
  }
  assert.deepEqual(s.errors, [])
})

// ------------------------------------------------------------ duels

test('duels: both seats play the creator\'s stamp and settle it; an old joiner is refused', async () => {
  const s = server({scale: SIGHT})
  for (const game of GAMES) {
    const want = expectedEdition(game, NEW)
    const d = (await s.as(u.ann)({op: 'duel.create', game, locale: 'en', ...NEW})).duel
    const need = want ? 'edition:' + want : 'scale:sight-1'
    assert.deepEqual(strip(await s.as(u.eve)({op: 'duel.join', code: d.code, ...OLD})), {ok: false, error: 'upgrade', need}, game + ' old joiner')
    await s.as(u.bob)({op: 'duel.join', code: d.code, ...NEW})
    const ta = (await s.as(u.ann)({op: 'duel.start', duel: d.id, ...NEW})).ticket
    const a = await settle(s, u.ann, ta, {label: game + ' duel ann'})
    const tb = (await s.as(u.bob)({op: 'duel.start', duel: d.id, locale: 'sr', ...NEW})).ticket
    for (const t of [ta, tb]) assert.deepEqual([t.kind, t.edition, t.scaleRev], ['duel', want, game === 'scale' ? 'sight-1' : undefined], game)
    assert.equal(ta.seed, tb.seed)
    const b = await settle(s, u.bob, tb, {label: game + ' duel bob'})
    assertBest(ta, a.done, game + ' duel')
    assert.equal(b.done.duel.state, 'done', game)
  }
  assert.deepEqual(s.errors, [])
})

// ------------------------------------------------------------ War and raids

async function realmOf(s, user) {
  const player = await s.store.doc('player', user)
  return s.store.doc('realm', player.data.realm)
}
async function editWorld(s, user, change) {
  const doc = await realmOf(s, user)
  const data = structuredClone(doc.data)
  change(data.world)
  assert.equal(await s.store.commit({docs: [{...doc, data}]}), 'ok')
}

test('war attacks and raids on scheduled days are stamped for current clients and settle from the issued ticket', async () => {
  for (const game of GAMES) {
    const s = server({schedule: localSchedule, scale: SIGHT})
    const want = game === 'scale' ? undefined : EDITION_OF[game], need = want ? 'edition:' + want : 'scale:sight-1'
    await s.as(u.ann)({op: 'war.join', crew: 0, ...NEW})
    // Fixture: the first attackable hex and one ruin play this game; the ruin is already scouted.
    const w0 = (await realmOf(s, u.ann)).data.world, hex = targets(w0, u.ann)[0]
    const ruin = w0.tiles.find(t => t.feature === 'ruins' && t.id !== hex).id
    await editWorld(s, u.ann, w => { w.tiles[hex].game = game; w.tiles[ruin].game = game; w.crews[0].visible.push(ruin) })
    const banners = (await s.as(u.ann)({op: 'war.state'})).me.banners
    assert.deepEqual(strip(await s.as(u.ann)({op: 'war.attack', hex, ...OLD})), {ok: false, error: 'upgrade', need}, game + ' old attacker')
    assert.equal((await s.as(u.ann)({op: 'war.state'})).me.banners, banners, game + ' no banner spent on a refusal')
    const t = (await s.as(u.ann)({op: 'war.attack', hex, locale: 'hr', ...NEW})).ticket
    assert.deepEqual([t.kind, t.mode, t.difficulty, t.edition, t.scaleRev], ['war', 'war', 'medium', want, game === 'scale' ? 'sight-1' : undefined], game)
    const war = await settle(s, u.ann, t, {label: game + ' war'})
    assertBest(t, war.done, game + ' war')
    assert.equal(war.done.war.captured, war.done.score > t.target, game + ' capture follows the settled score')

    const r = (await s.as(u.ann)({op: 'war.raid', hex: ruin, locale: 'bs', ...NEW})).ticket
    assert.deepEqual([r.kind, r.difficulty, r.target, r.edition], ['raid', 'hard', 65, want], game + ' raid')
    const raid = await settle(s, u.ann, r, {label: game + ' raid'})
    assertBest(r, raid.done, game + ' raid')
    assert.equal(raid.done.raid.cleared, raid.done.score > 65, game + ' cleared follows the settled score')
    assert.deepEqual(s.errors, [], game)
  }
})

// ------------------------------------------------------------ honest time

test('every current edition refuses perfect moves sent 0 ms after the deal, as legacy does', async () => {
  const s = server({scale: SIGHT}), instant = []
  for (const game of GAMES)for (const client of [NEW, OLD])for (let i = 0; i < 12; i++) {
    const r = await s.as(u.jon)({op: 'round.start', game, mode: 'endless', locale: 'en', ...client})
    if (!r.ticket) continue
    const t = r.ticket, reply = await s.as(u.jon)({op: 'round.finish', key: t.key, moves: perfectMoves(t, roundOf(t))})
    if (reply.ok) instant.push(game + (t.edition ? '/' + t.edition : '/legacy') + ' seed ' + t.seed + ' score ' + reply.score)
    s.clock.at += 1
  }
  assert.deepEqual(instant, [], 'settled at 0 ms')
})

// ------------------------------------------------------------ Nobody counts

test('discovery-1 and legacy Nobody answers are counted apart and never enter each other\'s snapshots', async () => {
  const s = server({at: AT})
  const e = (await s.as(u.ann)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...NEW})).ticket
  const ed = await settle(s, u.ann, e, {label: 'discovery'})
  const l = (await s.as(u.bob)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...OLD})).ticket
  const lg = await settle(s, u.bob, l, {label: 'legacy'})
  assert.ok(ed.done.score > 0 && lg.done.score > 0)
  s.clock.at += 86_400_000 * 2
  const raw = await s.store.counts('en', s.clock.at)
  const keys = Object.keys(raw)
  assert.ok(keys.some(k => k === 'd1.' + e.id || k.startsWith('d1.')), 'edition answers stored under d1.')
  assert.ok(keys.some(k => !k.startsWith('d1.')), 'legacy answers stored plainly')
  for (const [prefix, round] of [['d1.', ed.round], ['', lg.round]]) for (const id of round.ids)
    assert.ok(keys.includes(prefix + id), prefix + id)
  // A later edition round counts only d1. answers, a legacy round only plain ones.
  const e2 = (await s.as(u.cy)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...NEW})).ticket
  const counted = snap => Object.entries(snap.counts).filter(([, v]) => Object.keys(v).length).map(([id]) => id)
  for (const id of counted(e2.snapshot)) assert.ok(keys.includes('d1.' + id), 'd1.' + id)
  await settle(s, u.cy, e2, {label: 'discovery 2'})
  const l2 = (await s.as(u.cy)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...OLD})).ticket
  for (const id of counted(l2.snapshot)) assert.ok(keys.includes(id), id)
  await settle(s, u.cy, l2, {label: 'legacy 2'})
  assert.deepEqual(s.errors, [])
})

// ------------------------------------------------------------ the device finish queue

test('a lost reply is recovered from the device queue and settles once, for every current edition', async () => {
  const s = server({schedule: localSchedule, scale: SIGHT})
  let queue
  for (const [game, mode, variant] of [['nobody', 'endless'], ['nobody', 'daily'], ['lockpick', 'daily'], ['lockpick', 'endless', 'four'],
    ['touchdown', 'endless', 'africa'], ['perfect', 'daily'], ['lasso', 'endless'], ['lasso', 'daily'], ['top', 'endless'], ['top', 'daily'], ['perfect', 'endless', 'calm'], ['scale', 'endless'], ['scale', 'daily']]) {
    const label = game + ' ' + mode + (variant ? ' ' + variant : '')
    const t = (await s.as(u.fay)({op: 'round.start', game, mode, locale: 'sr', ...(variant ? {variant} : {}), ...NEW})).ticket
    const round = roundOf(t), moves = perfectMoves(t, round)
    s.clock.at += 60_000
    // The device journals the finish before sending it; the reply is lost.
    const entry = rememberFinish({score: 0, elapsedMs: 60_000, round, moves, ticket: t}, u.fay, s.clock.at)
    assert.ok(entry, label + ' journaled')
    queue = addFinish(queue, entry)
    const first = await s.as(u.fay)({op: 'round.finish', key: t.key, moves})
    assert.equal(first.ok, true, label)
    // Restart: the journal is read back from storage and the same finish is sent again.
    const stored = readQueue(JSON.parse(JSON.stringify(queue)), undefined, s.clock.at)
    const next = nextFinish(stored, u.fay, s.clock.at, x => x.key === t.key)
    assert.ok(next, label + ' found after restart')
    const again = await s.as(u.fay)({op: 'round.finish', key: next.ticket.key, moves: next.moves})
    assert.deepEqual([again.repeat, again.score], [true, first.score], label + ' recovered once')
    // A queued finish that never reached the host settles on its first delivery with the same score.
    const t2 = (await s.as(u.gus)({op: 'round.start', game, mode: mode === 'daily' ? 'endless' : mode, locale: 'sr', ...(variant ? {variant} : {}), ...NEW})).ticket
    const round2 = roundOf(t2), moves2 = perfectMoves(t2, round2)
    s.clock.at += 60_000
    const lost = readQueue(JSON.parse(JSON.stringify([rememberFinish({score: 0, elapsedMs: 0, round: round2, moves: moves2, ticket: t2}, u.gus, s.clock.at)])), undefined, s.clock.at)
    const late = nextFinish(lost, u.gus, s.clock.at)
    const settled = await s.as(u.gus)({op: 'round.finish', key: t2.key, moves: late.moves})
    assert.equal(settled.ok, true, label + ' queued first delivery')
    assert.equal(settled.score, localScore(t2, round2, moves2, settled.elapsedMs), label + ' journaled moves score as the original')
    assert.equal(nextFinish(lost, u.hal, s.clock.at), undefined, 'another account never sees it')
  }
  assert.deepEqual(s.errors, [])
})

test('the broader Instinct mix needs explicit Endless support and never changes a shared board', async () => {
  const s = server()
  const client = s.as(u.ann)
  const hello = await client({op:'hello', ...NEW})
  assert.equal(hello.instinctRange,'range-1')
  assert.equal(hello.instinctDraw,'range-2')
  const old=new Set(),current=new Set()
  for (const variant of ['range-1','range-1-calm','range-2','range-2-calm']) {
    const range=variant.replace('-calm','')
    const kinds=range==='range-1'?old:current
    const req = {game:'perfect',locale:'en',variant}
    for (const request of [
      {op:'duel.create',...req,...NEW},
      {op:'round.start',mode:'endless',...req,...OLD},
      {op:'round.start',mode:'endless',...req,variant:'range-3',...NEW}
    ]) {
      const refusal = await client(request)
      assert.equal(refusal.ok,false)
      assert.equal(refusal.ticket,undefined)
      assert.equal(refusal.duel,undefined)
    }
    for(let i=0;i<16;i++){
      const ticket = (await client({op:'round.start',mode:'endless',...req,...NEW})).ticket
      assert.equal(ticket.variant,variant)
      const board = roundOf(ticket)
      assert.equal(board.range,range)
      assert.equal(board.calm,variant.endsWith('calm'))
      for(const item of board.trials)kinds.add(item.kind)
      const {done}=await settle(s,u.ann,ticket,{label:variant+'/'+i})
      assert.equal(done.score,100)
    }
  }
  assert.equal(old.size,15)
  assert(!old.has('circle'))
  assert(current.has('circle'))
  assert.deepEqual(current,new Set([...old,'circle']))
  assert.deepEqual(s.errors,[])
})

test('field-1 is advertised, judges additions on an issued ticket and filters later snapshots by roster',async()=>{
 const s=server(), ask=s.as(u.ann)
 const hello=await ask({op:'hello',...NEW})
 assert.equal(hello.discoveryField,'field-1')
 const start={op:'round.start',game:'nobody',mode:'endless',locale:'bs',...NEW}
 const variant='field-1'
 assert.equal((await ask({...start,variant,supports:{}})).ok,false)
 assert.equal((await ask({...start,variant,op:'duel.create'})).ok,false)
 const candidates={bih_mountains:'Majevica',balkan_rivers:'Ibar',kitchen:'slow cooker',cake:'kvasac',measuring_jobs:'pharmacist'}
 let id, ticket
 for(let i=0;i<64;i++){
   const t=(await ask({...start,variant})).ticket
   const r=roundOf(t)
   if(!candidates[r.ids[0]])continue
   ticket=t
   id=r.ids[0]
   break
 }
 assert(ticket)
 assert.equal(ticket.variant,variant)
 const text=candidates[id], round=roundOf(ticket)
 const verified=sessionResult(round,0,text)
 const submitted={answers:[{id,text,ms:4000}]}
 const {done}=await settle(s,u.ann,ticket,{submitted,label:'expanded '+id})
 assert.equal(done.score,verified.score)
 s.clock.at+=86_400_000*2
 const raw=await s.store.counts('bs',s.clock.at)
 const qid=verified.pick.qid
 assert.equal(raw['d1.'+id][qid],1)
 for(const v of [undefined,variant]){
   let found
   for(let i=0;i<256;i++){
    const issued=(await ask({...start,variant:v})).ticket
    if(roundOf(issued).ids[0]===id){found=issued;break}
   }
   assert.ok(found)
   assert.equal(found.snapshot.counts[id][qid],v?1:undefined)
   assert.equal(sessionResult(roundOf(found),0,text)?.pick.qid,v?qid:undefined)
 }
 assert.deepEqual(s.errors,[])
})

test('the current instrument words settle on fresh tickets and stay out of earlier answer snapshots',async()=>{
 const s=server(),ask=s.as(u.ann)
 const hello=await ask({op:'hello',...NEW})
 assert.equal(hello.discoveryInstruments,'field-2')
 assert.equal(hello.discoveryLocal,'field-3')
 const start={op:'round.start',game:'nobody',mode:'endless',locale:'sr',...NEW}
 for(const invalid of [{...start,variant:'field-4'},{...start,variant:'field-3',op:'duel.create'},{...start,variant:'field-2',supports:{}},
   {...start,variant:'field-2',op:'duel.create'}])assert.equal((await ask(invalid)).ok,false)
 async function draw(variant){
   for(let i=0;i<320;i++){
    const {ticket}=await ask({...start,variant})
    if(roundOf(ticket).ids[0]==='instruments')return ticket
   }
   assert.fail('No instrument prompt')
 }
 const ticket=await draw('field-2'),text='Шупељка',id='instruments'
 assert.equal(ticket.variant,'field-2')
 const hit=sessionResult(roundOf(ticket),0,text)
 assert.equal(hit.pick.qid,'wl:supeljka')
 const submitted={answers:[{id,text,ms:4000}]}
 const {done}=await settle(s,u.ann,ticket,{submitted,label:'regional flute'})
 assert.equal(done.score,hit.score)
 s.clock.at+=86_400_000*2
 for(const variant of [undefined,'field-1','field-2','field-3']){
   const other=await draw(variant)
   const expected=variant==='field-2'||variant==='field-3'
   assert.equal(other.snapshot.counts[id][hit.pick.qid],expected?1:undefined)
   assert.equal(sessionResult(roundOf(other),0,text)?.pick.qid,expected?hit.pick.qid:undefined)
 }
 assert.deepEqual(s.errors,[])
})

test('new regional terms reach settlement while an undecided person cannot claim points',async()=>{
 for(const locale of ['en','bs','hr','sr']){
  const s=server(),ask=s.as(u.ann)
  const start={op:'round.start',game:'nobody',mode:'endless',locale,variant:'field-3',...NEW}
  async function draw(id,difficulty){
   for(let i=0;i<600;i++){
    const reply=await ask({...start,difficulty})
    assert.equal(reply.ok,true,reply.error)
    const r=roundOf(reply.ticket)
    if(r.ids[0]===id)return [reply.ticket,r]
   }
   assert.fail('missing '+id)
  }
  const [ticket,workshop]=await draw('workshop','easy')
  const word={en:'multimeter',sr:'Мултиметар',bs:'multimetrom',hr:'multimetar'}[locale]
  const local=sessionResult(workshop,0,word)
  assert.equal(local.pick.qid,'wl:multimeter')
  const answer=(id,text)=>({answers:[{id,text,ms:4000}]})
  const play=await settle(s,u.ann,ticket,{submitted:answer('workshop',word),label:'meter'})
  assert.equal(play.done.score,local.score)
  const [chem,board]=await draw('chemistry','hard')
  const ambiguous=locale==='sr'?'Смит':'Smith'
  const offer=sessionOffer(board,0,ambiguous)
  assert.equal(offer.kind,'choose')
  assert.equal(sessionResult(board,0,ambiguous),null)
  s.clock.at+=10000
  const rejected=await ask({op:'round.finish',key:chem.key,moves:answer('chemistry',ambiguous)})
  assert.equal(rejected.error,'invalid_moves')
  const pick=offer.options[locale==='bs'||locale==='sr'?0:1]
  const moves=answer('chemistry',pick.name)
  const done=await ask({op:'round.finish',key:chem.key,moves})
  assert.equal(done.score,sessionResult(board,0,pick.name).score)
  const repeated=await ask({op:'round.finish',key:chem.key,moves:answer('chemistry',ambiguous)})
  assert.equal(repeated.repeat,true)
  assert.equal(repeated.score,done.score)
  assert.deepEqual(s.errors,[])
 }
})
