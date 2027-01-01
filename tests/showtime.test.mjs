import test from 'node:test'
import assert from 'node:assert/strict'
import {dealDiscovery,discoveryIds,discoveryRoster,discoveryPanel,discoveryBank,discoveryResult,discovery,discoveryRecap,weighTries} from '../packages/game-core/rare.ts'
import {answerFeedback} from '../packages/game-core/answerFeedback.ts'
import {recallRating} from '../packages/game-core/recallRatings.ts'
import {checkEncore} from '../packages/game-core/nobodyEncore.ts'
import easyCues from '../content/nobody/discovery/sparks.json' with {type:'json'}
import plusCues from '../content/nobody/discovery/sparks-plus.json' with {type:'json'}
import diveNotes from '../content/nobody/discovery/dive-notes.json' with {type:'json'}
import notes from '../content/nobody/discovery/spotlight.json' with {type:'json'}
import local from '../content/nobody/discovery/local-spotlight.json' with {type:'json'}

const variant='field-3',languages=['en','bs','hr','sr']
const d={mode:'endless',difficulty:'easy',locale:'en',variant}
const easy=new Set(Array.from({length:800},(_,seed)=>discoveryIds({...d,seed})[0]))
const kitchen=dealDiscovery({...d,seed:96})
test('every clue maps to a real inventory and nudges in two distinct directions',()=>{
 const cues=[...easyCues,...plusCues]
 assert.deepEqual(new Set(easyCues.map(x=>x.id)),easy)
 assert.deepEqual(cues.map(x=>x.id).sort(),discoveryBank.map(x=>x.id).sort())
 for(const {id,...row} of cues)for(const l of languages){
   assert.equal(row[l].length,2)
   assert.notEqual(row[l][0],row[l][1])
   for(const line of row[l]){
     assert.ok(line.length>8&&line.length<=54,id+' '+line)
     assert.ok(!(/[a-z]/i.test(line)&&l==='sr'),line)
     const keys=line.toLowerCase().split(/[^\p{L}]+/u).filter(w=>w.length>=4)
     const names=new Set(discoveryRoster(id,variant).map(a=>a[l].toLowerCase()))
     for(const word of keys)assert.ok(!names.has(word),id+' '+word)
   }
 }
})
test('reviewed bands cover every Easy prompt without directional inversions or collapsed three-score questions',()=>{
 assert.equal(easy.size,37)
 for(const locale of languages){
   let rated=0,old=0
   for(const {id} of discoveryBank){
     const r={...kitchen,ids:[id],locale}
     const picks=discoveryPanel(r,0).picks
     const levels=new Set(picks.map(p=>p.hands))
     if(easy.has(id)){
       assert.ok(levels.size>=6,id+' '+locale+' '+levels.size)
       if(new Set(discoveryPanel({...r,variant:'field-2'},0).picks.map(p=>p.hands)).size<=3)old++
     }
     let previous=0
     for(const x of picks){
       const value=recallRating(id,x.qid,locale)
       if(!easy.has(id)&&value===undefined)continue
       assert.ok(Number.isInteger(value)&&value>=1&&value<=7&&value>=previous,id+' '+x.name)
       previous=value
       assert.equal(discoveryResult(r,0,x.name)?.pick?.qid,x.qid,id+' '+x.name)
       rated++
     }
   }
   assert.equal(old,19)
   assert.equal(rated,2137)
 }
})
test('regional facts reach their identity in each language and carry a readable source',()=>{
 const all=[...notes,...local]
 assert.equal(new Set(all.map(a=>a.qid)).size,27)
 for(const x of all){
   assert.equal(new URL(x.source).protocol,'https:')
   const row=discoveryBank.map(c=>({id:c.id,a:discoveryRoster(c.id,variant).find(a=>a.qid===x.qid)})).find(x=>x.a)
   assert.ok(row,x.qid)
   for(const locale of languages){
     assert.ok(x.note[locale].length<=80,x.qid)
     assert.equal(discoveryResult({...kitchen,ids:[row.id],locale},0,row.a[locale]).pick.qid,x.qid)
   }
 }
})
test('a dive fact is keyed to the answer, even across scripts',()=>{
 const deal=dealDiscovery({...d,seed:96,variant:'dive-1'})
 assert.equal(diveNotes.length,4)
 for(const [i,x] of diveNotes.entries()){
   assert.equal(new URL(x.source).protocol,'https:')
   const a=discoveryRoster(deal.ids[i+1],deal.variant).find(v=>v.qid===x.qid)
   assert.ok(a)
   for(const locale of languages){
     assert.ok(x.note[locale].length<=78)
     assert.equal(discoveryResult({...deal,locale},i+1,a[locale]).pick.qid,x.qid)
   }
 }
})
test('feedback explains neighboring concepts without making a false correction',()=>{
 for(const locale of languages){
   const r={...kitchen,locale}
   assert.ok(answerFeedback(r,0,'olive oil'))
   assert.ok(answerFeedback(r,0,'salt'))
   assert.ok(!answerFeedback(r,0,'salt shaker'))
   for(const s of ['plane','spook','zzzzzzz'])assert.equal(answerFeedback(r,0,s),undefined)
   assert.ok(answerFeedback({...r,ids:['capitals']},0,'Germany'))
   assert.equal(discoveryResult(r,0,'olive oil'),null)
 }
})
test('sharing a spelling cannot earn an extra try, reveal another tried word or feed Find Three',()=>{
 const tries=['spoon','air fryer','dzezva'].map((text,i)=>({text,ms:1000+i}))
 const run=weighTries(kitchen,tries)
 assert.deepEqual(run.result.tried.map(x=>100-x.hands),[32,54,84])
 const moves={answers:[run.move]}
 assert.equal(discovery.score({round:kitchen,moves,elapsedMs:3003}),84)
 assert.equal(discovery.validate({round:kitchen,moves,elapsedMs:3002}),false)
 const recap=discoveryRecap(kitchen,run.move)
 assert.equal(recap.pick.qid,'wl:dzezva')
 assert.equal(new Set([...recap.tried,...recap.missed].map(a=>a.qid)).size,8)
 for(const x of ['spoon','air fryer','џезва'])assert.equal(checkEncore(kitchen,recap,x).kind,'shown')
 assert.equal(weighTries(kitchen,[tries[2],{text:'џезва',ms:500}]),null)
 const people={...kitchen,ids:['chemistry']}
 assert.equal(weighTries(people,[{text:'Smith',ms:1000}]),null)
})
