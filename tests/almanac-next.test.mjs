import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import roster from '../content/nobody/almanac/next/roster.json' with {type:'json'}
import active from '../content/nobody/almanac/cards.json' with {type:'json'}
import {almanacCards,createAlmanac} from '../packages/game-core/almanac.ts'
import {almanacQuestions,foldNobody,matchNobody,MAX_ANSWER} from '../packages/game-core/nobody.ts'
import {utcDate,seedFor} from '../packages/game-core/common.ts'

const base=[...almanacCards,...active]
const locales=['en','bs','hr','sr']
// A separate module instance tests exact-card matching, without touching the
// installed bank, scheduling these cards in v1 or supplying dummy priors.
async function isolatedMatcher(){
 const fixture=new URL('../packages/game-core/nobody.ts?next-test',import.meta.url).href
 const bank=new URL('../content/nobody/almanac/cards.json',import.meta.url).href
 const hook=registerHooks({
  resolve(s,context,next){
   const result=next(s,context)
   return context.parentURL===fixture&&result.url===bank?{...result,url:bank+'?next-test'}:result
  },
  load(url,context,next){
   return url===bank+'?next-test'
    ?{format:'json',shortCircuit:true,source:JSON.stringify([...active,...roster])}
    :next(url,context)
  }
 })
 try{return (await import(fixture)).matchNobody}finally{hook.deregister()}
}
const lookup=await isolatedMatcher()
const reviewed={
 un_languages:'13955 Arabic|7850 Chinese|1860 English|150 French|7737 Russian|1321 Spanish',
 ancient_wonders:'37200 Great Pyramid of Giza|41931 Hanging Gardens of Babylon|46239 Statue of Zeus at Olympia|43018 Temple of Artemis at Ephesus|45368 Mausoleum at Halicarnassus|41553 Colossus of Rhodes|43244 Lighthouse of Alexandria',
 hesiod_muses:'103968 Clio|104012 Euterpe|108019 Thalia|103992 Melpomene|104042 Terpsichore|104413 Erato|104425 Polyhymnia|104002 Urania|103975 Calliope',
 simple_machines:'40164 Lever|48378 Pulley|592289 Wheel and axle|161462 Inclined plane|131408 Wedge|764323 Screw',
 apollo_walkers:'1615 Neil Armstrong|2252 Buzz Aldrin|213076 Pete Conrad|310924 Alan Bean|174979 Alan Shepard|295873 Edgar Mitchell|278656 David Scott|297801 James Irwin|107667 John Young|112284 Charles Duke|158486 Eugene Cernan|108886 Harrison Schmitt',
 henry_wives:'162819 Catherine of Aragon|80823 Anne Boleyn|182637 Jane Seymour|57126 Anne of Cleves|188926 Catherine Howard|192943 Catherine Parr'
}
const fields=(row,keys)=>assert.deepEqual(Object.keys(row).sort(),[...keys].sort())
test('complete dormant sets with independent families and exact identities',()=>{
 const families=new Set(base.map(c=>c.family))
 const qids=new Set(base.flatMap(c=>c.answers.map(a=>a.qid)))
 assert.deepEqual(roster.map(c=>c.id).sort(),Object.keys(reviewed).sort())
 for(const c of roster){
  fields(c,['id','tier','topic','family','question','sources','answers'])
  assert.ok(c.topic&&c.family&&!families.has(c.family))
  families.add(c.family)
  assert.equal(c.tier,({un_languages:'easy',hesiod_muses:'hard'})[c.id]??'medium')
  assert.ok(c.sources.length&&c.sources.every(url=>new URL(url).protocol==='https:'))
  assert.deepEqual(c.answers.map(a=>a.qid+' '+a.en),reviewed[c.id].split('|').map(s=>'Q'+s))
  fields(c.question,locales)
  for(const row of [c.question,...c.answers])for(const l of locales){
   const s=row[l]
   assert.ok(s.trim()===s&&s.length>0&&s.length<=64,s)
   assert.match(s,l==='sr'?/^[\p{Script=Cyrillic} .?]+$/u:/^[\p{Script=Latin} .?’-]+$/u)
  }
  for(const a of c.answers){
   fields(a,['qid',...locales,...(a.aliases?['aliases']:[])])
   assert.ok(!qids.has(a.qid),a.qid)
   qids.add(a.qid)
   assert.equal(matchNobody(c.id,a.en),null)
  }
 }
})

test('the exact matcher resolves each name and alias across scripts without collisions',()=>{
 for(const c of roster)for(const a of c.answers){
  const names=locales.map(l=>a[l])
  const keys=new Set(names.map(foldNobody))
  for(const term of a.aliases??[]){
   assert.ok(!keys.has(foldNobody(term)),term)
   keys.add(foldNobody(term))
  }
  for(const term of [...names,...a.aliases??[]]){
   assert.ok(term.trim()===term&&foldNobody(term)&&term.length<=MAX_ANSWER)
   for(const l of locales)for(const input of [term,term.toUpperCase(),foldNobody(term)]){
    assert.deepEqual(lookup(c.id,input,l),{qid:a.qid,corrected:false},input)
   }
  }
 }
})

test('near misses, incomplete names and other traditions stay out',()=>{
 for(const [id,misses] of Object.entries({
  un_languages:['German','Portuguese','јапански'],
  ancient_wonders:['Babylon','Giza','Giza pyramid','Artemis','Colosseum','Walls of Babylon'],
  hesiod_muses:['Zeus','Mnemosyne','Athena'],
  simple_machines:['wheel','осовина','gear','engine'],
  apollo_walkers:['Alan','Charles','Michael Collins','Jim Lovell','Gagarin','Armstron'],
  henry_wives:['Anne','Ana','Катарина','Catherine','Katherine','Mary Boleyn','Henry']
 }))for(const term of misses)for(const l of locales)assert.equal(lookup(id,term,l),null,term)
})

const days=Array.from({length:1826},(_,i)=>utcDate(Date.UTC(2027,0,1+i)))
function audit(cards){
 const byId=new Map(cards.map(c=>[c.id,c]))
 const select=createAlmanac(cards)
 const rows=days.map(select)
 const counts=new Map(),last=new Map(),families=new Map(),qids=new Map()
 const hits={easy:0,medium:0,hard:0}
 let familyHits=0,eligible=0,shared=0,full=0,firstFull=0
 for(const [d,row] of rows.entries()){
  const panel=row.map(id=>byId.get(id))
  assert.equal(new Set(row).size,5)
  assert.equal(new Set(panel.map(c=>c.family)).size,5)
  assert.deepEqual(panel.map(c=>c.tier).sort(),['easy','easy','hard','medium','medium'])
  const today=new Set()
  for(const c of panel){
   counts.set(c.id,(counts.get(c.id)??0)+1)
   if(d-last.get(c.id)<=7)hits[c.tier]++
   if(d-families.get(c.family)<=7)familyHits++
   for(const a of c.answers){
    assert.ok(!today.has(a.qid))
    today.add(a.qid)
    eligible++
    if(d-qids.get(a.qid)<=7)shared++
   }
  }
  for(const c of panel){last.set(c.id,d);families.set(c.family,d)}
  for(const qid of today)qids.set(qid,d)
  if(last.size===cards.length){
   if(!firstFull)firstFull=d+1
   if(d>=29&&Math.min(...last.values())>d-30)full++
  }
 }
 assert.equal(counts.size,cards.length)
 return {hash:seedFor(...rows.map(row=>row.join(','))),hits,familyHits,eligible,shared,firstFull,full,
  uses:roster.map(c=>counts.get(c.id)??0)}
}

test('five-year counterfactual is isolated from the stamped edition',()=>{
 const before=audit(base),after=audit([...base,...roster])
 console.log(JSON.stringify({before,after}))
 assert.equal(before.hash,2911837580)
 assert.equal(seedFor(...days.map(day=>almanacQuestions(day).join(','))),before.hash)
 assert.deepEqual(before.hits,{easy:787,medium:982,hard:98})
 assert.equal(after.hash,2728761470)
 assert.deepEqual(after.uses,[236,214,189,212,212,214])
 assert.deepEqual(after.hits,{easy:452,medium:218,hard:83})
 assert.deepEqual([after.familyHits,after.shared,after.eligible,after.firstFull,after.full],[5771,70524,491508,17,1797])
 assert.ok(after.hits.medium<before.hits.medium)
 assert.ok(after.familyHits<before.familyHits)
 assert.ok(after.shared/after.eligible<before.shared/before.eligible)
})
