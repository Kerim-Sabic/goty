import test from 'node:test'
import assert from 'node:assert/strict'
import words from '../content/lockpick/words.json' with {type:'json'}
import {lockpick,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'
import {canReviewClues,clueRow} from '../packages/game-core/lockpickClues.ts'

test('only untargeted single endless play has a recap',()=>{
 for(const mode of ['daily','duel','war','endless'])for(const locks of [1,4]){
   assert.equal(canReviewClues({locks,mode}),locks===1&&mode==='endless')
   assert.equal(canReviewClues({locks,mode},0),false)
 }
})

test('two loose copies, an excess copy, then a quiet turn and a catch',()=>{
 for(const [locale,letter,a,b] of [['en','e','a','b'],['bs','lj','a','b'],['hr','dž','a','b'],['hr','nj','a','b'],['sr','љ','а','б']]){
   const round={...lockpick.generate(1,'easy',locale),secrets:[[a,a,a,letter,letter].join('')]}
   const guesses=[]
   const add=g=>{
     guesses.push(g)
     return clueRow(g,lockpickView(round,guesses).locks[0])
   }
   const first=add([letter,letter,letter,b,b])
   assert.deepEqual(first.cells.map(x=>x.extra),[false,false,true,false,false])
   assert.deepEqual(add(Array(5).fill(b)).loose,[letter,letter])
   assert.deepEqual(add([b,b,b,letter,b]).loose,[letter])
   assert.deepEqual(first.loose,[letter,letter])
 }
})

// Compare what a player can reconstruct after the dials clear for the next entry.
// Candidate words are confined to this test. All hypotheses retain the same visible
// fixed dials, key colours and tags. Count words compatible with each display.
test('seeded two-probe comparison with the native scorer',()=>{
 const totals=[0,0,0,0]
 let runs=0,quiet=0
 for(const locale of ['en','bs','hr','sr'])for(const level of ['easy','medium','hard']){
   const pool=words[locale][level]
   for(let seed=0;seed<32;seed++){
     const round=lockpick.generate(seed,level,locale)
     const guesses=[]
     for(const offset of [0,13]){
       const v=lockpickView(round,guesses)
       if(v.over)break
       const probe=lockpickLetters(pool[(seed+offset)%pool.length],locale)
       guesses.push(probe.map((x,i)=>v.locks[0].dials[i]??x))
     }
     if(lockpickView(round,guesses).over)continue
     const features=r=>{
       const rows=[]
       for(let i=0;i<2;i++){
         const v=lockpickView(r,guesses.slice(0,i+1))
         if(!v||v.over)return null
         const l=v.locks[0],row=clueRow(guesses[i],l)
         rows.push(row.cells.map(c=>c.mark))
         if(i===1){
           const base=JSON.stringify([l.dials,l.tags,Object.entries(l.keys).sort()])
           return [base,base+JSON.stringify(row.loose),base+JSON.stringify(rows[1]),base+JSON.stringify(rows)]
         }
       }
     }
     const expected=features(round),counts=[0,0,0,0]
     for(const secret of pool){
       const actual=features({...round,secrets:[secret]})
       if(actual)actual.forEach((x,i)=>{if(expected[i]===x)counts[i]++})
     }
     const l=lockpickView(round,guesses).locks[0]
     if(l.loose.length&&!l.marks.includes('rattle'))quiet++
     assert.ok(counts[3]>=1&&counts[3]<=Math.min(...counts))
     counts.forEach((n,i)=>totals[i]+=n)
     runs++
   }
 }
 console.log({runs,quiet,totals})
 assert.ok(quiet>0)
 assert.ok(totals[1]<totals[0],'copy counts preserve information after the last row clears')
 assert.ok(totals[3]<=totals[1]&&totals[3]<=totals[2])
})
