import test from 'node:test'
import assert from 'node:assert/strict'
import {matchNobody,nobody,nobodyHands,nobodyPanel,nobodyResult,snapshotFromHistory,PRIOR_WEIGHT,PROMPT_MS} from '../packages/game-core/nobody.ts'
import prompts from '../content/nobody/prompts.json' with {type:'json'}
import examples from '../content/nobody/examples.json' with {type:'json'}
import night from '../assets/grandstand/seats.json' with {type:'json'}
import day from '../assets/crowd/crowd.json' with {type:'json'}

const modes=['daily','war','duel','endless'],locales=['en','bs','hr','sr']
const game=(seed=25,mode='endless',snapshot)=>nobody.generate(seed,'easy','en',mode,snapshot)
const input=(round,answers,elapsedMs=10000)=>({round,moves:{answers},elapsedMs})

test('10,000 reproducible solved boards, all four locales, modes, levels and all 37 lists',()=>{
 const seen=new Set()
 for(let seed=0;seed<10000;seed++){
   const locale=locales[Math.floor(seed/4)%4],mode=modes[seed%4]
   const args=[seed,['easy','medium','hard'][seed%3],locale,mode]
   const round=nobody.generate(...args)
   assert.deepEqual(round,nobody.generate(...args))
   assert.equal(new Set(round.ids).size,round.ids.length)
   assert.equal(round.ids.length,({daily:5,war:3,duel:3,endless:1})[mode])
   let score=0
   const answers=round.ids.map((id,i)=>{
     const {picks,question}=nobodyPanel(round,i)
     seen.add(id)
     assert.ok(question&&picks.length>=12)
     assert.ok(picks.every(p=>p.hands<=100))
     assert.ok(picks.every((p,j)=>Number.isInteger(p.hands)&&p.hands>=0&&(!j||p.hands>=picks[j-1].hands)))
     const choice=picks[(seed+i)%picks.length]
     const result=nobodyResult(round,i,choice.name)
     assert.equal(result.pick.qid,choice.qid)
     assert.equal(result.score,100-choice.hands)
     assert.equal(result.missed.length,5)
     assert.ok(result.missed.every(p=>p.qid!==choice.qid))
     score+=100-choice.hands
     return {id,text:choice.name,ms:730}
   })
   assert.equal(nobody.validate(input(round,answers)),true)
   assert.equal(nobody.score(input(round,answers)),Math.round(score/answers.length))
 }
 assert.equal(seen.size,prompts.length)
})

test('all canonical forms, aliases and spelling fixtures, in both scripts',()=>{
 for(const p of prompts)for(const a of p.answers){
   for(const spelling of [...locales.map(l=>a[l]),...a.aliases??[]]){
     assert.deepEqual(matchNobody(p.id,spelling),{qid:a.qid,corrected:false},spelling)
   }
 }
 for(const {id,text,qid} of examples.spelling)assert.equal(matchNobody(id,text)?.qid??null,qid,text)
 assert.equal(matchNobody('countries','Frnace').corrected,true)
 assert.equal(matchNobody('countries','Hrvatska').corrected,false)
 assert.equal(matchNobody('countries','  Њ Е М А Ч К А  ').qid,'Q183')
 assert.equal(matchNobody('countries','Irak').qid,'Q796')
 for(const word of ['','?','EM','xyz','...','\nEmu','🐦Emu','Emu'.padEnd(65),'Emuu'])assert.equal(matchNobody('flightless',word),null)
 for(const word of ['Oa','1','qz'])assert.equal(matchNobody('elements',word),null)
 assert.equal(matchNobody('countries','Kongo'),null)
 assert.equal(matchNobody('missing','France'),null)
})

test('a miss can retry, timeout scores zero, five missed picks exclude the accepted answer',()=>{
 const r=game(0),best=nobodyPanel(r,0).picks[0]
 assert.equal(nobodyResult(r,0,'no such bird'),null)
 assert.equal(best.hands,0)
 assert.equal(nobodyResult(r,0,best.name).score,100)
 assert.deepEqual(nobodyResult(r,0,best.name).missed,nobodyPanel(r,0).picks.slice(1,6))
 assert.deepEqual(nobodyResult(r,0,null).missed,nobodyPanel(r,0).picks.slice(0,5))
 assert.equal(nobodyResult(r,0,null).score,0)
 const timeout=input(r,[{id:r.ids[0],text:null,ms:PROMPT_MS}],PROMPT_MS)
 assert.equal(nobody.validate(timeout),true)
 assert.equal(nobody.score(timeout),0)
 assert.equal(nobody.validate(input(r,[{id:r.ids[0],text:null,ms:0}],0)),true)
})

test('reject malformed, duplicate, reordered, over-budget and unearned answers',()=>{
 const r=game(),a={id:r.ids[0],text:'Kiwi',ms:300}
 const daily=game(25,'daily')
 const moves=daily.ids.map((id,i)=>({id,text:nobodyPanel(daily,i).picks[0].name,ms:1300}))
 const bad=[null,{},input(r,[]),input(r,[a,a]),input(r,[null]),input(r,[a],NaN),input(r,[a],-1),
   input(r,[a],299),input(r,[{...a,ms:20000}],22000),input(r,[{...a,ms:NaN}]),
   input(r,[{...a,ms:1.2}]),input(r,[{...a,ms:-1}]),input(r,[{...a,text:'not on the list'}]),
   input(r,[{...a,text:undefined}]),input(r,[{...a,text:42}]),input(r,[{...a,text:' '}]),
   input(r,[{...a,id:'countries'}]),input(daily,moves.slice(1)),input(daily,moves.toReversed()),
   input(daily,moves.with(1,moves[0])),input({...r,version:'old'},[a]),input({...r,locale:'x'},[a]),
   input({...r,ids:['countries']},[a]),input({...r,snapshot:{counts:[],locale:'en',cutoffMs:0}},[a])]
 for(const invalid of bad){
   assert.equal(nobody.validate(invalid),false)
   assert.equal(nobody.score(invalid),0)
 }
 const real=nobody.score(input(r,[a]))
 assert.equal(nobody.score(input(r,[{...a,hands:0,score:100,qid:'Q1'}])),real)
 assert.ok(real>0&&real<100)
})

test('per-answer estimates use 200 prior observations and round only after blending',()=>{
 assert.equal(PRIOR_WEIGHT,200)
 assert.equal(nobodyHands(.74,0,0),74)
 assert.equal(nobodyHands(.25,150,200),50)
 assert.equal(nobodyHands(.0423,14,70),8)
 assert.equal(nobodyHands(.99,0,200),50)
 assert.equal(nobodyHands(.0049,0,0),0)
 for(const locale of locales){
  const r=nobody.generate(25,'easy',locale,'daily')
  for(const [i,id] of r.ids.entries()){
    const source=prompts.find(p=>p.id===id)
    for(const {hands,qid} of nobodyPanel(r,i).picks){
      assert.equal(hands,Math.round(source.answers.find(a=>a.qid===qid).prior[locale]*100))
    }
  }
 }
})

test('trusted observations collapse duplicates, reject future and cross-language events and freeze per round',()=>{
 const original=game()
 const qid=matchNobody('flightless','kiwi').qid
 const other=matchNobody('flightless','penguin').qid
 const event={participant:'p0',prompt:'flightless',qid,locale:'en',atMs:40}
 const rows=[event,{...event,qid:other,atMs:80},{...event,atMs:100,participant:'p1'},
    {...event,participant:'p2',locale:'hr'},{...event,participant:'p3',qid:'Q30'},
    {...event,participant:'p4',atMs:-1},{...event,participant:''}]
 const sample=snapshotFromHistory('en',100,rows)
 assert.deepEqual(sample.counts,{flightless:{[qid]:1}})
 assert.deepEqual(sample,snapshotFromHistory('en',100,rows.toReversed()))
 assert.ok(Object.isFrozen(sample.counts.flightless))
 const source={locale:'en',cutoffMs:100,counts:{flightless:{[qid]:PRIOR_WEIGHT},countries:{Q30:9}}}
 const r=game(25,'endless',source)
 assert.deepEqual(Object.keys(r.snapshot.counts),['flightless'])
 source.counts.flightless[qid]=0
 const blended=nobodyResult(r,0,'kiwi'),estimate=nobodyResult(original,0,'kiwi')
 assert.equal(blended.sample,PRIOR_WEIGHT)
 assert.ok(Math.abs(blended.pick.hands-(100+estimate.pick.hands)/2)<=1)
 assert.ok(Object.isFrozen(r.snapshot.counts.flightless))
 const observation=input(JSON.parse(JSON.stringify(r)),[{id:'flightless',text:'Kiwi',ms:20}])
 assert.equal(nobody.score(observation),blended.score)
 const sourcePrompt=prompts.find(p=>p.id==='flightless')
 for(const {hands,qid:id} of nobodyPanel(r,0).picks){
   const prior=sourcePrompt.answers.find(a=>a.qid===id).prior.en
   assert.equal(hands,Math.round(100*(200*prior+(id===qid?200:0))/400))
 }
 for(const counts of [{flightless:{Q30:5}},{flightless:{[qid]:-1}},{flightless:{[qid]:.5}},
   {flightless:{[qid]:Infinity}},{missing:{[qid]:12}}]){
   assert.throws(()=>game(25,'endless',{...source,counts}),RangeError)
   assert.equal(nobody.validate({...observation,round:{...r,snapshot:{...source,counts}}}),false)
 }
 assert.throws(()=>game(25,'endless',{...source,locale:'bs'}),RangeError)
 const all=game(25,'endless',{...source,counts:{flightless:{[qid]:1000000}}})
 assert.equal(nobodyResult(all,0,'kiwi').pick.hands,100)
 assert.equal(nobodyResult(all,0,'kiwi').score,0)
 assert.equal(nobodyResult(all,0,'penguin').score,100)
})

test('both venues have 100 distinct, in-bounds seat placements',()=>{
 assert.equal(new Set(night.map(([x,y])=>x+','+y)).size,100)
 assert.equal(night.length,100)
 night.forEach(([x,y,w])=>assert.ok(x>0&&x<1&&y>0&&y<1&&w>0))
 assert.equal(day.people.length,100)
 assert.equal(new Set(day.order).size,100)
 day.order.forEach((id,index)=>{
   const person=day.people.find(p=>p.id===id)
   assert.equal(person.rank,index)
   const [x,y,w,h]=person.atlas
   assert.ok(x>=0&&y>=0&&x+w<=1024&&y+h<=1024)
   assert.ok(person.x>=0&&person.y>=0&&person.x+w<=1200&&person.y+h<=1080)
 })
})
