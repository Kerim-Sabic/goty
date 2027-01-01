// dive-1: an opt-in, fresh Endless Nobody round of five prompts, one accepted answer each,
// on the field-3 vocabulary and ratings. Exercised through the real engine and registry.
import test from 'node:test'
import assert from 'node:assert/strict'
import {rng} from '../packages/game-core/common.ts'
import {readyEditions} from '../packages/game-core/currentPlay.ts'
import {CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision.ts'
import {LASSO_RECEIPT} from '../packages/game-core/lassoReceipt.ts'
import {sessionPanel, sessionResult} from '../packages/game-core/answerSession.ts'
import {discoveryRoster} from '../packages/game-core/rare.ts'
import {rememberFinish} from '../src/finishQueue.ts'
import {createEngine} from '../server/engine.ts'
import {deal, floorOf, pluginOf, registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const AT = Date.UTC(2027, 1, 1, 10)
const NEW = {supports: {editions: [...readyEditions], scale: [...CLIENT_SCALE_REVS], lasso: LASSO_RECEIPT}}
const wire = v => JSON.parse(JSON.stringify(v ?? null))
function server() {
  const clock = {at: AT}, errors = []
  const engine = createEngine({store: memoryStore(), now: () => clock.at, random: rng(7), registry, small: true, onError: e => errors.push(e)})
  const as = user => async ask => { const {status, body} = await engine.handle(user, wire(ask)); return {...wire(body), status} }
  return {clock, errors, as}
}
const dealOfTicket = t => ({game: t.id, seed: t.seed, difficulty: t.difficulty, locale: t.locale, mode: t.mode, variant: t.variant ?? null,
  day: t.kind === 'daily' ? t.day : null, edition: t.edition ?? null, scaleRev: t.scaleRev ?? null, dailyRev: t.dailyRev ?? null})
const roundOf = t => deal(registry[t.id], dealOfTicket(t), t.snapshot)
const start = (locale = 'en', more = {}) => ({op: 'round.start', game: 'nobody', mode: 'endless', locale, ...NEW, ...more})
/** One accepted answer per prompt, the k-th listed answer, typed as the player sees it. */
const answer = (round, k = 0, ms = 3000) => ({answers: round.ids.map((id, i) => {
  const picks = sessionPanel(round, i).picks
  return {id, text: picks[Math.min(k, picks.length - 1)].name, ms}
})})
const local = (t, moves, elapsedMs) => pluginOf(registry.nobody, dealOfTicket(t)).score({round: roundOf(t), moves, elapsedMs})

test('dive-1 is advertised, issued only on request, Endless only, and refused to clients without the edition', async () => {
  const s = server(), ask = s.as(u.ann)
  const hello = await ask({op: 'hello', ...NEW})
  assert.equal(hello.discoveryDive, 'dive-1')
  assert.equal(hello.discoveryLocal, 'field-3')
  for (const more of [{}, {variant: 'field-3'}, {variant: 'field-1'}]) {
    const {ticket} = await ask(start('en', more))
    assert.equal(ticket.variant, more.variant, 'never a dive unless asked')
    assert.equal(roundOf(ticket).ids.length, 1, 'other Endless variants keep one prompt')
  }
  const {ticket} = await ask(start('sr', {variant: 'dive-1'}))
  assert.deepEqual([ticket.variant, ticket.edition, ticket.kind, ticket.mode], ['dive-1', 'discovery-1', 'endless', 'endless'])
  const ids = roundOf(ticket).ids
  assert.equal(ids.length, 5)
  assert.equal(new Set(ids).size, 5)
  for (const bad of [start('en', {variant: 'dive-2'}), start('en', {variant: 'dive-1', supports: {}}), start('en', {variant: 'dive-1', supports: undefined}),
    {...start('en', {variant: 'dive-1'}), op: 'duel.create'}]) {
    const reply = await ask(bad)
    assert.equal(reply.ok, false, JSON.stringify(bad))
    assert.equal(reply.status, 400, JSON.stringify(bad))
  }
  const daily = await ask(start('en', {mode: 'daily', variant: 'dive-1'}))
  assert.notEqual(daily.ticket?.variant, 'dive-1', 'a Daily is never a dive')
  assert.deepEqual(s.errors, [])
})

test('a dive settles five single answers to the local average, with its floor, and refuses tries and short boards', async () => {
  for (const locale of ['en', 'bs', 'hr', 'sr']) for (const difficulty of ['easy', 'medium', 'hard']) {
    const s = server(), ask = s.as(u.ann)
    const {ticket: t} = await ask(start(locale, {variant: 'dive-1', difficulty}))
    const round = roundOf(t), moves = answer(round, 3)
    const label = locale + '/' + difficulty
    assert.equal(floorOf(registry.nobody, dealOfTicket(t), moves), 1250, label)
    s.clock.at += 1000
    assert.equal((await ask({op: 'round.finish', key: t.key, moves})).error, 'too_fast', label)
    s.clock.at += 59_000
    const bent = [
      {answers: moves.answers.slice(0, 4)},
      {answers: [...moves.answers, moves.answers[0]]},
      {answers: moves.answers.map((a, i) => i ? a : {...a, tries: [{text: a.text, ms: 1000}, {text: answer(round, 0).answers[0].text, ms: 1000}]})},
      {answers: moves.answers.map((a, i) => i ? a : {...a, ms: 20_000})},
      {answers: [...moves.answers].reverse()},
    ]
    for (const m of bent) assert.equal((await ask({op: 'round.finish', key: t.key, moves: m})).error, 'invalid_moves', label + ' ' + JSON.stringify(m).slice(0, 80))
    const done = await ask({op: 'round.finish', key: t.key, moves})
    assert.equal(done.ok, true, label + ' ' + JSON.stringify(done))
    const each = round.ids.map((_, i) => sessionResult(round, i, moves.answers[i].text).score)
    assert.equal(done.score, Math.round(each.reduce((a, b) => a + b, 0) / 5), label + ' normal average')
    assert.equal(done.score, local(t, moves, done.elapsedMs), label + ' equals the local replay')
    const again = await ask({op: 'round.finish', key: t.key, moves: {nope: 1}})
    assert.deepEqual([again.repeat, again.score], [true, done.score], label + ' retry never rescores')
    assert.deepEqual(s.errors, [], label)
  }
})

test('a pass scores zero for that prompt only, and the device retry journal replays the dive', async () => {
  const s = server(), ask = s.as(u.ann)
  const {ticket: t} = await ask(start('hr', {variant: 'dive-1'}))
  const round = roundOf(t), full = answer(round, 1)
  const moves = {answers: full.answers.map((a, i) => i === 2 ? {...a, text: null, ms: 20_000} : a)}
  const journal = rememberFinish({ticket: t, moves, elapsedMs: 40_000, round, score: 0}, u.ann, s.clock.at)
  assert.ok(journal, 'a dive ticket is kept for a retry')
  assert.equal(journal.moves.answers.length, 5)
  s.clock.at += 40_000
  const done = await ask({op: 'round.finish', key: t.key, moves: journal.moves})
  assert.equal(done.ok, true, JSON.stringify(done))
  const each = round.ids.map((_, i) => i === 2 ? 0 : sessionResult(round, i, full.answers[i].text).score)
  assert.equal(done.score, Math.round(each.reduce((a, b) => a + b, 0) / 5))
  assert.deepEqual(s.errors, [])
})

test('accepted dive answers count once per prompt under d1 for later edition snapshots, never for legacy', async () => {
  const s = server(), ask = s.as(u.ann)
  const {ticket: t} = await ask(start('en', {variant: 'dive-1'}))
  const round = roundOf(t), moves = answer(round, 2)
  const qids = round.ids.map((_, i) => sessionResult(round, i, moves.answers[i].text).pick.qid)
  s.clock.at += 60_000
  assert.equal((await ask({op: 'round.finish', key: t.key, moves})).ok, true)
  s.clock.at += 2 * 86_400_000
  const later = (await ask(start('en', {variant: 'dive-1'}))).ticket
  let seen = 0
  for (const [i, id] of round.ids.entries()) if (later.snapshot?.counts?.[id]) {
    assert.equal(later.snapshot.counts[id][qids[i]], 1, id)
    seen++
  }
  // Field-3 Endless shares the same d1 counts; find each dive prompt as a single prompt.
  for (const [i, id] of round.ids.entries()) {
    let hit
    for (let n = 0; n < 900 && !hit; n++) {
      const {ticket} = await ask(start('en', {variant: 'field-3', difficulty: t.difficulty}))
      if (roundOf(ticket).ids[0] === id) hit = ticket
    }
    if (!hit) continue
    assert.equal(hit.snapshot.counts[id][qids[i]], 1, 'field-3 sees ' + id)
    seen++
  }
  assert.ok(seen >= 3, 'counts observed on ' + seen + ' prompts')
  const legacy = (await s.as(u.cy)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en'})).ticket
  assert.equal(legacy.edition, undefined)
  for (const [i, id] of round.ids.entries()) assert.equal(legacy.snapshot?.counts?.[id]?.[qids[i]], undefined, 'legacy never reads d1')
  assert.deepEqual(s.errors, [])
})

test('dive reports keep their own identity, use the field-3 words, and reject unknown dives', async () => {
  const s = server(), ask = s.as(u.ann)
  const {ticket: t} = await ask(start('en', {variant: 'dive-1'}))
  const prompt = roundOf(t).ids[0]
  const report = (text, more = {}) => ({op: 'round.report', prompt, text, locale: 'en', edition: 'discovery-1', variant: 'dive-1', ...more})
  const mine = await ask(report('Zzyzxia'))
  assert.equal(mine.ok, true, JSON.stringify(mine))
  assert.deepEqual([mine.report.prompt, mine.report.variant, mine.report.edition, mine.report.status], [prompt, 'dive-1', 'discovery-1', 'pending'])
  const field = await ask(report('Zzyzxia', {variant: 'field-3'}))
  assert.notEqual(field.report.id, mine.report.id, 'a field-3 report of the same words is its own report')
  const known = discoveryRoster(prompt, 'field-3')[0].en
  assert.equal((await ask(report(known))).reason, 'Already accepted')
  for (const bad of [report('Zzyzxia', {variant: 'dive-2'}), report('Zzyzxia', {edition: undefined}), report('Zzyzxia', {prompt: 'nope'})])
    assert.equal((await ask(bad)).status, 400, JSON.stringify(bad))
  const listed = (await ask({op: 'reports.mine'})).reports
  assert.ok(listed.some(r => r.id === mine.report.id && r.variant === 'dive-1' && r.prompt === prompt))
  assert.deepEqual(s.errors, [])
})

test('spacing a fresh dive from recent prompts still deals five valid prompts', async () => {
  const s = server(), ask = s.as(u.ann)
  let recent = []
  for (let n = 0; n < 6; n++) {
    const {ticket} = await ask(start('bs', {variant: 'dive-1', recent}))
    const ids = roundOf(ticket).ids
    assert.equal(ids.length, 5)
    recent = [...ids, ...recent].slice(0, 20)
  }
  assert.deepEqual(s.errors, [])
})
