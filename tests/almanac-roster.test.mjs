import assert from 'node:assert/strict'
import test from 'node:test'
import cards from '../content/nobody/almanac/roster.json' with {type:'json'}
import legacy from '../content/nobody/prompts.json' with {type:'json'}
import {almanacCards,createAlmanac} from '../packages/game-core/almanac.ts'
import {utcDate} from '../packages/game-core/common.ts'

import {foldNobody,matchNobody,MAX_ANSWER} from '../packages/game-core/nobody.ts'
import {resolveNobody} from '../packages/game-core/nobodyForms.ts'
const locales=['en','bs','hr','sr']
// ID order follows official lists (Monday first for the week) and the English
// names below. These are reviewed identities, including the specific hurdle race.
const lists={
 planets:['308 313 2 111 319 193 324 332','Mercury Venus Earth Mars Jupiter Saturn Uranus Neptune'],
 weekdays:['105 127 128 129 130 131 132','Monday Tuesday Wednesday Thursday Friday Saturday Sunday'],
 chess_pieces:['138 139 137 134 136 135','King Queen Rook Bishop Knight Pawn'],
 rainbow_colours:['3142 39338 943 3133 1088 5967009 428124','Red Orange Yellow Green Blue Indigo Violet'],
 greek_letters:['9887 14382 14387 14390 14392 14394 14396 14398 14399 14401 10897 9902 14402 14406 14408 168 14412 14413 14415 14423 10029 14425 14432 9890','Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega'],
 si_base_units:['11574 11573 11570 25272 11579 41509 83216','Second Metre Kilogram Ampere Kelvin Mole Candela'],
 decathlon:['164761 170737 180935 165704 334734 170004 182570 185027 178108 191691','100_m Long_jump Shot_put High_jump 400_m 110_m_hurdles Discus_throw Pole_vault Javelin_throw 1500_m']
}
const fields=(object,keys)=>assert.deepEqual(Object.keys(object).sort(),keys.slice().sort())
test('finite sourced sets with distinct identities, localized text and no scoring data',()=>{
 assert.deepEqual(cards.map(c=>c.id).sort(),Object.keys(lists).sort())
 const seen=new Set(legacy.flatMap(c=>c.answers.map(a=>a.qid)))
 for(const c of cards){
  fields(c,['id','tier','topic','family','question','sources','answers'])
  assert.ok(!legacy.some(p=>p.id===c.id))
  assert.equal(c.tier,['greek_letters','si_base_units','decathlon'].includes(c.id)?'medium':'easy')
  assert.ok(c.sources.length&&c.sources.every(url=>new URL(url).protocol==='https:'))
  fields(c.question,locales)
  const [ids,names]=lists[c.id]
  assert.deepEqual(c.answers.map(a=>a.qid),ids.split(' ').map(n=>'Q'+n))
  assert.deepEqual(c.answers.map(a=>a.en),names.split(' ').map(n=>n.replaceAll('_',' ')))
  for(const row of [c.question,...c.answers]){
   for(const l of locales){
    const text=row[l]
    assert.ok(text.trim()===text&&text.length>0&&text.length<=64,text)
    assert.match(text,l==='sr'?/^[\p{Script=Cyrillic}0-9 .,]+$/u:/^[\p{Script=Latin}0-9 .,’-]+$/u)
   }
  }
  for(const a of c.answers){
   fields(a,['qid',...locales,...(a.aliases?['aliases']:[])])
   assert.ok(!seen.has(a.qid),a.qid)
   seen.add(a.qid)
  }
 }
})

test('real exact lookup across languages, aliases, case and transliteration',()=>{
 for(const c of cards){
  const keys=new Map()
  for(const a of c.answers){
   const names=locales.map(l=>a[l])
   for(const term of [...names,...a.aliases??[]]){
    const key=foldNobody(term)
    assert.ok(key&&term.length<=MAX_ANSWER&&term.trim()===term)
    assert.ok(!keys.has(key)||keys.get(key)===a.qid,term)
    keys.set(key,a.qid)
    for(const locale of locales)for(const text of [term,term.toUpperCase(),key]){
     assert.deepEqual(matchNobody(c.id,text,locale),{qid:a.qid,corrected:false},text)
    }
   }
  }
  for(const miss of ['', ' ', 'x'.repeat(MAX_ANSWER+1)])assert.equal(matchNobody(c.id,miss),null)
 }
 for(const [id,term] of Object.entries({planets:'Pluto',weekdays:'weekend',chess_pieces:'chessboard',rainbow_colours:'cyan',greek_letters:'digamma',si_base_units:'gram',decathlon:'800 m'})){
  assert.equal(matchNobody(id,term),null)
 }
})

test('reviewed aliases only, without inventing events or changing distances',()=>{
 for(const l of locales){
  for(const term of ['100 m hurdles','150 m','500 m','1000 m','1.00 m','−100 m','-100 m','10/0 metres','1-500 m','4,00 m','1 10m hurdles']){
   assert.equal(matchNobody('decathlon',term,l),null,term)
   assert.equal(resolveNobody('decathlon',term,l).kind,'reject',term)
  }
  assert.equal(matchNobody('greek_letters','stigma',l),null)
  for(const term of ['1500m','1 500 m',l==='en'?'1,500 m':'1.500 m'])
   assert.equal(matchNobody('decathlon',term,l)?.qid,'Q191691')
 }
})

test('all seven cards can appear alongside the frozen edition without family or answer collisions',()=>{
 const pool=[...almanacCards,...cards]
 const select=createAlmanac(pool)
 const byId=new Map(pool.map(c=>[c.id,c]))
 const uses=Object.fromEntries(cards.map(c=>[c.id,0]))
 for(let i=0;i<1826;i++){
  const date=utcDate(Date.UTC(2027,0,1+i))
  const row=select(date).map(id=>byId.get(id))
  assert.equal(row.length,5,date)
  assert.equal(new Set(row.map(c=>c.family)).size,5,date)
  const qids=row.flatMap(c=>c.answers.map(a=>a.qid))
  assert.equal(new Set(qids).size,qids.length,date)
  for(const c of row)if(Object.hasOwn(uses,c.id))uses[c.id]++
 }
 assert.ok(Object.values(uses).every(n=>n>0))
 console.log(uses)
})
