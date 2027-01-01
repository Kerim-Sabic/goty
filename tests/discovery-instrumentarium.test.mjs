import assert from 'node:assert/strict'
import test from 'node:test'
import additions from '../content/nobody/discovery/instrumentarium.json' with {type:'json'}
import {discoveryCatalog,discoveryRoster,discoveryOffer} from '../packages/game-core/rare.ts'
import {fieldCatalog,narrower,parentOf} from '../packages/game-core/fieldLexicon.ts'
import {answerKey,knownWords,recognize} from '../packages/game-core/answerKnowledge.ts'

const locales=['en','bs','hr','sr']
const baseline=fieldCatalog(new Map(discoveryCatalog.map(c=>[c.id,c])))
const overlay=new Map(baseline)
const names=a=>[...locales.map(l=>a[l]),...a.aliases??[],...a.forms??[]]
for(const {id,answers} of additions){
 const c=baseline.get(id)
 assert.deepEqual(c.answers,discoveryRoster(id,'field-1'))
 overlay.set(id,{...c,answers:[...c.answers,...answers]})
}
const before=knownWords([...baseline.values()])
const after=knownWords([...overlay.values()])
const match=(id,text,l)=>recognize(overlay.get(id),text,l,after)

test('Explicit memberships, shared labels, stable identities and sources',()=>{
 const strings='lyre zither qanun appalachian_dulcimer shamisen charango clavichord pipa kora'.split(' ').map(s=>'wl:'+s)
 const expected={instruments:[...strings,'wl:cajon','wl:supeljka'],strings,
  balkan_music:['wl:zither','wl:qanun','wl:supeljka','Q6607','wl:oud']}
 assert.deepEqual(additions.map(c=>c.id),Object.keys(expected))
 const seen=new Map()
 for(const {id,answers} of additions){
   assert.deepEqual(answers.map(a=>a.qid).sort(),expected[id].slice().sort())
   for(const a of answers){
     assert.ok(!baseline.get(id).answers.some(b=>b.qid===a.qid))
     if(seen.has(a.qid))assert.deepEqual(a,seen.get(a.qid))
     seen.set(a.qid,a)
     for(const c of baseline.values())for(const b of c.answers)if(b.qid===a.qid)
       for(const l of locales)assert.equal(a[l],b[l])
     assert.ok(a.source.length && a.source.every(s=>new URL(s).protocol==='https:'))
     assert.match(a.sr,/^[\p{Script=Cyrillic} ]+$/u)
     assert.ok([1,2,3].includes(a.familiarity))
   }
 }
 assert.equal(seen.size,13)
})

test('Every spelling and folded form resolves in all locales without shadowing',t=>{
 let checks=0,prior=0
 for(const {id,answers} of additions)for(const l of locales){
   for(const a of answers)for(const text of new Set(names(a).flatMap(v=>[v,answerKey(v)]))){
     const status=recognize(baseline.get(id),text,l,before)
     assert.notEqual(status.confidence,'verified',id+' '+text)
     assert.ok(!parentOf(id,text))
     const hit=match(id,text,l)
     assert.equal(hit.confidence,'verified',id+' '+text)
     assert.deepEqual(hit.options.map(o=>o.qid),[a.qid],text)
     checks++
   }
   for(const a of baseline.get(id).answers)for(const text of new Set(names(a))){
     const old=recognize(baseline.get(id),text,l,before)
     assert.deepEqual(match(id,text,l),old,id+' '+text)
     prior++
   }
 }
 t.diagnostic(JSON.stringify({checks,prior}))
})

test('Qualified names still require confirmation and exclusions stay out',()=>{
 for(const {id} of additions)for(const l of locales){
   for(const r of narrower.filter(r=>r.prompts.includes(id)))for(const term of r.terms){
     assert.notEqual(match(id,term,l).confidence,'verified',term)
     assert.equal(parentOf(id,term),r.parent)
     const offer=discoveryOffer(id,term,l,'field-1')
     assert.equal(offer.options[0].relation,'narrower')
     assert.equal(offer.options[0].qid,r.parent)
   }
   for(const term of ['bas','bass','dulcimer','lyra','šiljak','udaraljke'])
     assert.equal(match(id,term,l).confidence,'none',term)
 }
 for(const term of ['кахон','Шупељка','cajon','šupelka','бубањ','celesta'])
   assert.notEqual(match('strings',term,'sr').confidence,'verified',term)
 for(const term of ['drum kit','drum set','cajón','čelo','lira','pipa','kora','klavikord'])
   assert.notEqual(match('balkan_music',term,'hr').confidence,'verified',term)
 for(const [term,qid] of [['kretska lira','wl:lyra'],['lira','wl:lyre'],['cimbal','wl:cimbalom'],
    ['santur','wl:santouri'],['канун','wl:qanun'],['цитра','wl:zither'],['чаранго','wl:charango']])
   assert.equal(match('strings',term,'sr').options[0]?.qid,qid)
})

test('field-2 exposes the reviewed overlay in the ordinary matcher without changing archived readings',async()=>{
 const {discoveryMatch,dealDiscovery}=await import('../packages/game-core/rare.ts')
 for(const {id,answers} of additions){
   const values=answers.map(a=>a.qid)
   assert.deepEqual(discoveryRoster(id,'field-2').map(v=>v.qid),overlay.get(id).answers.map(v=>v.qid))
   for(const locale of locales){
     for(const a of overlay.get(id).answers)for(const reading of names(a)){
       assert.equal(discoveryMatch(id,reading,locale,'field-2')?.qid,a.qid,reading)
       if(values.includes(a.qid))assert.notEqual(discoveryMatch(id,reading,locale,'field-1')?.qid,a.qid)
     }
   }
 }
 const request={seed:0,locale:'hr',difficulty:'easy',mode:'endless',variant:'field-2'}
 assert.equal(dealDiscovery(request).variant,'field-2')
 assert.throws(()=>dealDiscovery({...request,variant:'field-4'}))
 for(const mode of ['war','daily','duel'])assert.throws(()=>dealDiscovery({...request,mode}))
})
