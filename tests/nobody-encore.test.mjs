import assert from 'node:assert/strict'
import test from 'node:test'
import {nobody,nobodyResult,nobodyPanel} from '../packages/game-core/nobody.ts'
import {allowsEncore,checkEncore,shownAnswers} from '../packages/game-core/nobodyEncore.ts'
import prompts from '../content/nobody/prompts.json' with {type:'json'}

test('requires positive local signal and a single unsnapshotted Endless prompt',()=>{
 const r=nobody.generate(0,'easy')
 assert.equal(allowsEncore(r),false)
 assert.equal(allowsEncore(r,false),false)
 assert.equal(allowsEncore(r,true),true)
 for(const mode of ['daily','duel','war'])assert.equal(allowsEncore(nobody.generate(1,'easy','en',mode),true),false)
 assert.equal(allowsEncore({...r,snapshot:{locale:'en',cutoffMs:10,counts:{}}},true),false)
 assert.equal(allowsEncore({...r,ids:[...r.ids,...r.ids]},true),false)
})

for(const locale of ['en','bs','hr','sr'])test(locale+' local Endless, including passes, canonical names and aliases',()=>{
 let n=0,min=Infinity,aliases=0
 const ids=new Set()
 for(let seed=0;seed<12;seed++){
   const r=nobody.generate(seed,'easy',locale,'endless'),id=r.ids[0]
   ids.add(id)
   const picks=nobodyPanel(r,0).picks.filter(p=>nobodyResult(r,0,p.name)?.pick?.qid===p.qid)
   const roster=prompts.find(p=>p.id===id).answers
   for(const original of [null,...picks]){
     const text=original?.name??null
     const input={round:r,moves:{answers:[{id,text,ms:text?2000:20000}]},elapsedMs:20000}
     const first=nobodyResult(r,0,text)
     const before=JSON.stringify({first,input})
     for(const seen of shownAnswers(first))assert.equal(checkEncore(r,first,seen.name).kind,'shown')
     for(const a of roster.find(a=>a.qid===original?.qid)?.aliases??[]){
       if(nobodyResult(r,0,a)?.pick?.qid!==original.qid)continue
       assert.equal(checkEncore(r,first,a).kind,'shown')
       aliases++
     }
     assert.equal(checkEncore(r,first,'zzzqqqqxxxx').kind,'unknown')
     const available=picks.filter(p=>!shownAnswers(first).some(s=>s.qid===p.qid))
     min=Math.min(min,available.length)
     assert.deepEqual(checkEncore(r,first,available[0].name),{kind:'found',pick:available[0]})
     assert.equal(before,JSON.stringify({first,input}))
     assert.ok(nobody.validate(input))
     assert.equal(nobody.score({...input,elapsedMs:600000}),first.score)
     n++
   }
 }
 assert.equal(ids.size,12)
 assert.ok(min>=6&&aliases>0)
 console.log(locale,{n,min,aliases})
})

test('corrections and script changes cannot reclaim the original answer',()=>{
 const r=nobody.generate(0,'easy','en')
 const used=nobodyResult(r,0,'France')
 for(const variant of ['Frnace','Francuska','Француска']){
   assert.equal(checkEncore(r,used,variant).kind,'shown')
 }
})

test('inflection confirmation cannot reclaim an excluded ID',()=>{
 const r=nobody.generate(6,'easy','hr')
 const used=nobodyResult(r,0,'Italija')
 assert.equal(checkEncore(r,used,'Italijom').kind,'shown')
 const pass=nobodyResult(r,0,null)
 assert.equal(checkEncore(r,pass,'Italijom').kind,'confirm')
})

test('both readings of an ambiguous form are already on the five-answer board',()=>{
 const r=nobody.generate(5,'easy','bs')
 const pass=nobodyResult(r,0,null)
 for(const name of ['Zmaj','Zmija'])assert.ok(pass.missed.some(p=>p.qid===nobodyResult(r,0,name).pick.qid))
 assert.equal(checkEncore(r,pass,'zmaja').kind,'shown')
})
