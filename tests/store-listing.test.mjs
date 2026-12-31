import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname, join} from 'node:path'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'store', 'listing')
const copy = JSON.parse(readFileSync(join(dir, 'copy.json'), 'utf8'))
const notes = readFileSync(join(dir, 'review-notes.txt'), 'utf8')
const readme = readFileSync(join(dir, 'README.md'), 'utf8')
const len = s => [...s].length
const bytes = s => Buffer.byteLength(s, 'utf8')
const locales = Object.entries(copy.locales)

// Limits re-checked against Apple and Google primary pages on 31 December 2026.
const L = {nameMin: 2, name: 30, subtitle: 30, promo: 170, short: 80, long: 4000, keywordBytes: 100, notesBytes: 4000}

test('four locales present', () => assert.deepEqual(Object.keys(copy.locales), ['en', 'bs', 'hr', 'sr']))

test('name limits', () => {
  assert.ok(len(copy.app.name) >= L.nameMin && len(copy.app.name) <= L.name)
})

for (const [id, c] of locales) {
  test(`${id}: text limits`, () => {
    assert.ok(len(c.subtitle) > 0 && len(c.subtitle) <= L.subtitle, `subtitle ${len(c.subtitle)}`)
    assert.ok(len(c.promo) > 0 && len(c.promo) <= L.promo, `promo ${len(c.promo)}`)
    assert.ok(len(c.short) > 0 && len(c.short) <= L.short, `short ${len(c.short)}`)
    assert.ok(len(c.long) > 0 && len(c.long) <= L.long, `long ${len(c.long)}`)
  })
  test(`${id}: plain text, no markup, no placeholder`, () => {
    for (const f of ['subtitle', 'promo', 'short', 'long']) {
      assert.ok(!/<[a-z\/][^>]*>/i.test(c[f]), `${f} has HTML`)
      assert.ok(!/lorem|todo|tbd|\[pending\]|https?:\/\//i.test(c[f]), `${f} placeholder or URL`)
      assert.equal(c[f], c[f].trim(), `${f} has edge whitespace`)
    }
  })
  test(`${id}: storeUse says what each store supports`, () => {
    assert.ok(c.storeUse.apple && c.storeUse.google)
  })
  test(`${id}: script`, () => {
    const cyr = /[Ѐ-ӿ]/, lat = /[A-Za-z]/
    const text = `${c.subtitle}${c.promo}${c.short}`
    if (id === 'sr') assert.ok(cyr.test(text) && !/[čćžšđ]/i.test(text), 'sr must be Cyrillic')
    else assert.ok(lat.test(text) && !cyr.test(text), `${id} must be Latin`)
  })
  test(`${id}: no unsupported claims in main copy`, () => {
    const all = `${c.promo} ${c.short} ${c.long}`.toLowerCase().replace('personal best', '')
    for (const bad of ['prijatelj', 'пријатељ', 'friend', 'purchase', 'kupovin', 'куповин', 'free', 'besplatn', 'бесплатн', '#1', 'best', 'award'])
      assert.ok(!all.includes(bad), `held-back or superlative term "${bad}"`)
  })
}

test('Apple keywords: only en and hr, byte limit, format, no name duplicate', () => {
  for (const [id, c] of locales) {
    if (id === 'bs' || id === 'sr') { assert.equal(c.keywords, null, `${id} is not an Apple locale`); continue }
    const k = c.keywords
    assert.ok(bytes(k) <= L.keywordBytes, `${id} keywords ${bytes(k)} bytes`)
    assert.ok(!/\s|,,|^,|,$/.test(k), 'no spaces, empty items or edge commas')
    const items = k.split(',')
    assert.equal(new Set(items.map(s => s.toLowerCase())).size, items.length, 'duplicates')
    for (const w of items) {
      assert.ok(len(w) > 2, `"${w}" too short`)
      assert.ok(!w.toLowerCase().includes(copy.app.name.toLowerCase()), 'name duplicated')
    }
  }
})

test('Apple review notes within 4000 bytes, flags every open item, no secrets', () => {
  assert.ok(bytes(notes) <= L.notesBytes, `${bytes(notes)} bytes`)
  assert.ok((notes.match(/\[PENDING/g) || []).length >= 4)
  assert.ok(!/password\s*[:=]|api[_ -]?key\s*[:=]|sk_|eyJ[A-Za-z0-9]/i.test(notes))
  assert.ok(!/https?:\/\//.test(notes), 'no invented URLs')
})

test('copy states what the build does, matching README/PLAY sources', () => {
  const root = join(dir, '..', '..')
  const play = readFileSync(join(root, 'README.md'), 'utf8')
  assert.match(play, /opens eight games/)
  assert.match(play, /six realms/)
  for (const g of ['Nobody Said That', 'Lockpick', 'One Line', 'Touchdown', 'Lasso', 'Perfect', 'Top That'])
    for (const [id, c] of locales) assert.ok(c.long.includes(g), `${id} misses ${g}`)
  const app = readFileSync(join(root, 'src', 'Arcade.tsx'), 'utf8')
  assert.match(app, /\['en','bs','hr','sr'\]/)
})

test('app.json permissions agree with the review-notes claims', () => {
  const root = join(dir, '..', '..')
  const cfg = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo
  assert.ok(cfg.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'))
  const deps = Object.keys(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies)
  for (const d of deps) assert.ok(!/ads|admob|facebook|firebase|adjust|appsflyer|sentry|amplitude|mixpanel|location|camera|contacts|image-picker/.test(d), `unexpected SDK ${d}`)
})

test('README keeps required sections and official URLs', () => {
  for (const h of ['Languages', 'Field checklist', 'Account deletion', 'privacy and data flow', 'Third-party SDKs', 'Age and audience', 'Blockers', 'Claims register'])
    assert.ok(readme.includes(h), `missing section ${h}`)
  const urls = readme.match(/https:\/\/[^\s)]+/g) || []
  assert.ok(urls.length >= 8)
  for (const u of urls) assert.ok(/^https:\/\/(developer\.apple\.com|support\.google\.com|docs\.expo\.dev)\//.test(u), `non-official URL ${u}`)
  assert.ok(existsSync(join(dir, 'copy.json')))
})
