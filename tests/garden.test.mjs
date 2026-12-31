import test from 'node:test'
import assert from 'node:assert/strict'
import {canal,validCanal,channel,festivalAnswer,ornaments} from '../packages/game-core/garden.ts'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {newBook,validBook,keepersEarned,wornKeeper} from '../packages/game-core/expedition.ts'
import {solveLine,line,extendPathToCell} from '../packages/game-core/line.ts'
import {reviewedRoster} from '../packages/game-core/nobody.ts'
test('garden follows the pinned One Line footprint and admits a real continuous route',()=>{
 const solution=solveLine(canal)
 assert.deepEqual(canal,line.generate(0,'easy','en','endless','calm'))
 assert.equal(validCanal(solution),true)
 const book={...newBook('en'),last:{seed:0,guess:5,score:100},water:solution,flower:'koi'}
 assert.ok(validBook(book))
 for(const water of [undefined,null,solution.slice(1),solution.toReversed(),Array(25).fill(10),[...solution,0]]){
   assert.equal(validBook({...book,water}),false)
 }
 assert.equal(validBook({...book,last:undefined}),false)
 assert.equal(validBook({...book,flower:'raw text'}),false)
 assert.equal(extendPathToCell(canal,[10],15).action,'blocked')
})
test('the three-game route earns a Keeper without inventing comparison attempts',()=>{
 const start=newBook('en'),survey={...start,last:{seed:0,guess:5,score:100}}
 const garden={...survey,water:solveLine(canal)}
 const market={...garden,flower:'lotus'}
 for(const b of [start,survey,garden,{...market,water:[]},{...market,flower:'unchecked'}]){
   assert.equal(keepersEarned(b),false)
   assert.equal(validBook({...b,outfit:petalLooks[0].id}),false)
 }
 for(const look of petalLooks){
   const bridge={...market,outfit:look.id}
   const earned=look.set==='keepers'
   assert.equal(validBook(bridge),earned)
   assert.equal(wornKeeper({role:look.role,skin:0,bridge})?.id,earned?look.id:undefined)
   assert.equal(wornKeeper({role:look.role,skin:4,bridge}),undefined)
   assert.deepEqual(bridge.steps,[])
 }
})
test('each channel opening faces a neighbouring channel',()=>{
 const path=solveLine(canal)
 for(const [i,cell] of path.entries()){
   const {art,turn}=channel(path,i)
   const d=[-5,1,5,-1]
   const arms=({head:[0],run:[0,2],bend:[0,3]})[art].map(a=>cell+d[(a+turn)%4])
   assert.deepEqual(arms.sort(),[path[i-1],path[i+1]].filter(n=>n!==undefined).sort())
 }
})
test('all four rosters select only reviewed decorations, no raw words',()=>{
 for(const locale of ['en','bs','hr','sr']){
  const gifts=new Set()
  for(const member of reviewedRoster('zodiac_animals',locale,'')){
   const out=festivalAnswer('  '+member[locale].toUpperCase()+' ',locale)
   assert.equal(out.label,member[locale])
   gifts.add(out.ornament)
  }
  assert.deepEqual(gifts,new Set(ornaments))
  for(const bad of ['','<html>','someone@example.org','🌸'])assert.equal(festivalAnswer(bad,locale),undefined)
 }
})
