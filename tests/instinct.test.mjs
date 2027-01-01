import assert from 'node:assert/strict'
import test from 'node:test'
import {instruments,sharedInstruments,instinctDeal,instinct,instinctFloor,instinctScores,skillPoints,recentSkills,reviewSkills} from '../packages/game-core/instinct.ts'
import {attempt,instrumentsBenchmark} from '../tools/gameplay-calibration.mjs'

test('The five daily disciplines remain identical across settings, difficulty and languages',()=>{
 const seen=new Set()
 for(let seed=0;seed<1024;seed++){
   const {trials}=instinctDeal(seed,'medium','en','daily')
   for(const locale of ['sr','bs','hr','en']){
     assert.deepEqual(instinctDeal(seed,'hard',locale,'daily','calm').trials,trials)
   }
   const kinds=trials.map(t=>t.kind)
   assert.equal(new Set(kinds).size,5)
   assert(kinds.includes('landing'))
   assert.equal(kinds.filter(k=>k==='tempo'||k==='duration').length,1)
   kinds.forEach(k=>seen.add(k))
 }
 assert.equal(seen.size,12)
 assert.deepEqual(seen,new Set(sharedInstruments))
})

test('A complete personal or shared round requires real elapsed time and exact trial evidence',()=>{
 for(const mode of ['endless','daily','duel','war']){
  for(let seed=0;seed<128;seed++){
   const round=instinctDeal(seed,'easy','bs',mode)
   const tests=round.trials.map(t=>attempt(t,'perfect'))
   const moves={tests}, elapsedMs=instinctFloor(moves)
   assert(elapsedMs>=tests.length*300)
   assert.equal(instinct.score({round,moves,elapsedMs}),100)
   assert.equal(instinct.validate({round,moves,elapsedMs:elapsedMs-1}),false)
   for(const other of [null,{},[...tests],{tests:tests.slice(1)},{tests:new Array(tests.length)},{tests,extra:true}]){
    assert.equal(instinctScores(round,other),undefined)
   }
   const stale={...round,trials:round.trials.slice().reverse()}
   assert.equal(instinct.validate({round:stale,moves,elapsedMs}),false)
  }
 }
})

test('The calibrated curve is monotone and only full precision receives 100',()=>{
 assert.equal(skillPoints(0),0)
 for(let p=1;p<=100;p++){
  assert(skillPoints(p)>=skillPoints(p-1))
  assert.equal(skillPoints(p)===100,p===100)
 }
 const war=instrumentsBenchmark(512)
 for(const key of ['fixed','random','initial','middle']){
  assert(war[key].clears42<22,key)
  assert(war[key].mean+22<war.approx.mean)
 }
 assert(war.approx.clears42>90)
 assert(war.close.mean>war.approx.mean+22)
 assert.equal(war.perfect.mean,100)
})

test('The comparison uses earlier attempts of the same instrument only',()=>{
 const history=[{skills:[{kind:'copy',score:76}]},{edition:'instinct-1',skills:[{kind:'copy',score:42},{kind:'split',score:97}]}]
 const scores=[{kind:'split',score:95},{kind:'copy',score:88},{kind:'center',score:67}]
 const {best,improved,rows}=reviewSkills(scores,history)
 assert.equal(best.kind,'split')
 assert.equal(improved.kind,'copy')
 assert.equal(improved.gain,46)
 assert.equal(rows[2].gain,undefined)
 assert.deepEqual(recentSkills(history,'copy'),[42])
})

import {markPractice,readPracticeBook,practiceLimit,soloSeed} from '../packages/game-core/practiceBook.ts'
test('Studio remembers first marks without rewarding retries or accepting a forged daily mark',()=>{
 const day='2027-01-03',kind='create',seed=soloSeed(kind,day)
 const trial={kind,seed}
 const first=markPractice(undefined,trial,0,day)
 assert.deepEqual(markPractice(first,trial,100,day),first)
 assert.deepEqual(readPracticeBook({create:[{day,score:100,seed:seed+1}],copy:[{score:101,seed}]}),{})
 let book=first
 for(let i=1;i<=80;i++)book=markPractice(book,{kind:'read',seed:i},i)
 assert.equal(book.read.length,practiceLimit)
 assert.equal(book.read[0].score,80)
 assert.deepEqual(book.create,[{seed,score:0,day}])
 const dirty=JSON.parse(JSON.stringify(book))
 dirty.create.push({seed,score:23})
 dirty.constructor=[{seed,score:23}]
 Object.defineProperty(dirty,'copy',{get(){throw Error('getter')}})
 assert.deepEqual(readPracticeBook(dirty),book)
})

test('fresh expanded plays cover all fifteen skills and cannot be substituted for issued three-part mixes',()=>{
 const seen=new Set()
 for(let i=0;i<3072;i++){
   const round=instinctDeal(i,'easy','bs','endless','range-1')
   const other=instinctDeal(i,'hard','en','endless','range-1-calm')
   assert.deepEqual(round.trials,other.trials)
   assert.equal(new Set(round.trials.map(t=>t.kind)).size,3)
   for(const t of round.trials)seen.add(t.kind)
   const input={round,moves:{tests:round.trials.map(t=>attempt(t,'perfect'))},elapsedMs:60000}
   assert.equal(instinct.score(input),100)
   assert.equal(instinct.validate({...input,round:{...round,range:undefined}}),false)
   assert.equal(instinct.validate({...input,round:{...round,mode:'daily'}}),false)
   assert.equal(instinct.validate({...input,round:{...round,range:'range-2'}}),false)
   const original=instinctDeal(i,'easy','bs','endless')
   assert.equal(original.range,undefined)
   assert(original.trials.every(t=>sharedInstruments.includes(t.kind)))
 }
 assert.equal(seen.size,15)
 assert.deepEqual(seen,new Set(instruments))
 for(const mode of ['daily','war','duel']){
   assert.throws(()=>instinctDeal(1,'easy','en',mode,'range-1'),RangeError)
 }
})

test('a fixed or midpoint strategy seldom passes the expanded three-trial set',()=>{
 const b=instrumentsBenchmark(2000,'endless','range-1')
 for(const k of ['random','fixed','middle','initial']){
   assert(b[k].clears42<12)
   assert(b[k].mean<25)
 }
 assert(b.approx.clears42>80&&b.close.mean>90&&b.perfect.mean===100)
 for(const k of ['half','reflection','parallel']){
   assert(b.approx.trials[k]>b.middle.trials[k]+35)
   assert(b.close.trials[k]>b.approx.trials[k]+15)
 }
})
