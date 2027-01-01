// The five-year runway of the Dailies people actually get (tools/current-runway.mjs): that it deals what the
// real engine issues, that its measures mean what they say, and what the current content shows.
// Serial, low memory: node --max-old-space-size=256 --max-semi-space-size=2 --test --test-concurrency=1 tests/current-runway.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {rng, dailySeed} from '../packages/game-core/common.ts'
import {readyEditions, localSchedule, localScaleSchedule} from '../packages/game-core/currentPlay.ts'
import {CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision.ts'
import {LASSO_RECEIPT} from '../packages/game-core/lassoReceipt.ts'
import {dailyWord, DAILY_GAP} from '../packages/game-core/wordEdition.ts'
import {discoveryIds} from '../packages/game-core/rare.ts'
import {createEngine} from '../server/engine.ts'
import {deal, registry} from '../server/registry.ts'
import {memoryStore} from '../server/store.ts'
import {u} from '../server/testkit.mjs'
import {knowledgeExposure} from '../tools/gameplay-calibration.mjs'
import {GAMES, LOCALES, FIRST, LAST, bankOf, calendar, compareReach, currentRound, fingerprint, flags, inputFiles, layers,
  rulesOf, runGame, runway} from '../tools/current-runway.mjs'

const NEW = {supports: {editions: [...readyEditions], scale: [...CLIENT_SCALE_REVS], lasso: LASSO_RECEIPT}}
const wire = v => JSON.parse(JSON.stringify(v ?? null))
const PLAYER = {en: u.ann, bs: u.bob, hr: u.cy, sr: u.dee}

// One full run, shared by the tests that read it (about 8 s, under 120 MB resident).
let full
const report = () => full ??= runway()

test('the schedule is the current one: six editions, To Scale sight-1 then ruler-1, One Line legacy, no Daily revision', () => {
  assert.deepEqual(Object.fromEntries(GAMES.map(g => [g, rulesOf(g)])), {nobody: 'discovery-1', lockpick: 'words-1', scale: 'scale:sight-1',
    touchdown: 'atlas-1', lasso: 'links-1', line: 'legacy', perfect: 'instinct-1', top: 'compare-1'})
  for (const day of [FIRST, LAST]) for (const g of GAMES) assert.equal(rulesOf(g, day), g==='scale'&&day===LAST?'scale:ruler-1':rulesOf(g), g + ' ' + day)
  assert.equal(rulesOf('scale','2027-01-02'),'scale:ruler-1')
  for (const g of GAMES) assert.equal(currentRound(g, FIRST, 'en').deal.dailyRev, null)
})

test('each measured Daily is the round the real engine issues to a current client, every game and locale', async () => {
  const clock = {at: 0}, errors = []
  const engine = createEngine({store: memoryStore(), now: () => clock.at, random: rng(3), registry, small: true, onError: e => errors.push(e),
    editionSchedule: localSchedule, scaleSchedule: localScaleSchedule})
  // First day, last day, a leap day and an ordinary day in the middle.
  for (const day of [FIRST, '2028-02-29', '2029-07-16', LAST]) {
    clock.at = Date.parse(day) + 9 * 3600000
    for (const locale of LOCALES) for (const game of GAMES) {
      const {body} = await engine.handle(PLAYER[locale], wire({op: 'round.start', game, mode: 'daily', locale, ...NEW}))
      assert.equal(body.ok, true, JSON.stringify(body))
      const t = body.ticket
      const issued = deal(registry[game], {game: t.id, seed: t.seed, difficulty: t.difficulty, locale: t.locale, mode: t.mode,
        variant: t.variant ?? null, day: t.day, edition: t.edition ?? null, scaleRev: t.scaleRev ?? null, dailyRev: t.dailyRev ?? null}, t.snapshot)
      const mine = currentRound(game, day, locale)
      assert.equal(t.seed, dailySeed(game, day))
      assert.deepEqual(wire(issued), wire(mine.round), `${game}/${locale} ${day}`)
    }
  }
  assert.deepEqual(errors, [])
})

test('Nobody matches knowledgeExposure() exactly: same cards, same-day collisions and 7-day repeats', () => {
  const k = knowledgeExposure()
  for (const locale of LOCALES) {
    const r = runGame('nobody', locale, calendar(), {sweepSeeds: 0})
    const {dailyCards, sameDay, sevenDayRepeat, sevenDayFamily, days} = k[locale]
    assert.deepEqual(r.knowledge, {days, dailyCards, sameDay, sevenDayRepeat, sevenDayFamily}, locale)
    // The same ids the calibration tool deals directly.
    for (const day of [FIRST, '2030-05-05', LAST])
      assert.deepEqual(currentRound('nobody', day, locale).round.ids, [...discoveryIds({seed: dailySeed('nobody', day), mode: 'daily', day, difficulty: 'medium', locale})])
  }
})

test('layers describe the round they come from: words-1 deals the day\'s spaced word; solutions are exact answers', () => {
  for (const locale of LOCALES) for (const day of ['2027-03-05', '2031-06-30']) {
    const {round} = currentRound('lockpick', day, locale)
    assert.deepEqual(layers('lockpick', round).content, [dailyWord(day, 'medium', locale)])
  }
  const {round: lasso} = currentRound('lasso', '2027-03-05', 'en')
  const l = layers('lasso', lasso)
  assert.equal(new Set(l.solution.flatMap(q => JSON.parse(q))).size, 16, 'four disjoint quartets cover the board')
  const {round: perfect} = currentRound('perfect', '2027-03-05', 'en')
  assert.equal(layers('perfect', perfect).content.length, 5)
  assert.equal(new Set(layers('perfect', perfect).family).size, 5, 'one instrument per discipline')
  const {round: top} = currentRound('top', '2027-03-05', 'en')
  assert.match(layers('top', top).solution[0], /^[01]{10}$/, 'ten turns, left 0 or right 1')
})

test('hashes: reproducible, sensitive to the window, equal to an independent sha256 of the dealt rounds', () => {
  const days = calendar('2027-01-01', '2027-01-31')
  const a = runGame('lasso', 'hr', days, {sweepSeeds: 0}), b = runGame('lasso', 'hr', days, {sweepSeeds: 0})
  assert.equal(a.sequenceHash, b.sequenceHash)
  assert.notEqual(runGame('lasso', 'hr', calendar('2027-01-02', '2027-02-01'), {sweepSeeds: 0}).sequenceHash, a.sequenceHash)
  const h = createHash('sha256')
  for (const d of days) h.update(JSON.stringify(currentRound('lasso', d, 'hr').round) + '\n')
  assert.equal(a.sequenceHash, h.digest('hex'))
  const files = inputFiles()
  for (const f of ['server/registry.ts', 'packages/game-core/currentPlay.ts', 'content/lockpick/words-v1/words.json', 'content/lasso/links-v1/groups.json',
    'content/touchdown/atlas/places.json', 'content/top/compare-v1/catalog.ts', 'tools/gameplay-calibration.mjs']) assert.ok(files.includes(f), f)
  assert.ok(files.every(f => !f.startsWith('.cache/') && !/^[A-Za-z]:|^\//.test(f)), 'relative checkout paths only')
  assert.deepEqual(fingerprint(), fingerprint())
})

test('compare-1 reachability: every dealt fact is inside the structural set, which stays inside the bank', () => {
  const {reach} = compareReach(), bank = new Set(bankOf('top', 'en'))
  for (const q of reach) assert.ok(bank.has(q), q)
  for (let i = 0; i < 1500; i++) {
    const {round} = currentRound('top', FIRST, 'en', (i * 2654435761) >>> 0)
    for (const q of round.sequence) assert.ok(reach.has(q), q + ' dealt but called unreachable')
  }
})

test('flags: by-design repetition is labelled and still reported; unreachables are split by cause', () => {
  const base = {game: 'perfect', days: 100, content: {return7: 90, return30: 99, returnAdjacent: 3, gapMax: 2, unique: 12}, solution: {unique: 50},
    family: {return7: 99, unique: 5, gapMax: 0, sameDayDuplicates: 0}, extra: {}, bank: {size: 12, seen: 12, unseen: 0, unreachable: 0}}
  const f = flags(base)
  assert.ok(f.length >= 3 && f.every(x => x.level === 'design' && x.why))
  const top = flags({...base, game: 'top', family: null, bank: {size: 10, seen: 7, unseen: 3, unreachable: 2, sweepSeeds: 5,
    structural: {unreachable: 1, ids: ['a'], sweepLeftoversReachable: ['b']}}})
  assert.deepEqual(top.filter(x => /unreach|unseen/.test(x.code)).map(x => [x.code, x.level]),
    [['unreachable-by-construction', 'limit'], ['unreachable', 'limit'], ['unseen-in-window', 'limit']])
})

test('five years, every game and locale: bounded, complete, and the findings the current content shows', () => {
  const r = report()
  assert.equal(r.days, 1826)
  assert.equal(r.rows.length, GAMES.length * LOCALES.length)
  assert.deepEqual(Object.keys(r.localeHash), LOCALES)
  for (const h of Object.values(r.localeHash)) assert.match(h, /^[0-9a-f]{64}$/)
  assert.equal(new Set(Object.values(r.localeHash)).size, 4, 'each locale is its own sequence')
  assert.deepEqual(r.inputsChangedDuringRun, [], 'inputs edited during the run; measure again')
  const row = (g, l) => r.rows.find(x => x.game === g && x.locale === l)
  for (const x of r.rows) {
    if (x.bank) {
      assert.ok(x.bank.seen <= x.bank.size && x.bank.unreachable <= x.bank.unseen, x.game)
      assert.equal(x.bank.unseen, x.bank.size - x.bank.seen)
    }
    for (const layer of [x.content, x.solution, x.family].filter(Boolean)) assert.ok(layer.return7 <= layer.return30, x.game)
  }
  for (const l of LOCALES) {
    // words-1: the calendar keeps DAILY_GAP days between showings, so nothing returns within 30 days.
    const w = row('lockpick', l)
    assert.equal(w.content.return30, 0)
    assert.ok(w.content.gapMin >= DAILY_GAP - 1, 'shortest absence ' + w.content.gapMin)
    assert.equal(w.bank.unreachable, 0)
    // discovery-1: the calendar reaches the whole Daily bank and never repeats an answer or family on one day.
    const n = row('nobody', l)
    assert.equal(n.bank.unreachable, 0)
    assert.equal(n.knowledge.sameDay, 0)
    for (const g of ['scale', 'touchdown', 'lasso', 'perfect']) assert.equal(row(g, l).bank.unreachable, 0, g)
    // One Line is procedural; exact repeats are counted, not hidden.
    assert.equal(row('line', l).bank, null)
    assert.ok(row('line', l).extra.layout.unique <= 1826)
  }
  // Content that does not depend on the locale deals the same sequence in every locale.
  for (const g of ['scale', 'touchdown', 'line', 'perfect', 'top'])
    assert.equal(new Set(LOCALES.map(l => JSON.stringify(row(g, l).content))).size, 1, g)
})
