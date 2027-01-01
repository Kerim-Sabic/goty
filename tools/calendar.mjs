import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dailySeed, ids as ALL_GAME_IDS } from '../packages/game-core/common.ts'

export const START_DAY = '2026-12-31'
export const CALENDAR_DAYS = 90
export const CALENDAR_MODE = 'daily'
export const CALENDAR_DIFFICULTY = 'medium'
export const LOCALES = ['en', 'bs', 'hr', 'sr']
export const GAME_IDS = ['scale', 'nobody', 'lockpick', 'perfect', 'line', 'top', 'touchdown', 'lasso']
export const APPROVALS_SCHEMA = 'witlands.approvals.v1'
export const MANIFEST_SCHEMA = 'witlands.calendar.manifest.v1'
export const REPORT_SCHEMA = 'witlands.calendar.report.v1'
export const MAX_ANSWER = 64
export const GUARDED_TOKENS = ['congo', 'kongo', 'korea', 'koreja', 'bush', 'adams', 'johnson', 'roosevelt']
export const VALID_ACTIONS = ['approve_alias', 'approve_new', 'reject', 'needs_followup', 'revoke']
export const VALID_REASONS = ['out_of_scope', 'ambiguous', 'misspelling', 'duplicate', 'invalid']

const SAFE_TEXT_RE = /[\u0000-\u001f\u007f]|[^\p{L}\p{M}\p{N}\p{Zs}.'’ʻ–—\-&,()/]/u
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const QID_RE = /^Q\d+$/

const SERBIAN_MAP = {}
const LATIN_SEQ = 'a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š'.split(' ')
Array.from('абвгдђежзијклљмнњопрстћуфхцчџш').forEach((ch, i) => {
  SERBIAN_MAP[ch] = LATIN_SEQ[i]
})

export function foldText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[а-яђјљњћџ]/gu, (c) => SERBIAN_MAP[c] ?? c)
    .replace(/đ/g, 'dj')
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

export function isValidNobodyText(text) {
  if (typeof text !== 'string') return false
  const trimmed = text.trim()
  if (!trimmed || text.length > MAX_ANSWER) return false
  if (SAFE_TEXT_RE.test(text)) return false
  return foldText(trimmed).length > 0
}

export function addUtcDays(dayStr, delta) {
  if (!DAY_RE.test(String(dayStr ?? ''))) throw new RangeError(`Invalid UTC day: ${dayStr}`)
  const [y, m, d] = dayStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + delta))
  return dt.toISOString().slice(0, 10)
}

export function utcDateRange(startDay = START_DAY, count = CALENDAR_DAYS) {
  const out = []
  for (let i = 0; i < count; i++) out.push(addUtcDays(startDay, i))
  return out
}

export function nextUtcDay(isoOrDay) {
  const s = String(isoOrDay ?? '').slice(0, 10)
  return addUtcDays(s, 1)
}

export function buildPromptIndex(prompts) {
  const index = new Map()
  for (const p of prompts) {
    const qids = new Set()
    const exact = new Map()
    const answers = []
    for (const a of p.answers) {
      qids.add(a.qid)
      const foldedSet = new Set()
      for (const term of [a.en, a.bs, a.hr, a.sr, ...(a.aliases ?? [])]) {
        const key = foldText(term)
        if (!key) continue
        foldedSet.add(key)
        exact.set(key, exact.has(key) && exact.get(key) !== a.qid ? null : a.qid)
      }
      answers.push({
        qid: a.qid,
        en: a.en,
        bs: a.bs,
        hr: a.hr,
        sr: a.sr,
        folded: [...foldedSet],
      })
    }
    index.set(p.id, {
      id: p.id,
      question: p.question,
      qids,
      exact,
      answers,
    })
  }
  return index
}

export function parseDisputesJson(raw, promptIndex) {
  let list
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch (e) {
      return { valid: [], rejected: [{ index: -1, reason: `Invalid JSON: ${e.message}`, raw }] }
    }
  } else {
    list = raw
  }

  if (!Array.isArray(list)) {
    return { valid: [], rejected: [{ index: -1, reason: 'Expected JSON array of disputes', raw: list }] }
  }

  const dedup = new Map()
  const rejected = []

  list.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      rejected.push({ index, reason: 'Entry is not an object', raw: item })
      return
    }
    if ('edition' in item || 'variant' in item || String(item.prompt).startsWith('d1.')) {
      rejected.push({ index, reason: 'Use the Discovery review tool for edition reports', raw: item })
      return
    }
    const { prompt, text, locale, time } = item
    if (typeof prompt !== 'string' || !promptIndex.has(prompt)) {
      rejected.push({ index, reason: `Unknown prompt: ${String(prompt)}`, raw: item })
      return
    }
    if (!LOCALES.includes(locale)) {
      rejected.push({ index, reason: `Invalid locale: ${String(locale)}`, raw: item })
      return
    }
    if (!isValidNobodyText(text)) {
      rejected.push({ index, reason: 'Text empty, >64 chars, or contains forbidden characters', raw: item })
      return
    }
    const numTime = Number(time)
    if (!Number.isFinite(numTime) || numTime <= 0) {
      rejected.push({ index, reason: `Invalid timestamp: ${String(time)}`, raw: item })
      return
    }

    const cleanText = text.trim()
    const folded = foldText(cleanText)
    const pInfo = promptIndex.get(prompt)
    const exactMatch = pInfo.exact.has(folded) ? pInfo.exact.get(folded) : undefined
    const guarded = GUARDED_TOKENS.includes(folded)

    const key = `${prompt}|${locale}|${folded}`
    const prev = dedup.get(key)
    if (prev) {
      prev.count += 1
      prev.time = Math.max(prev.time, Math.round(numTime))
    } else {
      dedup.set(key, {
        key,
        prompt,
        text: cleanText,
        folded,
        locale,
        time: Math.round(numTime),
        count: 1,
        status: exactMatch === undefined ? (guarded ? 'guarded' : 'unmatched') : exactMatch === null ? 'collision' : 'already_accepted',
        matchedQid: typeof exactMatch === 'string' ? exactMatch : null,
      })
    }
  })

  const valid = [...dedup.values()].sort((a, b) => b.count - a.count || b.time - a.time)
  return { valid, rejected }
}

export function validateApprovalEntry(entry, context = {}) {
  const errors = []
  const promptIndex = context.promptIndex ?? null
  const existingIds = context.existingIds ?? null

  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return ['Entry must be an object']
  }

  if (typeof entry.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{3,63}$/i.test(entry.id)) {
    errors.push('Invalid entry id')
  }
  if (!ALL_GAME_IDS.includes(entry.game)) {
    errors.push(`Invalid game id: ${String(entry.game)}`)
  }
  if (!LOCALES.includes(entry.locale)) {
    errors.push(`Invalid locale: ${String(entry.locale)}`)
  }
  if (!VALID_ACTIONS.includes(entry.action)) {
    errors.push(`Invalid action: ${String(entry.action)}`)
  }
  if (!isValidNobodyText(entry.text)) {
    errors.push('Entry text must be 1..64 safe characters with non-empty folded key')
  } else {
    const expectedFold = foldText(entry.text.trim())
    if (entry.folded !== expectedFold) {
      errors.push(`folded mismatch: expected "${expectedFold}", got "${String(entry.folded)}"`)
    }
  }

  if (typeof entry.reviewedAt !== 'string' || Number.isNaN(Date.parse(entry.reviewedAt))) {
    errors.push('Invalid reviewedAt ISO timestamp')
  }
  if (typeof entry.effectiveFromUtc !== 'string' || !DAY_RE.test(entry.effectiveFromUtc)) {
    errors.push('Invalid effectiveFromUtc (expected YYYY-MM-DD)')
  } else if (typeof entry.reviewedAt === 'string' && !Number.isNaN(Date.parse(entry.reviewedAt))) {
    const reviewedDay = new Date(entry.reviewedAt).toISOString().slice(0, 10)
    if (entry.effectiveFromUtc <= reviewedDay) {
      errors.push(`effectiveFromUtc (${entry.effectiveFromUtc}) must be strictly after reviewedAt UTC day (${reviewedDay})`)
    }
  }

  if (typeof entry.reviewer !== 'string' || !entry.reviewer.trim()) {
    errors.push('reviewer is required')
  }
  if (entry.source !== 'dispute' && entry.source !== 'editorial') {
    errors.push('source must be "dispute" or "editorial"')
  }
  if (typeof entry.note !== 'string') {
    errors.push('note must be a string')
  }

  if (entry.game === 'nobody' && promptIndex) {
    if (typeof entry.prompt !== 'string' || !promptIndex.has(entry.prompt)) {
      errors.push(`Unknown nobody prompt: ${String(entry.prompt)}`)
    } else {
      const pInfo = promptIndex.get(entry.prompt)
      const f = typeof entry.folded === 'string' ? entry.folded : ''
      if (entry.action === 'approve_alias') {
        if (typeof entry.targetQid !== 'string' || !QID_RE.test(entry.targetQid)) {
          errors.push('approve_alias requires targetQid matching ^Q\\d+$')
        } else if (!pInfo.qids.has(entry.targetQid)) {
          errors.push(`targetQid ${entry.targetQid} does not exist in prompt "${entry.prompt}"`)
        }
        if (GUARDED_TOKENS.includes(f)) {
          errors.push(`Guarded ambiguous token "${f}" cannot be auto-aliased`)
        }
        const existingOwner = pInfo.exact.get(f)
        if (existingOwner === null) {
          errors.push(`Folded token "${f}" already collides across multiple QIDs in "${entry.prompt}"`)
        } else if (typeof existingOwner === 'string' && existingOwner !== entry.targetQid) {
          errors.push(`Folded token "${f}" already maps to ${existingOwner}, colliding with ${entry.targetQid}`)
        }
      } else if (entry.action === 'approve_new') {
        if (typeof entry.targetQid !== 'string' || !QID_RE.test(entry.targetQid)) {
          errors.push('approve_new requires new targetQid matching ^Q\\d+$')
        } else if (pInfo.qids.has(entry.targetQid)) {
          errors.push(`targetQid ${entry.targetQid} already exists in prompt "${entry.prompt}" (use approve_alias)`)
        }
        if (GUARDED_TOKENS.includes(f)) {
          errors.push(`Guarded ambiguous token "${f}" cannot be approved as bare form`)
        }
        if (pInfo.exact.has(f)) {
          errors.push(`Folded token "${f}" already exists in prompt "${entry.prompt}"`)
        }
        if (!entry.names || typeof entry.names !== 'object') {
          errors.push('approve_new requires names {en,bs,hr,sr}')
        } else {
          for (const l of LOCALES) {
            if (!isValidNobodyText(entry.names[l])) {
              errors.push(`approve_new missing valid names.${l}`)
            }
          }
        }
        if (entry.prior !== undefined && (!Number.isFinite(entry.prior) || entry.prior < 0 || entry.prior > 1)) {
          errors.push('prior must be between 0 and 1')
        }
      } else if (entry.action === 'reject') {
        if (entry.reason && !VALID_REASONS.includes(entry.reason)) {
          errors.push(`Invalid rejection reason: ${String(entry.reason)}`)
        }
      } else if (entry.action === 'revoke') {
        if (typeof entry.supersedesId !== 'string' || !entry.supersedesId.trim()) {
          errors.push('revoke requires supersedesId')
        } else if (existingIds && !existingIds.has(entry.supersedesId)) {
          errors.push(`revoke supersedesId "${entry.supersedesId}" does not reference an earlier entry`)
        }
      }
    }
  } else if (entry.action === 'revoke') {
    if (typeof entry.supersedesId !== 'string' || !entry.supersedesId.trim()) {
      errors.push('revoke requires supersedesId')
    } else if (existingIds && !existingIds.has(entry.supersedesId)) {
      errors.push(`revoke supersedesId "${entry.supersedesId}" does not reference an earlier entry`)
    }
  }

  return errors
}

export function validateApprovalsDoc(doc, context = {}) {
  const errors = []
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { valid: false, errors: ['Approvals document must be an object'] }
  }
  if (doc.schema !== APPROVALS_SCHEMA) {
    errors.push(`Expected schema "${APPROVALS_SCHEMA}", got "${String(doc.schema)}"`)
  }
  if (doc.appendOnly !== true) {
    errors.push('appendOnly must be true')
  }
  if (typeof doc.updatedAt !== 'string' || Number.isNaN(Date.parse(doc.updatedAt))) {
    errors.push('Invalid updatedAt ISO timestamp')
  }
  if (!Array.isArray(doc.entries)) {
    errors.push('entries must be an array')
    return { valid: false, errors }
  }

  const seenIds = new Set()
  const activeFoldOwners = new Map()

  doc.entries.forEach((entry, i) => {
    const entryErrors = validateApprovalEntry(entry, {
      ...context,
      existingIds: seenIds,
    })
    for (const err of entryErrors) errors.push(`entries[${i}]: ${err}`)

    if (entry && typeof entry.id === 'string') {
      if (seenIds.has(entry.id)) {
        errors.push(`entries[${i}]: duplicate id "${entry.id}"`)
      } else {
        seenIds.add(entry.id)
      }
    }

    if (entry && (entry.action === 'approve_alias' || entry.action === 'approve_new') && entry.prompt && entry.folded) {
      const k = `${entry.game}|${entry.prompt}|${entry.folded}`
      const prev = activeFoldOwners.get(k)
      if (prev && prev.targetQid !== entry.targetQid) {
        errors.push(`entries[${i}]: collides with earlier entry ${prev.id} (${prev.targetQid}) on folded "${entry.folded}"`)
      } else {
        activeFoldOwners.set(k, entry)
      }
    }
  })

  return { valid: errors.length === 0, errors }
}

export function validateAppendOnly(prevDoc, nextDoc) {
  const errors = []
  if (!prevDoc || !Array.isArray(prevDoc.entries)) return { valid: true, errors: [] }
  if (!nextDoc || !Array.isArray(nextDoc.entries)) {
    return { valid: false, errors: ['Next document entries must be an array'] }
  }
  if (nextDoc.entries.length < prevDoc.entries.length) {
    errors.push(`Append-only violation: entry count shrank from ${prevDoc.entries.length} to ${nextDoc.entries.length}`)
    return { valid: false, errors }
  }
  for (let i = 0; i < prevDoc.entries.length; i++) {
    if (JSON.stringify(prevDoc.entries[i]) !== JSON.stringify(nextDoc.entries[i])) {
      errors.push(`Append-only violation: entry[${i}] (${prevDoc.entries[i]?.id}) was mutated or reordered`)
    }
  }
  return { valid: errors.length === 0, errors }
}

export function filterActiveApprovals(doc, playDay) {
  if (!doc || !Array.isArray(doc.entries) || !DAY_RE.test(String(playDay ?? ''))) return []
  const revoked = new Set()
  for (const e of doc.entries) {
    if (e.action === 'revoke' && e.supersedesId && DAY_RE.test(e.effectiveFromUtc) && e.effectiveFromUtc <= playDay) {
      revoked.add(e.supersedesId)
    }
  }
  return doc.entries.filter(
    (e) =>
      (e.action === 'approve_alias' || e.action === 'approve_new') &&
      DAY_RE.test(e.effectiveFromUtc) &&
      e.effectiveFromUtc <= playDay &&
      !revoked.has(e.id),
  )
}

export function exportTomorrowApprovals(doc, todayUtc) {
  const tomorrow = nextUtcDay(todayUtc)
  const revoked = new Set()
  for (const e of doc.entries ?? []) {
    if (e.action === 'revoke' && e.supersedesId) revoked.add(e.supersedesId)
  }
  const entries = (doc.entries ?? []).filter(
    (e) =>
      (e.action === 'approve_alias' || e.action === 'approve_new') &&
      DAY_RE.test(e.effectiveFromUtc) &&
      e.effectiveFromUtc >= tomorrow &&
      !revoked.has(e.id),
  )
  return {
    schema: APPROVALS_SCHEMA,
    appendOnly: true,
    effectiveFloorUtc: tomorrow,
    updatedAt: new Date().toISOString(),
    entries,
  }
}

async function importOptionalModule(filePath) {
  if (!existsSync(filePath)) return null
  return import(pathToFileURL(filePath).href)
}

function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replaceAll('</', '<\\/')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029')
}

export async function buildCalendar({
  startDay = START_DAY,
  days = CALENDAR_DAYS,
  repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
} = {}) {
  const dates = utcDateRange(startDay, days)
  const endDay = dates[dates.length - 1]
  const generatedAt = new Date().toISOString()

  const coreDir = path.join(repoRoot, 'packages', 'game-core')
  const prompts = JSON.parse(await readFile(path.join(repoRoot, 'content', 'nobody', 'prompts.json'), 'utf8'))
  const evidence = JSON.parse(await readFile(path.join(repoRoot, 'content', 'nobody', 'evidence.json'), 'utf8'))
  const promptIndex = buildPromptIndex(prompts)
  const nobodyRoster = Object.fromEntries([...promptIndex.entries()].map(([id, info]) => [
    id,
    { question: info.question, answers: info.answers },
  ]))

  const modules = {}
  const reviewItems = []
  const dailyDetails = Object.fromEntries(dates.map((d) => [d, {}]))
  const schedule = dates.map((day, dayIndex) => ({ day, dayIndex, games: {} }))
  let itemSeq = 1
  const addReview = (item) => {
    reviewItems.push({
      id: `rev-${String(itemSeq++).padStart(4, '0')}`,
      status: 'open',
      ...item,
    })
  }

  // 1. scale
  {
    const mod = await importOptionalModule(path.join(coreDir, 'scale.ts'))
    if (!mod) {
      modules.scale = { available: false, status: 'pending-module', daysChecked: 0, checksPassed: 0, checksFailed: 0 }
      addReview({
        game: 'scale',
        severity: 'blocker',
        category: 'pending-module',
        locale: 'all',
        days: [startDay],
        promptId: null,
        title: 'To Scale module missing',
        detail: 'packages/game-core/scale.ts is not present yet.',
        evidence: {},
        suggestedAction: 'Re-run node tools/calendar.mjs once landed.',
      })
    } else {
      const { scale, chain } = mod
      let passed = 0
      let failed = 0
      const missingArt = new Map()
      const consecutiveDupes = []
      let prevPiece = -1

      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed('scale', day)
        const round = scale.generate(seed, CALENDAR_DIFFICULTY, 'en', CALENDAR_MODE)
        const piece = chain[round.piece]
        const ref = chain[round.reference]
        const ok =
          scale.validate({ round, moves: { guess: piece.truth }, elapsedMs: 1200 }) &&
          scale.score({ round, moves: { guess: piece.truth }, elapsedMs: 1200 }) === 100
        if (ok) passed++
        else failed++

        for (const obj of [piece, ref]) {
          const assetPath = path.join(repoRoot, 'assets', 'scale', `${obj.id}.webp`)
          if (!existsSync(assetPath)) {
            const list = missingArt.get(obj.id) ?? []
            list.push(day)
            missingArt.set(obj.id, list)
          }
        }
        if (round.piece === prevPiece) consecutiveDupes.push({ day, piece: piece.id })
        prevPiece = round.piece

        schedule[i].games.scale = { seed, available: true, verified: ok }
        dailyDetails[day].scale = {
          seed,
          piece: piece.name,
          reference: ref.name,
          truth: `${piece.truth} ${piece.unit}`,
          verified: ok,
        }
      }

      for (const [id, missDays] of missingArt.entries()) {
        addReview({
          game: 'scale',
          severity: 'blocker',
          category: 'missing-art',
          locale: 'all',
          days: missDays,
          promptId: id,
          title: `Missing scale asset: ${id}.webp`,
          detail: `Scheduled on ${missDays.length} day(s) without assets/scale/${id}.webp on disk.`,
          evidence: { count: missDays.length, sampleDays: missDays.slice(0, 6) },
          suggestedAction: 'Render and export Blender WebP asset before shipping those dates.',
        })
      }
      if (consecutiveDupes.length > 0) {
        addReview({
          game: 'scale',
          severity: 'warning',
          category: 'repeat-target',
          locale: 'all',
          days: consecutiveDupes.map((x) => x.day),
          promptId: null,
          title: `To Scale repeats target on ${consecutiveDupes.length} consecutive day pair(s)`,
          detail: consecutiveDupes.slice(0, 6).map((x) => `${x.day}: ${x.piece}`).join(', '),
          evidence: { repeats: consecutiveDupes },
          suggestedAction: 'Confirm repeat cadence feels acceptable for players.',
        })
      }

      modules.scale = { available: true, status: 'verified', daysChecked: dates.length, checksPassed: passed, checksFailed: failed }
    }
  }

  // 2. nobody
  {
    const mod = await importOptionalModule(path.join(coreDir, 'nobody.ts'))
    if (!mod) {
      modules.nobody = { available: false, status: 'pending-module', daysChecked: 0, checksPassed: 0, checksFailed: 0 }
    } else {
      const { nobody } = mod
      let passed = 0
      let failed = 0
      const promptDays = new Map()
      const consecutiveOverlap = []
      let prevIds = new Set()

      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed('nobody', day)
        let dayOk = true
        let sampleIds = []

        for (const locale of LOCALES) {
          const round = nobody.generate(seed, CALENDAR_DIFFICULTY, locale, CALENDAR_MODE)
          sampleIds = [...round.ids]
          const answers = round.ids.map((pid) => ({
            id: pid,
            text: promptIndex.get(pid).answers[0][locale],
            ms: 1500,
          }))
          const ok = nobody.validate({ round, moves: { answers }, elapsedMs: answers.length * 1500 })
          if (ok) passed++
          else {
            failed++
            dayOk = false
          }
        }

        const overlap = sampleIds.filter((id) => prevIds.has(id))
        if (overlap.length > 0) consecutiveOverlap.push({ day, overlap })
        prevIds = new Set(sampleIds)

        for (const pid of sampleIds) {
          const list = promptDays.get(pid) ?? []
          list.push(day)
          promptDays.set(pid, list)
        }

        schedule[i].games.nobody = { seed, available: true, verified: dayOk }
        dailyDetails[day].nobody = {
          seed,
          prompts: sampleIds,
          questions: sampleIds.map((pid) => promptIndex.get(pid).question.en),
          verified: dayOk,
        }
      }

      // Queue real editorial/ambiguity/coverage items from scheduled prompts
      const curatedSet = new Set(['flightless', 'instruments', 'kitchen'])
      for (const [pid, scheduledDays] of promptDays.entries()) {
        const listEv = evidence.lists?.[pid] ?? {}
        const qids = Object.keys(listEv)
        if (curatedSet.has(pid)) {
          addReview({
            game: 'nobody',
            severity: 'editorial',
            category: 'open-ended-list',
            locale: 'all',
            days: scheduledDays,
            promptId: pid,
            title: `Open-ended curated prompt: ${pid}`,
            detail: `Scheduled ${scheduledDays.length} time(s). Valid real-world answers may exist outside the ${qids.length}-item snapshot.`,
            evidence: { question: promptIndex.get(pid).question, answerCount: qids.length },
            suggestedAction: 'Review player "my answer should count" disputes here and append aliases for tomorrow+.',
          })
        }

        for (let li = 0; li < LOCALES.length; li++) {
          const loc = LOCALES[li]
          let fallbackE = 0
          let neutralN = 0
          const editorialSamples = []
          for (const qid of qids) {
            const flags = listEv[qid]?.[0] ?? ''
            const ch = flags[li]
            if (ch === 'E') fallbackE++
            if (ch === 'N') neutralN++
            const field = evidence.items?.[qid]?.field?.[li] ?? ''
            if (field === 'editorial' || field.includes(':adapted')) {
              const ans = promptIndex.get(pid).answers.find((a) => a.qid === qid)
              if (ans && editorialSamples.length < 5) {
                editorialSamples.push(`${qid}: ${ans[loc]} (${field})`)
              }
            }
          }
          if (neutralN > 0 || (qids.length > 0 && fallbackE / qids.length > 0.4)) {
            addReview({
              game: 'nobody',
              severity: 'warning',
              category: 'sparse-prior',
              locale: loc,
              days: scheduledDays.slice(0, 8),
              promptId: pid,
              title: `Sparse traffic prior in ${pid} (${loc})`,
              detail: `${fallbackE}/${qids.length} English fallbacks and ${neutralN} neutral prior(s) in scheduled ${loc} pool.`,
              evidence: { fallbackE, neutralN, total: qids.length },
              suggestedAction: 'Confirm popularity estimates look fair; avoid mistaking low views for obscure answers.',
            })
          }
          if (editorialSamples.length > 0) {
            addReview({
              game: 'nobody',
              severity: 'editorial',
              category: 'native-wording',
              locale: loc,
              days: scheduledDays.slice(0, 8),
              promptId: pid,
              title: `Adapted/editorial wording in ${pid} (${loc})`,
              detail: `Sample entries needing native-speaker check: ${editorialSamples.join('; ')}`,
              evidence: { samples: editorialSamples },
              suggestedAction: 'Approve display form or queue localized alias update.',
            })
          }
        }
      }

      if (consecutiveOverlap.length > 0) {
        addReview({
          game: 'nobody',
          severity: 'warning',
          category: 'consecutive-repeat',
          locale: 'all',
          days: consecutiveOverlap.map((x) => x.day),
          promptId: null,
          title: `Nobody repeats a prompt on ${consecutiveOverlap.length} consecutive day pair(s)`,
          detail: consecutiveOverlap.slice(0, 6).map((x) => `${x.day}: ${x.overlap.join('/')}`).join(', '),
          evidence: { pairs: consecutiveOverlap.slice(0, 12) },
          suggestedAction: 'Acceptable under pure hash seeds or adjust daily seed spacing in future release.',
        })
      }

      modules.nobody = {
        available: true,
        status: 'verified',
        daysChecked: dates.length,
        checksPassed: passed,
        checksFailed: failed,
        uniquePromptsScheduled: promptDays.size,
      }
    }
  }

  // 3. lockpick
  {
    const mod = await importOptionalModule(path.join(coreDir, 'lockpick.ts'))
    if (!mod) {
      modules.lockpick = { available: false, status: 'pending-module', daysChecked: 0, checksPassed: 0, checksFailed: 0 }
    } else {
      const { lockpick, lockpickLetters } = mod
      let passed = 0
      let failed = 0
      const quickRepeats = []
      const lastSeen = new Map()
      const digraphPlays = Object.fromEntries(LOCALES.map((l) => [l, []]))

      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed('lockpick', day)
        let dayOk = true
        const words = {}

        for (const locale of LOCALES) {
          const round = lockpick.generate(seed, CALENDAR_DIFFICULTY, locale, CALENDAR_MODE)
          const secret = round.secrets[0]
          const guess = lockpickLetters(secret, locale)
          const ok =
            lockpick.validate({ round, moves: { guesses: [guess] }, elapsedMs: 4000 }) &&
            lockpick.score({ round, moves: { guesses: [guess] }, elapsedMs: 4000 }) === 100
          if (ok) passed++
          else {
            failed++
            dayOk = false
          }
          words[locale] = secret

          const key = `${locale}|${secret}`
          if (lastSeen.has(key) && i - lastSeen.get(key) <= 7) {
            quickRepeats.push({ day, locale, word: secret, gapDays: i - lastSeen.get(key) })
          }
          lastSeen.set(key, i)

          if (guess.some((g) => g.length > 1 || ['љ', 'њ', 'џ'].includes(g))) {
            digraphPlays[locale].push({day, word:secret})
          }
        }

        schedule[i].games.lockpick = { seed, available: true, verified: dayOk }
        dailyDetails[day].lockpick = { seed, words, verified: dayOk }
      }

      if (quickRepeats.length > 0) {
        addReview({
          game: 'lockpick',
          severity: 'warning',
          category: 'repeat-word',
          locale: 'all',
          days: quickRepeats.map((x) => x.day),
          promptId: null,
          title: `Lockpick repeats ${quickRepeats.length} word(s) within 7 days`,
          detail: quickRepeats.slice(0, 8).map((x) => `${x.day} (${x.locale}): ${x.word} [+${x.gapDays}d]`).join(', '),
          evidence: { repeats: quickRepeats.slice(0, 20) },
          suggestedAction: 'Review whether repeat spacing is acceptable for medium pool size.',
        })
      }
      for (const locale of LOCALES) {
        const plays = digraphPlays[locale]
        const list = [...new Set(plays.map(({word}) => word))]
        if (list.length > 0) {
          addReview({
            game: 'lockpick',
            severity: 'editorial',
            category: 'digraph-check',
            locale,
            days: plays.map(({day}) => day),
            promptId: null,
            title: `Lockpick · ${list.length} distinct ${list.length===1?'word':'words'} with digraphs`,
            detail: plays.map(({day, word}) => `${day} · ${word}`).join(', '),
            evidence: { count: list.length, words: list.slice(0, 24), plays },
            suggestedAction: 'Spot-check spelling & keyboard input for digraph entries.',
          })
        }
      }

      modules.lockpick = { available: true, status: 'verified', daysChecked: dates.length, checksPassed: passed, checksFailed: failed }
    }
  }

  // 4. perfect
  {
    const mod = await importOptionalModule(path.join(coreDir, 'perfect.ts'))
    if (!mod) {
      modules.perfect = { available: false, status: 'pending-module', daysChecked: 0, checksPassed: 0, checksFailed: 0 }
    } else {
      const { perfect, solveRound } = mod
      let passed = 0
      let failed = 0
      const craftCounts = {}

      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed('perfect', day)
        let dayOk = true
        let crafts = []
        let calmReplacement = null

        for (const locale of LOCALES) {
          const round = perfect.generate(seed, CALENDAR_DIFFICULTY, locale, CALENDAR_MODE)
          crafts = round.tests.map((t) => t.kind)
          calmReplacement = round.calmReplacement?.kind ?? null
          const moves = solveRound(round)
          const okStd =
            perfect.validate({ round, moves, elapsedMs: 5000 }) &&
            perfect.score({ round, moves, elapsedMs: 5000 }) === 100
          let okCalm = true
          if (round.calmReplacement) {
            const cMoves = solveRound(round, true)
            okCalm =
              perfect.validate({ round, moves: cMoves, elapsedMs: 5000 }) &&
              perfect.score({ round, moves: cMoves, elapsedMs: 5000 }) === 100
          }
          if (okStd && okCalm) passed++
          else {
            failed++
            dayOk = false
          }
        }
        for (const kind of crafts) craftCounts[kind] = (craftCounts[kind] ?? 0) + 1

        schedule[i].games.perfect = { seed, available: true, verified: dayOk }
        dailyDetails[day].perfect = { seed, crafts, calmReplacement, verified: dayOk }
      }

      modules.perfect = {
        available: true,
        status: 'verified',
        daysChecked: dates.length,
        checksPassed: passed,
        checksFailed: failed,
        craftCounts,
      }
    }
  }

  // 5. line
  {
    const mod = await importOptionalModule(path.join(coreDir, 'line.ts'))
    if (!mod) {
      modules.line = { available: false, status: 'pending-module', daysChecked: 0, checksPassed: 0, checksFailed: 0 }
    } else {
      const { line, solveLine } = mod
      let passed = 0
      let failed = 0

      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed('line', day)
        let dayOk = true
        let dims = ''
        let wpCount = 0
        let wallCount = 0

        const baseRound = line.generate(seed, CALENDAR_DIFFICULTY, 'en', CALENDAR_MODE)
        const sol = solveLine(baseRound, 40000)
        dims = `${baseRound.rows}x${baseRound.cols}`
        wpCount = baseRound.waypoints.length
        wallCount = baseRound.walls.length

        for (const locale of LOCALES) {
          const round = line.generate(seed, CALENDAR_DIFFICULTY, locale, CALENDAR_MODE)
          const ok =
            sol !== null &&
            line.validate({ round, moves: { path: sol }, elapsedMs: round.parTimeMs }) &&
            line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs }) === 100
          if (ok) passed++
          else {
            failed++
            dayOk = false
          }
        }

        schedule[i].games.line = { seed, available: true, verified: dayOk }
        dailyDetails[day].line = { seed, grid: dims, waypoints: wpCount, walls: wallCount, verified: dayOk }
      }

      modules.line = { available: true, status: 'verified', daysChecked: dates.length, checksPassed: passed, checksFailed: failed }
    }
  }

  // 6. top
  {
    const mod = await importOptionalModule(path.join(coreDir, 'top.ts'))
    if (!mod) {
      modules.top = { available: false, status: 'pending-module', daysChecked: 0, checksPassed: 0, checksFailed: 0 }
    } else {
      const { top, topTurns } = mod
      let passed = 0
      let failed = 0
      const closeCalls = []
      const staleViewsDays = []

      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed('top', day)
        let dayOk = true
        let kind = ''
        let minGap = Infinity

        for (const locale of LOCALES) {
          const round = top.generate(seed, CALENDAR_DIFFICULTY, locale, CALENDAR_MODE)
          kind = round.kind
          const turns = topTurns(round)
          const picks = turns.map((t) => t.winner)
          const ok =
            top.validate({ round, moves: { picks }, elapsedMs: 1200 }) &&
            top.score({ round, moves: { picks }, elapsedMs: 1200 }) === 100
          if (ok) passed++
          else {
            failed++
            dayOk = false
          }
          if (locale === 'en') {
            for (const t of turns) {
              const maxV = Math.max(Math.abs(t.pair[0].value), Math.abs(t.pair[1].value), 1)
              const rel = t.gap / maxV
              minGap = Math.min(minGap, t.gap)
              if (
                (kind === 'birth' && t.gap <= 2) ||
                (kind === 'mass' && t.gap <= 1.5) ||
                ((kind === 'area' || kind === 'views') && rel < 0.03)
              ) {
                closeCalls.push({ day, kind, a: t.pair[0].en, b: t.pair[1].en, gap: t.gap })
              }
            }
          }
        }

        if (kind === 'views' && i >= 45) staleViewsDays.push(day)
        schedule[i].games.top = { seed, available: true, verified: dayOk }
        dailyDetails[day].top = { seed, kind, minGap, verified: dayOk }
      }

      if (closeCalls.length > 0) {
        addReview({
          game: 'top',
          severity: 'warning',
          category: 'close-margin',
          locale: 'all',
          days: [...new Set(closeCalls.map((x) => x.day))].slice(0, 10),
          promptId: null,
          title: `Top That includes ${closeCalls.length} razor-close comparison(s)`,
          detail: closeCalls.slice(0, 6).map((x) => `${x.day} ${x.kind}: ${x.a} vs ${x.b} (gap ${x.gap})`).join('; '),
          evidence: { count: closeCalls.length, samples: closeCalls.slice(0, 15) },
          suggestedAction: 'Confirm source values and rounding agree with authoritative references.',
        })
      }
      if (staleViewsDays.length > 0) {
        addReview({
          game: 'top',
          severity: 'editorial',
          category: 'snapshot-age',
          locale: 'all',
          days: staleViewsDays,
          promptId: 'views',
          title: `Top That Wikipedia views snapshot ages out on ${staleViewsDays.length} late day(s)`,
          detail: 'Views data uses English Wikipedia 1–28 Dec 2026; UI cites that window explicitly.',
          evidence: { days: staleViewsDays },
          suggestedAction: 'Refresh content/top/panels.json if desired before mid-February 2027.',
        })
      }

      modules.top = { available: true, status: 'verified', daysChecked: dates.length, checksPassed: passed, checksFailed: failed }
    }
  }

  // 7 & 8. touchdown and lasso (dynamic module import — zero stubs!)
  for (const gameId of ['touchdown', 'lasso']) {
    const modPath = path.join(coreDir, `${gameId}.ts`)
    const mod = await importOptionalModule(modPath)
    if (!mod || !mod[gameId]) {
      modules[gameId] = {
        available: false,
        status: 'pending-module',
        daysChecked: 0,
        checksPassed: 0,
        checksFailed: 0,
      }
      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed(gameId, day)
        schedule[i].games[gameId] = { seed, available: false, verified: false }
        dailyDetails[day][gameId] = { seed, status: 'pending-module' }
      }
      addReview({
        game: gameId,
        severity: 'blocker',
        category: 'pending-module',
        locale: 'all',
        days: [startDay, endDay],
        promptId: null,
        title: `${gameId} module pending landing`,
        detail: `packages/game-core/${gameId}.ts is not present yet. Manifest reserves deterministic dailySeed values with zero stubs.`,
        evidence: { expectedPath: `packages/game-core/${gameId}.ts` },
        suggestedAction: `Re-run node tools/calendar.mjs once ${gameId}.ts lands.`,
      })
    } else {
      const plugin = mod[gameId]
      let passed = 0
      let failed = 0
      for (let i = 0; i < dates.length; i++) {
        const day = dates[i]
        const seed = dailySeed(gameId, day)
        let dayOk = true
        for (const locale of LOCALES) {
          try {
            const round = plugin.generate(seed, CALENDAR_DIFFICULTY, locale, CALENDAR_MODE)
            let ok = !!round
            if (ok && gameId === 'touchdown') {
              const {lat,lon} = mod.touchdownPlace(round)
              const exact = {round,moves:{lat,lon},elapsedMs:5000}
              ok = plugin.validate(exact) && plugin.score(exact) === 100
            }
            if(ok && gameId==='lasso'){
              const exact = {round,moves:mod.lassoSolution(round),elapsedMs:5000}
              ok = plugin.validate(exact) && plugin.score(exact) === 100
            }
            if (ok) passed++
            else {
              failed++
              dayOk = false
            }
          } catch {
            failed++
            dayOk = false
          }
        }
        schedule[i].games[gameId] = { seed, available: true, verified: dayOk }
        dailyDetails[day][gameId] = { seed, verified: dayOk }
      }
      modules[gameId] = {
        available: true,
        status: failed === 0 ? 'verified' : 'errors',
        daysChecked: dates.length,
        checksPassed: passed,
        checksFailed: failed,
      }
    }
  }

  const totalPassed = Object.values(modules).reduce((s, m) => s + m.checksPassed, 0)
  const totalFailed = Object.values(modules).reduce((s, m) => s + m.checksFailed, 0)
  const availableCount = Object.values(modules).filter((m) => m.available).length

  const manifest = {
    schema: MANIFEST_SCHEMA,
    generatedAt,
    startDay,
    endDay,
    days: dates.length,
    mode: CALENDAR_MODE,
    difficulty: CALENDAR_DIFFICULTY,
    locales: LOCALES,
    modules,
    schedule,
  }

  const report = {
    schema: REPORT_SCHEMA,
    generatedAt,
    startDay,
    endDay,
    days: dates.length,
    mode: CALENDAR_MODE,
    difficulty: CALENDAR_DIFFICULTY,
    locales: LOCALES,
    summary: {
      totalGames: GAME_IDS.length,
      availableGames: availableCount,
      pendingGames: GAME_IDS.length - availableCount,
      checksPassed: totalPassed,
      checksFailed: totalFailed,
      reviewItems: reviewItems.length,
    },
    modules,
    reviewItems,
    schedule,
    dailyDetails,
    nobodyRoster,
  }

  return { manifest, report, promptIndex }
}

export function renderReviewHtml(report, initialApprovals) {
  // Review numbers restart at one in each report. Never let a new item
  // inherit a previous disposition just because it has the same number.
  const queueRevision = createHash('sha256').update(JSON.stringify([
    report.startDay, report.endDay, report.reviewItems,
  ])).digest('hex')
  const bootstrapJson = escapeJsonForScript({ report, initialApprovals, queueRevision })
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Witlands Editorial Calendar & Review</title>
<style>
  :root {
    --bg: #eef3fa;
    --surface: #ffffff;
    --surface-2: #f5f8fc;
    --ink: #101a2b;
    --muted: #4b5d78;
    --line: #cfdbe9;
    --gold: #ffc21a;
    --gold-deep: #b87400;
    --mint: #17b890;
    --mint-bg: #dff7f0;
    --coral: #d93f32;
    --coral-bg: #fde9e7;
    --ocean: #1369c4;
    --ocean-bg: #e4effc;
    --warn: #a86400;
    --warn-bg: #fff5d9;
    --shadow: 0 2px 8px rgba(16, 26, 43, 0.08);
  }
  [data-theme="dark"] {
    --bg: #0b1628;
    --surface: #11223d;
    --surface-2: #172e50;
    --ink: #f1f6fc;
    --muted: #adc2de;
    --line: #29466e;
    --gold: #ffc21a;
    --gold-deep: #ffe580;
    --mint: #2cd4a9;
    --mint-bg: #0f3f36;
    --coral: #ff7e70;
    --coral-bg: #441f24;
    --ocean: #60a9ff;
    --ocean-bg: #17345a;
    --warn: #ffd15c;
    --warn-bg: #3e2e10;
    --shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif;
    line-height: 1.45;
    overflow-x: hidden;
  }
  .wrap { max-width: 1220px; margin: 0 auto; padding: 14px 16px 40px; }
  header {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 10px; padding-bottom: 12px; border-bottom: 2px solid var(--line);
  }
  h1 { margin: 0; font-size: 1.35rem; letter-spacing: -0.02em; }
  .sub { color: var(--muted); font-size: 0.85rem; margin-top: 2px; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  button, select, input, textarea {
    font: inherit; color: var(--ink); background: var(--surface);
    border: 1px solid var(--line); border-radius: 10px; padding: 7px 11px;
  }
  button {
    cursor: pointer; font-weight: 600; transition: transform 0.08s, background 0.12s;
  }
  button:hover { background: var(--surface-2); }
  button:active { transform: translateY(1px); }
  button.primary {
    background: var(--gold); color: #101a2b; border-color: #b87a00;
  }
  button.primary:hover { filter: brightness(1.04); background: var(--gold); }
  button.mint { background: var(--mint-bg); border-color: var(--mint); color: var(--ink); }
  button.danger { background: var(--coral-bg); border-color: var(--coral); color: var(--coral); }
  button.tab {
    background: var(--surface); border-radius: 12px; padding: 8px 14px; font-size: 0.92rem;
  }
  button.tab.active {
    background: var(--ocean); color: #ffffff; border-color: var(--ocean);
  }
  .kpis {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 10px; margin: 14px 0;
  }
  .kpi {
    background: var(--surface); border: 1px solid var(--line); border-radius: 14px;
    padding: 10px 12px; box-shadow: var(--shadow);
  }
  .kpi .lbl { font-size: 0.76rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .kpi .val { font-size: 1.35rem; font-weight: 800; font-variant-numeric: tabular-nums; margin-top: 2px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
  .panel { display: none; }
  .panel.active { display: block; }
  .card {
    background: var(--surface); border: 1px solid var(--line); border-radius: 14px;
    padding: 12px 14px; margin-bottom: 10px; box-shadow: var(--shadow);
  }
  .controls {
    display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;
    background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 10px;
  }
  .controls input[type="search"] { flex: 1 1 200px; min-width: 140px; }
  .badge {
    display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.74rem;
    font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid transparent;
  }
  .sev-blocker { background: var(--coral-bg); color: var(--coral); border-color: var(--coral); }
  .sev-warning { background: var(--warn-bg); color: var(--warn); border-color: var(--warn); }
  .sev-editorial { background: var(--ocean-bg); color: var(--ocean); border-color: var(--ocean); }
  .st-ok { background: var(--mint-bg); color: var(--ink); border-color: var(--mint); }
  .st-pend { background: var(--warn-bg); color: var(--warn); border-color: var(--warn); }
  .st-err { background: var(--coral-bg); color: var(--coral); border-color: var(--coral); }
  .meta { color: var(--muted); font-size: 0.84rem; margin: 4px 0 8px; word-break: break-word; }
  .plays { display: grid; grid-template-columns: repeat(auto-fit,minmax(155px,1fr)); gap: 6px; margin: 12px 0; }
  .plays span { background: var(--surface-2); border-radius: 6px; padding: 6px 8px; }
  .plays b { color: var(--ink); }
  .table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
  table { border-collapse: collapse; width: 100%; min-width: 640px; font-size: 0.86rem; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { background: var(--surface-2); font-size: 0.76rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
  tr:last-child td { border-bottom: none; }
  .notice {
    padding: 9px 12px; border-radius: 10px; margin: 8px 0; font-size: 0.88rem;
    border: 1px solid var(--line); background: var(--surface-2);
  }
  .notice.ok { background: var(--mint-bg); border-color: var(--mint); }
  .notice.err { background: var(--coral-bg); border-color: var(--coral); color: var(--coral); }
  .cal-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px;
  }
  .day-tile {
    background: var(--surface); border: 1px solid var(--line); border-radius: 12px;
    padding: 9px 10px; cursor: pointer; text-align: left;
  }
  .day-tile:hover { border-color: var(--ocean); }
  .day-tile .d { font-weight: 800; font-variant-numeric: tabular-nums; font-size: 0.9rem; }
  .dots { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  .dot {
    width: 10px; height: 10px; border-radius: 50%; display: inline-block;
    background: var(--mint); border: 1px solid rgba(0,0,0,0.15);
  }
  .dot.pending { background: var(--gold); }
  .dot.fail { background: var(--coral); }
  .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; margin-top: 8px; }
  .field label { display: block; font-size: 0.76rem; color: var(--muted); font-weight: 600; margin-bottom: 3px; }
  .field input, .field select, .field textarea { width: 100%; }
  .chip {
    display: inline-block; background: var(--surface-2); border: 1px solid var(--line);
    border-radius: 8px; padding: 2px 7px; font-size: 0.78rem; margin: 2px 3px 0 0; cursor: pointer;
  }
  .chip:hover { border-color: var(--ocean); }
  pre.json {
    margin: 6px 0 0; padding: 8px; background: var(--surface-2); border-radius: 8px;
    font-size: 0.78rem; overflow-x: auto; max-height: 180px;
  }
  .drawer {
    margin-top: 12px; padding: 14px; border: 2px solid var(--gold);
    border-radius: 14px; background: var(--surface);
  }
  @media (max-width: 520px) {
    .wrap { padding: 10px 10px 30px; }
    h1 { font-size: 1.15rem; }
    .cal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    button.tab { padding: 7px 10px; font-size: 0.84rem; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>Witlands · 90-Day Editorial Review</h1>
      <div class="sub" id="subtitle"></div>
    </div>
    <div class="row">
      <button id="themeToggle" type="button" aria-label="Toggle color theme">Dark mode</button>
    </div>
  </header>

  <section class="kpis" id="kpis"></section>

  <nav class="tabs" role="tablist">
    <button class="tab active" data-tab="queue" role="tab" type="button">Review Queue</button>
    <button class="tab" data-tab="disputes" role="tab" type="button">Player Disputes</button>
    <button class="tab" data-tab="calendar" role="tab" type="button">90-Day Calendar</button>
    <button class="tab" data-tab="approvals" role="tab" type="button">Approvals Log</button>
  </nav>

  <section id="panel-queue" class="panel active">
    <div class="controls">
      <select id="qGame" aria-label="Filter by game"><option value="all">All games</option></select>
      <select id="qLocale" aria-label="Filter by locale">
        <option value="all">All locales</option>
        <option value="en">EN</option>
        <option value="bs">BS</option>
        <option value="hr">HR</option>
        <option value="sr">SR (Cyrillic)</option>
      </select>
      <select id="qSev" aria-label="Filter by severity">
        <option value="all">All severities</option>
        <option value="blocker">Blocker</option>
        <option value="warning">Warning</option>
        <option value="editorial">Editorial</option>
      </select>
      <select id="qStatus" aria-label="Filter by status">
        <option value="open">Open / Unreviewed</option>
        <option value="needs_followup">Needs follow-up</option>
        <option value="reviewed">Reviewed / Closed</option>
        <option value="all">All statuses</option>
      </select>
      <input id="qSearch" type="search" placeholder="Search prompts, dates, QIDs…" aria-label="Search review queue">
    </div>
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <span class="sub" id="queueStatus" role="status">Queue marks stay in this browser and leave answer approvals unchanged.</span>
      <button type="button" id="exportQueue">Export queue status</button>
    </div>
    <div id="queueList"></div>
  </section>

  <section id="panel-disputes" class="panel">
    <div class="card">
      <div class="row" style="justify-content:space-between;">
        <strong>Import Player Disputes (<code>witlands.disputes.1</code>)</strong>
        <div class="row">
          <button id="btnImportStorage" class="primary" type="button">Import from localStorage</button>
          <button id="btnLoadSample" type="button">Load sample fixture</button>
          <label style="cursor:pointer;display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-weight:600;background:var(--surface);">
            Upload JSON <input id="disputeFile" type="file" accept=".json,application/json" style="display:none">
          </label>
        </div>
      </div>
      <div class="meta">Format: <code>[{"prompt":"flightless","text":"cassowary","locale":"en","time":1767139200000}]</code>. Deduplicated by prompt, locale, and folded text.</div>
      <textarea id="disputeInput" rows="3" placeholder='Paste witlands.disputes.1 JSON array here…' style="width:100%;margin-top:6px;"></textarea>
      <div class="row" style="margin-top:8px;">
        <button id="btnImportPaste" type="button">Import pasted JSON</button>
        <span class="sub" id="disputeImportStatus"></span>
      </div>
      <div id="disputeRejected"></div>
    </div>
    <div id="disputesList"></div>
  </section>

  <section id="panel-calendar" class="panel">
    <div class="controls">
      <select id="calFilter" aria-label="Filter days">
        <option value="all">All 90 UTC days</option>
        <option value="pending">Days with pending modules</option>
      </select>
      <input id="calSearch" type="search" placeholder="Filter by YYYY-MM-DD…" aria-label="Filter date">
      <span class="sub">Green = verified · Gold = pending module · Red = failed check</span>
    </div>
    <div class="cal-grid" id="calGrid"></div>
    <div id="calDrawer" class="drawer" style="display:none;"></div>
  </section>

  <section id="panel-approvals" class="panel">
    <div class="card">
      <div class="row" style="justify-content:space-between;">
        <strong>Append-Only Approval Ledger (<code>witlands.approvals.v1</code>)</strong>
        <div class="row">
          <button id="btnValidateLedger" type="button">Validate Ledger</button>
          <button id="btnExportTomorrow" class="primary" type="button">Export Tomorrow+ Approvals</button>
          <button id="btnExportFull" type="button">Export Full approvals.json</button>
          <label style="cursor:pointer;display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-weight:600;background:var(--surface);">
            Import Ledger <input id="ledgerFile" type="file" accept=".json,application/json" style="display:none">
          </label>
        </div>
      </div>
      <div id="ledgerStatus"></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>ID</th><th>Action</th><th>Prompt / Loc</th><th>Text (Folded)</th><th>QID</th><th>Effective UTC</th><th>Reviewer / Note</th><th>Revoke</th>
          </tr>
        </thead>
        <tbody id="ledgerBody"></tbody>
      </table>
    </div>
  </section>
</div>

<script id="calendar-bootstrap" type="application/json">${bootstrapJson}</script>
<script>
(function(){
  'use strict';
  const BOOT = JSON.parse(document.getElementById('calendar-bootstrap').textContent);
  const REPORT = BOOT.report;
  const ROSTER = REPORT.nobodyRoster || {};
  const LOCALES = ['en','bs','hr','sr'];
  const GUARDED = ['congo','kongo','korea','koreja','bush','adams','johnson','roosevelt'];
  const STORE_KEY = 'witlands.editorial.approvals.v1';
  const DISPUTE_KEY = 'witlands.disputes.1';
  const SCHEMA = 'witlands.approvals.v1';
  const SAFE_RE = /[\\u0000-\\u001f\\u007f]|[^\\p{L}\\p{M}\\p{N}\\p{Zs}.'’ʻ–—\\-&,()/]/u;
  const DAY_RE = /^\\d{4}-\\d{2}-\\d{2}$/;
  const QID_RE = /^Q\\d+$/;

  const SERBIAN = {};
  const LAT = 'a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š'.split(' ');
  Array.from('абвгдђежзијклљмнњопрстћуфхцчџш').forEach((ch,i)=>{SERBIAN[ch]=LAT[i]});

  function foldText(v){
    return String(v??'').toLowerCase()
      .replace(/[а-яђјљњћџ]/gu,c=>SERBIAN[c]??c)
      .replace(/đ/g,'dj').replace(/ı/g,'i').replace(/ß/g,'ss')
      .normalize('NFKD').replace(/[^\\p{L}\\p{N}]/gu,'');
  }
  function todayUtc(){ return new Date().toISOString().slice(0,10); }
  function addDays(dayStr,delta){
    const [y,m,d]=dayStr.split('-').map(Number);
    return new Date(Date.UTC(y,m-1,d+delta)).toISOString().slice(0,10);
  }
  function tomorrowUtc(){ return addDays(todayUtc(),1); }
  function esc(s){
    return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function validText(t){
    return typeof t==='string' && t.trim().length>0 && t.length<=64 && !SAFE_RE.test(t) && foldText(t).length>0;
  }

  function loadLedger(){
    const base = BOOT.initialApprovals || { schema: SCHEMA, appendOnly: true, updatedAt: new Date().toISOString(), entries: [] };
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (saved && saved.schema === SCHEMA && Array.isArray(saved.entries) && saved.entries.length >= base.entries.length) {
        return saved;
      }
    } catch {}
    return base;
  }
  function saveLedger(){
    ledger.updatedAt = new Date().toISOString();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(ledger)); } catch {}
  }

  let ledger = loadLedger();
  const queueKey = 'witlands.editorial.queue.v1.' + BOOT.queueRevision;
  const queueDecisions = Object.create(null);
  function queueWarning(){
    document.getElementById('queueStatus').textContent = 'Storage unavailable. Export queue status before closing this tab.';
  }
  try {
    const saved = JSON.parse(localStorage.getItem(queueKey) || '{}');
    for (const {id} of REPORT.reviewItems) {
      const mark = saved[id];
      if (mark === 'needs_followup' || mark === 'reviewed') queueDecisions[id] = mark;
    }
  } catch { queueWarning(); }
  document.getElementById('exportQueue').onclick = ()=>{
    const entries = REPORT.reviewItems.map(({id,game,category,locale,days})=>({
      id,game,category,locale,days,status:queueDecisions[id] || 'open'
    }));
    downloadJson('queue-'+REPORT.startDay+'.json',{
      schema:'witlands.review-queue.v1',revision:BOOT.queueRevision,startDay:REPORT.startDay,endDay:REPORT.endDay,entries
    });
  };
  let disputeNotices = {}; // dispute.key -> { ok: boolean, text: string }
  let disputes = [];
  let rejectedDisputes = [];
  let revealedDay = null;
  let selectedDay = REPORT.startDay;

  function buildExact(promptId){
    const p = ROSTER[promptId];
    const exact = new Map();
    if (!p) return exact;
    for (const a of p.answers) {
      for (const f of a.folded) {
        exact.set(f, exact.has(f) && exact.get(f) !== a.qid ? null : a.qid);
      }
    }
    return exact;
  }

  function validateEntry(e, existingIds){
    const errs = [];
    if (!e || typeof e !== 'object') return ['Entry not an object'];
    if (!e.id || !/^[a-z0-9][a-z0-9_-]{3,63}$/i.test(e.id)) errs.push('Invalid id');
    if (!LOCALES.includes(e.locale)) errs.push('Invalid locale');
    if (!validText(e.text)) errs.push('Invalid text');
    else if (e.folded !== foldText(e.text.trim())) errs.push('folded mismatch');
    if (!DAY_RE.test(e.effectiveFromUtc)) errs.push('Bad effectiveFromUtc');
    else {
      const rDay = new Date(e.reviewedAt).toISOString().slice(0,10);
      if (e.effectiveFromUtc <= rDay) errs.push('effectiveFromUtc must be tomorrow UTC or later ('+e.effectiveFromUtc+' <= '+rDay+')');
    }
    if (e.game === 'nobody') {
      const p = ROSTER[e.prompt];
      if (!p) errs.push('Unknown prompt: '+e.prompt);
      else {
        const qids = new Set(p.answers.map(a=>a.qid));
        const exact = buildExact(e.prompt);
        if (e.action === 'approve_alias') {
          if (!QID_RE.test(e.targetQid||'') || !qids.has(e.targetQid)) errs.push('targetQid missing from prompt');
          if (GUARDED.includes(e.folded)) errs.push('Guarded ambiguous token');
          const owner = exact.get(e.folded);
          if (owner === null || (owner && owner !== e.targetQid)) errs.push('Cross-QID collision');
        } else if (e.action === 'approve_new') {
          if (!QID_RE.test(e.targetQid||'') || qids.has(e.targetQid)) errs.push('approve_new requires unused QID');
          if (GUARDED.includes(e.folded) || exact.has(e.folded)) errs.push('Token already exists or guarded');
          if (!e.names || LOCALES.some(l=>!validText(e.names[l]))) errs.push('Missing localized names');
        } else if (e.action === 'revoke') {
          if (!e.supersedesId || !existingIds.has(e.supersedesId)) errs.push('revoke must reference earlier id');
        }
      }
    }
    return errs;
  }

  function validateLedgerDoc(doc){
    const errs = [];
    if (!doc || doc.schema !== SCHEMA) errs.push('Bad schema');
    if (doc.appendOnly !== true) errs.push('appendOnly must be true');
    if (!Array.isArray(doc.entries)) return { valid: false, errors: ['entries not array'] };
    const seen = new Set();
    doc.entries.forEach((e,i)=>{
      for (const m of validateEntry(e, seen)) errs.push('#'+i+': '+m);
      if (seen.has(e.id)) errs.push('#'+i+': duplicate id '+e.id);
      seen.add(e.id);
    });
    return { valid: errs.length === 0, errors: errs };
  }

  function appendEntry(entry){
    const seen = new Set(ledger.entries.map(e=>e.id));
    const errs = validateEntry(entry, seen);
    if (errs.length > 0) return { ok: false, errors: errs };
    ledger.entries.push(entry);
    saveLedger();
    renderAll();
    return { ok: true };
  }

  function nextId(){
    const day = todayUtc().replace(/-/g,'');
    return 'apr-' + day + '-' + String(ledger.entries.length + 1).padStart(4,'0');
  }

  function downloadJson(filename, obj){
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url), 1000);
  }

  function importDisputesArray(arr){
    const dedup = new Map();
    const rej = [];
    if (!Array.isArray(arr)) {
      rejectedDisputes = [{ index: -1, reason: 'Expected JSON array' }];
      disputes = [];
      return;
    }
    arr.forEach((it, idx)=>{
      if (!it || typeof it !== 'object') { rej.push({ index: idx, reason: 'Not object' }); return; }
      if ('edition' in it || 'variant' in it || String(it.prompt).startsWith('d1.')) {
        rej.push({ index: idx, reason: 'Use the Discovery review tool for edition reports' }); return;
      }
      if (!ROSTER[it.prompt]) { rej.push({ index: idx, reason: 'Unknown prompt: '+String(it.prompt) }); return; }
      if (!LOCALES.includes(it.locale)) { rej.push({ index: idx, reason: 'Bad locale: '+String(it.locale) }); return; }
      if (!validText(it.text)) { rej.push({ index: idx, reason: 'Invalid text: '+String(it.text) }); return; }
      const f = foldText(it.text.trim());
      const exact = buildExact(it.prompt);
      const owner = exact.has(f) ? exact.get(f) : undefined;
      const key = it.prompt+'|'+it.locale+'|'+f;
      if (dedup.has(key)) {
        dedup.get(key).count += 1;
        dedup.get(key).time = Math.max(dedup.get(key).time, Number(it.time)||0);
      } else {
        dedup.set(key, {
          key, prompt: it.prompt, text: it.text.trim(), folded: f, locale: it.locale,
          time: Number(it.time)||Date.now(), count: 1,
          matchStatus: owner === undefined ? (GUARDED.includes(f) ? 'guarded' : 'unmatched') : owner === null ? 'collision' : 'already_accepted',
          matchedQid: typeof owner === 'string' ? owner : null,
        });
      }
    });
    disputes = [...dedup.values()].sort((a,b)=>b.count-a.count||b.time-a.time);
    rejectedDisputes = rej;
  }

  function renderKpis(){
    const s = REPORT.summary;
    const rev = new Set(ledger.entries.filter(e=>e.action==='revoke').map(e=>e.supersedesId));
    const tmr = tomorrowUtc();
    const activeTomorrow = ledger.entries.filter(e=>(e.action==='approve_alias'||e.action==='approve_new')&&e.effectiveFromUtc>=tmr&&!rev.has(e.id)).length;
    const el = document.getElementById('kpis');
    document.getElementById('subtitle').textContent = REPORT.startDay + ' → ' + REPORT.endDay + ' UTC · mode: ' + REPORT.mode + ' · ' + REPORT.difficulty;
    el.innerHTML = [
      ['UTC Days', REPORT.days],
      ['Games Ready', s.availableGames + ' / ' + s.totalGames],
      ['Checks Passed', s.checksPassed + (s.checksFailed ? ' ('+s.checksFailed+' fail)' : '')],
      ['Review Items', REPORT.reviewItems.length],
      ['Disputes Loaded', disputes.length],
      ['Tomorrow+ Active', activeTomorrow],
    ].map(([l,v])=>'<div class="kpi"><div class="lbl">'+esc(l)+'</div><div class="val">'+esc(v)+'</div></div>').join('');
  }

  function renderQueue(){
    const g = document.getElementById('qGame').value;
    const loc = document.getElementById('qLocale').value;
    const sev = document.getElementById('qSev').value;
    const st = document.getElementById('qStatus').value;
    const q = foldText(document.getElementById('qSearch').value);

    const rows = REPORT.reviewItems.filter(it=>{
      const status = queueDecisions[it.id] || 'open';
      if (g !== 'all' && it.game !== g) return false;
      if (loc !== 'all' && it.locale !== 'all' && it.locale !== loc) return false;
      if (sev !== 'all' && it.severity !== sev) return false;
      if (st === 'open' && status !== 'open') return false;
      if (st === 'needs_followup' && status !== 'needs_followup') return false;
      if (st === 'reviewed' && status !== 'reviewed') return false;
      if (q) {
        const hay = foldText([it.title,it.detail,it.promptId,it.game,it.category,...(it.days||[])].join(' '));
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const host = document.getElementById('queueList');
    if (rows.length === 0) {
      host.innerHTML = '<div class="notice">No review items match the active filters.</div>';
      return;
    }
    host.innerHTML = rows.map(it=>{
      const stLabel = queueDecisions[it.id] || 'open';
      const plays = it.category === 'digraph-check' && it.evidence?.plays;
      const detail = plays
        ? '<div class="meta plays">'+plays.map(p=>'<span>'+esc(p.day)+' · <b>'+esc(p.word)+'</b></span>').join('')+'</div>'
        : '<div class="meta">'+esc(it.detail)+'</div>';
      const days = plays ? plays.length+(plays.length===1?' appearance':' appearances') :
        'Days: '+esc((it.days||[]).slice(0,4).join(', '))+(it.days?.length>4?' (+'+(it.days.length-4)+' more)':'');
      return '<div class="card">' +
        '<div class="row" style="justify-content:space-between;">' +
          '<div class="row">' +
            '<span class="badge sev-'+esc(it.severity)+'">'+esc(it.severity)+'</span>' +
            '<strong>'+esc(it.title)+'</strong>' +
          '</div>' +
          '<span class="sub">'+esc(it.game)+' · '+esc(it.locale)+' · '+esc(stLabel)+'</span>' +
        '</div>' +
        detail +
        '<div class="row" style="justify-content:space-between;">' +
          '<span class="sub">'+days+'</span>' +
          '<div class="row">' +
            (stLabel==='open'?'':'<button type="button" data-qact="open" data-qid="'+esc(it.id)+'">Reopen</button>') +
            (stLabel==='needs_followup'?'':'<button type="button" data-qact="followup" data-qid="'+esc(it.id)+'">Needs follow-up</button>') +
            (stLabel==='reviewed'?'':'<button type="button" class="mint" data-qact="reviewed" data-qid="'+esc(it.id)+'">Reviewed OK</button>') +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
    host.querySelectorAll('[data-qact]').forEach(btn=>{
      btn.onclick = ()=>{
        const id = btn.getAttribute('data-qid');
        const act = btn.getAttribute('data-qact');
        if (act === 'open') delete queueDecisions[id];
        else queueDecisions[id] = act === 'followup' ? 'needs_followup' : 'reviewed';
        try { localStorage.setItem(queueKey, JSON.stringify(queueDecisions)); }
        catch { queueWarning(); }
        renderQueue();
      };
    });
  }

  function renderDisputes(){
    const rejEl = document.getElementById('disputeRejected');
    rejEl.innerHTML = rejectedDisputes.length
      ? '<div class="notice err"><strong>'+rejectedDisputes.length+' rejected row(s):</strong> '+esc(rejectedDisputes.map(r=>r.reason).join(' · '))+'</div>'
      : '';
    const host = document.getElementById('disputesList');
    if (disputes.length === 0) {
      host.innerHTML = '<div class="notice">No disputes loaded yet. Import from <code>localStorage["witlands.disputes.1"]</code> or paste JSON above.</div>';
      return;
    }
    const tmr = tomorrowUtc();
    host.innerHTML = disputes.map((d,i)=>{
      const p = ROSTER[d.prompt];
      const candidates = p ? p.answers.slice(0,8) : [];
      const chips = candidates.map(a=>'<span class="chip" data-fill-qid="'+i+'" data-qid="'+esc(a.qid)+'">'+esc(a.qid)+' · '+esc(a[d.locale]||a.en)+'</span>').join('');
      const stCls = d.matchStatus === 'already_accepted' ? 'st-ok' : d.matchStatus === 'unmatched' ? 'sev-editorial' : 'sev-warning';
      return '<div class="card" id="dispute-'+i+'">' +
        '<div class="row" style="justify-content:space-between;">' +
          '<div class="row"><strong>'+esc(d.text)+'</strong><span class="badge '+stCls+'">'+esc(d.matchStatus)+'</span><span class="sub">'+esc(d.prompt)+' · '+esc(d.locale)+' · ×'+d.count+'</span></div>' +
          '<span class="sub">folded: <code>'+esc(d.folded)+'</code></span>' +
        '</div>' +
        '<div class="meta">'+esc(p?.question?.[d.locale]||'')+'</div>' +
        '<div>'+chips+'</div>' +
        '<div class="form-grid">' +
          '<div class="field"><label>Action</label><select data-f="action" data-i="'+i+'">' +
            '<option value="approve_alias">approve_alias</option>' +
            '<option value="approve_new">approve_new</option>' +
            '<option value="needs_followup">needs_followup</option>' +
            '<option value="reject">reject</option>' +
          '</select></div>' +
          '<div class="field"><label>Target QID</label><input data-f="targetQid" data-i="'+i+'" value="'+esc(d.matchedQid||'')+'" placeholder="e.g. Q17592"></div>' +
          '<div class="field"><label>Effective UTC (tomorrow+)</label><input data-f="eff" data-i="'+i+'" type="date" min="'+tmr+'" value="'+tmr+'"></div>' +
          '<div class="field"><label>Reviewer</label><input data-f="reviewer" data-i="'+i+'" value="editor"></div>' +
          '<div class="field"><label>Note / Reject reason</label><input data-f="note" data-i="'+i+'" placeholder="Optional note or out_of_scope"></div>' +
        '</div>' +
        '<div class="row" style="margin-top:8px;">' +
          '<button type="button" class="primary" data-record="'+i+'">Append Decision</button>' +
          (disputeNotices[d.key]
            ? '<span class="sub" id="dmsg-'+i+'" style="color:'+(disputeNotices[d.key].ok?'var(--mint)':'var(--coral)')+';">'+esc(disputeNotices[d.key].text)+'</span>'
            : '<span class="sub" id="dmsg-'+i+'"></span>') +
        '</div>' +
      '</div>';
    }).join('');

    host.querySelectorAll('[data-fill-qid]').forEach(ch=>{
      ch.onclick = ()=>{
        const i = ch.getAttribute('data-fill-qid');
        const input = host.querySelector('[data-f="targetQid"][data-i="'+i+'"]');
        if (input) input.value = ch.getAttribute('data-qid');
      };
    });

    host.querySelectorAll('[data-record]').forEach(btn=>{
      btn.onclick = ()=>{
        const i = Number(btn.getAttribute('data-record'));
        const d = disputes[i];
        const act = host.querySelector('[data-f="action"][data-i="'+i+'"]').value;
        const targetQid = host.querySelector('[data-f="targetQid"][data-i="'+i+'"]').value.trim() || null;
        const eff = host.querySelector('[data-f="eff"][data-i="'+i+'"]').value;
        const reviewer = host.querySelector('[data-f="reviewer"][data-i="'+i+'"]').value.trim();
        const note = host.querySelector('[data-f="note"][data-i="'+i+'"]').value.trim();
        const msg = document.getElementById('dmsg-'+i);

        const entry = {
          id: nextId(),
          game: 'nobody',
          prompt: d.prompt,
          locale: d.locale,
          action: act,
          text: d.text,
          folded: d.folded,
          targetQid: act === 'approve_alias' || act === 'approve_new' ? targetQid : null,
          names: act === 'approve_new' ? { en: d.text, bs: d.text, hr: d.text, sr: d.text } : undefined,
          prior: act === 'approve_new' ? 0.5 : undefined,
          effectiveFromUtc: eff,
          reviewedAt: new Date().toISOString(),
          reviewer,
          source: 'dispute',
          disputeTime: d.time,
          reason: act === 'reject' ? (note || 'out_of_scope') : null,
          note,
          supersedesId: null,
        };
        const res = appendEntry(entry);
        if (!res.ok) {
          disputeNotices[d.key] = { ok: false, text: 'Blocked: ' + res.errors.join(' · ') };
          msg.style.color = 'var(--coral)';
          msg.textContent = disputeNotices[d.key].text;
        } else {
          disputeNotices[d.key] = { ok: true, text: 'Appended ' + entry.id + ' (effective ' + entry.effectiveFromUtc + ')' };
          renderDisputes();
        }
      };
    });
  }

  function renderCalendar(){
    const filt = document.getElementById('calFilter').value;
    const q = document.getElementById('calSearch').value.trim();
    const grid = document.getElementById('calGrid');
    const items = REPORT.schedule.filter(s=>{
      if (q && !s.day.includes(q)) return false;
      if (filt === 'pending' && Object.values(s.games).every(g=>g.available)) return false;
      return true;
    });
    grid.innerHTML = items.map(s=>{
      const dots = Object.entries(s.games).map(([id,g])=>{
        const cls = !g.available ? 'pending' : g.verified ? '' : 'fail';
        return '<span class="dot '+cls+'" title="'+esc(id+': '+(g.available?(g.verified?'ok':'fail'):'pending'))+'"></span>';
      }).join('');
      return '<button type="button" class="day-tile" data-day="'+esc(s.day)+'">' +
        '<div class="d">'+esc(s.day)+'</div><div class="sub">Day '+(s.dayIndex+1)+'</div><div class="dots">'+dots+'</div></button>';
    }).join('');
    grid.querySelectorAll('[data-day]').forEach(btn=>{
      btn.onclick = ()=>{
        selectedDay = btn.getAttribute('data-day');
        revealedDay = null;
        renderDrawer();
      };
    });
    renderDrawer();
  }

  function renderDrawer(){
    const drawer = document.getElementById('calDrawer');
    if (!selectedDay) { drawer.style.display = 'none'; return; }
    drawer.style.display = 'block';
    const sched = REPORT.schedule.find(s=>s.day===selectedDay);
    const det = REPORT.dailyDetails[selectedDay] || {};
    const isOpen = revealedDay === selectedDay;
    const seedLines = Object.entries(sched.games).map(([g,v])=>'<div><code>'+esc(g)+'</code> seed <strong>'+esc(v.seed)+'</strong> · <span class="badge '+(v.available?(v.verified?'st-ok':'st-err'):'st-pend')+'">'+(v.available?(v.verified?'ok':'fail'):'pending')+'</span></div>').join('');
    drawer.innerHTML =
      '<div class="row" style="justify-content:space-between;">' +
        '<strong>'+esc(selectedDay)+' (UTC Day '+(sched.dayIndex+1)+')</strong>' +
        '<button type="button" class="primary" id="btnRevealDay">'+(isOpen?'Hide editorial answers':'Reveal editorial answers')+'</button>' +
      '</div>' +
      '<div class="form-grid" style="margin-top:8px;">'+seedLines+'</div>' +
      (isOpen ? '<pre class="json">'+esc(JSON.stringify(det, null, 2))+'</pre>' : '<div class="notice">Editorial answers hidden by spoiler guard. Click "Reveal editorial answers" to inspect generated content.</div>');
    document.getElementById('btnRevealDay').onclick = ()=>{
      revealedDay = isOpen ? null : selectedDay;
      renderDrawer();
    };
  }

  function renderApprovals(){
    const tbody = document.getElementById('ledgerBody');
    const rev = new Set(ledger.entries.filter(e=>e.action==='revoke').map(e=>e.supersedesId));
    if (ledger.entries.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="color:var(--muted);">No decisions recorded yet. Append-only ledger is ready.</td></tr>';
      return;
    }
    tbody.innerHTML = ledger.entries.map(e=>{
      const isRevoked = rev.has(e.id);
      const canRevoke = (e.action==='approve_alias'||e.action==='approve_new') && !isRevoked;
      return '<tr>' +
        '<td><code>'+esc(e.id)+'</code>'+(isRevoked?'<br><span class="badge st-err">revoked</span>':'')+'</td>' +
        '<td>'+esc(e.action)+'</td>' +
        '<td>'+esc(e.prompt)+' · '+esc(e.locale)+'</td>' +
        '<td>'+esc(e.text)+'<br><span class="sub">'+esc(e.folded)+'</span></td>' +
        '<td>'+esc(e.targetQid||'—')+'</td>' +
        '<td>'+esc(e.effectiveFromUtc)+'</td>' +
        '<td>'+esc(e.reviewer)+'<br><span class="sub">'+esc(e.note||e.reason||'')+'</span></td>' +
        '<td>'+(canRevoke?'<button type="button" class="danger" data-revoke="'+esc(e.id)+'">Revoke</button>':'—')+'</td>' +
      '</tr>';
    }).join('');
    tbody.querySelectorAll('[data-revoke]').forEach(btn=>{
      btn.onclick = ()=>{
        const targetId = btn.getAttribute('data-revoke');
        const orig = ledger.entries.find(e=>e.id===targetId);
        if (!orig) return;
        appendEntry({
          id: nextId(),
          game: orig.game,
          prompt: orig.prompt,
          locale: orig.locale,
          action: 'revoke',
          text: orig.text,
          folded: orig.folded,
          targetQid: null,
          effectiveFromUtc: tomorrowUtc(),
          reviewedAt: new Date().toISOString(),
          reviewer: 'editor',
          source: 'editorial',
          note: 'Revokes ' + targetId,
          supersedesId: targetId,
        });
      };
    });
  }

  function renderAll(){ renderKpis(); renderQueue(); renderDisputes(); renderCalendar(); renderApprovals(); }

  // Fill game filter dropdown
  const qGame = document.getElementById('qGame');
  Object.keys(REPORT.modules).forEach(id=>{
    const opt = document.createElement('option'); opt.value = id; opt.textContent = id; qGame.appendChild(opt);
  });

  // Tab switching
  document.querySelectorAll('button.tab').forEach(btn=>{
    btn.onclick = ()=>{
      document.querySelectorAll('button.tab').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('panel-'+btn.getAttribute('data-tab')).classList.add('active');
    };
  });

  document.getElementById('themeToggle').onclick = ()=>{
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
    document.getElementById('themeToggle').textContent = isDark ? 'Dark mode' : 'Light mode';
  };

  // Rebuilding on search blur replaces the pressed element before click.
  document.getElementById('qSearch').addEventListener('input', renderQueue);
  ['qGame','qLocale','qSev','qStatus'].forEach(id=>{
    document.getElementById(id).addEventListener('change', renderQueue);
  });
  document.getElementById('calFilter').onchange = renderCalendar;
  document.getElementById('calSearch').oninput = renderCalendar;

  document.getElementById('btnImportStorage').onclick = ()=>{
    const status = document.getElementById('disputeImportStatus');
    try {
      const raw = localStorage.getItem(DISPUTE_KEY);
      if (!raw) { status.textContent = 'localStorage["'+DISPUTE_KEY+'"] is empty.'; return; }
      importDisputesArray(JSON.parse(raw));
      status.textContent = 'Imported ' + disputes.length + ' valid, ' + rejectedDisputes.length + ' rejected.';
      renderAll();
    } catch (e) { status.textContent = 'Error: ' + e.message; }
  };

  document.getElementById('btnImportPaste').onclick = ()=>{
    const status = document.getElementById('disputeImportStatus');
    try {
      importDisputesArray(JSON.parse(document.getElementById('disputeInput').value));
      status.textContent = 'Imported ' + disputes.length + ' valid, ' + rejectedDisputes.length + ' rejected.';
      renderAll();
    } catch (e) { status.textContent = 'Invalid JSON: ' + e.message; }
  };

  document.getElementById('disputeFile').onchange = async (ev)=>{
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      importDisputesArray(JSON.parse(await file.text()));
      document.getElementById('disputeImportStatus').textContent = 'Loaded ' + file.name + ': ' + disputes.length + ' valid.';
      renderAll();
    } catch (e) { document.getElementById('disputeImportStatus').textContent = 'Error: ' + e.message; }
  };

  document.getElementById('btnLoadSample').onclick = ()=>{
    importDisputesArray([
      { prompt: 'flightless', text: 'Southern cassowary', locale: 'en', time: Date.now() - 3600000 },
      { prompt: 'kitchen', text: 'кашичица', locale: 'sr', time: Date.now() - 1800000 },
      { prompt: 'instruments', text: 'diple', locale: 'hr', time: Date.now() - 900000 },
    ]);
    document.getElementById('disputeImportStatus').textContent = 'Loaded clearly labeled local sample fixture (3 rows).';
    renderAll();
  };

  document.getElementById('btnValidateLedger').onclick = ()=>{
    const res = validateLedgerDoc(ledger);
    document.getElementById('ledgerStatus').innerHTML = res.valid
      ? '<div class="notice ok">Valid append-only ledger ('+ledger.entries.length+' entries).</div>'
      : '<div class="notice err">'+esc(res.errors.join(' · '))+'</div>';
  };

  document.getElementById('btnExportTomorrow').onclick = ()=>{
    const tmr = tomorrowUtc();
    const rev = new Set(ledger.entries.filter(e=>e.action==='revoke').map(e=>e.supersedesId));
    const entries = ledger.entries.filter(e=>(e.action==='approve_alias'||e.action==='approve_new')&&e.effectiveFromUtc>=tmr&&!rev.has(e.id));
    const payload = { schema: SCHEMA, appendOnly: true, effectiveFloorUtc: tmr, updatedAt: new Date().toISOString(), entries };
    downloadJson('witlands-approvals-from-' + tmr + '.json', payload);
    document.getElementById('ledgerStatus').innerHTML = '<div class="notice ok">Exported '+entries.length+' approval(s) effective '+tmr+'+.</div>';
  };

  document.getElementById('btnExportFull').onclick = ()=>{
    downloadJson('approvals.json', ledger);
    document.getElementById('ledgerStatus').innerHTML = '<div class="notice ok">Exported full append-only ledger ('+ledger.entries.length+' entries).</div>';
  };

  document.getElementById('ledgerFile').onchange = async (ev)=>{
    const file = ev.target.files?.[0];
    if (!file) return;
    const status = document.getElementById('ledgerStatus');
    try {
      const next = JSON.parse(await file.text());
      const v = validateLedgerDoc(next);
      if (!v.valid) { status.innerHTML = '<div class="notice err">'+esc(v.errors.join(' · '))+'</div>'; return; }
      if (next.entries.length < ledger.entries.length || ledger.entries.some((e,i)=>JSON.stringify(e)!==JSON.stringify(next.entries[i]))) {
        status.innerHTML = '<div class="notice err">Append-only violation: imported ledger modifies or drops existing entries.</div>';
        return;
      }
      ledger = next;
      saveLedger();
      renderAll();
      status.innerHTML = '<div class="notice ok">Imported '+ledger.entries.length+' entries cleanly.</div>';
    } catch (e) { status.innerHTML = '<div class="notice err">Invalid JSON: '+esc(e.message)+'</div>'; }
  };

  renderAll();
})();
</script>
</body>
</html>
`
}

async function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const outDir = path.join(repoRoot, 'content', 'calendar')
  await mkdir(outDir, { recursive: true })

  const { manifest, report, promptIndex } = await buildCalendar({ startDay: START_DAY, days: CALENDAR_DAYS, repoRoot })

  const approvalsPath = path.join(outDir, 'approvals.json')
  let approvals
  if (existsSync(approvalsPath)) {
    approvals = JSON.parse(await readFile(approvalsPath, 'utf8'))
    const check = validateApprovalsDoc(approvals, { promptIndex })
    if (!check.valid) {
      throw new Error(`Existing approvals.json invalid: ${check.errors.join('; ')}`)
    }
  } else {
    approvals = {
      schema: APPROVALS_SCHEMA,
      appendOnly: true,
      updatedAt: new Date().toISOString(),
      entries: [],
    }
    await writeFile(approvalsPath, JSON.stringify(approvals, null, 2) + '\n')
  }

  await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  await writeFile(path.join(outDir, 'review-report.json'), JSON.stringify(report, null, 2) + '\n')
  await writeFile(path.join(outDir, 'review.html'), renderReviewHtml(report, approvals))

  console.log('Generated 90-day Witlands editorial calendar:')
  console.log(`  Span: ${manifest.startDay} .. ${manifest.endDay} (${manifest.days} UTC days)`)
  console.log(`  Games available: ${report.summary.availableGames}/${report.summary.totalGames} (${report.summary.pendingGames} pending)`)
  console.log(`  Checks passed: ${report.summary.checksPassed}, failed: ${report.summary.checksFailed}`)
  console.log(`  Review items queued: ${report.summary.reviewItems}`)
  for (const [id, m] of Object.entries(manifest.modules)) {
    console.log(`    - ${id}: ${m.status} (passed=${m.checksPassed}, failed=${m.checksFailed})`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
