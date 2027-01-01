// What a Nobody Said That hand means, measured on shipped prompts, core, registry and the
// in-memory store. Prints aggregates only: no answer text, names or player data.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { nobody, nobodyHands, nobodyPanel, nobodyResult, PRIOR_WEIGHT } from '../packages/game-core/nobody.ts'
import { points } from '../packages/game-core/common.ts'
import { registry } from '../server/registry.ts'
import { memoryStore } from '../server/store.ts'

const LOCALES = ['en', 'bs', 'hr', 'sr']
const prompts = JSON.parse(readFileSync(new URL('../content/nobody/prompts.json', import.meta.url), 'utf8'))
const cutoffMs = Date.UTC(2027, 0, 1)
const single = (id, locale, snapshot) => ({ ids: [id], locale, ...(snapshot ? { snapshot } : {}) })
const range = (xs) => [Math.min(...xs), Math.max(...xs)]

test('with no recorded answers a hand is the rounded prior of that answer in that language', (t) => {
  const sums = []
  let differ = 0, pairs = 0
  for (const p of prompts) for (const locale of LOCALES) {
    const panel = nobodyPanel(single(p.id, locale), 0)
    assert.equal(panel.sample, 0)
    const byQid = new Map(panel.picks.map((x) => [x.qid, x.hands]))
    for (const a of p.answers) assert.equal(byQid.get(a.qid), points(100 * a.prior[locale]), `${p.id}/${locale}`)
    sums.push(panel.picks.reduce((s, x) => s + x.hands, 0))
  }
  for (const p of prompts) for (const a of p.answers) {
    pairs++
    if (new Set(LOCALES.map((l) => points(100 * a.prior[l]))).size > 1) differ++
  }
  const [lo, hi] = range(sums)
  t.diagnostic(`sum of independent estimates per prompt at sample 0: ${lo}..${hi}`)
  t.diagnostic(`answers whose hands differ between languages: ${differ}/${pairs}`)
})

test('crowd counts pull every answer towards its share of recorded answers', () => {
  // The prior weighs as PRIOR_WEIGHT answers. Enough same answers approach 100 hands,
  // and hands across a fully observed prompt approach a total of 100.
  assert.equal(PRIOR_WEIGHT, 200)
  assert.equal(nobodyHands(0.3, 0, 0), 30)
  assert.equal(nobodyHands(0.3, 1_000_000, 1_000_000), 100)
  const shares = [0.5, 0.3, 0.2].map((s) => nobodyHands(0.9, s * 1e6, 1e6))
  assert.deepEqual(shares, [50, 30, 20])
})

test('one recorded vote leaves a zero prior at zero after rounding', () => {
  assert.equal(nobodyHands(0, 1, 1), 0)      // 100/201 rounds down
  assert.equal(nobodyHands(0, 1, 2), 0)
  assert.equal(nobodyHands(0, 2, 2), 1)
  const zero = prompts.flatMap((p) => LOCALES.flatMap((l) => p.answers.filter((a) => a.prior[l] === 0)
    .map((a) => ({ id: p.id, l, qid: a.qid }))))[0]
  if (!zero) return
  const snapshot = { locale: zero.l, cutoffMs, counts: { [zero.id]: { [zero.qid]: 1 } } }
  const panel = nobodyPanel(single(zero.id, zero.l, snapshot), 0)
  assert.equal(panel.sample, 1)
  assert.equal(panel.picks.find((x) => x.qid === zero.qid).hands, 0)
})

test('odd samples keep hands in range and the same round replays the same panel', () => {
  const locale = 'sr'
  const generated = nobody.generate(1, 'medium', locale, 'daily')
  const p = prompts.find(prompt => prompt.id === generated.ids[0])
  const first = p.answers[0]
  for (const n of [1, 3, 7, 199, 201]) {
    const counts = { [first.qid]: n }
    const round = nobody.generate(1, 'medium', locale, 'daily', { locale, cutoffMs, counts: { [p.id]: counts } })
    for (let i = 0; i < round.ids.length; i++) {
      const a = nobodyPanel(round, i), b = nobodyPanel(round, i)
      assert.equal(a, b)
      assert.equal(a.sample, round.ids[i] === p.id ? n : 0)
      if (i === 0) {
        const result = nobodyResult(round, i, first[locale])
        const expected = Math.round(100 * (PRIOR_WEIGHT * first.prior[locale] + n) / (PRIOR_WEIGHT + n))
        assert.equal(result.pick.hands, expected)
        assert.equal(result.score, 100 - expected)
      }
      assert.ok(a.picks.every((x) => Number.isInteger(x.hands) && x.hands >= 0 && x.hands <= 100))
      assert.equal(nobodyResult(round, i, null).score, 0)
    }
  }
})

test('snapshots are per language and reject answers outside the reviewed roster', () => {
  const p = prompts[0]
  assert.throws(() => nobody.generate(1, 'medium', 'en', 'daily', { locale: 'bs', cutoffMs, counts: {} }))
  assert.throws(() => nobody.generate(1, 'medium', 'en', 'daily', { locale: 'en', cutoffMs, counts: { [p.id]: { Q0: 1 } } }))
  const empty = nobody.generate(1, 'medium', 'en', 'daily', { locale: 'en', cutoffMs, counts: {} })
  assert.ok(empty.ids.every((_, i) => nobodyPanel(empty, i).sample === 0))
})

test('the observation passed to the hand counter contains only prompt and answer IDs', () => {
  const p = prompts[0], locale = 'hr', a = p.answers[0]
  const round = { locale, ids: [p.id] }
  const said = registry.nobody.answers(round, { answers: [{ id: p.id, text: a[locale], ms: 1 }, { id: p.id, text: 'zzzz qqqq', ms: 1 }] })
  assert.deepEqual(said, [{ prompt: p.id, qid: a.qid }])
  assert.deepEqual(registry.nobody.answers(round, { answers: [{ id: p.id, text: null, ms: 1 }] }), [])
})

test('only the first match per account, language and prompt counts before the UTC cutoff', async () => {
  const store = memoryStore()
  const p = prompts[0], [x, y] = p.answers, at = cutoffMs - 1000
  await store.commit({ answers: [{ user: 'guest-1', locale: 'en', prompt: p.id, qid: x.qid, at }] })
  await store.commit({ answers: [{ user: 'guest-1', locale: 'en', prompt: p.id, qid: y.qid, at: at + 1 }] })
  await store.commit({ answers: [{ user: 'guest-2', locale: 'en', prompt: p.id, qid: x.qid, at }] })
  await store.commit({ answers: [{ user: 'guest-1', locale: 'bs', prompt: p.id, qid: y.qid, at }] })
  await store.commit({ answers: [{ user: 'guest-3', locale: 'en', prompt: p.id, qid: y.qid, at: cutoffMs }] })
  const counts = await store.counts('en', cutoffMs)
  assert.deepEqual(counts[p.id], { [x.qid]: 2 })
  assert.deepEqual((await store.counts('bs', cutoffMs))[p.id], { [y.qid]: 1 })
  await store.commit({ answers: [{ user: 'guest-4', locale: 'en', prompt: p.id, qid: y.qid, at }] })
  assert.deepEqual((await store.counts('en', cutoffMs))[p.id], { [x.qid]: 2 }, 'frozen by the first read')
})
