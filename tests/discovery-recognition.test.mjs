import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed} from '../packages/game-core/common.ts'
import {answerKey} from '../packages/game-core/answerKnowledge.ts'
import {discoveryBank,discoveryRoster,discoveryIds,discoveryMatch,decide,discoveryOffer,dealDiscovery,
 discoveryResult,discoveryPoints,discovery} from '../packages/game-core/rare.ts'
import {knowledgeExposure} from '../tools/knowledge-exposure.mjs'
const locales=['en','bs','hr','sr']

test('all displayed names, curated aliases and attested grammatical forms resolve to the intended identity in every locale',t=>{
 let count=0
 for(const card of discoveryBank){
   assert.ok(card.source.length&&card.family&&card.question.sr)
   assert.equal(new Set(card.answers.map(a=>a.qid)).size,card.answers.length,card.id)
   for(const x of card.answers)for(const l of locales){
     for(const v of new Set([x.en,x.bs,x.hr,x.sr,...x.aliases??[],...x.forms??[]])){
      assert.equal(discoveryMatch(card.id,v,l)?.qid,x.qid,card.id+' / '+v+' / '+l)
      count++
     }
     assert.equal(discoveryMatch(card.id,' '+x[l].normalize('NFD').toUpperCase()+' ',l)?.qid,x.qid,x[l])
   }
 }
 assert(count>50000)
 t.diagnostic(count+' multilingual exact calls, before normalization probes')
})
test('kitchen explicitly covers equipment, while ingredients have their own question',()=>{
 const kitchen=discoveryBank.find(c=>c.id==='kitchen')
 assert.match(kitchen.question.en,/tool/)
 const equivalent={
  'wl:air_fryer':['air fryer','Air-fryer','an air fryer','friteza na zrak'],
  'wl:tablespoon':['tablespoon','tablespoons'],
  'wl:dzezva':['džezva','Dzezva','džezvu','džezvom','џезва','đezva'],
  'wl:fildzan':['fildžan','fildzan','fildžana','филџан'],
  Q81895:['spoon','spoons','a spoon','kašika','žlica','žlicu','kašike','кашика','жлице'],
  Q37828:['frižider','hladnjak'],Q182995:['šporet','štednjak'],Q36539:['rerna','pećnica']
 }
 for(const l of locales)for(const [qid,forms] of Object.entries(equivalent))for(const input of forms)
   assert.equal(discoveryMatch('kitchen',input,l)?.qid,qid,l+' '+input)
 for(const name of ['salt','olive oil','maslinovo ulje']){
   assert.equal(discoveryMatch('kitchen',name,'en'),null)
   assert(discoveryMatch('cake',name,'en'))
 }
 assert.notEqual(answerKey('dž'),answerKey('đ'))
})
test('a subset inherits applicable terms but never unrelated members of its parent',()=>{
 for(const l of locales)for(const x of ['saz','frula','diple','дипле','фрула','саз','frule','fiddle','tin whistle','oud','erhu','koto']){
   assert.ok(discoveryMatch('instruments',x,l),x)
 }
 for(const name of ['saz','oud','violin','fiddle','piano','koto'])assert(discoveryMatch('strings',name,'en'),name)
 for(const name of ['diple','frula','flute','trumpet'])assert(!discoveryMatch('strings',name,'bs'),name)
 assert(discoveryMatch('inland','Austria','en'))
 assert(!discoveryMatch('inland','Australia','en'))
})
test('distinct words, ambiguous identities, numerical changes and unsafe short inputs are never accepted by distance',()=>{
 for(const [question,list] of Object.entries({
    kitchen:['plane','spook','plateau','soap','spool','slate','place','late','spore','pork','forklift','a plane','the spook'],
    countries:['Korea','Congo','Kongo','England','Czechoslovakia','Yugoslavia','USSR'],
    presidents:['Bush','Roosevelt','Johnson','George Bush','Adams'],decathlon:['100 m hurdles','150 m','500 m','1000 m','1.500 m'],
    greek_letters:['stigma'],instruments:['x','ab','old','d','??','_','🎸', 'x'.repeat(80)]
 })){
   for(const input of list)for(const locale of locales){
     assert.equal(discoveryMatch(question,input,locale),null,question+' '+input)
   }
 }
 for(const s of ['spook','plane','the spook','a plane'])assert.equal(discoveryOffer('kitchen',s,'en').kind,'reject')
 for(const s of ['Bush','Adams','Roosevelt'])assert.equal(decide('presidents',s,'en').kind,'ambiguous')
 assert.equal(decide('countries','Congo','en').kind,'ambiguous')
 assert.notEqual(discoveryMatch('countries','North Korea','en').qid,discoveryMatch('countries','South Korea','en').qid)
 assert.notEqual(discoveryMatch('presidents','George W. Bush','en').qid,discoveryMatch('presidents','George H.W. Bush','en').qid)
 for(const s of ['sopon','spooon','spon']){
   assert.equal(discoveryOffer('kitchen',s,'en').options[0].qid,'Q81895')
   assert.equal(discoveryMatch('kitchen',s,'en'),null)
 }
})
test('one identity, one score, frozen before the shared day, no credit for unconfirmed suggestions',()=>{
 const locale='bs',day='2027-01-05',d={seed:dailySeed('nobody',day),locale,mode:'daily',difficulty:'medium',day}
 const [id]=discoveryIds(d),x=discoveryRoster(id)[0]
 const snapshot={locale,cutoffMs:Date.parse(day),counts:{[id]:{[x.qid]:1}}}
 const r=dealDiscovery(d,snapshot)
 const items=r.ids.map((id,i)=>({id,ms:800,text:discoveryRoster(id)[0][locale]}))
 const input={round:r,moves:{answers:items},elapsedMs:4000}
 assert(discovery.validate(input))
 const score=discovery.score(input)
 snapshot.counts[id][x.qid]=500
 assert.equal(discovery.score(input),score)
 assert.notEqual(discoveryResult(dealDiscovery(d,snapshot),0,x.en).score,discoveryResult(r,0,x.en).score)
 assert.equal(discoveryResult(r,0,x.en).score,discoveryResult(r,0,x.hr).score)
 assert.throws(()=>dealDiscovery(d,{...snapshot,cutoffMs:0}))
 assert.throws(()=>dealDiscovery(d,{...snapshot,counts:{[id]:{bad:2}}}))
 assert(!discovery.validate({...input,elapsedMs:3000}))
 assert(!discovery.validate({...input,moves:{answers:items.slice(1)}}))
 assert(!discovery.validate({...input,moves:{answers:[{...items[0],text:'not in the ledger'},...items.slice(1)]}}))
 const sample=discoveryPoints(x,locale,100,0,0)
 assert(Math.abs(sample-discoveryPoints(x,locale,100,1,1))<=1)
 assert(discoveryPoints(x,locale,100,400,400)<sample)
 assert(discoveryPoints(x,locale,100,0,400)>sample)
})
test('five UTC years use every eligible card and avoid same-day concept or answer collisions',t=>{
 const report=knowledgeExposure()
 for(const [l,r] of Object.entries(report)){
  const {quality,...data}=r
  assert.equal(r.days,1826)
  assert.equal(r.dailyCards,discoveryBank.length)
  assert.equal(r.sameDay,0)
  assert.equal(r.miss,0)
  assert(r.easyPrompts>=37)
  assert.equal(r.within20,0)
  assert(r.sevenDayRepeat<10)
  assert(!quality.months)
  assert(Object.values(quality).every(c=>c.answers>=12&&c.scores>=2))
  t.diagnostic(l+' '+JSON.stringify(data))
 }
})
