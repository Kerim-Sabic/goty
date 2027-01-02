// Oddsea dives through the real engine and registry: an opt-in, fresh Endless Nobody round of five
// prompts, one accepted answer each, on the field-3 vocabulary.
//   dive-1  scores the frozen ratings directly. Tickets already issued and clients that ask for it
//           by name keep exactly this settlement.
//   dive-2  the stamp for fresh dives: each find scores its rank's fixed metres (30 50 70 85 100).
// A ticket keeps the stamp it was issued with. No other stamp, mode or payload reaches either.
import test from 'node:test'
import assert from 'node:assert/strict'
import {points, rng} from '../packages/game-core/common.ts'
import {readyEditions} from '../packages/game-core/currentPlay.ts'
import {CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision.ts'
import {LASSO_RECEIPT} from '../packages/game-core/lassoReceipt.ts'
import {sessionPanel, sessionResult} from '../packages/game-core/answerSession.ts'
import {discoveryRoster} from '../packages/game-core/rare.ts'
import {DIVE, isDive} from '../packages/game-core/fieldVariant.ts'
import {oddity} from '../packages/game-core/oddity.ts'
import {rememberFinish} from '../src/finishQueue.ts'
import {createEngine} from '../server/engine.ts'
import {deal, floorOf, pluginOf, registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'

const AT = Date.UTC(2027, 1, 1, 10)
const NEW = {supports: {editions: [...readyEditions], scale: [...CLIENT_SCALE_REVS], lasso: LASSO_RECEIPT}}
const STAMPS = ['dive-1', 'dive-2']
const FIXED = [30, 50, 70, 85, 100]
// Near misses of a stamp. None may be dealt, reported or offered.
const UNKNOWN = ['dive-0', 'dive-3', 'dive-12', 'dive-21', 'dive-1 ', ' dive-2', 'Dive-2', 'DIVE-1', 'dive', 'dive-', 'dive-2.', 'dive-1\n', 'dive_2', 'field-4', 'field-3|dive-2']
const wire = v => JSON.parse(JSON.stringify(v ?? null))
function server(use = registry) {
  const clock = {at: AT}, errors = []
  const engine = createEngine({store: memoryStore(), now: () => clock.at, random: rng(7), registry: use, small: true, onError: e => errors.push(e)})
  const as = user => async ask => { const {status, body} = await engine.handle(user, wire(ask)); return {...wire(body), status} }
  return {clock, errors, as}
}
const dealOfTicket = t => ({game: t.id, seed: t.seed, difficulty: t.difficulty, locale: t.locale, mode: t.mode, variant: t.variant ?? null,
  day: t.kind === 'daily' ? t.day : null, edition: t.edition ?? null, scaleRev: t.scaleRev ?? null, dailyRev: t.dailyRev ?? null})
const roundOf = t => deal(registry[t.id], dealOfTicket(t), t.snapshot)
/** The same seed and counts under the other stamp's rules. */
const twinOf = (t, variant) => deal(registry[t.id], {...dealOfTicket(t), variant}, t.snapshot)
const start = (locale = 'en', more = {}) => ({op: 'round.start', game: 'nobody', mode: 'endless', locale, ...NEW, ...more})
/** One accepted answer per prompt, the k-th listed answer, typed as the player sees it. */
const answer = (round, k = 0, ms = 3000) => ({answers: round.ids.map((id, i) => {
  const picks = sessionPanel(round, i).picks
  return {id, text: picks[Math.min(k, picks.length - 1)].name, ms}
})})
const each = (round, moves) => round.ids.map((_, i) => moves.answers[i].text === null ? 0 : sessionResult(round, i, moves.answers[i].text).score)
const mean = scores => Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
const local = (t, moves, elapsedMs) => pluginOf(registry.nobody, dealOfTicket(t)).score({round: roundOf(t), moves, elapsedMs})
const typed = (round, words) => ({answers: words.map((text, i) => ({id: round.ids[i], text, ms: 3000}))})
const seed96 = variant => ({game: 'nobody', seed: 96, difficulty: 'easy', locale: 'en', mode: 'endless', variant, edition: 'discovery-1'})
const older = {...registry, nobody: {...registry.nobody, editionVariants: /^(field-[123]|dive-1)$/}}

test('fresh dives are stamped dive-2: the rules, the registry and hello agree, and dive-1 stays askable', async () => {
  assert.equal(DIVE, 'dive-2', 'the rules stamp fresh dives dive-2')
  for (const v of STAMPS) {
    assert.equal(isDive(v), true, v + ' is a dive to the rules')
    assert.equal(registry.nobody.editionVariants.test(v), true, v + ' is dealt by the registry')
  }
  for (const v of UNKNOWN) {
    assert.equal(isDive(v), false, JSON.stringify(v))
    assert.equal(registry.nobody.editionVariants.test(v), false, JSON.stringify(v))
  }
  const s = server(), ask = s.as(u.ann)
  const hello = await ask({op: 'hello', ...NEW})
  assert.equal(hello.discoveryDive, 'dive-2')
  assert.equal(hello.discoveryLocal, 'field-3')
  assert.deepEqual([hello.discoveryField, hello.discoveryInstruments], ['field-1', 'field-2'])
  // What hello says is not a gate: a connected dive-1 client is still dealt dive-1.
  assert.equal((await ask(start('en', {variant: 'dive-1'}))).ticket.variant, 'dive-1')
  assert.equal((await ask(start('en', {variant: 'dive-2'}))).ticket.variant, 'dive-2')
  assert.deepEqual(s.errors, [])
})

test('a registry that only knows dive-1 keeps saying dive-1 and refuses dive-2', async () => {
  const s = server(older), ask = s.as(u.ann)
  assert.equal((await ask({op: 'hello', ...NEW})).discoveryDive, 'dive-1')
  const {ticket} = await ask(start('en', {variant: 'dive-1'}))
  assert.deepEqual([ticket.variant, ticket.edition, roundOf(ticket).ids.length], ['dive-1', 'discovery-1', 5])
  const refused = await ask(start('en', {variant: 'dive-2'}))
  assert.deepEqual([refused.ok, refused.status], [false, 400])
  assert.equal((await ask({op: 'round.report', prompt: roundOf(ticket).ids[0], text: 'Zzyzxia', locale: 'en', edition: 'discovery-1', variant: 'dive-2'})).status, 400)
  assert.deepEqual(s.errors, [])
})

test('a registry that lists a stamp the rules do not know issues, settles and files nothing under it', async () => {
  const loose = {...registry, nobody: {...registry.nobody, editionVariants: /^(field-[123]|dive-[0-9]+)$/}}
  const s = server(loose), ask = s.as(u.ann)
  assert.equal((await ask({op: 'hello', ...NEW})).discoveryDive, 'dive-2', 'hello still names the stamp of the rules')
  for (const variant of ['dive-3', 'dive-0', 'dive-12']) {
    for (const bad of [start('en', {variant}), {...start('en', {variant}), op: 'duel.create'},
      {op: 'round.report', prompt: 'kitchen', text: 'Zzyzxia', locale: 'en', edition: 'discovery-1', variant}]) {
      const reply = await ask(bad)
      assert.deepEqual([reply.ok, reply.status, reply.ticket, reply.report], [false, 400, undefined, undefined], JSON.stringify(bad))
    }
  }
  assert.deepEqual((await ask({op: 'reports.mine'})).reports, [])
  for (const variant of STAMPS) assert.equal((await ask(start('en', {variant}))).ticket.variant, variant)
  assert.deepEqual(s.errors, [], 'refused before any rule ran')
})

test('dive-1 settlement is unchanged: seed 96 kitchen reads 46 54 78 84 94 and the example dive averages 71', () => {
  const d = seed96('dive-1'), round = deal(registry.nobody, d)
  assert.deepEqual([...round.ids], ['kitchen', 'elements', 'horned_animals', 'countries', 'spices'])
  assert.equal(round.variant, 'dive-1')
  assert.deepEqual(['plate', 'air fryer', 'garlic press', 'cezve', 'sahan'].map(x => sessionResult(round, 0, x).score), [46, 54, 78, 84, 94])
  const moves = typed(round, ['plate', 'barium', 'oryx', 'gabon', 'anise'])
  assert.deepEqual(each(round, moves), [46, 65, 74, 88, 84])
  assert.equal(pluginOf(registry.nobody, d).score({round, moves, elapsedMs: 60_000}), 71)
})

test('dive-2 scores fixed metres: seed 96 kitchen reads 30 50 70 85 100 and the example dive is 335 m, average 67', () => {
  const d = seed96('dive-2'), round = deal(registry.nobody, d)
  assert.deepEqual([...round.ids], ['kitchen', 'elements', 'horned_animals', 'countries', 'spices'], 'the same five prompts as dive-1')
  assert.equal(round.variant, 'dive-2')
  assert.deepEqual(['plate', 'air fryer', 'garlic press', 'cezve', 'sahan'].map(x => sessionResult(round, 0, x).score), FIXED)
  const moves = typed(round, ['plate', 'barium', 'oryx', 'gabon', 'anise'])
  assert.deepEqual(each(round, moves), FIXED)
  assert.equal(each(round, moves).reduce((a, b) => a + b, 0), 335)
  assert.equal(pluginOf(registry.nobody, d).score({round, moves, elapsedMs: 60_000}), 67)
  assert.equal(points(335 / 5), 67)
})

test('a dive-2 ticket gives every listed answer the fixed metres of the rank its frozen dive-1 rating earns', async () => {
  for (const locale of ['en', 'bs', 'hr', 'sr']) for (const difficulty of ['easy', 'medium', 'hard']) {
    const s = server(), ask = s.as(u.ann), label = locale + '/' + difficulty
    const {ticket: t} = await ask(start(locale, {variant: 'dive-2', difficulty}))
    const round = roundOf(t), before = twinOf(t, 'dive-1')
    assert.deepEqual([t.variant, t.edition, round.variant, before.variant], ['dive-2', 'discovery-1', 'dive-2', 'dive-1'], label)
    assert.deepEqual([...round.ids], [...before.ids], label + ' the stamp never changes the prompts')
    for (const [i, id] of round.ids.entries()) {
      const now = sessionPanel(round, i).picks, old = sessionPanel(before, i).picks
      assert.deepEqual(now.map(p => p.qid), old.map(p => p.qid), label + ' ' + id + ' the same answers')
      for (const [j, p] of now.entries()) {
        const rank = oddity(100 - old[j].hands, old)
        assert.ok(rank, label + ' ' + id + ' ' + p.name + ' has a rank')
        assert.equal(100 - p.hands, FIXED[rank.rank - 1], label + ' ' + id + ' ' + p.name)
        assert.equal(oddity(100 - p.hands, now)?.id, rank.id, label + ' ' + id + ' ' + p.name + ' keeps its rank')
        assert.equal(sessionResult(round, i, p.name)?.pick ? FIXED.includes(sessionResult(round, i, p.name).score) : true, true, label + ' ' + p.name)
      }
    }
    const moves = answer(round, 3)
    s.clock.at += 60_000
    const done = await ask({op: 'round.finish', key: t.key, moves})
    assert.equal(done.ok, true, label + ' ' + JSON.stringify(done))
    assert.ok(each(round, moves).every(x => FIXED.includes(x)), label + ' ' + each(round, moves))
    assert.equal(done.score, mean(each(round, moves)), label)
    assert.deepEqual(s.errors, [], label)
  }
})

test('one player holds a dive-1 and a dive-2 ticket: each settles by its own stamp, whatever the finish claims', async () => {
  for (const order of [STAMPS, [...STAMPS].reverse()]) {
    const s = server(), ask = s.as(u.ann)
    const held = []
    for (const variant of order) held.push((await ask(start('en', {variant}))).ticket)
    s.clock.at += 60_000
    for (const [n, t] of held.entries()) {
      const other = STAMPS.find(v => v !== t.variant), round = roundOf(t), moves = answer(round, 4)
      // The other ticket's board is not this one's, and a claimed stamp or score is never read.
      const strange = await ask({op: 'round.finish', key: t.key, moves: answer(roundOf(held[1 - n]), 4)})
      assert.equal(strange.error, 'invalid_moves', t.variant + ' with the other ticket\'s answers')
      const done = await ask({op: 'round.finish', key: t.key, moves, variant: other, edition: 'discovery-1', score: 100, seed: held[1 - n].seed})
      assert.equal(done.ok, true, t.variant + ' ' + JSON.stringify(done))
      assert.equal(done.score, local(t, moves, done.elapsedMs), t.variant + ' equals its own replay')
      assert.equal(done.score, mean(each(round, moves)), t.variant)
      const crossed = twinOf(t, other)
      if (mean(each(crossed, moves)) !== done.score) assert.notEqual(done.score, mean(each(crossed, moves)), t.variant + ' is not scored as ' + other)
      if (t.variant === 'dive-2') assert.ok(each(round, moves).every(x => FIXED.includes(x)))
      else assert.deepEqual(each(round, moves), each(twinOf(t, 'dive-1'), moves))
    }
    assert.deepEqual(s.errors, [])
  }
})

for (const DIVE_STAMP of STAMPS) {
  const dive = DIVE_STAMP

  test(dive + ' is issued only on request, Endless only, and refused for unknown stamps and clients without the edition', async () => {
    const s = server(), ask = s.as(u.ann)
    for (const more of [{}, {variant: 'field-3'}, {variant: 'field-1'}]) {
      const {ticket} = await ask(start('en', more))
      assert.equal(ticket.variant, more.variant, 'never a dive unless asked')
      assert.equal(roundOf(ticket).ids.length, 1, 'other Endless variants keep one prompt')
    }
    const {ticket} = await ask(start('sr', {variant: dive}))
    assert.deepEqual([ticket.variant, ticket.edition, ticket.kind, ticket.mode], [dive, 'discovery-1', 'endless', 'endless'])
    const round = roundOf(ticket)
    assert.equal(round.variant, dive, 'the round carries the ticket\'s stamp')
    assert.equal(round.ids.length, 5)
    assert.equal(new Set(round.ids).size, 5)
    const refused = [
      ...UNKNOWN.map(variant => start('en', {variant})),
      ...[[dive], {v: dive}, 2, true, ''].map(variant => start('en', {variant})),
      start('en', {variant: dive, supports: {}}), start('en', {variant: dive, supports: undefined}),
      start('en', {variant: dive, supports: {editions: ['discovery-2']}}),
      // Never a duel, and no other mode can be asked for a round at all.
      {...start('en', {variant: dive}), op: 'duel.create'},
      {...start('en', {variant: dive}), op: 'duel.create', sync: true},
      start('en', {variant: dive, mode: 'duel'}), start('en', {variant: dive, mode: 'war'}), start('en', {variant: dive, mode: 'raid'}),
      start('en', {variant: dive, game: 'lockpick'}), start('en', {variant: dive, game: 'perfect'}),
    ]
    for (const bad of refused) {
      const reply = await ask(bad)
      assert.equal(reply.ok, false, JSON.stringify(bad))
      assert.equal(reply.status, 400, JSON.stringify(bad))
      assert.equal(reply.ticket, undefined, JSON.stringify(bad))
    }
    const daily = await ask(start('en', {mode: 'daily', variant: dive}))
    assert.equal(daily.ticket?.variant, undefined, 'a Daily is never a dive')
    if (daily.ticket) assert.equal(roundOf(daily.ticket).variant, undefined)
    assert.deepEqual(s.errors, [])
  })

  test(dive + ' settles five single answers to the local average, with its floor, and refuses tries, short boards and bent payloads', async () => {
    for (const locale of ['en', 'bs', 'hr', 'sr']) for (const difficulty of ['easy', 'medium', 'hard']) {
      const s = server(), ask = s.as(u.ann)
      const {ticket: t} = await ask(start(locale, {variant: dive, difficulty}))
      const round = roundOf(t), moves = answer(round, 3)
      const label = dive + ' ' + locale + '/' + difficulty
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
        {answers: moves.answers.map((a, i) => i ? a : {...a, id: 'nope'})},
        {answers: moves.answers.map((a, i) => i ? a : {...a, ms: -1})},
        {answers: moves.answers.map((a, i) => i ? a : {...a, ms: 1.5})},
        {answers: moves.answers.map((a, i) => i ? a : {...a, text: 'zzexampleword'})},
      ]
      for (const m of bent) assert.equal((await ask({op: 'round.finish', key: t.key, moves: m})).error, 'invalid_moves', label + ' ' + JSON.stringify(m).slice(0, 80))
      // Not moves at all: refused, by whichever check reads them first, and nothing is settled.
      const broken = [null, undefined, 'x', 5, [], {}, {answers: null}, {answers: 'x'}, {answers: {length: 5}}, {answers: moves.answers.map(() => null)},
        {answers: moves.answers.map((a, i) => i ? a : {...a, text: 42})}, {answers: moves.answers.map((a, i) => i ? a : {...a, text: [a.text]})}]
      for (const m of broken) {
        const reply = await ask({op: 'round.finish', key: t.key, moves: m})
        assert.equal(reply.ok, false, label + ' ' + JSON.stringify(m))
        assert.equal(reply.score, undefined, label + ' ' + JSON.stringify(m))
      }
      const done = await ask({op: 'round.finish', key: t.key, moves})
      assert.equal(done.ok, true, label + ' ' + JSON.stringify(done))
      assert.equal(done.repeat, undefined, label + ' none of the refused payloads settled the ticket')
      assert.equal(done.score, mean(each(round, moves)), label + ' normal average')
      assert.equal(done.score, local(t, moves, done.elapsedMs), label + ' equals the local replay')
      const again = await ask({op: 'round.finish', key: t.key, moves: {nope: 1}})
      assert.deepEqual([again.repeat, again.score], [true, done.score], label + ' retry never rescores')
      assert.deepEqual(s.errors, [], label)
    }
  })

  test(dive + ' a pass scores zero for that prompt only, and the device retry journal replays the dive', async () => {
    const s = server(), ask = s.as(u.ann)
    const {ticket: t} = await ask(start('hr', {variant: dive}))
    const round = roundOf(t), full = answer(round, 1)
    const moves = {answers: full.answers.map((a, i) => i === 2 ? {...a, text: null, ms: 20_000} : a)}
    const journal = rememberFinish({ticket: t, moves, elapsedMs: 40_000, round, score: 0}, u.ann, s.clock.at)
    assert.ok(journal, 'a dive ticket is kept for a retry')
    assert.equal(journal.moves.answers.length, 5)
    s.clock.at += 40_000
    const done = await ask({op: 'round.finish', key: t.key, moves: journal.moves})
    assert.equal(done.ok, true, JSON.stringify(done))
    const scores = each(round, moves)
    assert.equal(scores[2], 0)
    assert.equal(done.score, mean(scores))
    assert.deepEqual(s.errors, [])
  })

  test(dive + ' accepted answers count once per prompt under d1, travel in later snapshots of both stamps and field-3, never legacy', async () => {
    const s = server(), ask = s.as(u.ann)
    const {ticket: t} = await ask(start('en', {variant: dive}))
    const round = roundOf(t), moves = answer(round, 2)
    const qids = round.ids.map((_, i) => sessionResult(round, i, moves.answers[i].text).pick.qid)
    s.clock.at += 60_000
    assert.equal((await ask({op: 'round.finish', key: t.key, moves})).ok, true)
    s.clock.at += 2 * 86_400_000
    let seen = 0
    // Every later dive, of either stamp, reads the same frozen counts.
    for (const variant of STAMPS) {
      const later = (await ask(start('en', {variant}))).ticket
      assert.equal(later.variant, variant)
      assert.deepEqual([later.snapshot.locale, typeof later.snapshot.cutoffMs], ['en', 'number'], 'the snapshot travels on the ticket')
      for (const [i, id] of round.ids.entries()) if (later.snapshot.counts?.[id]) {
        assert.equal(later.snapshot.counts[id][qids[i]], 1, variant + ' ' + id)
        seen++
      }
      // The ticket as it crossed the wire deals the round the server settles.
      const again = roundOf(later), replies = answer(again, 1)
      assert.deepEqual(wire(roundOf(wire(later))), wire(again))
      if (variant === 'dive-2') assert.ok(each(again, replies).every(x => FIXED.includes(x)), 'fixed metres with counts: ' + each(again, replies))
      s.clock.at += 60_000
      const done = await ask({op: 'round.finish', key: later.key, moves: replies})
      assert.equal(done.ok, true, variant + ' ' + JSON.stringify(done))
      assert.equal(done.score, local(later, replies, done.elapsedMs), variant + ' settles on its snapshot')
      assert.equal(done.score, mean(each(again, replies)), variant)
    }
    // Field-3 Endless shares the same d1 counts; find each dive prompt as a single prompt.
    for (const [i, id] of round.ids.entries()) {
      let hit
      for (let n = 0; n < 900 && !hit; n++) {
        const {ticket} = await ask(start('en', {variant: 'field-3', difficulty: t.difficulty}))
        if (roundOf(ticket).ids[0] === id) hit = ticket
      }
      if (!hit) continue
      assert.ok(hit.snapshot.counts[id][qids[i]] >= 1, 'field-3 sees ' + id)
      seen++
    }
    assert.ok(seen >= 3, 'counts observed on ' + seen + ' prompts')
    const legacy = (await s.as(u.cy)({op: 'round.start', game: 'nobody', mode: 'endless', locale: 'en'})).ticket
    assert.equal(legacy.edition, undefined)
    for (const [i, id] of round.ids.entries()) assert.equal(legacy.snapshot?.counts?.[id]?.[qids[i]], undefined, 'legacy never reads d1')
    assert.deepEqual(s.errors, [])
  })

  test(dive + ' reports keep their own identity, use the field-3 words, come back as filed, and reject unknown dives', async () => {
    const s = server(), ask = s.as(u.ann)
    const {ticket: t} = await ask(start('en', {variant: dive}))
    const prompt = roundOf(t).ids[0], other = STAMPS.find(v => v !== dive)
    const report = (text, more = {}) => ({op: 'round.report', prompt, text, locale: 'en', edition: 'discovery-1', variant: dive, ...more})
    const mine = await ask(report('Zzyzxia'))
    assert.equal(mine.ok, true, JSON.stringify(mine))
    assert.deepEqual([mine.report.prompt, mine.report.variant, mine.report.edition, mine.report.status], [prompt, dive, 'discovery-1', 'pending'])
    assert.equal((await ask(report('  zzyzxia '))).report.id, mine.report.id, 'the same words are the same report')
    const field = await ask(report('Zzyzxia', {variant: 'field-3'}))
    assert.notEqual(field.report.id, mine.report.id, 'a field-3 report of the same words is its own report')
    const known = discoveryRoster(prompt, 'field-3')[0].en
    assert.equal(discoveryRoster(prompt, dive)[0].en, known, 'a dive reads the field-3 words')
    assert.equal((await ask(report(known))).reason, 'Already accepted')
    for (const bad of [...UNKNOWN.map(variant => report('Zzyzxia', {variant})), report('Zzyzxia', {variant: [dive]}), report('Zzyzxia', {edition: undefined}),
      report('Zzyzxia', {edition: 'discovery-2'}), report('Zzyzxia', {prompt: 'nope'}), report('Zzyzxia', {prompt: dive + '.' + prompt}), report('', {}), report(42, {})])
      assert.equal((await ask(bad)).status, 400, JSON.stringify(bad))
    const listed = (await ask({op: 'reports.mine'})).reports
    assert.deepEqual(listed.map(r => r.variant).sort(), [dive, 'field-3'].sort(), 'nothing refused was filed')
    const back = listed.find(r => r.id === mine.report.id)
    assert.deepEqual([back.prompt, back.variant, back.edition, back.text, back.locale, back.status], [prompt, dive, 'discovery-1', 'Zzyzxia', 'en', 'pending'])
    // The other stamp files its own report when this host deals it. The first is untouched.
    if (registry.nobody.editionVariants.test(other)) {
      const second = await ask(report('Zzyzxia', {variant: other}))
      assert.equal(second.ok, true, JSON.stringify(second))
      assert.notEqual(second.report.id, mine.report.id)
      assert.equal(second.report.variant, other)
      const all = (await ask({op: 'reports.mine'})).reports
      assert.deepEqual(all.map(r => r.variant).sort(), [dive, other, 'field-3'].sort())
      assert.equal(all.find(r => r.id === mine.report.id).variant, dive)
    }
    assert.deepEqual(s.errors, [])
  })

  test(dive + ' spacing a fresh dive from recent prompts still deals five valid prompts', async () => {
    const s = server(), ask = s.as(u.ann)
    let recent = []
    for (let n = 0; n < 6; n++) {
      const {ticket} = await ask(start('bs', {variant: dive, recent}))
      assert.equal(ticket.variant, dive)
      const ids = roundOf(ticket).ids
      assert.equal(ids.length, 5)
      assert.equal(new Set(ids).size, 5)
      recent = [...ids, ...recent].slice(0, 20)
    }
    assert.deepEqual(s.errors, [])
  })
}
