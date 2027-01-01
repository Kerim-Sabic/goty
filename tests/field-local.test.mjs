import cookware from '../content/nobody/discovery/cookware.json' with {type:'json'}
import notes from '../content/nobody/discovery/local-notes.json' with {type:'json'}
import previous from '../content/nobody/discovery/highlights.json' with {type:'json'}
import test from 'node:test'
import assert from 'node:assert/strict'
import {decide,dealDiscovery,discovery,discoveryBank,discoveryCatalog,discoveryMatch,discoveryOffer,discoveryRoster,discoveryResult} from '../packages/game-core/rare.ts'
import {nobody} from '../packages/game-core/nobody.ts'
import {sessionOffer,sessionResult} from '../packages/game-core/answerSession.ts'
import {freshField,isField} from '../packages/game-core/fieldVariant.ts'
import {playableEdition} from '../packages/game-core/currentPlay.ts'
import streets from '../content/nobody/discovery/streets.json' with {type:'json'}
import streetTerms from '../content/nobody/discovery/streets-terms.json' with {type:'json'}
import waters from '../content/nobody/discovery/waters.json' with {type:'json'}
import waterTerms from '../content/nobody/discovery/waters-terms.json' with {type:'json'}
import herbarium from '../content/nobody/discovery/herbarium.json' with {type:'json'}
import gardenTerms from '../content/nobody/discovery/herbarium-terms.json' with {type:'json'}

const languages=['en','bs','hr','sr'],variant='field-3'
const q=(p,w,l='sr')=>discoveryMatch(p,w,l,variant)?.qid
const additions=[...streets,...waters,...herbarium,{id:'kitchen',answers:cookware}]
const variants=[...streetTerms,...waterTerms,...gardenTerms]
const key=(id,x)=>id+' '+x.qid
test('the newest common Endless vocabulary is selected without relabeling an old host, replay or shared ticket',()=>{
 assert.equal(freshField(),variant)
 assert.equal(freshField({}),undefined)
 assert.equal(freshField({discoveryLocal:'field-4',discoveryInstruments:'field-2'}),'field-2')
 assert.equal(freshField({discoveryField:'field-1'}),'field-1')
 assert.equal(freshField({discoveryLocal:variant,discoveryField:'field-1'}),variant)
 for(const stray of [null,'field-4',{},'field-3.x','field-03'])assert.equal(isField(stray),false)
 const t={id:'nobody',seed:220,edition:'discovery-1',mode:'endless',difficulty:'easy',locale:'sr',variant}
 assert.ok(playableEdition(t))
 for(const mode of ['daily','war','duel','raid']){
  assert.equal(playableEdition({...t,mode}),false)
  assert.throws(()=>dealDiscovery({...t,mode}))
 }
})

test('four-language entries and explicit readings are sourced, prompt scoped and replayable through real deals',()=>{
 let changes=0,checks=0
 for(const {id,answers} of additions){
  const before=discoveryRoster(id,'field-2'),after=discoveryRoster(id,variant)
  const active=answers.filter(a=>a.qid!=='wl:dinosaur')
  changes+=active.length
  assert.deepEqual(after.slice(before.length).map(a=>a.qid),active.map(a=>a.qid))
  assert.equal(new Set(after.map(a=>a.qid)).size,after.length)
  assert.equal(discoveryBank.some(c=>c.id===id),true)
  for(const a of active){
   assert.ok(a.source.length&&a.source.every(v=>new URL(v).protocol==='https:'),key(id,a))
   assert.match(a.sr,/\p{Script=Cyrillic}/u)
   if('recall' in a){
    const values=Array.isArray(a.recall)?a.recall:[a.recall]
    assert.ok(values.length>=1&&values.length<=2&&values.every(n=>Number.isInteger(n)&&n>=1&&n<=7))
   }else assert.ok([1,2,3].includes(a.familiarity))
   assert.ok(!before.some(old=>old.qid===a.qid))
  }
  for(const l of languages){
   let round
   for(let seed=0;seed<2000;seed++){
    round=dealDiscovery({seed,mode:'endless',difficulty:'easy',locale:l,variant})
    if(round.ids[0]===id)break
   }
   assert.equal(round.ids[0],id)
   for(const a of after){
    for(const v of new Set([...languages.map(ll=>a[ll]),...a.aliases??[],...a.forms??[]])){
     assert.equal(q(id,v,l),a.qid,key(id,a)+' '+v)
     checks++
    }
    if(!active.some(x=>x.qid===a.qid))continue
    const text=a[l],res=discoveryResult(round,0,text)
    assert.equal(res.pick.qid,a.qid)
    assert.equal(discovery.score({round,moves:{answers:[{id,text,ms:4000}]},elapsedMs:4000}),res.score)
   }
  }
 }
 assert.equal(changes,101)
 assert.ok(checks>10000)
 for(const {id,qid,aliases,forms=[]} of variants)for(const l of languages)for(const text of [...aliases,...forms])
   assert.equal(q(id,text,l),qid,id+' '+text)
 for(const l of languages){
  for(const bad of ['scorpion','dinosaur','dino','škorpion','hen','chicken','eagle'])assert.equal(q('egg_layers',bad,l),undefined)
  for(const bad of ['plane','spook','helmet','spoke','ladder'])assert.equal(q('kitchen',bad,l),undefined)
  assert.equal(q('workshop','rende',l),'wl:hand_plane')
  assert.notEqual(q('kitchen','rende',l),q('workshop','rende',l))
 }
})

test('the exact language and the question identify the person, including the S and Š distinction',()=>{
 for(const l of languages)for(const [id,t,qid] of [
   ['physics','Smith','Q76373'],['physics','Smit','Q76373'],['physics','Смит','Q76373'],
   ['physics','Шмит','Q201452'],['physics','Šmit','Q201452'],
   ['chemistry','Стајн','Q156492'],['medicine','Smit','Q108896'],['medicine','Келер','Q77160'],
   ['medicine','Мари','Q192282'],['medicine','Samuelson','Q295768'],['economics','Шилер','Q338151'],
   ['economics','Смит','Q295717'],['economics','Smit','Q295717']
 ])assert.equal(q(id,t,l),qid,id+' '+t)
 for(const l of languages)for(const [id,t] of [['literature','Шилер'],['literature','Рено'],['literature','Карлсон'],
    ['economics','Бејкер'],['chemistry','Фајер'],['peace','Кларк'],['medicine','Хекман'],['actor','Хупер']]){
  assert.equal(discoveryOffer(id,t,l,variant).kind,'reject',id+' '+t)
 }
})

test('shared surnames score only the chosen person, with both names replayable on old and current tickets',()=>{
 for(const [id,t,ids] of [['physics','Frank',['Q192703','Q57066']],['physics','Франк',['Q192703','Q57066']],
   ['physics','Лоренц',['Q169577','Q41688']],['chemistry','Смит',['Q56868017','Q232289']],
   ['chemistry','Smith',['Q56868017','Q232289']]])for(const locale of languages){
  assert.equal(q(id,t,locale),undefined)
  assert.equal(decide(id,t,locale,variant).kind,'ambiguous')
  const old={...nobody.generate(7,'hard',locale,'endless'),ids:[id]}
  for(const r of [old,...[undefined,'field-1','field-2',variant].map(v=>({...old,version:'discovery-1',variant:v}))]){
    const o=sessionOffer(r,0,t)
    assert.equal(o.kind,'choose',id+' '+t)
    assert.deepEqual(o.options.map(x=>x.qid),ids)
    for(const x of o.options)assert.equal(sessionResult(r,0,x.name).pick.qid,x.qid)
  }
 }
 // Archived raw answers retain their original scores, even when the current UI asks first.
 assert.equal(discoveryMatch('chemistry','Смит','sr','field-2').qid,'Q56868017')
 assert.equal(discoveryMatch('physics','Смит','sr','field-2'),null)
})

test('the display name for every prize winner remains playable and historical names stay intact',()=>{
 let count=0
 for(const p of discoveryCatalog.filter(p=>['oscars','nobels'].includes(p.family)))for(const a of p.answers){
  for(const l of languages){
   assert.equal(q(p.id,a[l],l),a.qid,key(p.id,a))
   count++
  }
  for(const word of a.aliases??[]){
   if(discoveryMatch(p.id,word,'sr','field-2')?.qid!==a.qid)continue
   const current=discoveryOffer(p.id,word,'sr',variant)
   if(current.kind==='choose')assert.ok(current.options.some(o=>o.qid===a.qid))
   else assert.equal(q(p.id,word),a.qid,word)
  }
 }
 assert.ok(count>4000)
})

test('each new reveal is about a specific playable answer in every language',()=>{
 const seen=new Set(previous.map(x=>x.qid))
 assert.ok(notes.length>=15)
 for(const {qid,note,source} of notes){
  assert.ok(!seen.has(qid))
  seen.add(qid)
  const target=additions.find(c=>c.answers.some(a=>a.qid===qid))
  assert.ok(target,qid)
  assert.equal(new URL(source).protocol,'https:')
  const person=discoveryRoster(target.id,variant).find(a=>a.qid===qid)
  for(const l of languages){
   assert.equal(q(target.id,person[l],l),qid)
   assert.equal(note[l],note[l].trim().normalize('NFC'))
   assert.ok(note[l].length>15&&note[l].length<=80,qid+' '+l)
   assert.equal(/\p{Script=Cyrillic}/u.test(note[l]),l==='sr')
   assert.deepEqual(note[l].match(/\d+/g),note.en.match(/\d+/g))
  }
 }
})

test('a combining mark cannot bypass confirmation of a corrected surname on older tickets',()=>{
 for(const [id,name,qid] of [['physics','Šmit','Q201452'],['economics','Šiler','Q338151']])for(const locale of languages){
  const old={...nobody.generate(10,'hard',locale,'endless'),ids:[id]}
  for(const r of [old,{...old,version:'discovery-1',variant:'field-2'}]){
   const seen=sessionOffer(r,0,name.normalize('NFD'))
   assert.equal(seen.kind,'form')
   assert.equal(seen.options[0].qid,qid)
   assert.equal(sessionResult(r,0,seen.options[0].name).pick.qid,qid)
  }
 }
})
