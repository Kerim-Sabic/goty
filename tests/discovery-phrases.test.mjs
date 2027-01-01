import test from 'node:test'
import assert from 'node:assert/strict'
import rows from '../content/nobody/discovery/phrases.json' with {type:'json'}
import {discoveryBank,discoveryCatalog} from '../packages/game-core/rare.ts'
import {answerKey,knownWords,recognize} from '../packages/game-core/answerKnowledge.ts'

const langs=['en','bs','hr','sr']
const old=new Map(discoveryBank.map(c=>[c.id,c]))
const baseline=knownWords(discoveryCatalog)
const additions=new Map(rows.map(r=>[r.id+'/'+r.qid,r]))
const overlay=new Map(discoveryBank.map(c=>[c.id,{...c,answers:c.answers.map(a=>{
 const r=additions.get(c.id+'/'+a.qid)
 return r?{...a,aliases:[...a.aliases??[],...r.aliases],forms:[...a.forms??[],...r.forms]}:a
})}]))
const extended=knownWords(discoveryCatalog.map(c=>overlay.get(c.id)??c))
const key=s=>answerKey(s).replace(/[ .'\-]/gu,'')
const names=a=>[...langs.map(l=>a[l]),...a.aliases??[],...a.forms??[]]
const before=(id,s,l)=>recognize(old.get(id),s,l,baseline)
const after=(id,s,l)=>recognize(overlay.get(id),s,l,extended)
// These already lead to a correction offer. All other rows fill outright gaps.
const alreadyOffered=new Set(['kitchen/zdela','kitchen/cedilo','bosnian_kitchen/zdela'])

test('overlay only extends unique existing answers with new phrase keys',()=>{
 assert.equal(additions.size,rows.length)
 const owners=new Map(),keys=new Set()
 let terms=0
 for(const r of rows){
  const {id,qid,aliases,forms}=r
  assert.deepEqual(Object.keys(r).sort(),['aliases','forms','id','qid'])
  assert.equal(old.get(id)?.answers.filter(a=>a.qid===qid).length,1,id+'/'+qid)
  assert.ok(Array.isArray(aliases)&&Array.isArray(forms)&&aliases.length+forms.length)
  for(const s of [...aliases,...forms]){
   const k=key(s)
   assert.ok(s===s.trim().normalize('NFC')&&s.length<=64&&k.length>=5,s)
   assert.match(s,/^[\p{L} -]+$/u)
   assert.ok(!baseline.has(k),s)
   assert.ok(!keys.has(id+'/'+k),s)
   if(owners.has(k))assert.equal(owners.get(k),qid,s)
   owners.set(k,qid)
   keys.add(id+'/'+k)
   terms++
  }
 }
 assert.ok(terms>=80&&terms<=140)
 console.log({rows:rows.length,terms,unique:owners.size})
})

test('all four languages resolve only to the proposed canonical identity',()=>{
 let cases=0,offers=0
 for(const {id,qid,aliases,forms} of rows)for(const [kind,list] of [['alias',aliases],['form',forms]]){
  for(const s of list)for(const l of langs){
   const prior=before(id,s,l)
   if(alreadyOffered.has(id+'/'+s)){
    assert.equal(prior.confidence,'suggest')
    assert.equal(prior.options[0].qid,qid)
    offers++
   }else assert.equal(prior.kind,'unlisted',id+' '+s+' '+l)
   for(const v of new Set([s,answerKey(s)])){
    const hit=after(id,v,l)
    assert.equal(hit.kind,kind,id+' '+v)
    assert.equal(hit.confidence,'verified')
    assert.deepEqual(hit.options.map(a=>a.qid),[qid])
    const original=before(id,hit.options[0][l],l)
    assert.equal(original.confidence,'verified')
    assert.equal(original.options[0].qid,qid)
    cases++
   }
  }
 }
 assert.equal(offers,alreadyOffered.size*langs.length)
 console.log({cases,offers})
})

test('unchanged prior verified decisions on the frozen bank including articles',()=>{
 let checked=0
 for(const [id,c] of old){
  const all=new Set(c.answers.flatMap(names))
  if(rows.some(r=>r.id===id)){
   for(const s of [...all])for(const article of ['a','an','the'])all.add(article+' '+s)
  }
  for(const s of all)for(const l of langs){
   const first=before(id,s,l)
   if(first.confidence!=='verified')continue
   const next=after(id,s,l)
   assert.equal(next.confidence,'verified')
   assert.equal(next.kind,first.kind)
   assert.equal(next.options[0].qid,first.options[0].qid)
   checked++
  }
 }
 console.log({checked})
})

test('regional scripts and risky standalone words',()=>{
 for(const [id,s,en] of [
  ['kitchen','кувало','Kettle'],['kitchen','хватаљка','Tongs'],['kitchen','цедило','Colander'],
  ['kitchen','здела','Bowl'],['cake','поморанџа','Orange'],['kitchen','scales','Kitchen scale'],
  ['kitchen','scale','Kitchen scale'],['kitchen','valjak','Rolling pin'],['workshop','комбинерке','Pliers'],
  ['bicycle','шпице точка','Spoke'],['workshop','столарско ренде','Hand plane'],
  ['kitchen','rende','Grater'],['kitchen','чајне кашичице','Teaspoon'],['kitchen','žlice za juhu','Tablespoon']
 ]){
  const r=after(id,s,'sr')
  assert.equal(r.confidence,'verified',s)
  assert.equal(r.options[0].en,en)
 }
 const traps={kitchen:['otvarač','posuda','stol','kitchen','boil','salt','olive oil','žlica šećera','tbsp','tsp'],
  instruments:['bas','bass','udaraljke'],bicycle:['gear','sajla','spice','špice','špic','pumpa'],
  workshop:['rende','grinder','radionica'],cake:['cheese','vanilin šećer','margarin','krem'],
  desserts:['štrudla','slatko'],garden_tools:['fork','shears'],bosnian_kitchen:['sofra','hošaf']}
 for(const [id,terms] of Object.entries(traps))for(const s of terms)for(const l of langs)
  assert.notEqual(after(id,s,l).confidence,'verified',id+' '+s)
})
