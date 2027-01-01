// Daily spacing for the pre-release atlas-1 and links-1 editions (packages/game-core/dailyDeck.ts).
// Serial, low memory: node --max-old-space-size=256 --max-semi-space-size=2 --test --test-concurrency=1 tests/daily-deck.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed, ids, seedFor, shuffle, utcDate} from '../packages/game-core/common.ts'
import {DECK_DAYS, DECK_FIRST, DECK_LAST, dailyIndex, dailyOrdinal, deckAt, paletteAt} from '../packages/game-core/dailyDeck.ts'
import {ATLAS_DAILY_GAP, atlasEdition, atlasPlace} from '../packages/game-core/atlasEdition.ts'
import {LINK_DAILY_PALETTE, linkAudit, linkEdition} from '../packages/game-core/linkEdition.ts'
import {lassoSolution} from '../packages/game-core/lasso.ts'
import {deal, registry} from '../server/registry.ts'
import places from '../content/touchdown/atlas/places.json' with {type: 'json'}
import bank from '../content/lasso/links-v1/groups.json' with {type: 'json'}

const LOCALES = ['en', 'bs', 'hr', 'sr'], LEVELS = ['easy', 'medium', 'hard']
const DAYS = Array.from({length: DECK_DAYS}, (_, i) => utcDate(Date.parse(DECK_FIRST) + i * 86400000))
const wire = v => JSON.parse(JSON.stringify(v))
const gaps = rows => {
  const last = new Map(), out = []
  rows.forEach((row, i) => { for (const x of row) { if (last.has(x)) out.push(i - last.get(x)); last.set(x, i) } })
  return out
}
const within = (rows, w) => {
  let n = 0, s = 0
  rows.forEach((r, i) => { for (const x of r) { s++; if (rows.slice(Math.max(0, i - w), i).some(p => p.includes(x))) n++ } })
  return 100 * n / s
}

// ------------------------------------------------------------ seed -> day

test('the Daily index: 1826 days per game, collision-free, nothing outside 2027–2031 or from another game', () => {
  assert.equal(DECK_DAYS, 1826)
  assert.equal(DAYS.at(-1), DECK_LAST)
  for (const game of ids) {
    const index = dailyIndex(game)
    assert.equal(index.size, DECK_DAYS, game + ': a collision would shrink the index')
    for (const [k, day] of DAYS.entries()) if (k % 61 === 0 || k === DECK_DAYS - 1) assert.equal(dailyOrdinal(game, dailySeed(game, day)), k)
    for (const day of ['2026-12-31', '2032-01-01', '1999-06-01']) assert.equal(dailyOrdinal(game, dailySeed(game, day)), undefined, game + ' ' + day)
    for (const bad of [NaN, -1.5, 2 ** 60, '7'])assert.equal(dailyOrdinal(game, bad), undefined)
  }
  // No seed of one game names a day of another.
  for (const a of ['touchdown', 'lasso']) for (const b of ids) if (a !== b)
    for (const day of DAYS) assert.equal(dailyIndex(a).has(dailySeed(b, day)), false, a + ' / ' + b + ' ' + day)
})

// ------------------------------------------------------------ the two structures

test('deckAt: each cycle is the whole bank once, never repeats within its gap, and is deterministic', () => {
  for (const [size, gap] of [[52, 25], [10, 5], [7, 0], [95, 47]]) {
    const order = Array.from({length: size * 9}, (_, p) => deckAt('test/' + size, size, gap, p))
    for (let c = 0; c < 9; c++) assert.deepEqual([...order.slice(c * size, (c + 1) * size)].sort((a, b) => a - b), [...Array(size).keys()])
    assert.ok(Math.min(...gaps(order.map(x => [x]))) >= gap + 1, size + '/' + gap)
    assert.equal(deckAt('test/' + size, size, gap, 3 * size + 1), order[3 * size + 1])
  }
  assert.notDeepEqual(Array.from({length: 52}, (_, p) => deckAt('a', 52, 25, p)), Array.from({length: 52}, (_, p) => deckAt('b', 52, 25, p)))
  for (const bad of [[5, 3, 0], [5, 2, -1], [0, 0, 0], [5, 2, 1.5]]) assert.throws(() => deckAt('x', ...bad), RangeError)
})

test('paletteAt: never shares an item with yesterday, and a cold load equals a warm one', async () => {
  const days = Array.from({length: 400}, (_, k) => paletteAt('test/p', 94, 40, k))
  for (const [k, p] of days.entries()) {
    assert.equal(p.length, 40)
    assert.deepEqual([...p].sort((a, b) => a - b), p)
    assert.equal(new Set(p).size, 40)
    if (k) assert.ok(p.every(i => !days[k - 1].includes(i)), 'day ' + k)
  }
  // A separate module instance that is asked for the last day first.
  const cold = await import('../packages/game-core/dailyDeck.ts?cold-load')
  assert.deepEqual(cold.paletteAt('test/p', 94, 40, 399), days[399])
  assert.equal(cold.deckAt('test/52', 52, 25, 400), deckAt('test/52', 52, 25, 400))
  for (const bad of [[94, 48, 0], [94, 0, 0], [94, 40, -1]]) assert.throws(() => paletteAt('x', ...bad), RangeError)
})

test('cold load: the index and the last day of both decks cost a few milliseconds, not a replay', async t => {
  const fresh = await import('../packages/game-core/dailyDeck.ts?timing')
  const at = performance.now()
  fresh.dailyIndex('lasso')
  fresh.paletteAt('links-1/daily/en/medium', bank.en.length, LINK_DAILY_PALETTE, DECK_DAYS - 1)
  fresh.deckAt('atlas-1/daily/medium', 52, ATLAS_DAILY_GAP, DECK_DAYS - 1)
  const ms = performance.now() - at
  t.diagnostic('cold index + last palette + last deck slot: ' + ms.toFixed(1) + ' ms')
  assert.ok(ms < 250, ms + ' ms')
})

// ------------------------------------------------------------ atlas-1

test('atlas-1 Dailies: no place within 25 days, every place once per 52 days, region rarely twice running', () => {
  const rows = DAYS.map(day => atlasEdition.generate(dailySeed('touchdown', day), 'medium', 'en', 'daily'))
  const qids = rows.map(r => r.qid), medium = places.filter(p => p.level === 'medium')
  assert.ok(Math.min(...gaps(qids.map(q => [q]))) >= ATLAS_DAILY_GAP + 1)
  for (let c = 0; c + 52 <= qids.length; c += 52) assert.equal(new Set(qids.slice(c, c + 52)).size, 52)
  assert.deepEqual(new Set(qids), new Set(medium.map(p => p.qid)))
  const regions = qids.map(q => places.find(p => p.qid === q).region)
  const twice = regions.filter((r, i) => i && r === regions[i - 1]).length
  assert.ok(twice <= 20, twice + ' days repeat yesterday\'s region')
  for (const [k, day] of DAYS.entries()) if (k % 97 === 0) {
    const seed = dailySeed('touchdown', day), r = rows[k]
    for (const l of LOCALES) assert.equal(atlasEdition.generate(seed, 'medium', l, 'daily').qid, r.qid, 'same place in every locale')
    assert.deepEqual(r.start, atlasEdition.generate(seed, 'medium', 'en', 'endless').start, 'the opening is the seed\'s, as before')
    assert.ok(atlasEdition.validate({round: wire(r), moves: {lat: 0, lon: 0}, elapsedMs: 4000}))
    const p = atlasPlace(r)
    assert.equal(atlasEdition.score({round: wire(r), moves: {lat: p.lat, lon: p.lon}, elapsedMs: 4000}), 100)
    assert.equal(atlasEdition.validate({round: wire({...r, qid: qids[(k + 1) % qids.length]}), moves: {lat: 0, lon: 0}, elapsedMs: 4000}), false)
    const board = deal(registry.touchdown, {game: 'touchdown', seed, difficulty: 'medium', locale: 'hr', mode: 'daily', variant: null, day, edition: 'atlas-1'})
    assert.equal(board.qid, r.qid, 'the registry deals the same Daily')
  }
})

test('atlas-1 outside the window, Endless, duel, war and regions deal by the seed formula as before', () => {
  const formula = (seed, level, region) => {
    const deck = places.filter(p => p.level === level && (!region || p.region === region))
    return shuffle(deck, seedFor('atlas-1/deal', level, region ?? 'world', Math.floor(seed / deck.length)))[((seed % deck.length) + deck.length) % deck.length].qid
  }
  const seeds = [...Array.from({length: 300}, (_, i) => seedFor('deck-test', i)), dailySeed('touchdown', '2026-12-31'),
    dailySeed('touchdown', '2032-01-01'), dailySeed('lasso', '2028-05-05')]
  for (const seed of seeds) for (const level of LEVELS) {
    for (const mode of ['endless', 'duel', 'war', 'daily']) assert.equal(atlasEdition.generate(seed, level, 'en', mode).qid, formula(seed, level), mode)
    assert.equal(atlasEdition.generate(seed, level, 'en', 'daily', 'asia').qid, formula(seed, level, 'asia'))
  }
  // An in-window Daily seed in any other mode is an ordinary seed.
  const seed = dailySeed('touchdown', '2029-09-09')
  for (const mode of ['endless', 'duel', 'war']) assert.equal(atlasEdition.generate(seed, 'medium', 'sr', mode).qid, formula(seed, 'medium'))
})

// ------------------------------------------------------------ links-1

test('links-1 Dailies, five years, every locale: no category two days running, one solution, lures kept', () => {
  for (const locale of LOCALES) {
    const rows = DAYS.map(day => linkEdition.generate(dailySeed('lasso', day), 'medium', locale, 'daily'))
    const groups = rows.map(r => r.groups.map(g => g.id)), size = bank[locale].length
    for (const [k, r] of rows.entries()) {
      if (k) assert.ok(groups[k].every(id => !groups[k - 1].includes(id)), locale + ' day ' + k + ' repeats yesterday')
      const palette = new Set(paletteAt('links-1/daily/' + locale + '/medium', size, LINK_DAILY_PALETTE, k).map(i => bank[locale][i].id))
      assert.ok(groups[k].every(id => palette.has(id)), locale + ' day ' + k + ' fell back to the whole bank')
      const a = linkAudit(r)
      assert.equal(a.solutions, 1)
      assert.ok(a.lures >= 1 && a.lures <= 2 && a.phantoms === 0, locale + ' ' + JSON.stringify(a))
      assert.ok(a.decoys >= 1, 'every medium Daily keeps a decoy')
    }
    assert.ok(Math.min(...gaps(groups)) >= 2, 'a category returns two days later at the earliest')
    assert.equal(new Set(groups.flat()).size, size, 'the whole bank is used')
    assert.equal(new Set(rows.map(r => r.words.join())).size, DAYS.length, 'no board twice')
    // Measured before this change (the same deal without palettes): 2 days 9.5–10.2%, 3 days 14.1–14.6%.
    assert.ok(within(groups, 2) < 9, locale + ' 2-day ' + within(groups, 2))
    assert.ok(within(groups, 3) < 13.5, locale + ' 3-day ' + within(groups, 3))
    for (const k of [0, 400, 1825]) {
      const r = wire(rows[k]), {pulls} = lassoSolution(r)
      assert.ok(linkEdition.validate({round: r, moves: {pulls}, elapsedMs: 9000}))
      assert.equal(linkEdition.score({round: r, moves: {pulls}, elapsedMs: 9000}), 100)
      assert.equal(linkEdition.validate({round: {...r, seed: rows[k ? k - 1 : 1].seed}, moves: {pulls}, elapsedMs: 9000}), false, 'a board replays only from its own day')
      const board = deal(registry.lasso, {game: 'lasso', seed: r.seed, difficulty: 'medium', locale, mode: 'daily', variant: null, day: DAYS[k], edition: 'links-1'})
      assert.deepEqual(wire(board), r, 'the registry deals the same Daily')
    }
  }
})

test('links-1 Dailies at easy and hard still satisfy their level, with the whole-bank fallback if needed', () => {
  for (const locale of LOCALES) for (const k of [0, 1, 2, 300, 1825]) {
    const seed = dailySeed('lasso', DAYS[k])
    const easy = linkAudit(linkEdition.generate(seed, 'easy', locale, 'daily'))
    assert.ok(easy.solutions === 1 && easy.lures === 0 && easy.decoys === 0 && easy.domains === 4, JSON.stringify(easy))
    const hard = linkAudit(linkEdition.generate(seed, 'hard', locale, 'daily'))
    assert.ok(hard.solutions === 1 && (hard.lures >= 3 || hard.lures >= 2 && hard.phantoms >= 1), JSON.stringify(hard))
  }
})

test('links-1 outside the window, and every other mode, deal exactly as the non-Daily board of that seed', () => {
  const seeds = [42, 2027, ...Array.from({length: 30}, (_, i) => seedFor('deck-test', i)), dailySeed('lasso', '2026-12-31'),
    dailySeed('lasso', '2032-01-01'), dailySeed('touchdown', '2028-05-05')]
  for (const locale of LOCALES) for (const level of LEVELS) for (const seed of seeds) {
    const duel = linkEdition.generate(seed, level, locale, 'duel')
    assert.deepEqual({...linkEdition.generate(seed, level, locale, 'daily'), mode: 'duel'}, {...duel}, locale + ' ' + level + ' ' + seed)
  }
  // An in-window Daily seed is an ordinary seed in Endless, duel and war: only the Daily uses the palette.
  const seed = dailySeed('lasso', '2029-09-09'), duel = linkEdition.generate(seed, 'medium', 'en', 'duel')
  for (const mode of ['endless', 'war']) assert.deepEqual({...linkEdition.generate(seed, 'medium', 'en', mode), mode: 'duel'}, {...duel})
  assert.notDeepEqual({...linkEdition.generate(seed, 'medium', 'en', 'daily'), mode: 'duel'}, {...duel})
})
