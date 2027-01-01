import test from 'node:test'
import assert from 'node:assert/strict'
import prompts from '../content/nobody/prompts.json' with {type:'json'}
import objects from '../content/nobody/discovery/objects.json' with {type:'json'}
import {foldNobody,MAX_ANSWER} from '../packages/game-core/nobody.ts'

const locales=['en','bs','hr','sr']
const expected={kitchen:85,instruments:69,bosnian_kitchen:27,balkan_music:30,
 workshop:42,bicycle:42,cake:48,desserts:43}
const labels=a=>locales.map(l=>a[l])
const inherited=id=>['kitchen','instruments'].includes(id)?prompts.find(p=>p.id===id).answers:[]
function localized(row){
 for(const l of locales){
  assert.match(row[l],l==='sr'?/^[\p{Script=Cyrillic} ,.!?'-]+$/u:/^[\p{Script=Latin} ,.!?'-]+$/u)
  assert.equal(row[l],row[l].trim().normalize('NFC'))
 }
}
test('eight sourced prompts, consistent identities and editorial familiarity only',()=>{
 assert.deepEqual(objects.map(p=>p.id).sort(),Object.keys(expected).sort())
 const names=new Map()
 for(const p of objects){
  localized(p.question)
  assert.ok(['easy','medium'].includes(p.tier)&&p.topic.trim())
  assert.ok(p.source.length>=2)
  assert.equal(new Set(p.source).size,p.source.length)
  for(const url of p.source)assert.equal(new URL(url).protocol,'https:')
  assert.equal(new Set(p.answers.map(a=>a.qid)).size,p.answers.length)
  for(const a of p.answers){
   localized(a)
   if(a.note)localized(a.note)
   assert.ok([1,2,3].includes(a.familiarity))
   for(const k of Object.keys(a))assert.ok([...locales,'aliases','forms','note','qid','familiarity'].includes(k),k)
   assert.match(a.qid,/^(Q[1-9]\d*|wl:[a-z][a-z0-9_]*)$/)
   if(names.has(a.qid))assert.deepEqual(labels(a),names.get(a.qid))
   names.set(a.qid,labels(a))
   if(a.qid.startsWith('Q')){
    const old=prompts.find(x=>['kitchen','instruments'].includes(x.id)&&x.answers.some(b=>b.qid===a.qid))
    assert.ok(old,a.qid)
    assert.deepEqual(labels(a),labels(old.answers.find(b=>b.qid===a.qid)))
    if(old.id===p.id)assert.ok(a.aliases?.length||a.forms?.length,a.en)
   }
  }
 }
})

// Additive reference lookup. A spelling belongs to a prompt, not to a global dictionary.
function index(id){
 const keys=new Map()
 for(const a of [...inherited(id),...objects.find(p=>p.id===id).answers]){
  for(const s of [...labels(a),...a.aliases??[],...a.forms??[]]){
   const key=foldNobody(s)
   assert.ok(key&&s.length<=MAX_ANSWER&&s===s.trim().normalize('NFC'),s)
   assert.equal(foldNobody(s.toUpperCase()),key)
   if(keys.has(key))assert.equal(keys.get(key),a.qid,id+' '+s)
   keys.set(key,a.qid)
  }
 }
 return keys
}
test('inherited aliases survive, all forms fit input and no folded spelling changes owner',()=>{
 for(const [id,n] of Object.entries(expected)){
  const keys=index(id)
  assert.equal(new Set(keys.values()).size,n,id)
  console.log(id,n,'answers',keys.size,'folded keys')
 }
 for(const [region,broad] of [['bosnian_kitchen','kitchen'],['balkan_music','instruments']]){
  const base=index(broad)
  for(const [key,qid] of index(region))assert.equal(base.get(key),qid,key)
 }
})

test('regional spellings, cases, Cyrillic, plurals and boundaries',()=>{
 function check(id,examples,reject){
  const keys=index(id)
  for(const [qid,words] of Object.entries(examples))
   for(const word of words.split('|'))assert.equal(keys.get(foldNobody(word)),qid,id+' '+word)
  for(const word of reject)assert.ok(!keys.has(foldNobody(word)),word)
 }
 const coffee={'wl:dzezva':'dzezva|džezvu|ЏЕЗВА','wl:fildzan':'fildžan|fildzani|филџане'}
 const folk={'wl:frula':'frula|frulom|фруле','wl:saz':'saz|сазови','wl:diple':'diple|дипле|diplama'}
 check('kitchen',{...coffee,'wl:air_fryer':'air fryer|ер фрајер|фритеза на врућ ваздух|friteze na vrući zrak',
  'wl:tablespoon':'tablespoon|supene kašike|jušnu žlicu|супена кашика',
  Q81895:'kašika|žlica|kašikama|žlice|кашиком',Q37828:'frižider|hladnjak|frižidera|хладњаку',
  Q182995:'šporet|štednjak|šporeti|štednjakom',Q36539:'rerna|pećnica|rerne|pećnicu',
  Q81881:'fork'},['15 ml','tbsp','brašno','јаја','cheese','šećer','baklava'])
 check('bosnian_kitchen',coffee,['air fryer','mikrovalna','kahva'])
 check('instruments',folk,['pjesma','concert'])
 check('balkan_music',folk,['synthesizer','orkestar'])
 check('workshop',{'wl:screwdriver':'šrafciger|odvijač','wl:hammer':'čekićem|чекић'},['workshop'])
 check('bicycle',{'wl:wheel':'točkovi|kotači','wl:chain':'ланца','wl:fork':'fork'},['bicikl'])
 check('cake',{'wl:flour':'брашно','wl:milk':'mlijeka|млека','wl:egg':'jaja','wl:sugar':'šećera'},['mixer','rerna'])
 check('desserts',{'wl:tufahija':'tufahije','wl:hurmasica':'hurmašicu','wl:baklava':'баклаву'},['brašno','sahan'])
})
