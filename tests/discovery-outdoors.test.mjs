import test from 'node:test'
import assert from 'node:assert/strict'
import rows from '../content/nobody/discovery/outdoors.json' with {type:'json'}
import {recognize,knownWords} from '../packages/game-core/answerKnowledge.ts'
import {discoveryCatalog} from '../packages/game-core/rare.ts'

const locales=['en','bs','hr','sr']
const categories=rows.map(c=>({...c,family:c.id}))
const ids=['bih_mountains','balkan_rivers','freshwater_fish','horned_animals','egg_layers',
 'breads','garden_tools','traffic_signs','stadium','measuring_jobs','european_trees','flowers','spices']
const labels=a=>locales.map(l=>a[l])
const terms=a=>[...labels(a),...a.aliases??[],...a.forms??[]]
const words=knownWords([...discoveryCatalog,...categories])
function checkText(row){
 for(const l of locales){
  const s=row[l]
  assert.ok(s?.trim()&&s===s.trim().normalize('NFC'),s)
  assert.match(s,l==='sr'?/^[\p{Script=Cyrillic} ,.!?'-]+$/u:/^[\p{Script=Latin} ,.!?'-]+$/u)
 }
}
test('independent sourced easy questions, consistent identities and original localized copy',()=>{
 assert.deepEqual(categories.map(c=>c.id).sort(),[...ids].sort())
 const prior=discoveryCatalog.filter(c=>!ids.includes(c.id)).flatMap(c=>c.answers)
 const names=new Map(prior.map(a=>[a.qid,labels(a)]))
 const byEnglish=new Map(prior.map(a=>[a.en,a.qid]))
 for(const c of rows){
  assert.equal(c.tier,'easy')
  assert.ok(c.topic.trim())
  checkText(c.question)
  assert.ok(c.source.length>=2)
  assert.equal(new Set(c.source).size,c.source.length,c.id)
  for(const url of c.source)assert.equal(new URL(url).protocol,'https:')
  assert.ok(c.answers.length>=20)
  assert.equal(new Set(c.answers.map(a=>a.qid)).size,c.answers.length,c.id)
  for(const a of c.answers){
   checkText(a)
   if(a.note)checkText(a.note)
   assert.ok([1,2,3].includes(a.familiarity))
   assert.match(a.qid,/^(Q[1-9]\d*|wl:[a-z][a-z0-9_]*)$/)
   for(const k of Object.keys(a))assert.ok([...locales,'qid','aliases','forms','note','familiarity'].includes(k))
   if(a.qid.startsWith('Q'))assert.ok(prior.some(b=>b.qid===a.qid),a.qid)
   if(names.has(a.qid))assert.deepEqual(labels(a),names.get(a.qid),a.qid)
   // The inherited Violet names a colour. Here the answer is a flower.
   if(byEnglish.has(a.en)&&a.en!=='Violet')assert.equal(a.qid,byEnglish.get(a.en),a.en)
   names.set(a.qid,labels(a))
   byEnglish.set(a.en,a.qid)
  }
 }
})
test('every label, alias and form resolves to exactly one verified answer in each locale',()=>{
 let calls=0
 for(const c of categories){
  for(const a of c.answers){
   for(const s of terms(a)){
    assert.ok(!(/\p{Script=Latin}/u.test(s)&&/\p{Script=Cyrillic}/u.test(s)),s)
    assert.ok(s&&s.length<=64&&s===s.trim().normalize('NFC'),s)
    for(const locale of locales){
     const r=recognize(c,s,locale,words)
     const context=[c.id,a.en,s,locale,r.kind].join(' / ')
     assert.equal(r.confidence,'verified',context)
     assert.deepEqual(r.options.map(x=>x.qid),[a.qid],context)
     if(s===a[locale])assert.equal(r.kind,'exact',context)
     calls++
    }
   }
  }
  console.log(c.id,c.answers.length,knownWords([c]).size)
 }
 console.log('verified',calls)
})
test('regional and mixed-script inputs, shared identities and wrong-family controls',()=>{
 function check(id,targets,wrong){
  const c=categories.find(c=>c.id===id)
  for(const l of locales){
   for(const [name,s] of targets){
    const found=recognize(c,s,l)
    assert.equal(found.confidence,'verified',s)
    assert.deepEqual(found.options.map(a=>a.en),[name],s)
   }
   for(const s of wrong)assert.notEqual(recognize(c,s,l,words).confidence,'verified',s)
  }
 }
 check('bih_mountains',[['Bjelašnica','BJELASNICA'],['Prenj','Прењу']],['Everest','Sarajevo'])
 check('balkan_rivers',[['Danube','Дунавом'],['Drina','rijeka Drina'],['Drina','Drinu'],['Drin','Drimu']],['Nile','Jadran','Drini'])
 check('freshwater_fish',[['Zander','smudj'],['Trout','пастрмку']],['herring gull','delfin'])
 check('horned_animals',[['Goat','jarac'],['Sheep','ован'],['Ox','во']],['deer','los','jelen','srna','unicorn'])
 check('egg_layers',[['Platypus','cudnovati kljunas'],['Snake','змије']],['chicken','penguin','ној','dog'])
 check('breads',[['Somun','somuni'],['Proja','проја']],['baklava','wheat'])
 check('garden_tools',[['Spade','štihača'],['Rake','грабуље']],['soil','vrt'])
 check('traffic_signs',[['Roadworks','радови на путу'],['Give way','yield']],['bus','automobil'])
 check('stadium',[['Goalpost','врaтница'],['Crossbar','greda']],['referee','navijač'])
 check('measuring_jobs',[['Tailor','кројачица'],['Surveyor','geodet']],['thermometer','metar'])
 check('european_trees',[['Serbian spruce','оморика'],['Oak','hrastovi']],['eucalyptus','redwood'])
 check('flowers',[['Violet','љубичице'],['Tulip','lale']],['blue','tree'])
 check('spices',[['Cumin','kumin'],['Caraway','ким'],['Ginger','djumbir']],['brownie','kolač'])
})
