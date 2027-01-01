import test from 'node:test'
import assert from 'node:assert/strict'
import {dealClue,playClue} from '../packages/game-core/cluefall.ts'
import {knowledgeQuestions as bank,knowledgeLabel,knowledgeTopic} from '../packages/game-core/clueKnowledge.ts'
const langs=['en','bs','hr','sr']
const draw=(seed,index=0,total=0)=>dealClue(seed,index,total,'knowledge')
const norm=s=>s.normalize('NFD').toLowerCase().replace(/[^\p{L}]/gu,'')
test('twelve pools of six, rival names, aliases, localized clues and source links',()=>{
 assert.equal(bank.length,72)
 assert.equal(new Set(bank.map(q=>q.id)).size,bank.length)
 const names=new Map(),topics=Map.groupBy(bank,c=>c.topic)
 assert.equal(topics.size,12)
 for(const group of topics.values())assert.equal(group.length,6)
 for(const q of bank){
  assert.ok(q.aliases.length&&q.sources.length)
  for(const url of q.sources)assert.equal(new URL(url).protocol,'https:')
  for(const s of [...q.aliases,...Object.values(q.name)]){
   const key=norm(s)
   assert.ok(key)
   if(names.has(key))assert.equal(names.get(key),q.id,s)
   names.set(key,q.id)
  }
  for(const l of langs){
   assert.ok(knowledgeTopic(q.id,l))
   assert.equal(knowledgeLabel(q.id,l),q.name[l])
   assert.equal(q.lines[l].length,3)
   const peers=topics.get(q.topic)
   for(const s of [q.name[l],...q.lines[l],q.why[l]]){
    assert.ok(s.trim()&&s===s.trim().normalize('NFC')&&s.length<=64,s)
    if(l==='sr')assert.doesNotMatch(s,/\p{Script=Latin}/u)
    else assert.doesNotMatch(s,/\p{Script=Cyrillic}/u)
   }
   for(const s of q.lines[l]){
    assert.ok(s.length<=46,s)
    for(const p of peers)assert.ok(!norm(s).includes(norm(p.name[l])),s+' / '+p.name[l])
   }
   assert.equal(new Set(peers.flatMap(p=>p.lines[l])).size,18)
  }
 }
})
test('unseen choices, complete sweeps, balanced slots and no fixed panel answer',()=>{
 const panels=new Map(),slots=[0,0,0,0]
 let hits=0
 for(let seed=0;seed<256;seed++){
  const seen=new Set()
  let last,topics
  for(let i=0;i<bank.length;i++){
   const t=draw(seed,i),a=t.card.answer,subject=knowledgeTopic(a,'en')
   if(i%12===0)topics=new Set()
   assert.notEqual(subject,last)
   last=subject
   assert.ok(!topics.has(subject))
   topics.add(subject)
   assert.ok(!seen.has(a))
   seen.add(a)
   assert.equal(t.options.length,4)
   assert.equal(new Set(t.options).size,4)
   assert.ok(t.options.includes(a)&&t.options.every(id=>knowledgeTopic(id,'en')===subject))
   assert.deepEqual(new Set(t.options),new Set([a,...t.card.others]))
   slots[t.options.indexOf(a)]++
   const key=[...t.options].sort().join()
   if(!panels.has(key))panels.set(key,new Map())
   const counts=panels.get(key)
   if(seed<128)counts.set(a,1+(counts.get(a)??0))
   else if([...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]===a)hits++
  }
  assert.notEqual(last,knowledgeTopic(draw(seed,bank.length).card.answer,'en'))
 }
 assert.equal(panels.size,180)
 for(const counts of panels.values())assert.equal(counts.size,4)
 const n=256*bank.length
 for(const slot of slots)assert.ok(slot>.22*n&&slot<.28*n)
 assert.ok(hits>.21*n/2&&hits<.29*n/2)
 console.log({slots,hits,heldOut:n/2})
})
test('full sets, wrong and duplicate actions, retries and deterministic random access',()=>{
 assert.throws(()=>dealClue(2,0,0,'unknown'),RangeError)
 for(const seed of [0,19,4294967295]){
  let t=draw(seed),total=0
  const history=new Map()
  for(let i=0;i<144;i++){
   const a=t.card.answer
   assert.deepEqual(t,draw(seed,i,total))
   if(history.has(a))assert.ok(i-history.get(a)>1)
   history.set(a,i)
   assert.equal(playClue(t,{type:'next'}),t)
   assert.equal(playClue(t,{type:'answer',id:'bogus'}),t)
   for(let j=0;j<i%3;j++)t=playClue(t,{type:'more'})
   if(t.step===2)assert.equal(playClue(t,{type:'more'}),t)
   const id=i%4===3?t.card.others[0]:a
   const review=playClue(t,{type:'answer',id})
   assert.equal(review.score,id===a?[100,70,40][i%3]:0)
   total+=review.score
   assert.equal(review.total,total)
   assert.equal(playClue(review,{type:'answer',id:a}),review)
   assert.equal(playClue(review,{type:'more'}),review)
   t=playClue(review,{type:'next'})
   if((i+1)%3===0)total=0
   assert.equal(t.total,total)
  }
 }
})
