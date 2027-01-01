import test from 'node:test'
import assert from 'node:assert/strict'
import questions from '../content/cluefall/traditions.json' with {type:'json'}
import original from '../content/cluefall/questions.json' with {type:'json'}
import {dealClue,playClue} from '../packages/game-core/cluefall.ts'

const languages=['en','bs','hr','sr']
const groups=Map.groupBy(questions,q=>q.topic)
const norm=s=>s.normalize('NFD').toLowerCase().replace(/[^\p{L}]/gu,'')
const keys=obj=>Object.keys(obj).sort()

test('three complete groups compatible with the original knowledge inventory',()=>{
 assert.deepEqual([...groups.keys()].sort(),['food','inventions','sport'])
 for(const pool of groups.values())assert.equal(pool.length,6)
 const combined=[...original,...questions]
 assert.equal(new Set(combined.map(q=>q.id)).size,combined.length)
 const names=new Map()
 for(const q of combined)for(const word of [...Object.values(q.name),...q.aliases]){
  const key=norm(word)
  assert.ok(key&&word===word.trim().normalize('NFC'))
  if(names.has(key))assert.equal(names.get(key),q.id,word)
  names.set(key,q.id)
 }
 for(const q of questions){
  assert.deepEqual(keys(q),keys(original[0]))
  assert.match(q.id,/^[a-z][a-z0-9]*$/)
  for(const row of [q.name,q.why,q.lines])assert.deepEqual(keys(row),[...languages].sort())
  assert.ok(q.aliases.length&&q.sources.length)
  assert.equal(new Set(q.sources).size,q.sources.length)
  for(const url of q.sources){
   const u=new URL(url)
   assert.ok(u.protocol==='https:'&&u.pathname!=='/'&&!u.username&&!u.password)
   assert.doesNotMatch(url,/utm_|\s/)
  }
 }
})

test('short native copy and no literal peer or alias giveaway on any step',()=>{
 const lengths={name:0,line:0,why:0}
 for(const peers of groups.values())for(const l of languages){
  const labels=peers.flatMap(q=>[...Object.values(q.name),...q.aliases])
  assert.equal(new Set(peers.flatMap(p=>p.lines[l].map(norm))).size,18)
  for(const q of peers){
   assert.equal(q.lines[l].length,3)
   for(const [kind,values] of Object.entries({name:[q.name[l]],line:q.lines[l],why:[q.why[l]]})){
    for(const s of values){
     lengths[kind]=Math.max(lengths[kind],s.length)
     assert.ok(s.trim()&&s===s.trim().normalize('NFC')&&s.length<=(kind==='line'?46:64),s)
     assert.doesNotMatch(s,l==='sr'?/\p{Script=Latin}/u:/\p{Script=Cyrillic}/u)
     assert.doesNotMatch(s,/[\r\n<>]|\s{2}/)
     if(kind==='line')for(const name of labels)assert.ok(!norm(s).includes(norm(name)),s+' / '+name)
    }
   }
   assert.deepEqual(q.why[l].match(/\d+/g),q.why.en.match(/\d+/g))
  }
 }
 console.log(lengths)
})

test('play every ordered panel with each possible answer at each clue depth',()=>{
 // Supply the pending content to the actual scoring reducer in memory.
 // No registration, module patching or simulated "next" deal.
 const template=dealClue(19,0,0,'knowledge')
 const panels=new Map()
 let plays=0
 for(const peers of groups.values())for(const q of peers){
  const answer=q.id
  const rivals=peers.filter(p=>p!==q).map(p=>p.id)
  for(const a of rivals)for(const b of rivals)for(const c of rivals){
   const others=[a,b,c]
   if(new Set(others).size!==3)continue
   for(let slot=0;slot<4;slot++){
    const options=others.toSpliced(slot,0,answer)
    const key=[...options].sort().join(',')
    if(!panels.has(key))panels.set(key,new Set())
    panels.get(key).add(answer)
    const card={id:'knowledge-'+answer,answer,others,lines:q.lines,why:q.why}
    let turn={...template,options,card}
    for(const score of [100,70,40]){
     for(const id of options){
      const review=playClue(turn,{type:'answer',id})
      assert.equal(review.score,id===answer?score:0)
      assert.equal(review.total,review.score)
      assert.equal(review.pick,id)
      assert.equal(playClue(review,{type:'answer',id:answer}),review)
      plays++
     }
     turn=playClue(turn,{type:'more'})
    }
   }
  }
 }
 assert.equal(panels.size,45)
 for(const answers of panels.values())assert.equal(answers.size,4)
 assert.equal(plays,51840)
 console.log({panels:panels.size,plays})
})
