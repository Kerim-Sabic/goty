import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dailySeed } from '../packages/game-core/common.ts'
import { foldNobody } from '../packages/game-core/nobody.ts'
import prompts from '../content/nobody/prompts.json' with { type: 'json' }
import {
  APPROVALS_SCHEMA,
  CALENDAR_DAYS,
  GAME_IDS,
  START_DAY,
  addUtcDays,
  buildCalendar,
  buildPromptIndex,
  exportTomorrowApprovals,
  filterActiveApprovals,
  foldText,
  nextUtcDay,
  parseDisputesJson,
  renderReviewHtml,
  utcDateRange,
  validateAppendOnly,
  validateApprovalsDoc,
} from '../tools/calendar.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const calDir = path.join(repoRoot, 'content', 'calendar')
const promptIndex = buildPromptIndex(prompts)

test('foldText matches nobody.ts foldNobody across Latin, diacritics, digraphs, and Serbian Cyrillic', () => {
  const samples = [
    'Ostrich',
    'Noj',
    'kašika',
    'žlica',
    'кашика',
    'Њујорк',
    'Đakovo',
    'Ljubljana',
    'Džamija',
    'Lomé',
    'São Tomé',
    'straße',
    'İstanbul',
  ]
  for (const s of samples) {
    assert.equal(foldText(s), foldNobody(s), `mismatch on "${s}"`)
  }
})

test('90-day UTC calendar span and dailySeed determinism match common.ts', async () => {
  const dates = utcDateRange(START_DAY, CALENDAR_DAYS)
  assert.equal(dates.length, 90)
  assert.equal(dates[0], '2026-12-31')
  assert.equal(dates[1], '2027-01-01')
  assert.equal(dates[89], '2027-03-30')
  assert.equal(new Set(dates).size, 90)
  assert.equal(addUtcDays('2026-12-31', 1), '2027-01-01')
  assert.equal(nextUtcDay('2026-12-31T23:59:59.000Z'), '2027-01-01')

  const { manifest, report } = await buildCalendar({ startDay: START_DAY, days: CALENDAR_DAYS, repoRoot })
  assert.equal(manifest.days, 90)
  assert.equal(manifest.mode, 'daily')
  assert.equal(manifest.difficulty, 'medium')
  assert.deepEqual(manifest.locales, ['en', 'bs', 'hr', 'sr'])
  assert.equal(manifest.schedule.length, 90)

  for (const dayRow of manifest.schedule) {
    for (const game of GAME_IDS) {
      assert.equal(dayRow.games[game].seed, dailySeed(game, dayRow.day))
    }
  }

  // All available modules must have 0 validation failures across the 90 days
  for (const [game, mod] of Object.entries(manifest.modules)) {
    assert.equal(mod.checksFailed, 0, `${game} had ${mod.checksFailed} check failures`)
    if (mod.available) {
      assert.ok(mod.daysChecked === 90, `${game} checked ${mod.daysChecked} days`)
      assert.ok(mod.checksPassed >= 90, `${game} passed ${mod.checksPassed} checks`)
    } else {
      assert.equal(mod.status, 'pending-module')
      assert.equal(mod.daysChecked, 0)
    }
  }

  // Report summary matches manifest
  assert.equal(report.summary.checksFailed, 0)
  assert.ok(report.reviewItems.length > 0)
})

test('manifest.json on disk is strictly spoiler-free', () => {
  const raw = readFileSync(path.join(calDir, 'manifest.json'), 'utf8')
  const manifest = JSON.parse(raw)
  const forbiddenKeys = new Set([
    'prompts',
    'questions',
    'answers',
    'secrets',
    'words',
    'solution',
    'path',
    'truth',
    'qid',
    'qids',
    'sequence',
  ])
  const walk = (node, p) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${p}[${i}]`))
      return
    }
    for (const [k, v] of Object.entries(node)) {
      assert.ok(!forbiddenKeys.has(k), `Forbidden spoiler key "${k}" found in manifest at ${p}.${k}`)
      walk(v, `${p}.${k}`)
    }
  }
  walk(manifest, 'manifest')
  assert.doesNotMatch(raw, /"Q\d+"/, 'Manifest must not expose Wikidata QIDs')
})

test('parseDisputesJson validates witlands.disputes.1 records, deduplicates, and rejects bad rows', () => {
  const sample = [
    { prompt: 'flightless', text: 'Giant Weka bird', locale: 'en', time: 1767139200000 },
    { prompt: 'flightless', text: 'giant weka bird.', locale: 'en', time: 1767139500000 },
    { prompt: 'kitchen', text: 'кашичица', locale: 'sr', time: 1767139300000 },
    { prompt: 'unknown_prompt', text: 'foo', locale: 'en', time: 1767139300000 },
    { prompt: 'flightless', text: 'x'.repeat(65), locale: 'en', time: 1767139300000 },
    { prompt: 'flightless', text: 'bad\u0007text', locale: 'en', time: 1767139300000 },
    { prompt: 'flightless', text: 'emu', locale: 'fr', time: 1767139300000 },
    { prompt: 'flightless', text: 'Bush', locale: 'en', time: 1767139300000 },
  ]
  const res = parseDisputesJson(JSON.stringify(sample), promptIndex)
  assert.equal(res.rejected.length, 4)
  assert.equal(res.valid.length, 3)

  const weka = res.valid.find((d) => d.folded === 'giantwekabird')
  assert.ok(weka)
  assert.equal(weka.count, 2)
  assert.equal(weka.time, 1767139500000)
  assert.equal(weka.status, 'unmatched')

  const sr = res.valid.find((d) => d.locale === 'sr')
  assert.ok(sr)
  assert.equal(sr.text, 'кашичица')
  assert.equal(sr.folded, foldNobody('кашичица'))
  assert.equal(sr.status, 'already_accepted')

  const guarded = res.valid.find((d) => d.folded === 'bush')
  assert.ok(guarded)
  assert.equal(guarded.status, 'guarded')
})

test('approval schema validation, append-only enforcement, tomorrow+ cutoff, and revocation', () => {
  const flightlessQid = prompts.find((p) => p.id === 'flightless').answers[0].qid
  const otherQid = prompts.find((p) => p.id === 'flightless').answers[1].qid
  const existingName = prompts.find((p) => p.id === 'flightless').answers[1].en

  const validDoc = {
    schema: APPROVALS_SCHEMA,
    appendOnly: true,
    updatedAt: '2026-12-31T10:00:00.000Z',
    entries: [
      {
        id: 'apr-20261231-0001',
        game: 'nobody',
        prompt: 'flightless',
        locale: 'en',
        action: 'approve_alias',
        text: 'common ostrich bird',
        folded: foldText('common ostrich bird'),
        targetQid: flightlessQid,
        effectiveFromUtc: '2027-01-01',
        reviewedAt: '2026-12-31T09:00:00.000Z',
        reviewer: 'editor',
        source: 'dispute',
        note: 'Verified alias',
        supersedesId: null,
      },
      {
        id: 'apr-20261231-0002',
        game: 'nobody',
        prompt: 'flightless',
        locale: 'en',
        action: 'revoke',
        text: 'common ostrich bird',
        folded: foldText('common ostrich bird'),
        targetQid: null,
        effectiveFromUtc: '2027-01-03',
        reviewedAt: '2026-12-31T10:00:00.000Z',
        reviewer: 'editor',
        source: 'editorial',
        note: 'Superseded',
        supersedesId: 'apr-20261231-0001',
      },
    ],
  }
  assert.equal(validateApprovalsDoc(validDoc, { promptIndex }).valid, true)

  // Effective day gating: absent today, active tomorrow, revoked on Jan 3
  assert.equal(filterActiveApprovals(validDoc, '2026-12-31').length, 0)
  assert.equal(filterActiveApprovals(validDoc, '2027-01-01').length, 1)
  assert.equal(filterActiveApprovals(validDoc, '2027-01-02').length, 1)
  assert.equal(filterActiveApprovals(validDoc, '2027-01-03').length, 0)

  // Same-day effectiveFromUtc rejected
  const sameDayDoc = {
    ...validDoc,
    entries: [{ ...validDoc.entries[0], effectiveFromUtc: '2026-12-31' }],
  }
  assert.equal(validateApprovalsDoc(sameDayDoc, { promptIndex }).valid, false)

  // Cross-QID collision rejected
  const collisionDoc = {
    ...validDoc,
    entries: [
      {
        ...validDoc.entries[0],
        text: existingName,
        folded: foldText(existingName),
        targetQid: flightlessQid, // belongs to otherQid!
      },
    ],
  }
  assert.notEqual(flightlessQid, otherQid)
  assert.equal(validateApprovalsDoc(collisionDoc, { promptIndex }).valid, false)

  // Guarded token rejected
  const guardedDoc = {
    ...validDoc,
    entries: [{ ...validDoc.entries[0], text: 'Bush', folded: 'bush' }],
  }
  assert.equal(validateApprovalsDoc(guardedDoc, { promptIndex }).valid, false)

  // Append-only enforcement catches deletions and mutations
  const shrunken = { ...validDoc, entries: [validDoc.entries[0]] }
  assert.equal(validateAppendOnly(validDoc, shrunken).valid, false)
  const mutated = {
    ...validDoc,
    entries: [{ ...validDoc.entries[0], note: 'tampered' }, validDoc.entries[1]],
  }
  assert.equal(validateAppendOnly(validDoc, mutated).valid, false)
  assert.equal(validateAppendOnly(validDoc, validDoc).valid, true)

  // exportTomorrowApprovals excludes revoked entries and stamps floor
  const exported = exportTomorrowApprovals(validDoc, '2026-12-31')
  assert.equal(exported.effectiveFloorUtc, '2027-01-01')
  assert.equal(exported.entries.length, 0) // entry 0001 was revoked by 0002
})

test('review.html is self-contained offline with valid embedded bootstrap JSON', async () => {
  // Render from tracked inputs so CI checks the current generator, even on a fresh checkout.
  const { report } = await buildCalendar({ startDay: START_DAY, days: CALENDAR_DAYS, repoRoot })
  const approvals = JSON.parse(readFileSync(path.join(calDir, 'approvals.json'), 'utf8'))
  const html = renderReviewHtml(report, approvals)
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/i)
  assert.doesNotMatch(html, /<link[^>]+href=["']https?:/i)
  const m = /<script id="calendar-bootstrap" type="application\/json">([\s\S]*?)<\/script>/.exec(html)
  assert.ok(m, 'Missing embedded calendar-bootstrap JSON')
  const boot = JSON.parse(m[1].replaceAll('<\\/', '</'))
  assert.equal(boot.report.days, 90)
  assert.equal(boot.initialApprovals.schema, APPROVALS_SCHEMA)
  assert.deepEqual(boot.initialApprovals, approvals)
})

test('an edition report never enters legacy alias review, including the local device shape',()=>{
  const data={prompt:'kitchen',text:'Scissors',locale:'en',time:1000}
  const result=parseDisputesJson(JSON.stringify([data,{...data,edition:'discovery-1'},
    {...data,variant:'field-1'},{...data,prompt:'d1.field-2.kitchen'}]),promptIndex)
  assert.equal(result.valid.length,1)
  assert.equal(result.valid[0].count,1)
  assert.equal(result.rejected.length,3)
  assert(result.rejected.every(x=>x.reason.includes('Discovery review')))
})
