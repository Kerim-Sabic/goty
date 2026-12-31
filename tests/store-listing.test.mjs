// Checks the store submission kit against the working tree. Offline and deterministic.
// WITLANDS_ROOT and LISTING_DIR let a draft kit be checked before it replaces store/listing.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {dirname, join, resolve} from 'node:path'

const root = resolve(process.env.WITLANDS_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
const dir = resolve(process.env.LISTING_DIR ?? join(root, 'store', 'listing'))
const source = (...parts) => readFileSync(join(root, ...parts), 'utf8')
const kit = name => readFileSync(join(dir, name), 'utf8')
const copy = JSON.parse(kit('copy.json'))
const decl = JSON.parse(kit('declarations.json'))
const notes = kit('review-notes.txt')
const readme = kit('README.md')
const words = await import(pathToFileURL(join(root, 'packages', 'game-core', 'words.ts')).href)

const len = s => [...s].length
const bytes = s => Buffer.byteLength(s, 'utf8')
const locales = Object.entries(copy.locales)
const column = {en: 0, bs: 1, hr: 2, sr: 3}

// Limits re-checked against Apple and Google primary pages on 31 December 2026.
const L = {nameMin: 2, name: 30, subtitle: 30, promo: 170, short: 80, long: 4000, keywordBytes: 100, notesBytes: 4000}

test('four locales present', () => assert.deepEqual(Object.keys(copy.locales), ['en', 'bs', 'hr', 'sr']))

test('name limits and title rules', () => {
  const name = copy.app.name
  assert.ok(len(name) >= L.nameMin && len(name) <= L.name)
  assert.notEqual(name, name.toUpperCase(), 'Google: no all-caps title')
  assert.ok(!/\p{Extended_Pictographic}/u.test(name), 'Google: no emoji in the title')
})

for (const [id, c] of locales) {
  const fields = ['subtitle', 'promo', 'short', 'long']
  const all = fields.map(f => c[f]).join('\n')

  test(`${id}: text limits`, () => {
    assert.ok(len(c.subtitle) > 0 && len(c.subtitle) <= L.subtitle, `subtitle ${len(c.subtitle)}`)
    assert.ok(len(c.promo) > 0 && len(c.promo) <= L.promo, `promo ${len(c.promo)}`)
    assert.ok(len(c.short) > 0 && len(c.short) <= L.short, `short ${len(c.short)}`)
    assert.ok(len(c.long) > 0 && len(c.long) <= L.long, `long ${len(c.long)}`)
  })

  test(`${id}: plain text, no markup, no placeholder`, () => {
    for (const f of fields) {
      assert.ok(!/<[a-z\/][^>]*>/i.test(c[f]), `${f} has HTML`)
      assert.ok(!/lorem|todo|tbd|\[pending\]|https?:\/\//i.test(c[f]), `${f} placeholder or URL`)
      assert.equal(c[f], c[f].trim(), `${f} has edge whitespace`)
      assert.ok(!/ {2}|\n{3}/.test(c[f]), `${f} has doubled spaces or blank lines`)
    }
  })

  test(`${id}: storeUse says what each store supports`, () => {
    assert.ok(c.storeUse.apple && c.storeUse.google)
    if (id === 'bs' || id === 'sr') assert.match(c.storeUse.apple, /^NOT an App Store Connect locale/)
    if (id === 'bs') assert.match(c.storeUse.google, /^NOT in the Play Console language list/)
  })

  test(`${id}: script`, () => {
    const cyr = /[Ѐ-ӿ]/, lat = /[A-Za-z]/
    const text = `${c.subtitle}${c.promo}${c.short}`
    if (id === 'sr') assert.ok(cyr.test(text) && !/[čćžšđ]/i.test(all), 'sr must be Cyrillic')
    else assert.ok(lat.test(text) && !cyr.test(all), `${id} must be Latin`)
  })

  test(`${id}: store metadata rules`, () => {
    const low = all.toLowerCase()
    // Claims that wait for connected services or verified purchases.
    for (const bad of ['prijatelj', 'пријатељ', 'friend', 'purchase', 'kupovin', 'kupnj', 'куповин', 'subscri', 'pretplat', 'претплат'])
      assert.ok(!low.includes(bad), `held-back term "${bad}"`)
    // Google Metadata policy: ranking, price and promotion claims, emoji. Apple 2.3.7: prices.
    assert.ok(!/#1|\bbest\b|\bfree\b|\bnew\b|\bpopular\b|\baward|editor|\bsale\b|% ?off|[€$£]|besplatn|бесплатн|najbolj|најбољ/i.test(all), 'ranking, price or promotion wording')
    assert.ok(!/\p{Extended_Pictographic}/u.test(all), 'emoji')
    assert.ok(!/\p{Lu}{4,}/u.test(all), 'all-caps word')
    // Apple 2.3.10: no other platforms. Apple 2.3.8: wording reserved for the Kids category.
    assert.ok(!/\b(android|google|apple|iphone|ipad|ios|app store|play store)\b/i.test(all), 'platform name')
    assert.ok(!/for kids|for children|za djecu|za decu|за децу/i.test(all), 'kids wording')
  })

  test(`${id}: uses the names and labels the app shows`, () => {
    const col = column[id]
    const shown = Object.keys(JSON.parse('{' + /titles:Record<GameId,string>=\{([^}]*)\}/.exec(source('src', 'Arcade.tsx'))[1]
      .replace(/(\w+):'([^']*)'/g, '"$2":1') + '}'))
    assert.equal(shown.length, 8, 'the app lists eight games')
    for (const title of shown) {
      const row = words.games.find(g => g[0] === title)
      assert.ok(row, `no translation row for ${title}`)
      assert.ok(c.long.includes(`• ${row[col]}: `), `${id} description misses the game "${row[col]}"`)
    }
    for (const label of ['Calm mode', 'Large text', 'Reduced motion']) {
      const row = words.labels.find(l => l[0] === label)
      assert.ok(row && c.long.includes(row[col]), `${id} description misses the setting "${row?.[col]}"`)
    }
    const stem = s => s.slice(0, -1)
    for (const [list, key] of [[words.games, 'Siege'], [words.labels, 'Settings']]) {
      const row = list.find(l => l[0] === key)
      assert.ok(row && c.long.includes(stem(row[col])), `${id} description misses "${row?.[col]}"`)
    }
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

test('held-back claims name their gate and stay out of the listing', () => {
  assert.ok(copy.heldBack.claims.length >= 3)
  for (const h of copy.heldBack.claims) {
    assert.ok(h.id && h.en && h.gate, 'id, text and gate')
    for (const [, c] of locales) assert.ok(!c.long.includes(h.en))
  }
})

test('Apple review notes within 4000 bytes, flags every open item, no secrets', () => {
  assert.ok(bytes(notes) <= L.notesBytes, `${bytes(notes)} bytes`)
  assert.ok((notes.match(/\[PENDING/g) || []).length >= 5)
  assert.ok(!/password\s*[:=]|api[_ -]?key\s*[:=]|sk_|eyJ[A-Za-z0-9]/i.test(notes))
  assert.ok(!/https?:\/\//.test(notes), 'no invented URLs')
  // The path a reviewer follows uses labels that exist in the app.
  for (const label of ['Settings', 'Save your land', 'Delete account', 'Permanently delete cloud account', 'Calm mode', 'Large text', 'Reduced motion', 'Hero', 'Play']) {
    assert.ok(words.labels.some(l => l[0] === label), `the app has no label "${label}"`)
    assert.ok(notes.includes(label), `review notes miss "${label}"`)
  }
})

test('every feature claim and review-note fact is backed by the named source text', () => {
  assert.ok(decl.claims.length >= 14)
  const facts = [...decl.claims.flatMap(c => c.evidence.map(e => ({...e, of: c.claim}))),
    ...decl.reviewNoteFacts.map(f => ({...f, of: f.fact}))]
  for (const f of facts) assert.ok(source(...f.file.split('/')).includes(f.has), `"${f.of}" lost its evidence in ${f.file}: ${f.has}`)
})

test('what the notes call absent is absent from the app code', () => {
  const files = []
  for (const folder of [['src'], ['packages', 'game-core'], ['modules']]) {
    let names = []
    try { names = readdirSync(join(root, ...folder), {recursive: true}) } catch { continue }
    for (const n of names) if (/\.(ts|tsx|js|mjs)$/.test(n) && !/node_modules/.test(n)) files.push(source(...folder, n))
  }
  assert.ok(files.length > 50, 'app sources were read')
  for (const a of decl.absentFromCode) {
    const found = files.some(text => new RegExp(a.pattern).test(text))
    assert.ok(!found, `${a.what}: pattern ${a.pattern} now appears in the code`)
  }
})

test('the data inventory matches the database migrations and their deletion rules', () => {
  const folder = join(root, 'supabase', 'migrations')
  const sql = readdirSync(folder).filter(n => n.endsWith('.sql')).sort().map(n => readFileSync(join(folder, n), 'utf8')).join('\n')
  const tables = new Map()
  for (const m of sql.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\(([\s\S]*?)\n\)\s*;/gi)) tables.set(m[1], m[2])
  assert.deepEqual(decl.dataInventory.map(d => d.table).sort(), [...tables.keys()].sort(), 'a table was added or removed without updating the inventory')
  for (const d of decl.dataInventory) {
    const body = tables.get(d.table), owned = /references auth\.users\s*\(id\) on delete cascade/i.test(body)
    if (d.erasedBy === 'cascade') assert.ok(owned, `${d.table} no longer cascades from auth.users`)
    else assert.ok(!owned && !/\buuid\b/i.test(body), `${d.table} now holds an account column`)
    assert.ok(d.holds.length > 10)
  }
  assert.ok(decl.dataInventory.some(d => d.erasedBy === 'trigger'))
  assert.match(sql, /create trigger play_user_gone before delete on auth\.users/)
  assert.match(sql, /perform public\.play_forget\(old\.id\)/)
})

test('every dependency is classified and only the two declared SDKs use the network', () => {
  const pkg = JSON.parse(source('package.json'))
  assert.deepEqual(Object.keys(decl.sdks).sort(), Object.keys(pkg.dependencies).sort(), 'classify the new dependency in declarations.json')
  assert.deepEqual(Object.entries(decl.sdks).filter(([, s]) => s.network).map(([n]) => n).sort(), ['@supabase/supabase-js', 'react-native-purchases'])
  for (const d of Object.keys(pkg.dependencies))
    assert.ok(!/ads|admob|facebook|firebase|adjust|appsflyer|sentry|amplitude|mixpanel|posthog|segment|location|camera|contacts|image-picker|tracking/.test(d), `unexpected SDK ${d}`)
})

test('app.json agrees with the permission claims', () => {
  const cfg = JSON.parse(source('app.json')).expo
  assert.ok(cfg.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'))
  assert.equal(cfg.android.allowBackup, false)
  const audio = cfg.plugins.find(p => Array.isArray(p) && p[0] === 'expo-audio')
  assert.equal(audio[1].microphonePermission, false)
  assert.equal(audio[1].recordAudioAndroid, false)
  assert.ok(!JSON.stringify(cfg).match(/NSCameraUsageDescription|NSLocation|NSContactsUsageDescription|NSPhotoLibraryUsageDescription|NSUserTrackingUsageDescription/))
})

test('proposed store answers use the types and purposes the forms offer', () => {
  const appleTypes = ['Name', 'Email Address', 'Phone Number', 'Physical Address', 'Other User Contact Info', 'Health', 'Fitness', 'Payment Info', 'Credit Info', 'Other Financial Info', 'Precise Location', 'Coarse Location', 'Sensitive Info', 'Contacts', 'Emails or Text Messages', 'Photos or Videos', 'Audio Data', 'Gameplay Content', 'Customer Support', 'Other User Content', 'Browsing History', 'Search History', 'User ID', 'Device ID', 'Purchase History', 'Product Interaction', 'Advertising Data', 'Other Usage Data', 'Crash Data', 'Performance Data', 'Other Diagnostic Data', 'Environment Scanning', 'Hands', 'Head', 'Other Data Types']
  const applePurposes = ['Third-Party Advertising', 'Developer’s Advertising or Marketing', 'Analytics', 'Product Personalization', 'App Functionality', 'Other Purposes']
  for (const l of decl.apple.privacyLabels) {
    assert.ok(appleTypes.includes(l.type), `Apple has no data type "${l.type}"`)
    for (const p of l.purposes) assert.ok(applePurposes.includes(p), `Apple has no purpose "${p}"`)
    assert.equal(l.tracking, false)
  }
  const googleTypes = ['Approximate location', 'Precise location', 'Name', 'Email address', 'User IDs', 'Address', 'Phone number', 'Purchase history', 'App interactions', 'In-app search history', 'Installed apps', 'Other user-generated content', 'Other actions', 'Crash logs', 'Diagnostics', 'Other app performance data', 'Device or other IDs']
  const googlePurposes = ['App functionality', 'Analytics', 'Developer communications', 'Advertising or marketing', 'Fraud prevention, security, and compliance', 'Personalization', 'Account management']
  for (const g of decl.google.dataSafety) {
    assert.ok(googleTypes.includes(g.type), `Google has no data type "${g.type}"`)
    for (const p of g.purposes) assert.ok(googlePurposes.includes(p), `Google has no purpose "${p}"`)
    assert.equal(g.shared, false)
  }
  for (const need of ['Email Address', 'User ID', 'Purchase History', 'Gameplay Content', 'Other User Content'])
    assert.ok(decl.apple.privacyLabels.some(l => l.type === need), `Apple proposal misses ${need}`)
  for (const need of ['Email address', 'User IDs', 'Purchase history', 'Other user-generated content'])
    assert.ok(decl.google.dataSafety.some(g => g.type === need), `Google proposal misses ${need}`)
  for (const q of ['User-Generated Content', 'Messaging and Chat', 'Advertising', 'Loot Boxes', 'Cartoon or Fantasy Violence'])
    assert.ok(decl.apple.ageRating[q], `no proposed answer for ${q}`)
})

test('open points in the README still describe the code', () => {
  // Each note is kept only while the code still behaves that way.
  assert.match(source('supabase', 'functions', 'account-delete', 'index.ts'), /accountErasure\(/)
  assert.match(source('server', 'accountErasure.ts'), /REVENUECAT_ERASE_V2/)
  assert.match(readme, /docs\/erasure-gate\.md/)
  if (/privacy&&<Option label="Privacy and data"/.test(source('src', 'Shop.tsx')))
    assert.match(readme, /EXPO_PUBLIC_WEB_URL/)
  if (/!owner\)throw new StoreError/.test(source('src', 'checkout.ts')))
    assert.match(readme, /Purchases need a signed-in account/)
  assert.match(source('packages', 'game-core', 'world.ts'), /phrases=\[/)
  assert.equal(/phrases=\[([^\]]*)\]/.exec(source('packages', 'game-core', 'world.ts'))[1].split(',').length, 10, 'quick chat no longer has ten fixed phrases: update the age answers')
  assert.match(readme, /ten fixed phrases/)
})

test('README keeps required sections and official URLs', () => {
  for (const h of ['Languages', 'Field checklist', 'Store declarations', 'Account deletion', 'privacy and data flow', 'Third-party SDKs', 'Age and audience', 'Blockers', 'Claims register'])
    assert.ok(readme.includes(h), `missing section ${h}`)
  const urls = readme.match(/https:\/\/[^\s)]+/g) || []
  assert.ok(urls.length >= 25)
  for (const u of urls) assert.ok(/^https:\/\/(developer\.apple\.com|support\.google\.com|developer\.android\.com|docs\.expo\.dev|www\.revenuecat\.com\/docs)\//.test(u), `non-official URL ${u}`)
  for (const file of ['copy.json', 'declarations.json', 'review-notes.txt']) assert.ok(readme.includes(`](${file})`), `README does not link ${file}`)
})
