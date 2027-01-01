import test from 'node:test'
import assert from 'node:assert/strict'
import rows from '../content/nobody/discovery/challenge.json' with {type:'json'}
import {discoveryCatalog} from '../packages/game-core/rare.ts'
import {answerKey,knownWords,recognize} from '../packages/game-core/answerKnowledge.ts'

const locales=['en','bs','hr','sr']
const cards=rows.map(c=>({...c,family:c.id}))
const ids=new Set(cards.map(c=>c.id))
const prior=discoveryCatalog.filter(p=>!ids.has(p.id))
const words=knownWords([...prior,...cards])
const labels=a=>locales.map(l=>a[l])
const shape=s=>{
 assert.ok(s&&s.length<=80&&s===s.trim().normalize('NFC'),s)
 assert.doesNotMatch(s,/[\r\n<>]|\s{2}/u)
 assert.ok(!(/\p{Script=Cyrillic}/u.test(s)&&/\p{Script=Latin}/u.test(s)),s)
}
function localized(x){
 for(const l of locales){
  shape(x[l])
  assert.match(x[l],l==='sr'?/\p{Script=Cyrillic}/u:/\p{Script=Latin}/u)
  assert.deepEqual(x[l].match(/\d+/g),x.en.match(/\d+/g))
 }
}
test('bounded subjects, linked field notes and distinct identities',()=>{
 assert.equal(ids.size,6)
 assert.equal(rows.length,6)
 assert.equal(new Set(cards.map(c=>c.topic)).size,6)
 const existing=prior.flatMap(p=>p.answers)
 const all=new Set()
 for(const c of cards){
  assert.ok(['medium','hard'].includes(c.tier))
  assert.ok(c.answers.length>=16)
  localized(c.question)
  assert.ok(c.source.length>=2&&new Set(c.source).size===c.source.length)
  for(const url of c.source){
   const u=new URL(url)
   assert.ok(u.protocol==='https:'&&u.pathname!=='/'&&!u.username&&!u.password)
   assert.doesNotMatch(url,/\s|utm_/u)
  }
  assert.ok(c.source.includes(c.field.source))
  assert.equal(c.answers.filter(a=>a.qid===c.field.qid).length,1)
  localized(c.field.note)
  for(const s of labels(c.field.note))assert.match(s,/^[^.!?]+\.$/u)
  assert.deepEqual(new Set(c.answers.map(a=>a.familiarity)),new Set([1,2,3]))
  for(const a of c.answers){
   localized(a)
   assert.match(a.qid,/^wl:[a-z][a-z_0-9]*$/)
   assert.ok(!all.has(a.qid),a.qid)
   all.add(a.qid)
   for(const b of existing){
    if(b.qid===a.qid)assert.deepEqual(labels(a),labels(b))
    if(b.en.toLowerCase()===a.en.toLowerCase())assert.equal(b.qid,a.qid)
   }
  }
 }
 console.log('independent answers',all.size)
})
test('every authored name and inflection returns only the intended ID',()=>{
 let cases=0
 for(const c of cards)for(const a of c.answers){
  for(const s of [...labels(a),...a.aliases??[],...a.forms??[]]){
   shape(s)
   assert.ok(s.length<=64)
   for(const l of locales)for(const input of new Set([s,answerKey(s)])){
    const r=recognize(c,input,l,words)
    const message=[c.id,l,input,a.qid].join(' ')
    assert.equal(r.confidence,'verified',message)
    assert.deepEqual(r.options.map(x=>x.qid),[a.qid],message)
    cases++
   }
  }
 }
 console.log('verified matcher calls',cases)
})
test('closed sets have the intended membership, including easy-to-confuse pairs',()=>{
 const keys=id=>cards.find(c=>c.id===id).answers.map(a=>a.qid.slice(3)).sort()
 assert.deepEqual(keys('si_named'),'radian steradian hertz newton pascal joule watt coulomb volt farad ohm siemens weber tesla henry degree_celsius lumen lux becquerel gray sievert katal'.split(' ').sort())
 assert.deepEqual(keys('amino_acids'),'alanine arginine asparagine aspartic_acid cysteine glutamic_acid glutamine glycine histidine isoleucine leucine lysine methionine phenylalanine proline serine threonine tryptophan tyrosine valine'.split(' ').sort())
})
test('nearby terms, ambiguous fragments and out-of-scope answers never verify',()=>{
 const negative={
  si_named:['kelvin','metre','kilogram','amper','h','cd','литар','bar','electronvolt'],
  amino_acids:['selenocysteine','pyrrolysine','cystine','protein','DNA','A','глукоза'],
  named_dances:['dance','guitar','singer','balet','фрула','cha'],
  chess_openings:['Indian','gambit','queen','defence','šah','краљ','London','castle'],
  jewellery_gems:['cubic zirconia','glass','silver','gold','злато','synthetic resin'],
  art_movements:['painting','brush','slika','сликарство','fresco','picasso']
 }
 for(const c of cards)for(const s of negative[c.id])for(const l of locales){
  assert.notEqual(recognize(c,s,l,words).confidence,'verified',c.id+' '+s)
 }
})
