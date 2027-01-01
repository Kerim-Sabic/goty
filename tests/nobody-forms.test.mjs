import test from 'node:test'
import assert from 'node:assert/strict'
import prompts from '../content/nobody/prompts.json' with {type:'json'}
import examples from '../content/nobody/examples.json' with {type:'json'}
import {matchNobody,nobody,nobodyPanel,nobodyResult,reviewedRoster,foldNobody} from '../packages/game-core/nobody.ts'
import {MIN_FORM,formsFromRoster,nobodyForms,nobodyFormsOf,resolveNobody,suggestNobody} from '../packages/game-core/nobodyForms.ts'

const locales=['en','bs','hr','sr']

// Written by hand from ordinary usage, independent of the generator's rules.
const natural=[
 ['eu','bs','Njemačkoj','Njemačka'],['eu','hr','Njemačkom','Njemačka'],['eu','sr','Немачкој','Немачка'],['eu','sr','nemackoj','Немачка'],
 ['eu','bs','Italijom','Italija'],['eu','hr','Francuskoj','Francuska'],['countries','bs','Hrvatskoj','Hrvatska'],
 ['croatia','hr','Istarsku županiju','Istarska županija'],['croatia','hr','Splitsko-dalmatinsku županiju','Splitsko-dalmatinska županija'],
 ['zodiac_animals','bs','konja','Konj'],['zodiac_animals','sr','коња','Коњ'],['zodiac_animals','bs','pijetla','Pijetao'],['zodiac_animals','bs','vola','Vol'],
 ['flightless','bs','nojevi','Noj'],
 ['kitchen','en','a fork','Fork'],['kitchen','en','knives','Knife'],['kitchen','en','the kettle','Kettle'],
 ['flightless','en','ostriches','Common ostrich'],['flightless','en','the penguin','Penguin'],['instruments','en','the violin','Violin'],
]

test('natural forms the live matcher rejects get exactly one offer, of the right answer',()=>{
 for(const [id,locale,text,name] of natural){
   const own=reviewedRoster(id,locale,'').find(a=>a[locale]===name)
   assert.ok(own,id+' '+name)
   const qid=own.qid
   assert.equal(matchNobody(id,text,locale),null,'shipped matcher rejects '+text)
   const r=resolveNobody(id,text,locale)
   assert.equal(r.kind,'form',text)
   assert.equal(r.options[0].qid,qid,text)
   assert.equal(r.options[0].name,own[locale],text)
   assert.equal(r.options[0].typed,text.trim())
   // The name that would be submitted is accepted by the unchanged matcher as that answer.
   assert.deepEqual(matchNobody(id,r.options[0].name,locale),{qid,corrected:false})
 }
})

test('everything the live matcher accepts is still accepted as typed',()=>{
 let n=0
 for(const p of prompts)for(const a of p.answers)for(const locale of locales){
   for(const spelling of [...locales.map(l=>a[l]),...a.aliases??[]]){
     assert.equal(resolveNobody(p.id,spelling,locale).kind,'accept',p.id+' '+spelling)
     n++
   }
 }
 for(const {id,text,qid} of examples.spelling){
   const r=resolveNobody(id,text)
   assert.equal(r.kind,qid?'accept':'reject',text)
 }
 assert.ok(n>40000,String(n))
})

test('a form of one answer that the typo rule credits to another is a choice, not a silent credit',()=>{
 // Shipped: "zmaja" (dragon, accusative) is one letter from Zmija (snake) and is credited as the snake.
 for(const locale of ['bs','hr']){
   assert.equal(matchNobody('zodiac_animals','zmaja',locale).qid,'Q2102')
   const r=resolveNobody('zodiac_animals','zmaja',locale)
   assert.equal(r.kind,'choose')
   assert.deepEqual(r.options.map(o=>o.qid),['Q7559','Q2102'])
   for(const o of r.options)assert.equal(matchNobody('zodiac_animals',o.name,locale).qid,o.qid)
 }
 assert.deepEqual(resolveNobody('zodiac_animals','Змаја','sr').options.map(o=>o.name),['Змај','Змија'])
 assert.deepEqual(resolveNobody('countries','the Zambia','en').options.map(o=>o.qid),['Q953','Q1005'])
 // Ordinary typos are untouched.
 assert.equal(resolveNobody('countries','Frnace','en').kind,'accept')
 assert.equal(resolveNobody('zodiac_animals','zmiju','bs').kind,'accept')
})

test('off-list, short, guarded, people and other-language forms get no offer',()=>{
 const none=[
   ['eu','bs','Islandu'],['eu','bs','Srbiju'],['eu','sr','Норвешку'],['eu','bs','Norvešku'],['countries','bs','Kongu'],
   ['zodiac_animals','bs','psa'],['months','bs','xyz'],['countries','bs','Hrv'],
   ['peace','bs','Nelsonu Mandeli'],['physics','en','the Einstein'],['eu','en','Njemačkoj'],['kitchen','bs','a fork'],
   ['eu','bs','Njemačkoj\n'],['eu','bs','Njemačkoj'.padEnd(65,'x')],['missing','bs','Njemačkoj'],
 ]
 for(const [id,locale,text] of none){
   assert.notEqual(resolveNobody(id,text,locale).kind,'form',text)
   assert.equal(suggestNobody(id,text,locale),null,text)
 }
 // Norway is a form on the list it belongs to.
 assert.equal(resolveNobody('countries','Norvešku','bs').kind,'accept')
 assert.equal(resolveNobody('countries','Norveškoj','bs').options[0].name,'Norveška')
 for(const p of prompts)for(const locale of locales)for(const form of nobodyForms(p.id,locale).keys())assert.ok(form.length>=MIN_FORM)
})

test('shared forms, and forms equal to a real name, are never offered',()=>{
 const roster=[
   {qid:'A',en:'Fox',bs:'Lisica',hr:'Lisica',sr:'Лисица'},
   {qid:'B',en:'Vixen',bs:'Lisica',hr:'Lisica',sr:'Лисица'},
   {qid:'C',en:'Lime',bs:'Lipa',hr:'Lipa',sr:'Липа'},
   {qid:'D',en:'Lipe',bs:'Lipe',hr:'Lipe',sr:'Липе'},
 ]
 const forms=formsFromRoster('kitchen','bs',roster)
 assert.equal(forms.get('lisicu'),null)
 assert.equal(forms.get('lipu'),'C')
 assert.equal(forms.has('lipe'),false)
 assert.equal(formsFromRoster('peace','bs',roster).size,0)
 // Every real name anywhere is kept out of every table.
 const real=new Set(prompts.flatMap(p=>p.answers.flatMap(a=>[...locales.map(l=>foldNobody(a[l])),...(a.aliases??[]).map(foldNobody)])))
 for(const p of prompts)for(const locale of ['en','bs'])for(const form of nobodyForms(p.id,locale).keys())assert.ok(!real.has(form),form)
})

test('answering through an offer scores exactly like typing the list name',()=>{
 let checked=0
 for(let seed=0;seed<400;seed++){
   const locale=locales[seed%4],mode=['daily','war','duel','endless'][seed%4]
   const round=nobody.generate(seed,'easy',locale,mode)
   const typed=[],direct=[]
   round.ids.forEach((id,i)=>{
     const {picks}=nobodyPanel(round,i)
     const pick=picks[(seed*7+i)%picks.length]
     const own=reviewedRoster(id,locale,round.day??'').find(a=>a.qid===pick.qid)
     const form=nobodyFormsOf(id,locale,own[locale]).find(f=>resolveNobody(id,f,locale,round.day).kind==='form')
     const via=form?resolveNobody(id,form,locale,round.day).options[0].name:pick.name
     if(form)checked++
     typed.push({id,text:via,ms:900})
     direct.push({id,text:pick.name,ms:900})
     assert.deepEqual(nobodyResult(round,i,via),nobodyResult(round,i,pick.name))
   })
   const a={round,moves:{answers:typed},elapsedMs:10000},b={round,moves:{answers:direct},elapsedMs:10000}
   assert.equal(nobody.validate(a),true)
   assert.equal(nobody.score(a),nobody.score(b))
 }
 assert.ok(checked>300,String(checked))
})

test('offers carry names only, are frozen and deterministic',()=>{
 const a=resolveNobody('eu','Njemačkoj','bs'),b=resolveNobody('eu','Njemačkoj','bs')
 assert.deepEqual(a,b)
 assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.options)&&Object.isFrozen(a.options[0]))
 assert.deepEqual(Object.keys(a.options[0]).sort(),['name','qid','typed'])
})
