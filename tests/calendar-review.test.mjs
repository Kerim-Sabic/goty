// Mechanical checks behind docs/calendar-review.md. Builds the calendar in memory
// and writes nothing. Set CALENDAR_START=YYYY-MM-DD to audit another 90-day window.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildCalendar, START_DAY } from '../tools/calendar.mjs'
import { matchNobody, foldNobody } from '../packages/game-core/nobody.ts'
import { lockpickLetters, lockpickKeys, LOCKPICK_DIALS } from '../packages/game-core/lockpick.ts'

const LOCALES = ['en', 'bs', 'hr', 'sr']
const start = process.env.CALENDAR_START || START_DAY
const prompts = JSON.parse(readFileSync(new URL('../content/nobody/prompts.json', import.meta.url), 'utf8'))
const built = await buildCalendar({ startDay: start })
const report = built.report
const isDigraph = (dials) => dials.some((d) => d.length > 1 || 'љњџ'.includes(d))

test('the game accepts every shipped Nobody name as its own answer in every locale', () => {
  const failures = []
  for (const p of prompts) for (const locale of LOCALES) {
    const owners = new Map()
    for (const a of p.answers) {
      const hit = matchNobody(p.id, a[locale], locale)
      if (hit?.qid !== a.qid) failures.push(`${p.id}/${locale}/${a.qid}: ${a[locale]}`)
      const key = foldNobody(a[locale])
      if (owners.has(key) && owners.get(key) !== a.qid) failures.push(`${p.id}/${locale}: ${a[locale]} collides with ${owners.get(key)}`)
      owners.set(key, a.qid)
    }
  }
  assert.deepEqual(failures, [])
})

test('every scheduled Lockpick word fits the dial count and the locale keyboard', () => {
  const failures = []
  for (const [day, detail] of Object.entries(report.dailyDetails)) {
    for (const [locale, word] of Object.entries(detail.lockpick?.words ?? {})) {
      const dials = lockpickLetters(word, locale)
      const keys = new Set(lockpickKeys(locale).flat())
      if (dials.length !== LOCKPICK_DIALS || dials.some((d) => !keys.has(d))) failures.push(`${day}/${locale}: ${word}`)
    }
  }
  assert.deepEqual(failures, [])
})

test('the generated queue keeps its code checks green', () => {
  assert.equal(report.summary.checksFailed, 0)
  assert.equal(report.summary.availableGames, report.summary.totalGames)
})

test('digraph review items cite every play and distinguish repeated dates from distinct words', () => {
  const played = new Map()
  for (const [day, detail] of Object.entries(report.dailyDetails)) {
    for (const [locale, word] of Object.entries(detail.lockpick?.words ?? {})) {
      if (isDigraph(lockpickLetters(word, locale))) played.set(locale, [...(played.get(locale) ?? []), {day, word}])
    }
  }
  const items = report.reviewItems.filter((i) => i.category === 'digraph-check')
  assert.deepEqual(items.map(item => item.locale).sort(), [...played.keys()].sort())
  for (const item of items) {
    const plays = played.get(item.locale)
    assert.deepEqual(item.days, plays.map(p => p.day), item.id)
    assert.deepEqual(item.evidence.plays, plays, item.id)
    assert.equal(item.evidence.count, new Set(plays.map(p => p.word)).size)
    for (const {day, word} of plays) assert.ok(item.detail.includes(day+' · '+word), item.id)
  }
})
