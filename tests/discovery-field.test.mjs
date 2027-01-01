import assert from 'node:assert/strict'
import test from 'node:test'
import {discoveryBank,dealDiscovery,discovery,discoveryRoster,discoveryOffer,discoveryMatch,discoveryIds,discoveryPanel} from '../packages/game-core/rare.ts'
import {narrower,FIELD,parentOf} from '../packages/game-core/fieldLexicon.ts'
import {sessionOffer,sessionResult} from '../packages/game-core/answerSession.ts'
import {playableEdition} from '../packages/game-core/currentPlay.ts'
import {checkEncore} from '../packages/game-core/nobodyEncore.ts'
const langs=['en','bs','hr','sr']
const terms=a=>new Set([a.en,a.bs,a.hr,a.sr,...a.aliases??[],...a.forms??[]])
function ticket(id,locale='en'){
 const base={locale,difficulty:'hard',mode:'endless'}
 for(let seed=0;seed<2048;seed++)if(discoveryIds({...base,seed})[0]===id)return {...base,seed}
 throw Error(id)
}

test('the field edition verifies every official name, form and alias in its own category',t=>{
 let count=0,newTerms=0,extra=0,offers=0
 for(const {id,answers:original} of discoveryBank){
  const rows=discoveryRoster(id,FIELD)
  extra+=rows.length-original.length
  assert.equal(new Set(rows.map(a=>a.qid)).size,rows.length)
  for(const a of rows){
   const before=original.find(v=>v.qid===a.qid)
   if(!before)assert(a.source.length&&a.source.every(url=>new URL(url).protocol==='https:'))
   for(const spelling of terms(a)){
    if(!before||!terms(before).has(spelling))newTerms++
    for(const l of langs){
     count++
     const hit=discoveryMatch(id,spelling,l,FIELD)
     if(!hit&&['one_symbol','elements'].includes(id)){
       const proposal=discoveryOffer(id,spelling,l,FIELD)
       assert.equal(proposal.kind,'form')
       assert.equal(proposal.options[0].qid,a.qid)
       offers++
     }else assert.equal(hit?.qid,a.qid,[id,spelling,l,a.qid,hit?.qid].join('/'))
    }
   }
  }
 }
 const before=discoveryBank.reduce((n,c)=>n+c.answers.reduce((m,a)=>m+terms(a).size*langs.length,0),0)
 assert(count>before+1000&&extra>=80)
 t.diagnostic(JSON.stringify({count,extra,newTerms,offers}))
})
test('specific names are explicit offers under the appropriate parent and never a separate rare answer',t=>{
 let n=0
 for(const group of narrower){
  assert.equal(new URL(group.source).protocol,'https:')
  for(const id of group.prompts)for(const l of langs){
   const r=dealDiscovery({...ticket(id,l),variant:FIELD})
   const alias=discoveryRoster(id,FIELD).find(a=>a.qid===group.parent)
   assert(alias)
   for(const text of group.terms){
    const prefix=id+' / '+text+' / '+l
    assert.equal(parentOf(id,text),group.parent)
    assert.equal(sessionResult(r,0,text),null,prefix)
    const action=sessionOffer(r,0,text)
    assert.equal(action.kind,'form',prefix)
    const [o]=action.options
    assert.equal(o.relation,'narrower',prefix)
    assert.equal(o.qid,alias.qid)
    const confirmed=sessionResult(r,0,o.name)
    assert.equal(confirmed.pick.qid,o.qid)
    assert.equal(checkEncore(r,confirmed,text).kind,'shown')
    n++
   }
  }
 }
 assert.equal(parentOf('strings','alto saxophone'),undefined)
 assert.equal(parentOf('balkan_music','grand piano'),undefined)
 t.diagnostic(n+' explicit offers')
})
test('unlisted guesses, homographs, exclusions and symbols cannot earn accidental credit',()=>{
 for(const locale of langs){
   for(const [id,text] of [['kitchen','spook'],['kitchen','plane'],['balkan_music','drum kit'],['balkan_music','drum set'],
    ['flowers','dalje'],['balkan_rivers','nešto'],['balkan_rivers','sreća'],['kitchen','jučer'],['measuring_jobs','banker'],
    ['horned_animals','muško'],['strings','bass clarinet'],['balkan_rivers','Tisa'],['bih_mountains','Velebit']]){
      assert.equal(discoveryMatch(id,text,locale,FIELD),null,text)
      assert.equal(discoveryOffer(id,text,locale,FIELD).kind,'reject',text)
   }
   for(const letter of ['i','u','o','ne','no','se','ti']){
     assert.equal(discoveryMatch('elements',letter,locale,FIELD),null)
     const o=discoveryOffer('elements',letter,locale,FIELD)
     assert.equal(o.kind,'form')
     const choice=o.options[0]
     assert.equal(discoveryMatch('elements',choice.name,locale,FIELD).qid,choice.qid)
   }
   assert.equal(discoveryMatch('elements','No',locale,FIELD).qid,'Q1901')
   for(const [prompt,text] of [['kitchen','кувало'],['kitchen','hvataljka'],['cake','поморанџа'],['workshop','kombinerke'],
     ['balkan_rivers','Ибар'],['bih_mountains','Javor'],['flowers','durdica'],['freshwater_fish','smud'],
     ['measuring_jobs','pharmacist'],['kitchen','slow cooker'],['cake','mak'],['cake','квасац']]){
       assert(discoveryMatch(prompt,text,locale,FIELD),text)
   }
   assert.notEqual(discoveryMatch('bih_mountains','Javor',locale,FIELD).qid,discoveryMatch('european_trees','Javor',locale,FIELD).qid)
 }
})
test('only fresh opted-in rounds see added members, votes and scores stay replayable',()=>{
 for(const l of langs){
  const t=ticket('bih_mountains',l)
  const old=dealDiscovery(t)
  const id=old.ids[0], prior=discoveryPanel(old,0)
  const qid=discoveryMatch(id,'Majevica',l,FIELD).qid
  const votes={locale:l,cutoffMs:0,counts:{[id]:{[qid]:4}}}
  assert.throws(()=>dealDiscovery(t,votes),RangeError)
  const round=dealDiscovery({...t,variant:FIELD},votes)
  const hit=sessionResult(round,0,'Majevica')
  assert.equal(hit.sample,4)
  const moves={answers:[{id,text:'Majevica',ms:2400}]}
  assert.equal(discovery.score({round,moves,elapsedMs:4000}),hit.score)
  assert.equal(discovery.validate({round:old,moves,elapsedMs:4000}),false)
  assert.deepEqual(discoveryPanel(old,0),prior)
  assert.deepEqual(dealDiscovery(t),old)
  assert(!Object.hasOwn(old,'variant'))
  for(const mode of ['daily','duel','war']){
    assert.throws(()=>dealDiscovery({...t,mode,variant:FIELD}),RangeError)
    assert(!playableEdition({...t,id:'nobody',edition:'discovery-1',variant:FIELD,mode}))
  }
 }
})
