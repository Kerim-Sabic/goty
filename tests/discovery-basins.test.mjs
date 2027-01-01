// Additive overlay content/nobody/discovery/basins.json for bih_mountains and balkan_rivers, tested against the live roster.
// Serial, low memory: node --max-old-space-size=256 --test --test-concurrency=1 tests/discovery-basins.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {answerKey, knownWords, recognize} from '../packages/game-core/answerKnowledge.ts'
import {decide, discoveryCatalog, discoveryMatch} from '../packages/game-core/rare.ts'

const overlay = JSON.parse(readFileSync(new URL('../content/nobody/discovery/basins.json', import.meta.url), 'utf8'))
const LOCALES = ['en', 'bs', 'hr', 'sr']
const IDS = ['bih_mountains', 'balkan_rivers']
const base = id => discoveryCatalog.find(c => c.id === id)
const merged = id => {
  const c = base(id), extra = overlay.find(o => o.id === id).answers
  return {...c, answers: [...c.answers, ...extra]}
}
const terms = a => [...new Set([a.en, a.bs, a.hr, a.sr, ...a.aliases, ...a.forms])]
const all = overlay.flatMap(o => o.answers.map(a => [o.id, a]))

test('shape: only the two prompts, 25–40 new identities, four names, sources and no reused qids', () => {
  assert.deepEqual(overlay.map(o => o.id), IDS)
  assert.ok(all.length >= 25 && all.length <= 40, String(all.length))
  const existing = new Set(discoveryCatalog.flatMap(c => c.answers.map(a => a.qid)))
  const seen = new Set()
  for (const [id, a] of all) {
    assert.deepEqual(Object.keys(a).sort(), ['aliases', 'bs', 'en', 'familiarity', 'forms', 'hr', 'qid', 'source', 'sr'], a.qid)
    assert.match(a.qid, /^wl:[a-z_]+$/)
    assert.ok(!existing.has(a.qid), 'a new identity, not an existing qid: ' + a.qid)
    assert.ok(!seen.has(a.qid)); seen.add(a.qid)
    for (const l of LOCALES) assert.equal(typeof a[l], 'string')
    assert.ok([1, 2, 3].includes(a.familiarity))
    assert.ok(a.source.length >= 1 && a.source.every(u => /^https:\/\/en\.wikipedia\.org\/wiki\/[^\s]+$/.test(u)), a.qid)
    assert.ok(Array.isArray(a.aliases) && Array.isArray(a.forms))
    // Latin names are the same in en/bs/hr; the Serbian name is Cyrillic and transliterates exactly to them.
    assert.equal(a.en, a.bs); assert.equal(a.bs, a.hr)
    assert.match(a.sr, /^[Ѐ-ӿ ]+$/u, a.sr)
    assert.equal(answerKey(a.sr), answerKey(a.bs), a.sr + ' / ' + a.bs)
    if (id === 'bih_mountains') assert.ok(a.source.includes('https://en.wikipedia.org/wiki/List_of_mountains_in_Bosnia_and_Herzegovina') || a.qid === 'wl:majevica')
  }
})

test('every new name, alias and form is refused by the current prompt, so the overlay only adds answers', () => {
  let n = 0
  for (const [id, a] of all) for (const t of terms(a)) for (const l of LOCALES) {
    assert.equal(discoveryMatch(id, t, l), null, `${id} already accepts ${t} (${l})`)
    const d = decide(id, t, l)
    assert.ok(!['exact', 'alias'].includes(d.kind), `${id} ${t} ${l} ${d.kind}`)
    n++
  }
  assert.ok(n > 500)
})

test('after the overlay, recognize() accepts every new term for its own identity in all four locales', () => {
  for (const id of IDS) {
    const c = merged(id)
    for (const a of overlay.find(o => o.id === id).answers) for (const t of terms(a)) for (const l of LOCALES) {
      const r = recognize(c, t, l)
      assert.equal(r.confidence, 'verified', `${id} ${t} ${l} ${r.kind}`)
      assert.equal(r.options[0].qid, a.qid)
      // Typed without diacritics or in upper case, as on a phone.
      const plain = t.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
      assert.equal(recognize(c, plain, l).options[0]?.qid, a.qid, plain)
    }
  }
})

test('no collisions: existing answers resolve exactly as before, and no two identities share a key', () => {
  for (const id of IDS) {
    const before = base(id), after = merged(id)
    const keys = new Map()
    for (const a of after.answers) for (const t of [a.en, a.bs, a.hr, a.sr, ...a.aliases ?? [], ...a.forms ?? []]) {
      const k = answerKey(t).replace(/[ .'\-]/gu, '')
      assert.ok(!keys.has(k) || keys.get(k) === a.qid, `${id}: "${t}" is shared by ${keys.get(k)} and ${a.qid}`)
      keys.set(k, a.qid)
    }
    for (const a of before.answers) for (const t of [a.en, a.bs, a.hr, a.sr, ...a.aliases ?? [], ...a.forms ?? []]) for (const l of LOCALES) {
      assert.equal(recognize(before, t, l).options[0]?.qid, a.qid)
      assert.equal(recognize(after, t, l).options[0]?.qid, a.qid, `${id} ${t} ${l} changed`)
      assert.equal(recognize(after, t, l).confidence, 'verified')
    }
  }
})

test('the audited missing answers now count; boundary cases stay out', () => {
  const words = knownWords([...discoveryCatalog, ...IDS.map(merged)])
  const yes = {bih_mountains: ['Majevica', 'Konjuh', 'Visočica', 'Raduša', 'Javor', 'Zvijezda', 'Manjača', 'Šator'],
    balkan_rivers: ['Ibar', 'Timok', 'Zeta', 'Sutjeska', 'Rama', 'Prača', 'Korana', 'Trebišnjica', 'Kolubara', 'Ибар']}
  for (const [id, list] of Object.entries(yes)) for (const t of list) for (const l of LOCALES)
    assert.equal(recognize(merged(id), t, l, words).confidence, 'verified', `${id} ${t} ${l}`)
  // Not added: outside Bosnia and Herzegovina, or north of the Sava–Danube line (Pannonian), or mainly across a border.
  const no = {bih_mountains: ['Durmitor', 'Velebit', 'Triglav', 'Zlatibor', 'Kopaonik', 'Golija', 'Orjen', 'Kamešnica', 'Plješevica'],
    balkan_rivers: ['Tisa', 'Mura', 'Rhine', 'Nil', 'Volga', 'Fojnica']}
  for (const [id, list] of Object.entries(no)) for (const t of list)
    assert.notEqual(recognize(merged(id), t, 'bs', words).confidence, 'verified', `${id} ${t}`)
})
