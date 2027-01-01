// Live companion to the frozen review register (ids 001–742, tools/studio-build.mjs). Local, read-only git.
//   node tools/quality-register.mjs [outDir=.cache/quality/lead/live]
// Writes live-register.csv and live-register.html (self-contained, editable review cells, CSV download).
// File references can never promote a row to verified. Only separate, curated
// check records carry results from the specific revisions in the evidence log.
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {basename, join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {ROOT, ISLANDS, buildRegister} from './studio-build.mjs'
import {toCsv} from './studio-core.mjs'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {renderDesk} from './quality-desk.mjs'
export const toHtml=live=>renderDesk(live,COLUMNS,REVIEW)

export const NOT_STARTED = 'Not started'
export const REVIEW = ['visual', 'audio', 'performance', 'a11y', 'device']
export const COLUMNS = ['key', 'base_id', 'kind', 'family', 'name', 'source', 'alias', 'implemented', 'automated',
  ...REVIEW, 'open_issues', 'evidence', 'docs', 'git', 'notes']
export const FAMILIES = ISLANDS.map(n => n.toLowerCase().replace(/ /g, '-'))
// Art key prefixes that differ from the family name. Kept as they are; the alias column says which family they mean.
export const FROZEN_ALIASES = {'meridian-wear': 'Meridian', 'sunken-wear': 'Sunken Crown'}

const git = root => (...a) => execFileSync('git', a, {cwd: root, encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe']})
const aliasOf = text => { const hit = Object.entries(FROZEN_ALIASES).find(([k]) => text.includes(k + '/')); return hit ? 'Key prefix ' + hit[0] + ' = family ' + hit[1] : '' }
const isFile = p => /\/[^/]+\.[a-z0-9]+$/i.test(p ?? '')
const familyOf = text => FAMILIES.find(f => text.toLowerCase().replaceAll(' ','-').includes(f)) ?? (Object.entries(FROZEN_ALIASES).find(([k]) => text.includes(k))?.[1].toLowerCase().replace(/ /g, '-') ?? '')
const kindOf = p => /\.(png|jpe?g|webp|gif|svg)$/i.test(p) ? 'Art' : /\.(mp3|wav|ogg|m4a|aac)$/i.test(p) ? (/music|score|theme/i.test(p) ? 'Music' : 'SFX') : 'Asset'

// Pin the family of source files used for name matching to one commit. A
// concurrent edit or git add cannot change the evidence during this scan.
function snapshot(root, head) {
  const paths = git(root)('ls-tree', '-r', '-z', '--name-only', head).split('\0').filter(Boolean)
  const tracked = new Set(paths)
  const names = paths.filter(p => p==='audio/manifest.json'||p==='docs/quality-checks.json'||/^src\/.*\.[jt]sx?$|^docs\/.*\.md$|^tests\/.*\.(mjs|ts|js)$|^(.*\/)?CHANGELOG.*|^docs\/studio\/v2-input\.json$/i.test(p))
  if (names.some(p => /[\r\n]/.test(p))) throw Error('Unexpected line break in path')
  const bytes = execFileSync('git', ['cat-file', '--batch'], {
    cwd: root, input: names.map(p => head + ':' + p + '\n').join(''), maxBuffer: 64 << 20
  })
  const sources = new Map()
  let cursor = 0
  for (const path of names) {
    const end = bytes.indexOf(10, cursor)
    const match = / blob (\d+)$/.exec(bytes.toString('utf8', cursor, end))
    if (!match) throw Error('Cannot read ' + path)
    const stop = end + 1 + Number(match[1])
    sources.set(path, bytes.toString('utf8', end + 1, stop))
    cursor = stop + 1
  }
  return {tracked, sources}
}

export async function buildLive({root = ROOT} = {}) {
  const g = git(root), head = g('rev-parse', '--short', 'HEAD').trim()
  const {tracked,sources} = snapshot(root,head)
  // Last commit per path, newest first, one pass. Hashes only: no names or emails.
  const last = new Map(); let hash = ''
  for (const line of g('log', '--format=@%h', '--name-only', head).split('\n')) {
    if (line.startsWith('@')) hash = line.slice(1); else if (line && !last.has(line)) last.set(line, hash)
  }
  // Evidence corpus: tracked docs, changelogs and tests only, so a rerun after checkout sees the same files.
  const corpus = [...tracked].filter(p => /^(docs\/.*\.md|tests\/.*\.(mjs|ts|js)|CHANGELOG.*|.*\/CHANGELOG.*)$/i.test(p))
    .map(p => [p, sources.get(p)])
  const cite = terms => corpus.filter(([, t]) => t && terms.some(x => x && t.includes(x))).map(([p]) => p)
  const implemented = p => !p ? '' : tracked.has(p) ? 'In repo (tracked)' : existsSync(join(root, p)) ? 'Present, not committed' : 'Missing'
  const rows = []
  const add = (r, terms) => {
    const hits = cite(terms), tests = hits.filter(p => p.startsWith('tests/')), docs = hits.filter(p => !p.startsWith('tests/'))
    if(r.kind==='Look')tests.unshift('tests/realm-wardrobe.test.mjs','tests/realm-wardrobe.mjs')
    rows.push({alias: '', open_issues: '', notes: '', ...r,
      automated: tests.length ? tests.length + ' related test file(s), not run here' : NOT_STARTED,
      ...Object.fromEntries(REVIEW.map(k => [k, NOT_STARTED])),
      evidence: tests.slice(0, 6).join('; ') || NOT_STARTED, docs: docs.slice(0, 6).join('; ') || NOT_STARTED,
      git: last.get(r.path) ?? (r.path ? 'Not in history' : '')})
  }

  // Keep the original IDs even when an outfit now belongs to a different
  // asset directory. Match both class and exact name, never a partial label.
  const catalogue = new Map()
  for (const {looks,title} of collections) for (const x of looks) {
    catalogue.set((x.role+' · '+x.name.en).toLowerCase(), {x,title})
  }
  const base = await buildRegister({root, input: JSON.parse(sources.get('docs/studio/v2-input.json')), currentText: path => sources.get(path)})
  const known = new Set()
  for (const it of base.items) {
    if (it.type === 'Look') {
      const match = catalogue.get(it.name.toLowerCase())
      if (match) {
        const {x,title} = match
        const files = [x.art, x.pet, x.cheer].map(k => 'assets/' + k + '.webp')
        const missing = files.filter(p => !tracked.has(p))
        add({key: 'base:' + it.id, base_id: it.id, kind: it.type, family: familyOf(title), name: it.name,
          source: x.id, path: files[0], alias: aliasOf(files[0]),
          implemented: missing.length ? 'Missing artwork' : 'Portrait, companion and cheer tracked',
          open_issues: missing.length ? 'Missing ' + missing.join(', ') : ''}, [x.id, x.name.en, files[0]])
        continue
      }
    }
    const path = it.type === 'Control' ? 'src/' + it.group : isFile(it.source) ? it.source : ''
    known.add(it.source)
    const island = ['Meridian', 'Sunken Crown'].find(n => (it.name ?? '').startsWith(n))
    add({key: 'base:' + it.id, base_id: it.id, kind: it.type, family: familyOf(it.name + ' ' + it.source), name: it.name, source: it.source, path,
      alias: island ? 'Frozen base name ' + island + ' (art keys today: ' + Object.keys(FROZEN_ALIASES).find(k => FROZEN_ALIASES[k] === island) + '/)' : aliasOf(it.name + ' ' + it.source),
      implemented: it.diag?.state === 'missing' ? 'Missing today' : implemented(path) || 'Not a file (' + it.type + ')',
      open_issues: it.diag?.state && !['same', 'present'].includes(it.diag.state) ? 'Frozen check: ' + it.diag.state : ''},
    [it.source, it.name])
  }

  // New assets: every direct require of a media file in today's tracked src, not already a base row.
  const seen = new Set()
  for (const file of [...tracked].filter(p => /^src\/.*\.(tsx?|jsx?)$/.test(p)).sort()) {
    for (const m of sources.get(file).matchAll(/require\(['"](\.\.?\/[^'"]+\.(?:png|jpe?g|webp|gif|svg|mp3|wav|ogg|m4a|aac))['"]\)/gi)) {
      const path = join(file, '..', m[1]).replace(/\\/g, '/')
      if (known.has(path) || seen.has(path)) continue
      seen.add(path)
      add({key: 'asset:' + path, base_id: '', kind: kindOf(path), family: familyOf(path), name: basename(path), source: file, path, alias: aliasOf(path),
        implemented: implemented(path), open_issues: implemented(path) === 'Missing' ? 'Required file is missing' : ''}, [path, basename(path)])
    }
  }
  // Controls per screen today, compared with the frozen base count. Rows key on the file, which is stable.
  const baseControls = {}
  for (const it of base.items) if (it.type === 'Control') baseControls[it.group] = (baseControls[it.group] ?? 0) + 1
  for (const file of [...tracked].filter(p => /^src\/[^/]+\.tsx$/.test(p)).sort()) {
    const n = (sources.get(file).match(/\bon(Press|LongPress|ChangeText|ValueChange)=/g) ?? []).length
    const was = baseControls[basename(file)] ?? 0
    if (!n && !was) continue
    add({key: 'controls:' + file, base_id: '', kind: 'Controls', family: familyOf(file), name: basename(file), source: file, path: file,
      implemented: implemented(file), open_issues: n > was ? (n - was) + ' handler(s) beyond the ' + was + ' frozen rows: not individually reviewed' : ''},
    [file, basename(file, '.tsx')])
  }
  // Systems: game-core and server modules.
  for (const file of [...tracked].filter(p => /^(packages\/game-core|server)\/[^/]+\.ts$/.test(p)).sort())
    add({key: 'system:' + file, base_id: '', kind: 'System', family: '', name: basename(file, '.ts'), source: file, path: file,
      implemented: implemented(file)}, [file, basename(file)])
  // High-priority gaps: missing files, and families with no new asset row yet.
  for (const r of rows.filter(r => /^Missing/.test(r.implemented)))
    rows.push({...r, key: 'gap:' + r.key, kind: 'Gap', open_issues: 'High: ' + (r.open_issues || r.implemented)})
  for (const f of FAMILIES) if (!rows.some(r => r.family === f && r.kind !== 'Gap'))
    add({key: 'gap:family:' + f, base_id: '', kind: 'Gap', family: f, name: f, source: '', path: '', implemented: 'Not found',
      open_issues: 'High: no row for this family yet'}, [])

  const checks = JSON.parse(sources.get('docs/quality-checks.json')??readFileSync(join(root,'docs/quality-checks.json'),'utf8'))
  for (const check of checks) {
    const details = Object.fromEntries(REVIEW.map(c=>[c,check[c] || NOT_STARTED]))
    rows.push({...check,...details, key:'check:'+check.id, kind:'Check', source:(check.date??'31 Dec 2026')+' · Recorded observation',
      implemented:'Recorded on '+check.git, notes:''})
  }
  return {head, rows: rows.map(r => COLUMNS.map(c => r[c] ?? ''))}
}

export async function writeLive(out = join(ROOT, '.cache/quality/lead/live')) {
  const live = await buildLive()
  mkdirSync(out, {recursive: true})
  writeFileSync(join(out, 'live-register.csv'), toCsv([COLUMNS, ...live.rows]))
  writeFileSync(join(out, 'live-register.html'), toHtml(live))
  return {out, head: live.head, rows: live.rows.length}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeLive(process.argv[2]).then(r => console.log(JSON.stringify(r)))
