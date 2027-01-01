// Gameplay editions through the real engine on memory stores, with a manual clock.
import {readyEditions} from '../packages/game-core/currentPlay.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {ids, rng} from '../packages/game-core/common.ts'
import {CLIENT_EDITIONS, EDITION_GAME, EDITION_OF, FIRST_DAY, LAST_DAY, NO_EDITIONS, PLAY_EDITIONS, clientSupportsEdition, editionOn,
  editionParam, editionSchedule, knownEdition, overlapsNobodyDaily, parseClientEditions, parseEditionSchedule, playEdition,
  readEditionSchedule, startedEditionDays} from '../packages/game-core/playEdition.ts'
import {dailySchedule} from '../packages/game-core/dailyRevision.ts'
import {lasso} from '../packages/game-core/lasso.ts'
import {lassoBoard, LASSO_RECEIPT} from '../packages/game-core/lassoReceipt.ts'
import {matchNobody, nobody} from '../packages/game-core/nobody.ts'
import {createEngine} from '../server/engine.ts'
import {targets} from '../packages/game-core/world.ts'
import {answersOf, deal, dealsEdition, floorOf, offeredEdition, pluginOf, registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {fakes, u} from '../server/testkit.mjs'

const DAY = 86_400_000
const AT = Date.UTC(2027, 1, 1, 10)            // 2027-02-01 10:00 UTC
const NEW = {supports: {editions: [...CLIENT_EDITIONS]}}
const OLD_ASKS = [{}, {supports: {}}, {supports: {editions: []}}, {supports: {editions: 'words-1'}}, {supports: {editions: ['words-2']}},
  {supports: {editions: [{edition: 'compare-1'}]}}, {supports: {daily: ['almanac-1'], scale: ['sight-1']}}, {edition: 'compare-1'}]
const wire = v => JSON.parse(JSON.stringify(v ?? null))
const editioned = Object.keys(EDITION_OF)

// ------------------------------------------------------------ stand-in registries

/** Legacy fake: refuses moves made for an edition. */
const legacy = {
  generate: fakes.top.plugin.generate,
  validate: i => i.moves?.ed === undefined && i.round?.edition === undefined && fakes.top.plugin.validate(i),
  score: i => i.moves.score,
}
/** Edition fake: valid only for an edition round and moves that name that edition. */
const revised = {
  generate: (seed, difficulty, locale, mode) => ({seed, difficulty, locale, mode, edition: 'generated'}),
  validate: i => typeof i.round?.edition === 'string' && i.moves?.ed === i.round.edition && i.moves.seed === i.round.seed &&
    Number.isInteger(i.moves.score) && i.moves.score >= 0 && i.moves.score <= 100,
  score: i => i.moves.score,
}
const seen = []
/** A stand-in discovery-1 roster and matcher: only emu and kiwi exist on its flightless prompt. */
const D1_ROSTER = {flightless: [{qid: 'Q93208'}, {qid: 'Q43365'}]}
const NOBODY_SEAM = {snapshot: true,
  editionRoster: p => { if (!Object.hasOwn(D1_ROSTER, p)) throw new RangeError('prompt'); return D1_ROSTER[p] },
  editionMatch: (p, text) => p === 'flightless' && /^(emu|kiwi)$/i.test(text) ? {qid: /emu/i.test(text) ? 'Q93208' : 'Q43365', corrected: false} : null,
  editionAnswers: (_round, moves) => moves.said ?? [],
  answers: (_round, moves) => moves.said ?? []}
function editions({variants, floor} = {}) {
  return Object.fromEntries(ids.map(g => {
    const base = {...fakes[g], plugin: legacy,
      round: (d, snapshot) => ({seed: d.seed, difficulty: d.difficulty, locale: d.locale, mode: d.mode, ...(snapshot ? {snapshot} : {})})}
    if (!EDITION_OF[g]) return [g, base]
    return [g, {...base, edition: EDITION_OF[g], editionPlugin: revised,
      editionRound: (d, snapshot) => { seen.push({game: g, edition: d.edition, snapshot}); return {seed: d.seed, difficulty: d.difficulty, locale: d.locale, mode: d.mode, edition: d.edition, ...(snapshot ? {snapshot} : {})} },
      ...(variants ? {editionVariants: variants} : {}), ...(floor ? {editionFloor: floor} : {}),
      ...(g === 'nobody' ? NOBODY_SEAM : {})}]
  }))
}
const dormant = Object.fromEntries(ids.map(g => [g, {...fakes[g], plugin: legacy,
  round: d => ({seed: d.seed, difficulty: d.difficulty, locale: d.locale, mode: d.mode})}]))

function server({reg = editions(), at = AT, store = memoryStore(), schedule, daily, dice = 3} = {}) {
  const clock = {at}, errors = []
  const engine = createEngine({store, now: () => clock.at, random: rng(dice), registry: reg, small: true, onError: e => errors.push(e),
    ...(schedule ? {editionSchedule: schedule} : {}), ...(daily ? {dailySchedule: daily} : {})})
  const as = user => async ask => { const {status, body} = await engine.handle(user, wire(ask)); return {...wire(body), status} }
  return {store, clock, errors, as}
}
const refused = (r, want) => { const {now: _, status, ...rest} = r; assert.equal(status, 200); assert.deepEqual(rest, want) }
const movesFor = (t, score = 60) => t.edition ? {seed: t.seed, score, ed: t.edition} : {seed: t.seed, score}
async function play(s, user, t, score, ms = 5000) {
  s.clock.at += ms
  return s.as(user)({op: 'round.finish', key: t.key, moves: movesFor(t, score)})
}
const upgrade = edition => ({ok: false, error: 'upgrade', need: 'edition:' + edition})

// ------------------------------------------------------------ the shared module

test('editions: one per game, scale and line have none, tags checked exactly', () => {
  assert.deepEqual({...EDITION_OF}, {nobody: 'discovery-1', perfect: 'instinct-1', lockpick: 'words-1', lasso: 'links-1', touchdown: 'atlas-1', top: 'compare-1'})
  assert.deepEqual([...CLIENT_EDITIONS], [...PLAY_EDITIONS])
  assert.ok(Object.isFrozen(EDITION_OF) && Object.isFrozen(PLAY_EDITIONS) && Object.isFrozen(NO_EDITIONS))
  for (const g of ids) assert.equal(playEdition(g), EDITION_OF[g])
  assert.equal(playEdition('scale'), undefined); assert.equal(playEdition('line'), undefined)
  assert.equal(playEdition('constructor'), undefined); assert.equal(playEdition('__proto__'), undefined)
  for (const [e, g] of Object.entries(EDITION_GAME)) assert.equal(EDITION_OF[g], e)
  assert.equal(knownEdition('top', 'compare-1'), true)
  for (const bad of ['words-1', 'compare-2', 'COMPARE-1', '', null, undefined, 1, ['compare-1'], {}]) assert.equal(knownEdition('top', bad), false)
  assert.equal(knownEdition('scale', 'sight-1'), false)
  assert.equal(editionParam('lockpick', 'words-1'), 'words-1'); assert.equal(editionParam('lockpick', 'links-1'), undefined)
})

test('client capabilities: junk is dropped, unstamped suits everyone', () => {
  assert.deepEqual(parseClientEditions(['words-1', 'words-1', 'nope', 3, null, 'links-1']), ['words-1', 'links-1'])
  for (const v of [undefined, null, 'words-1', {0: 'words-1'}, Array(17).fill('words-1')]) assert.deepEqual(parseClientEditions(v), [])
  assert.equal(clientSupportsEdition(undefined, undefined), true)
  assert.equal(clientSupportsEdition([], null), true)
  assert.equal(clientSupportsEdition(['words-1'], 'words-1'), true)
  assert.equal(clientSupportsEdition(['words-1'], 'links-1'), false)
  assert.equal(clientSupportsEdition(['nope'], 'nope'), false)
})

test('ranked schedule: off unless configured, checked, no overlap within a game, until exclusive', () => {
  assert.equal(readEditionSchedule(undefined), NO_EDITIONS)
  assert.equal(readEditionSchedule({}), NO_EDITIONS)
  assert.equal(readEditionSchedule({PLAY_EDITION_SCHEDULE: ''}), NO_EDITIONS)
  const s = readEditionSchedule({PLAY_EDITION_SCHEDULE: 'words-1@2027-02-01/2027-02-08, compare-1@2027-02-01/2027-03-01'})
  assert.deepEqual(wire(s), [{edition: 'words-1', from: '2027-02-01', until: '2027-02-08'}, {edition: 'compare-1', from: '2027-02-01', until: '2027-03-01'}])
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s[0]))
  assert.equal(editionOn(s, 'lockpick', '2027-01-31'), undefined)
  assert.equal(editionOn(s, 'lockpick', '2027-02-01'), 'words-1')
  assert.equal(editionOn(s, 'lockpick', '2027-02-07'), 'words-1')
  assert.equal(editionOn(s, 'lockpick', '2027-02-08'), undefined)
  assert.equal(editionOn(s, 'top', '2027-02-20'), 'compare-1')
  assert.equal(editionOn(s, 'lasso', '2027-02-03'), undefined)
  assert.throws(() => editionOn(s, 'top', '2027-02-30'), RangeError)
  for (const text of ['x', 'words-1@2027-02-01', 'words-1@2027-02-08/2027-02-01', 'words-1@2027-02-01/2027-02-01', 'words-9@2027-02-01/2027-02-08',
    'words-1@2026-12-01/2027-01-05', 'words-1@2031-12-01/2032-01-02', 'words-1@2027-02-30/2027-03-01',
    'words-1@2027-02-01/2027-02-08,words-1@2027-02-07/2027-02-10'])
    assert.throws(() => readEditionSchedule({PLAY_EDITION_SCHEDULE: text}), RangeError, text)
  assert.throws(() => editionSchedule([{edition: 'words-1', from: '2027-02-01', until: '2027-02-08', kinds: ['daily']}]), RangeError)
  assert.equal(FIRST_DAY, '2027-01-01'); assert.equal(LAST_DAY, '2032-01-01')
  // Back-to-back entries of one game are fine.
  assert.equal(parseEditionSchedule('words-1@2027-02-01/2027-02-08,words-1@2027-02-08/2027-02-10').length, 2)
  const nob = editionSchedule([{edition: 'discovery-1', from: '2027-02-01', until: '2027-02-08'}])
  assert.equal(overlapsNobodyDaily(nob, dailySchedule([{rev: 'almanac-1', from: '2027-02-07', until: '2027-02-09'}])), true)
  assert.equal(overlapsNobodyDaily(nob, dailySchedule([{rev: 'almanac-1', from: '2027-02-08', until: '2027-02-09'}])), false)
  assert.deepEqual(startedEditionDays(nob, NO_EDITIONS, Date.UTC(2027, 1, 2, 5)), ['nobody@2027-02-01', 'nobody@2027-02-02'])
  assert.deepEqual(startedEditionDays(nob, nob, Date.UTC(2027, 1, 2, 5)), [])
})

// ------------------------------------------------------------ the registry seam

test('client capability list equals the registry, and unstamped games still use the original plugin', () => {
  assert.deepEqual(ids.map(g=>offeredEdition(registry[g],g)).filter(Boolean).sort(), [...readyEditions].sort())
  for(const g of ids){
    const entry=registry[g],edition=playEdition(g)
    const d={game:g,seed:1,difficulty:'easy',locale:'en',mode:'endless',variant:null}
    assert.equal(pluginOf(entry,d),entry.plugin)
    if(edition&&readyEditions.includes(edition)){
      assert.equal(pluginOf(entry,{...d,edition}),entry.editionPlugin)
      assert.notEqual(entry.editionPlugin,entry.plugin)
    }else if(edition)assert.throws(()=>pluginOf(entry,{...d,edition}),/unknown_edition/)
  }
})

test('registry dispatch: edition deals go to the edition plugin and round, legacy deals never do', () => {
  const reg = editions({floor: () => 4321}), d = {game: 'top', seed: 9, difficulty: 'easy', locale: 'en', mode: 'endless', variant: null}
  assert.equal(pluginOf(reg.top, d), legacy)
  assert.equal(pluginOf(reg.top, {...d, edition: null}), legacy)
  assert.equal(pluginOf(reg.top, {...d, edition: 'compare-1'}), revised)
  assert.equal(deal(reg.top, d).edition, undefined)
  assert.equal(deal(reg.top, {...d, edition: 'compare-1'}).edition, 'compare-1')
  assert.equal(floorOf(reg.top, d, {}), 1000)
  assert.equal(floorOf(reg.top, {...d, edition: 'compare-1'}, {}), 4321)
  assert.equal(floorOf(editions().top, {...d, edition: 'compare-1'}, {}), 1000, 'no editionFloor: the legacy floor')
  for (const bad of ['words-1', 'compare-2', '']) {
    assert.throws(() => pluginOf(reg.top, {...d, edition: bad}), /unknown_edition/)
    assert.throws(() => deal(reg.top, {...d, edition: bad}), /unknown_edition/)
  }
  assert.throws(() => pluginOf(reg.nobody, {...d, game: 'nobody', edition: 'discovery-1', dailyRev: 'almanac-1'}), /unknown/)
  // An entry that names an edition without a full plugin deals nothing new.
  assert.equal(dealsEdition({...reg.top, editionPlugin: undefined}, 'top', 'compare-1'), false)
  assert.equal(dealsEdition({...reg.top, editionPlugin: {validate() { return true }}}, 'top', 'compare-1'), false)
  assert.equal(dealsEdition({...reg.top, edition: 'words-1'}, 'top', 'words-1'), false, 'another game\'s tag')
  assert.equal(offeredEdition({...reg.top, edition: 'words-1'}, 'top'), undefined)
  // Answers: an edition round is counted only by editionAnswers.
  const legacyAnswers = [{prompt: 'p', qid: 'Q1'}], newAnswers = [{prompt: 'p', qid: 'Q2'}]
  const nob = {...reg.nobody, answers: () => legacyAnswers}
  assert.deepEqual(answersOf(nob, {...d, game: 'nobody', edition: 'discovery-1'}, {}, {}), [])
  assert.deepEqual(answersOf({...nob, editionAnswers: () => newAnswers}, {...d, game: 'nobody', edition: 'discovery-1'}, {}, {}), newAnswers)
  assert.deepEqual(answersOf(nob, {...d, game: 'nobody'}, {}, {}), legacyAnswers)
})

// ------------------------------------------------------------ Endless

test('endless: capable clients get the edition automatically, everyone else legacy; each is scored by its own rules', async () => {
  const s = server()
  for (const game of editioned) {
    const t = (await s.as(u.ann)({op: 'round.start', game, mode: 'endless', locale: 'en', ...NEW})).ticket
    assert.equal(t.edition, EDITION_OF[game], game)
    const r = await play(s, u.ann, t, 71)
    assert.equal(r.score, 71)
    for (const ask of OLD_ASKS) {
      const o = (await s.as(u.bob)({op: 'round.start', game, mode: 'endless', locale: 'en', ...ask})).ticket
      assert.equal(o.edition, undefined, game + ' ' + JSON.stringify(ask))
    }
  }
  for (const game of ['scale', 'line']) assert.equal((await s.as(u.ann)({op: 'round.start', game, mode: 'endless', locale: 'en', ...NEW})).ticket.edition, undefined)
  // Cross-scoring is impossible: edition moves on a legacy round, legacy moves on an edition round.
  const e = (await s.as(u.cy)({op: 'round.start', game: 'top', mode: 'endless', locale: 'en', ...NEW})).ticket
  s.clock.at += 5000
  refused(await s.as(u.cy)({op: 'round.finish', key: e.key, moves: {seed: e.seed, score: 90}}), {ok: false, error: 'invalid_moves'})
  const l = (await s.as(u.cy)({op: 'round.start', game: 'top', mode: 'endless', locale: 'en'})).ticket
  s.clock.at += 5000
  refused(await s.as(u.cy)({op: 'round.finish', key: l.key, moves: {seed: l.seed, score: 90, ed: 'compare-1'}}), {ok: false, error: 'invalid_moves'})
  assert.deepEqual(s.errors, [])
})

test('endless: a variant round stays legacy unless the entry lists the variant for its edition', async () => {
  const plain = server(), listed = server({reg: editions({variants: /^calm$/})})
  const ask = {op: 'round.start', game: 'lasso', mode: 'endless', locale: 'en', variant: 'calm', ...NEW}
  assert.equal((await plain.as(u.ann)(ask)).ticket.edition, undefined)
  const t = (await listed.as(u.ann)(ask)).ticket
  assert.equal(t.edition, 'links-1'); assert.equal(t.variant, 'calm')
})

test('the edition floor and answers apply to edition rounds only', async () => {
  const s = server({reg: editions({floor: () => 9000})})
  const e = (await s.as(u.ann)({op: 'round.start', game: 'top', mode: 'endless', locale: 'en', ...NEW})).ticket
  refused(await play(s, u.ann, e, 50, 5000), {ok: false, error: 'too_fast'})
  assert.equal((await play(s, u.ann, e, 50, 5000)).score, 50)
  const l = (await s.as(u.ann)({op: 'round.start', game: 'top', mode: 'endless', locale: 'en'})).ticket
  assert.equal((await play(s, u.ann, l, 40, 1500)).score, 40)
})

test('a dormant registry (the shipped state) keeps every capable client on legacy and announces nothing', async () => {
  const s = server({reg: dormant})
  const hi = await s.as(u.ann)({op: 'hello', ...NEW})
  assert.equal(hi.editions, undefined); assert.equal(hi.editionSchedule, undefined)
  for (const game of editioned) assert.equal((await s.as(u.ann)({op: 'round.start', game, mode: 'endless', locale: 'en', ...NEW})).ticket.edition, undefined)
  const d = (await s.as(u.ann)({op: 'duel.create', game: 'top', locale: 'en', ...NEW})).duel
  assert.equal(d.edition, undefined)
})

// ------------------------------------------------------------ legacy stays legacy

test('tickets and duels dealt before an edition was wired keep their legacy rules forever', async () => {
  const store = memoryStore(), before = server({reg: dormant, store})
  const t = (await before.as(u.ann)({op: 'round.start', game: 'lockpick', mode: 'endless', locale: 'en', ...NEW})).ticket
  const d = (await before.as(u.ann)({op: 'duel.create', game: 'lockpick', locale: 'en', ...NEW})).duel
  const after = server({store, at: AT + 1000})
  after.clock.at += 4000
  assert.equal((await after.as(u.ann)({op: 'round.finish', key: t.key, moves: movesFor(t, 33)})).score, 33)
  const joined = (await after.as(u.bob)({op: 'duel.join', code: d.code})).duel
  assert.equal(joined.edition, undefined)
  const bt = (await after.as(u.bob)({op: 'duel.start', duel: d.id, ...NEW})).ticket
  assert.equal(bt.edition, undefined)
  assert.equal((await play(after, u.bob, bt, 20)).score, 20)
  // New deals on the same server are stamped.
  assert.equal((await after.as(u.ann)({op: 'round.start', game: 'lockpick', mode: 'endless', locale: 'en', ...NEW})).ticket.edition, 'words-1')
})

test('a stored edition stamp this host no longer deals is never scored or handed out, and never falls back to legacy', async () => {
  const store = memoryStore(), withEd = server({store})
  const t = (await withEd.as(u.ann)({op: 'round.start', game: 'top', mode: 'endless', locale: 'en', ...NEW})).ticket
  const daily = server({store, schedule: editionSchedule([{edition: 'compare-1', from: '2027-02-01', until: '2027-02-08'}])})
  const dt = (await daily.as(u.bob)({op: 'round.start', game: 'top', mode: 'daily', locale: 'en', ...NEW})).ticket
  assert.equal(dt.edition, 'compare-1')
  const gone = server({store, reg: dormant, at: AT + 5000})
  const r = await gone.as(u.ann)({op: 'round.finish', key: t.key, moves: movesFor(t)})
  assert.equal(r.status, 500); assert.equal(r.error, 'server')
  assert.match(String(gone.errors[0]), /unknown_edition/)
  assert.equal((await store.ticket(t.key)).settledAt, null, 'nothing settled')
  refused(await gone.as(u.bob)({op: 'round.start', game: 'top', mode: 'daily', locale: 'en', ...NEW}), {ok: false, error: 'game', reason: 'Edition unavailable'})
})

// ------------------------------------------------------------ Duels

test('duels: stamped at creation for a capable creator; an incapable joiner is refused before taking the seat', async () => {
  const s = server()
  const made = (await s.as(u.ann)({op: 'duel.create', game: 'lasso', locale: 'en', ...NEW})).duel
  assert.equal(made.edition, 'links-1')
  for (const ask of OLD_ASKS) refused(await s.as(u.bob)({op: 'duel.join', code: made.code, ...ask}), upgrade('links-1'))
  assert.equal((await s.store.doc('duel', made.id)).data.seats.length, 1, 'no seat was consumed')
  assert.equal((await s.store.doc('player', u.bob)), null, 'the refused player has no duel recorded')
  const joined = (await s.as(u.cy)({op: 'duel.join', code: made.code, ...NEW})).duel
  assert.equal(joined.edition, 'links-1'); assert.equal(joined.state, 'live')
  const ta = (await s.as(u.ann)({op: 'duel.start', duel: made.id, ...NEW})).ticket
  refused(await s.as(u.cy)({op: 'duel.start', duel: made.id}), upgrade('links-1'))
  const tc = (await s.as(u.cy)({op: 'duel.start', duel: made.id, ...NEW})).ticket
  assert.equal(ta.edition, 'links-1'); assert.equal(tc.edition, 'links-1'); assert.equal(ta.seed, tc.seed)
  await play(s, u.ann, ta, 80)
  const done = await play(s, u.cy, tc, 60)
  assert.equal(done.duel.winner, 0)
  // Reopening a dealt duel ticket also checks support.
  refused(await s.as(u.ann)({op: 'duel.start', duel: made.id}), upgrade('links-1'))
})

test('duels: an incapable creator makes a legacy duel that every client can join', async () => {
  const s = server()
  const made = (await s.as(u.ann)({op: 'duel.create', game: 'top', locale: 'en'})).duel
  assert.equal(made.edition, undefined)
  const joined = (await s.as(u.bob)({op: 'duel.join', code: made.code, ...NEW})).duel
  assert.equal(joined.edition, undefined)
  assert.equal((await s.as(u.bob)({op: 'duel.start', duel: made.id, ...NEW})).ticket.edition, undefined)
})

test('duels: sync ready and the creator\'s retry both check support; a retried create keeps its stamp', async () => {
  const s = server()
  const attempt = 'retry-attempt-0001'
  const made = (await s.as(u.ann)({op: 'duel.create', game: 'top', locale: 'en', sync: true, attempt, ...NEW})).duel
  const again = (await s.as(u.ann)({op: 'duel.create', game: 'top', locale: 'en', sync: true, attempt, ...NEW})).duel
  assert.equal(again.id, made.id); assert.equal(again.edition, 'compare-1')
  refused(await s.as(u.ann)({op: 'duel.create', game: 'top', locale: 'en', sync: true, attempt}), upgrade('compare-1'))
  await s.as(u.bob)({op: 'duel.join', code: made.code, ...NEW})
  refused(await s.as(u.bob)({op: 'duel.ready', duel: made.id}), upgrade('compare-1'))
  assert.equal((await s.store.doc('duel', made.id)).data.seats[1].ready, false)
})

test('race: a capable and an incapable player join the same duel at once; only the capable one is ever seated', async () => {
  for (let i = 0; i < 6; i++) {
    const s = server()
    const made = (await s.as(u.ann)({op: 'duel.create', game: 'perfect', locale: 'en', ...NEW})).duel
    const [a, b] = await Promise.all([s.as(u.bob)({op: 'duel.join', code: made.code}), s.as(u.cy)({op: 'duel.join', code: made.code, ...NEW})])
    refused(a, upgrade('instinct-1'))
    assert.equal(b.ok, true)
    const seats = (await s.store.doc('duel', made.id)).data.seats.map(x => x.user)
    assert.deepEqual(seats, [u.ann, u.cy])
  }
})

// ------------------------------------------------------------ Daily and War: schedule only

const WEEK = editionSchedule([{edition: 'words-1', from: '2027-02-01', until: '2027-02-08'},
  {edition: 'discovery-1', from: '2027-02-01', until: '2027-02-08'}])

test('daily: legacy unless scheduled, even for capable clients', async () => {
  const s = server()
  for (const game of editioned) assert.equal((await s.as(u.ann)({op: 'round.start', game, mode: 'daily', locale: 'en', ...NEW})).ticket.edition, undefined)
  assert.equal((await s.as(u.ann)({op: 'hello'})).editionSchedule, undefined)
})

test('daily: on scheduled days capable clients get the edition, others are refused before the day is consumed', async () => {
  const s = server({schedule: WEEK})
  for (const ask of OLD_ASKS) refused(await s.as(u.bob)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en', ...ask}), upgrade('words-1'))
  assert.deepEqual((await s.as(u.bob)({op: 'daily.status'})).games.lockpick, {state: 'open'})
  const t = (await s.as(u.bob)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en', ...NEW})).ticket
  assert.equal(t.edition, 'words-1'); assert.equal(t.day, '2027-02-01')
  // The running Daily is handed back only to a client that can play it.
  refused(await s.as(u.bob)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en'}), upgrade('words-1'))
  assert.equal((await s.as(u.bob)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en', ...NEW})).ticket.key, t.key)
  assert.equal((await play(s, u.bob, t, 88)).score, 88)
  // Unscheduled editioned games stay legacy on the same day.
  assert.equal((await s.as(u.bob)({op: 'round.start', game: 'top', mode: 'daily', locale: 'en', ...NEW})).ticket.edition, undefined)
  // The until day is legacy again, for everyone.
  s.clock.at = Date.UTC(2027, 1, 8, 0, 0, 1)
  assert.equal((await s.as(u.cy)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en'})).ticket.edition, undefined)
  const hi = await s.as(u.cy)({op: 'hello'})
  assert.deepEqual(hi.editionSchedule, wire(WEEK)); assert.ok(hi.editions.includes('words-1'))
})

test('daily: a board dealt just before midnight keeps its day\'s rules after midnight', async () => {
  const s = server({schedule: WEEK, at: Date.UTC(2027, 0, 31, 23, 59, 50)})
  const t = (await s.as(u.ann)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en'})).ticket
  assert.equal(t.edition, undefined); assert.equal(t.day, '2027-01-31')
  s.clock.at += 20_000
  assert.equal((await s.as(u.ann)({op: 'round.finish', key: t.key, moves: movesFor(t, 44)})).score, 44)
  const n = (await s.as(u.ann)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en', ...NEW})).ticket
  assert.equal(n.edition, 'words-1'); assert.equal(n.day, '2027-02-01')
})

test('race: simultaneous Daily starts by one capable player share one stamped ticket', async () => {
  const s = server({schedule: WEEK})
  const got = await Promise.all(Array.from({length: 5}, () => s.as(u.ann)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en', ...NEW})))
  const keys = new Set(got.filter(r => r.ok).map(r => r.ticket.key))
  assert.equal(keys.size, 1)
  for (const r of got) if (r.ok) assert.equal(r.ticket.edition, 'words-1'); else assert.equal(r.error, 'conflict')
})

test('a scheduled edition the registry cannot deal is logged, refused on its days and never announced', async () => {
  const s = server({reg: dormant, schedule: WEEK})
  assert.match(String(s.errors[0]), /Edition scheduled that the registry cannot deal: words-1@2027-02-01\/2027-02-08,discovery-1@/)
  refused(await s.as(u.ann)({op: 'round.start', game: 'lockpick', mode: 'daily', locale: 'en', ...NEW}), {ok: false, error: 'game', reason: 'Edition unavailable'})
  assert.equal((await s.as(u.ann)({op: 'hello'})).editionSchedule, undefined)
})

test('the Nobody edition may not share a day with the Nobody Daily revision: the host refuses to start', () => {
  assert.throws(() => server({schedule: WEEK, daily: dailySchedule([{rev: 'almanac-1', from: '2027-02-07', until: '2027-02-10'}])}), /overlaps/)
  server({schedule: WEEK, daily: dailySchedule([{rev: 'almanac-1', from: '2027-02-08', until: '2027-02-10'}])})
})

test('war: an attack on a scheduled day is stamped for capable clients and refused before the banner is spent for others', async () => {
  const sched = editionSchedule(editioned.map(g => ({edition: EDITION_OF[g], from: '2027-02-01', until: '2027-02-08'})))
  // The first open hex is To Scale, which has no edition: take it as a legacy round, which also earns a scout.
  // Then scout an unowned land hex next to the crew whose game has an edition (read from the stored, unmasked
  // world), so it can be attacked. Scouting spends a scout, never a banner.
  const s = server({schedule: sched})
  await s.as(u.ann)({op: 'war.join', crew: 0, ...NEW})
  const world = async () => (await s.store.doc('realm', (await s.store.doc('player', u.ann)).data.realm)).data.world
  const first = (await s.as(u.ann)({op: 'war.attack', hex: targets(await world(), u.ann)[0], ...NEW})).ticket
  assert.equal(first.id, 'scale')
  assert.equal(first.edition, undefined, 'To Scale has no edition')
  assert.equal((await play(s, u.ann, first, 100)).war.captured, true)
  const w = await world()
  const hex = w.tiles.find(t => t.owner === null && !t.water && !t.protected && editioned.includes(t.game)
    && w.adj[t.id].some(i => w.tiles[i].owner === 0))?.id
  assert.ok(hex !== undefined, 'an editioned hex next to the crew')
  const edition = EDITION_OF[w.tiles[hex].game]
  assert.equal((await s.as(u.ann)({op: 'war.scout', hex})).ok, true)
  const a = await s.as(u.ann)({op: 'war.state'})
  refused(await s.as(u.ann)({op: 'war.attack', hex}), upgrade(edition))
  const still = await s.as(u.ann)({op: 'war.state'})
  assert.equal(still.me.banners, a.me.banners, 'no banner spent')
  const t = (await s.as(u.ann)({op: 'war.attack', hex, ...NEW})).ticket
  assert.equal(t.edition, edition)
  refused(await s.as(u.ann)({op: 'war.attack', hex}), upgrade(edition))
  const won = await play(s, u.ann, t, 100)
  assert.equal(won.war.captured, true)
})

// ------------------------------------------------------------ Nobody snapshot, Lasso receipt

test('nobody edition: counts kept apart under d1., checked against the edition roster, frozen per cutoff', async () => {
  const day = Date.UTC(2027, 1, 1), earlier = day - 3_600_000
  const store = memoryStore()
  // Before the cutoff: two legacy answers, two edition answers (one not on the edition roster), one junk key.
  await store.commit({answers: [
    {user: u.dee, locale: 'en', prompt: 'flightless', qid: 'Q93208', at: earlier},
    {user: u.eve, locale: 'en', prompt: 'flightless', qid: 'Q17592', at: earlier},
    {user: u.dee, locale: 'en', prompt: 'd1.flightless', qid: 'Q43365', at: earlier},
    {user: u.eve, locale: 'en', prompt: 'd1.flightless', qid: 'Q999999', at: earlier},
    {user: u.fay, locale: 'en', prompt: 'd1.nope', qid: 'Q43365', at: earlier}]})
  seen.length = 0
  const s = server({store})
  const t1 = (await s.as(u.ann)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...NEW})).ticket
  assert.equal(t1.edition, 'discovery-1')
  assert.deepEqual(t1.snapshot.counts, {flightless: {Q43365: 1}}, 'only d1. answers on the edition roster')
  assert.equal(t1.snapshot.cutoffMs, day)
  const lt = (await s.as(u.bob)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en'})).ticket
  assert.equal(lt.edition, undefined)
  assert.deepEqual(lt.snapshot.counts, {flightless: {Q93208: 1, Q17592: 1}}, 'legacy never sees d1. keys')
  // A finished edition round stores its answers under d1.; a legacy round under the plain prompt.
  s.clock.at += 5000
  await s.as(u.ann)({op: 'round.finish', key: t1.key, moves: {...movesFor(t1, 10), said: [{prompt: 'flightless', qid: 'Q93208'}]}})
  await s.as(u.bob)({op: 'round.finish', key: lt.key, moves: {...movesFor(lt, 10), said: [{prompt: 'flightless', qid: 'Q93208'}]}})
  const next = Date.UTC(2027, 1, 2, 1)
  const counts = await store.counts('en', Date.UTC(2027, 1, 2))
  assert.equal(counts['d1.flightless'].Q93208, 1); assert.equal(counts.flightless.Q93208, 2)
  // The same cutoff stays frozen for the rest of its day, whatever is answered meanwhile.
  seen.length = 0
  const t2 = (await s.as(u.cy)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...NEW})).ticket
  assert.deepEqual(t2.snapshot.counts, t1.snapshot.counts)
  s.clock.at = next
  const t3 = (await s.as(u.cy)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...NEW})).ticket
  assert.deepEqual(t3.snapshot.counts, {flightless: {Q43365: 1, Q93208: 1}})
  assert.deepEqual(s.errors, [])
})

test('nobody edition reports: judged by the edition matcher, stored apart, refused while the edition is not dealt', async () => {
  const s = server()
  const r = await s.as(u.ann)({op: 'round.report', prompt: 'flightless', text: 'Dodo', locale: 'en', edition: 'discovery-1'})
  assert.equal(r.ok, true); assert.equal(r.report.prompt, 'flightless'); assert.equal(r.report.edition, 'discovery-1'); assert.equal(r.report.status, 'pending')
  refused(await s.as(u.ann)({op: 'round.report', prompt: 'flightless', text: 'kiwi', locale: 'en', edition: 'discovery-1'}), {ok: false, error: 'rule', reason: 'Already accepted'})
  // The same words about the legacy prompt are a separate report, judged by the legacy matcher.
  const l = await s.as(u.ann)({op: 'round.report', prompt: 'flightless', text: 'Dodo', locale: 'en'})
  assert.equal(l.ok, true); assert.equal(l.report.edition, undefined); assert.notEqual(l.report.id, r.report.id)
  assert.equal(matchNobody('flightless', 'Dodo', 'en'), null)
  const mine = (await s.as(u.ann)({op: 'reports.mine'})).reports
  assert.deepEqual(mine.map(x => x.prompt + '/' + (x.edition ?? 'legacy')).sort(), ['flightless/discovery-1', 'flightless/legacy'])
  assert.equal((await s.store.reports(u.ann)).find(x => x.id === r.report.id).prompt, 'd1.flightless')
  for (const ask of [{prompt: 'elsewhere', edition: 'discovery-1'}, {prompt: 'flightless', edition: 'words-1'}]) {
    const r = await s.as(u.ann)({op: 'round.report', text: 'Dodo', locale: 'en', ...ask})
    assert.equal(r.status, 400); assert.equal(r.error, 'bad_request')
  }
  const off = server({reg: dormant})
  refused(await off.as(u.ann)({op: 'round.report', prompt: 'flightless', text: 'Dodo', locale: 'en', edition: 'discovery-1'}), {ok: false, error: 'game', reason: 'Edition unavailable'})
})

test('a Nobody edition entry without its roster is not offered at all', async () => {
  const reg = editions(), {editionRoster: _r, ...noRoster} = reg.nobody
  assert.equal(offeredEdition(noRoster, 'nobody'), undefined)
  const s = server({reg: {...reg, nobody: noRoster}})
  assert.equal((await s.as(u.ann)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en', ...NEW})).ticket.edition, undefined)
})

test('lasso edition: the board receipt is computed from the edition round that is actually dealt', async () => {
  const round = d => lasso.generate(d.seed + 1, d.difficulty, d.locale, d.mode)
  const reg = {...editions(), lasso: {...editions().lasso, editionRound: round}}
  const s = server({reg})
  const ask = {op: 'round.start', game: 'lasso', mode: 'endless', locale: 'en', supports: {...NEW.supports, lasso: LASSO_RECEIPT}}
  const t = (await s.as(u.ann)(ask)).ticket
  assert.equal(t.edition, 'links-1')
  const d = {game: 'lasso', seed: t.seed, difficulty: t.difficulty, locale: 'en', mode: 'endless', variant: null}
  assert.equal(t.lassoBoard, lassoBoard(round(d)))
  assert.notEqual(t.lassoBoard, lassoBoard(lasso.generate(t.seed, t.difficulty, 'en', 'endless')))
})

test('no snapshot on links: the edition tag is a plain, checked parameter', () => {
  const q = new URLSearchParams({game: 'nobody', mode: 'endless', seed: '25', edition: 'discovery-1'})
  assert.equal(editionParam('nobody', q.get('edition')), 'discovery-1')
  assert.equal(editionParam('nobody', q.get('snapshot')), undefined)
  assert.equal(nobody.generate(25, 'easy', 'en', 'endless').snapshot, undefined)
})
