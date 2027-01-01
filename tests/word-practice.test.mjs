import {test} from 'node:test'
import assert from 'node:assert/strict'
import {wordPractice} from '../src/wordPractice.ts'
import {seedFor} from '../packages/game-core/common.ts'
import {defaultSchedule} from '../packages/game-core/events.ts'
import {generateLassoWorkshop,workshopTables} from '../packages/game-core/lassoWorkshop.ts'
import {lassoSolution,lassoView} from '../packages/game-core/lasso.ts'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
import {lockpickOpenings,openingReview} from '../packages/game-core/lockpickStudy.ts'

const locales=['en','bs','hr','sr']
const words=(seed,l)=>lockpick.generate(seed,'medium',l,'endless')
const pair=cards=>cards.map(card=>card.letters.join('')).sort().join('/')
const table=round=>round.groups.map(g=>g.id).sort().join('/')
const weeks=defaultSchedule.weeks.filter(w=>w.startDay>='2026-12-28').slice(0,15)
const seed=(game,i)=>seedFor(Date.parse(weeks[Math.floor(i/12)].startDay)+43200000+Math.floor((i%12)/2)*86400000+i%2*3600000,i,game)
const unit=n=>n/0x100000000

test('One deck per language, independent openings and a fresh session after restart',()=>{
 const deck=wordPractice(()=>.25)
 for(let i=0;i<18;i++){
   for(const l of locales){
     assert.equal(deck.workshop(l),0x20000000+i)
     const turn=deck.opening(l)
     assert.equal(turn.index,i)
     assert.equal(turn.session,0x40000000)
     assert.equal(words(turn.seed,l).seed,turn.seed)
   }
 }
 const reset=wordPractice(()=>.25)
 assert.equal(reset.opening('sr').index,0)
 assert.equal(reset.workshop('bs'),0x20000000)
})

test('Changing only the vault sequence never changes the probe pair',()=>{
 function run(l,d){
   let n=0
   const deck=wordPractice(()=>unit(n++===1?318:seedFor(d,n)))
   return Array.from({length:24},()=>{
     const {session,index,seed}=deck.opening(l)
     return {seed,pair:pair(lockpickOpenings(l,'medium',session,index))}
   })
 }
 for(const l of locales){
   const a=run(l,20),b=run(l,42)
   assert.notDeepEqual(a.map(x=>x.seed),b.map(x=>x.seed))
   assert.deepEqual(a.map(x=>x.pair),b.map(x=>x.pair))
   for(let j=0;j<24;j+=8)assert.equal(new Set(a.slice(j,j+8).map(x=>x.pair)).size,8)
 }
})

test('A stuck seed still rotates the least recent of four legal alternatives',()=>{
 for(const l of locales){
   const deck=wordPractice(()=>0)
   const pool=[0,...[1,2,3].map(n=>seedFor('alternative',0,n))]
   const targets=new Set(pool.map(n=>words(n,l).secrets[0]))
   const drawn=Array.from({length:20},()=>{
     const card=deck.opening(l)
     assert.ok(pool.includes(card.seed))
     return words(card.seed,l).secrets[0]
   })
   for(let i=0;i<=20-targets.size;i++)assert.deepEqual(new Set(drawn.slice(i,i+targets.size)),targets)
 }
})

test('720 one-round visits per game preserve solutions and reduce measured repeats',()=>{
 const prior=[0,0,0],now=[0,0,0]
 for(const l of locales){
   const initial=seed('lasso',0)
   const draws=[initial,seed('lockpick',0),seed('salt',0),...Array.from({length:179},(_,n)=>seed('lockpick',n+1))]
   const deck=wordPractice(()=>unit(draws.shift()))
   const history=[],oldHistory=[]
   function count(stats,list,row){
     if(list.at(-1)?.table===row.table)stats[0]++
     if(list.at(-1)?.pair===row.pair)stats[1]++
     if(list.slice(-8).some(item=>item.target===row.target))stats[2]++
     list.push(row)
   }
   for(let i=0;i<180;i++){
     const board=generateLassoWorkshop(deck.workshop(l),l,true)
     const {seed:chosen,session,index}=deck.opening(l)
     const round=words(chosen,l),target=round.secrets[0]
     const cards=lockpickOpenings(l,'medium',session,index)
     assert.equal(index,i)
     assert.equal(session,seed('salt',0))
     assert(lassoView(board,lassoSolution(board).pulls).solved)
     assert.deepEqual(generateLassoWorkshop(board.seed,l,true),board)
     assert.ok(!history.slice(1-workshopTables(l).length).some(t=>t.table===table(board)))
     const moves={guesses:[cards[i%2].letters,lockpickLetters(target,l)]}
     assert(lockpick.validate({round,moves,elapsedMs:0}))
     if(i%12===0)assert(openingReview(round,moves,cards))
     count(now,history,{table:table(board),pair:pair(cards),target})
     count(prior,oldHistory,{
       table:table(generateLassoWorkshop(seed('lasso',i)>>>1,l,true)),
       pair:pair(lockpickOpenings(l,'medium',seed('salt',i),0)),
       target:words(seed('lockpick',i),l).secrets[0]
     })
   }
   assert.equal(draws.length,0)
 }
 assert.deepEqual(prior,[264,93,86])
 assert.deepEqual(now,[0,0,0])
})
