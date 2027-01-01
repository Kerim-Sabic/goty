import test from 'node:test'
import assert from 'node:assert/strict'
import additions from '../content/nobody/discovery/trades.json' with {type:'json'}
import {discoveryBank} from '../packages/game-core/rare.ts'
import {knownWords,recognize} from '../packages/game-core/answerKnowledge.ts'

const locales=['en','bs','hr','sr']
const terms=a=>new Set([...locales.map(l=>a[l]),...a.aliases??[],...a.forms??[]])
const original=id=>discoveryBank.find(c=>c.id===id)
const combined=additions.map(({id,answers})=>{
  const base=original(id)
  return {...base,answers:[...base.answers,...answers]}
})
const words=knownWords([...discoveryBank,...combined])

test('standalone extensions have provenance, distinct identities and no verified roster overlap',()=>{
  assert.deepEqual(additions.map(c=>[c.id,c.answers.length]),[['cake',23],['measuring_jobs',21],['kitchen',6]])
  const ids=new Set(discoveryBank.flatMap(c=>c.answers.map(a=>a.qid)))
  const english=new Set(discoveryBank.flatMap(c=>c.answers.map(a=>a.en.toLowerCase())))
  for(const {id,answers} of additions)for(const a of answers){
    assert.match(a.qid,/^wl:[a-z][a-z0-9_]*$/)
    assert(!ids.has(a.qid),a.qid)
    assert(!english.has(a.en.toLowerCase()),a.en)
    ids.add(a.qid)
    english.add(a.en.toLowerCase())
    assert([1,2,3].includes(a.familiarity))
    assert(a.aliases.length&&a.forms.length&&a.source.length)
    for(const url of a.source)assert.equal(new URL(url).protocol,'https:')
    assert.match(a.sr,/\p{Script=Cyrillic}/u)
    for(const text of terms(a)){
      assert(text.length&&text.length<=64&&text===text.trim().normalize('NFC'),text)
      assert(!(/\p{Script=Latin}/u.test(text)&&/\p{Script=Cyrillic}/u.test(text)),text)
      for(const l of locales)assert.notEqual(recognize(original(id),text,l).confidence,'verified',id+' / '+text)
    }
  }
})

test('all added spellings resolve uniquely, retaining all verified old labels, aliases and cases',()=>{
  let added=0,old=0
  for(const category of combined){
    const base=original(category.id)
    for(const a of category.answers)for(const text of terms(a))for(const l of locales){
      const before=recognize(base,text,l)
      if(base.answers.includes(a)){
        if(before.confidence!=='verified')continue
        old++
      }else added++
      const r=recognize(category,text,l,words)
      assert.equal(r.confidence,'verified',a.qid+' / '+text+' / '+l)
      assert.deepEqual(r.options.map(x=>x.qid),[a.qid],text)
      if(text===a[l])assert.equal(r.kind,'exact')
    }
  }
  console.log({added,old})
})

test('spoken misses, transliteration and neighbouring identities',()=>{
  function check(id,cases,negative){
    const c=combined.find(q=>q.id===id)
    for(const l of locales){
      for(const [text,qid] of Object.entries(cases)){
        const r=recognize(c,text,l,words)
        assert.equal(r.confidence,'verified',text)
        assert.deepEqual(r.options.map(a=>a.qid),['wl:'+qid],text)
      }
      for(const text of negative)assert.notEqual(recognize(c,text,l,words).confidence,'verified',text)
    }
  }
  check('cake',{mak:'poppy_seeds','млевени мак':'poppy_seeds',kvasac:'yeast',margarin:'margarine',
    griz:'semolina',piskote:'ladyfingers',keks:'biscuits','vanilin secer':'vanilla_sugar', sir:'cheese',
    'krem sir':'cream_cheese',kvark:'quark','сирће':'vinegar',ocat:'vinegar',cherries:'sweet_cherry',
    'sour cherries':'sour_cherry',jufka:'filo_pastry',rum:'rum','food colouring':'food_coloring'},
    ['kora','plasterer','moler','kitchen timer'])
  check('measuring_jobs',{arhitekt:'architect',arhitekta:'architect','грађевински инжењер':'engineer',
    inzenjer:'engineer',apotekar:'pharmacist',farmaceut:'pharmacist','pharmacy technician':'pharmacy_technician',
    mesar:'butcher',zlatar:'jeweler',dentist:'dentist',welder:'metal_welder',parketar:'wood_floor_installer'},
    ['banker','bakery','tablet','welding machine'])
  check('kitchen',{'slow cooker':'slow_cooker',termos:'vacuum_flask',thermos:'vacuum_flask',
    'тајмер':'kitchen_timer',timer:'kitchen_timer','casserole dish':'casserole_dish'},
    ['yeast','welder','olive oil','coffee beans'])
})
