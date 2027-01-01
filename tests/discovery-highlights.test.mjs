import test from 'node:test'
import assert from 'node:assert/strict'
import notes from '../content/nobody/discovery/highlights.json' with {type:'json'}
import windows from '../content/nobody/discovery/windows.json' with {type:'json'}
import {discoveryCatalog,discoveryBank,discoveryMatch,dealDiscovery,discoveryResult} from '../packages/game-core/rare.ts'

const byId=new Map(notes.map(r=>[r.qid,r]))
const locales=['en','bs','hr','sr']
const nameKey=a=>locales.map(l=>a[l]).join('|')

test('one sourced original sentence per language and answer',()=>{
 assert.ok(notes.length>=24)
 assert.equal(byId.size,notes.length)
 for(const {qid,note,source,...extra} of notes){
  assert.deepEqual(extra,{})
  assert.deepEqual(Object.keys(note).sort(),[...locales].sort())
  const url=new URL(source)
  assert.equal(url.protocol,'https:')
  assert.ok(url.hostname.includes('.')&&url.pathname.length>1&&!url.username&&!url.password)
  assert.doesNotMatch(source,/\s|utm_|[?&](?:token|key)=/iu)
  for(const l of locales){
   const s=note[l]
   assert.equal(s,s.trim().normalize('NFC'))
   assert.ok(s.length>=20&&s.length<=80,qid+' '+l+' '+s.length)
   assert.match(s,/^\p{Lu}(?:[^.!?\r\n]|\d{4}\. )+\.$/u)
   assert.doesNotMatch(s,/\s{2}|[\t<>]/)
   assert.match(s,l==='sr'?/^[\p{Script=Cyrillic}0-9 ,.]+$/u:/^[\p{Script=Latin}0-9 ,.’-]+$/u)
   assert.deepEqual(s.match(/\d+/g),note.en.match(/\d+/g))
  }
 }
 for(const l of locales){
  const old=new Set(windows.map(w=>w.note[l]))
  const texts=notes.map(r=>r.note[l])
  assert.equal(new Set(texts).size,notes.length)
  assert.ok(texts.every(s=>!old.has(s)))
  console.log(l,'max length',Math.max(...texts.map(s=>s.length)))
 }
})

test('each highlighted ID has one consistent concept across all prompt memberships',()=>{
 for(const {qid} of notes){
  const names=new Set()
  for(const p of discoveryCatalog){
   const found=p.answers.filter(a=>a.qid===qid)
   assert.ok(found.length<=1,p.id+' '+qid)
   if(!found.length)continue
   const [a]=found
   names.add(nameKey(a))
   for(const l of locales)assert.equal(discoveryMatch(p.id,a[l],l)?.qid,qid,p.id+' '+a[l])
  }
  assert.equal(names.size,1,qid)
 }
})

test('regional aliases, utensils and oil stay scoped to the recognized concept',()=>{
 for(const [p,word,qid] of [
  ['kitchen','dzezva','wl:dzezva'],['bosnian_kitchen','Филџан','wl:fildzan'],
  ['kitchen','air fryer','wl:air_fryer'],['kitchen','žlica','Q81895'],
  ['kitchen','supena kašika','wl:tablespoon'],['kitchen','fridge','Q37828'],
  ['kitchen','pećnica','Q36539'],['balkan_music','diple','wl:diple'],
  ['strings','saz','wl:saz'],['instruments','фрула','wl:frula'],
  ['spices','salt','wl:salt'],['cake','olive oil','wl:oil'],['cake','sunflower oil','wl:oil']
 ]){
  assert.ok(byId.has(qid))
  for(const l of locales)assert.equal(discoveryMatch(p,word,l)?.qid,qid,p+' '+word)
 }
 for(const word of ['olive oil','salt'])assert.equal(discoveryMatch('kitchen',word,'en'),null)
 assert.equal(discoveryMatch('elements','Mercury','en')?.qid,'Q925') // Mercury the planet is distinct from the metal.
})

test('real Endless rounds return the same note key for every eligible occurrence',()=>{
 const needed=new Map(discoveryBank.map(p=>[p.id,p.answers.filter(a=>byId.has(a.qid))]).filter(([,a])=>a.length))
 const prompts=needed.size, seen=new Set()
 let checks=0
 for(let seed=0;seed<2048&&needed.size;seed++){
  const input={mode:'endless',difficulty:'hard',seed}
  const id=dealDiscovery({...input,locale:'en'}).ids[0]
  if(!needed.has(id))continue
  for(const locale of locales){
   const r=dealDiscovery({...input,locale})
   assert.equal(r.ids[0],id)
   for(const a of needed.get(id)){
    const result=discoveryResult(r,0,a[locale])
    assert.equal(result?.pick?.qid,a.qid)
    assert.equal(result.score,100-result.pick.hands)
    assert.ok(byId.get(result.pick.qid).note[locale])
    seen.add(a.qid)
    checks++
   }
  }
  needed.delete(id)
 }
 assert.equal(needed.size,0)
 assert.equal(seen.size,notes.length)
 console.log({prompts,answers:seen.size,checks})
})
