// Live register (tools/quality-register.mjs) against the real checkout. Asserts structure, not current content,
// so it holds before or after later commits and needs no uncommitted file.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {COLUMNS, FAMILIES, NOT_STARTED, REVIEW, buildLive, toHtml, writeLive} from '../tools/quality-register.mjs'
import {ROOT} from '../tools/studio-build.mjs'
import {parseCsv} from '../tools/studio-core.mjs'

const live = await buildLive(), col = n => COLUMNS.indexOf(n), rows = live.rows

// The published desk deliberately reads HEAD. Check the editor's input separately
// so a bad observation cannot hide behind a previous, valid version of the file.
function verifyPending(checks) {
  const seen = new Set()
  for (const r of checks) {
    assert.ok(r.id && !seen.has(r.id), 'duplicate or absent check id ' + r.id)
    seen.add(r.id)
    assert.match(r.git, /^[a-f0-9]{7,40}$/)
    assert.ok(r.automated?.trim() && r.open_issues?.trim(), 'missing evidence or limits for ' + r.id)
    assert.match(r.evidence, /^tests\//)
    for (const p of [r.evidence, r.docs].flatMap(cell => cell.split('; '))) {
      assert.ok(/^(?:docs\/|tests\/|CHANGELOG)/.test(p) && !p.split('/').includes('..') && existsSync(join(ROOT,p)), 'unavailable evidence for ' + r.id + ' in ' + p)
    }
  }
}
test('pending observations include results, limitations and accessible evidence', () => {
  const current = JSON.parse(readFileSync(join(ROOT, 'docs/quality-checks.json'), 'utf8'))
  verifyPending(current)
  assert.throws(() => verifyPending([{...current[0], open_issues:' '}]), /missing evidence or limits/)
  assert.throws(() => verifyPending([{...current[0], docs:'design-log/lantern-fair/README.md'}]), /unavailable evidence/)
  assert.throws(() => verifyPending([current[0],current[0]]), /duplicate/)
})

test('every frozen id 001-742 appears once, under a durable key, and keys are unique', () => {
  const ids = rows.map(r => r[col('base_id')]).filter(Boolean)
  assert.equal(new Set(ids).size, 742)
  for (let i = 1; i <= 742; i++) assert.ok(rows.some(r => r[col('key')] === 'base:' + String(i).padStart(3, '0')))
  assert.equal(new Set(rows.map(r => r[col('key')])).size, rows.length)
  for (const r of rows) assert.match(r[col('key')], /^(base:\d{3}|asset:|controls:src\/|system:|gap:|check:)/)
})

test('no fabricated results: review columns start Not started, automation is never a pass', () => {
  for (const r of rows) {
    if (r[col('kind')] === 'Check') {
      assert.equal(r[col('device')], NOT_STARTED)
      assert.match(r[col('git')], /^[a-f0-9]{7,40}$/)
      assert.match(r[col('evidence')], /^tests\//)
      assert.ok(r[col('automated')] && r[col('open_issues')])
      continue
    }
    for (const c of REVIEW) assert.equal(r[col(c)], NOT_STARTED)
    assert.ok(r[col('automated')] === NOT_STARTED || /not run here$/.test(r[col('automated')]))
    assert.doesNotMatch(['implemented', 'automated', ...REVIEW, 'open_issues'].map(c => r[col(c)]).join(' '), /\b(passed|pass|verified on device|approved)\b/i)
    assert.ok(r[col('family')] === '' || FAMILIES.includes(r[col('family')]))
  }
})

test('evidence and doc links exist and are tracked repo paths; git cells are short hashes', () => {
  for (const r of rows) for (const c of ['evidence', 'docs']) for (const p of r[col(c)].split('; ')) {
    if (p === NOT_STARTED) continue
    assert.ok(/^(docs|tests)\/|CHANGELOG/i.test(p) && existsSync(join(ROOT, p)), p)
  }
  for (const r of rows) assert.match(r[col('git')], /^([0-9a-f]{7,}|Not in history|)$/)
})

test('no private metadata or absolute paths; HTML is self-contained', () => {
  const all = rows.flat().join('\n') + toHtml(live)
  assert.doesNotMatch(all, /@[a-z0-9-]+\.[a-z]{2,}|[A-Z]:[\/]|\/Users\/|\/home\//i)
  assert.doesNotMatch(toHtml(live), /(src|href)=["']?(https?:)?\/\//i)
})

test('all 48 frozen briefs link to the matching portrait, pet and reaction',()=>{
  const looks=rows.filter(r=>r[col('kind')]==='Look')
  assert.equal(looks.length,48)
  assert.equal(new Set(looks.map(r=>r[col('source')])).size,48)
  for(const family of FAMILIES)assert.equal(looks.filter(r=>r[col('family')]===family).length,8,family)
  for(const look of looks)assert.equal(look[col('implemented')],'Portrait, companion and cheer tracked')
})

test('writes CSV and HTML that round-trip, and two builds agree', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'live-')), out = await writeLive(dir)
  const csv = parseCsv(readFileSync(join(dir, 'live-register.csv'), 'utf8'))
  assert.deepEqual(csv[0], COLUMNS)
  assert.equal(csv.length - 1, out.rows)
  assert.ok(readFileSync(join(dir, 'live-register.html'), 'utf8').includes('Import CSV'))
  rmSync(dir, {recursive: true})
  assert.deepEqual(await buildLive(), live)
})
