import test from 'node:test'
import assert from 'node:assert/strict'
import {bridgeGuide} from '../src/bridgeGuide.ts'
import {wordsFor} from '../src/bridgeCopy.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {newBook,routeRound,addSection,built,stepOf,keepersEarned,validBook,wearLook} from '../packages/game-core/expedition.ts'
import {estimate} from '../packages/game-core/crossing.ts'
import {canal,ornaments} from '../packages/game-core/garden.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {shapeOfBackup,restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

const water=solveLine(canal)
const record=(seed,guess)=>({seed,guess,score:estimate(seed,guess).score})
const last=record(0,5),best=last
const training=['start','next','last','measure']
function check(save,next,entry='hub'){
 const before=structuredClone(save)
 assert.ok(validBook(save.bridge))
 const guide=bridgeGuide(save,entry)
 assert.equal(guide.next,next)
 assert.equal(guide.label,wordsFor(save.locale)(next))
 assert.ok(guide.compact.trim()&&[...guide.compact].length<=12,guide.compact)
 if(save.locale==='sr')assert.doesNotMatch(guide.compact,/[a-z]/i)
 assert.deepEqual(bridgeGuide(JSON.parse(JSON.stringify(save)),entry),guide)
 assert.deepEqual(save,before)
 return guide
}

for(const locale of ['en','hr','bs','sr'])test(locale+' direct entry, hub and both routes at every training step',()=>{
 const save=init(locale)
 check(save,'start')
 check(save,'measure','survey')
 const labels=new Map()
 let book=newBook('en') // restored record in a different UI language
 for(let n=0;n<=3;n++){
   assert.equal(stepOf(book),n)
   assert.equal(keepersEarned(book),n===3)
   const examine=(bridge,next)=>labels.set(next,check({...save,bridge},next).compact)
   examine(book,training[n])
   const surveyed={...book,last,best}
   assert.equal(built(surveyed),3)
   assert.equal(keepersEarned(surveyed),n===3)
   examine(surveyed,'garden')
   examine({...surveyed,water},'festival')
   for(const flower of ornaments){
     const done={...surveyed,water,flower}
     assert.ok(keepersEarned(done))
     examine(done,'chooseLook')
     const worn={...done,outfit:petalLooks[0].id}
     examine(worn,'edit')
     examine({...worn,last:record(1,3)},'edit')
   }
   if(n<3)book=addSection(book,n,routeRound(n).start,true)
 }
 assert.equal(new Set(labels.values()).size,8)
})

test('a valid equipped look from another collection follows the current hub action',()=>{
 let s=init()
 for(const game of ['nobody','line','top','scale'])s=reward(s,{game,seed:s.rounds,mode:'endless',day:'2027-01-01',score:70,ms:3000})
 const bridge={...newBook('en'),last,best,water,flower:'koi'}
 s={...s,bridge}
 check(s,'chooseLook')
 check({...s,...wearLook(s,cloudLooks[0].id)},'edit')
 check({...s,...wearLook(s,petalLooks[0].id)},'edit')
})

test('legacy partial v1 records survive local backup round trip, with and without survey history',()=>{
 const now=Date.UTC(2027,0,1)
 const solo=joinCrew(createWorld(42,true,now),'traveller',0,now)
 const book=addSection(newBook('bs'),0,routeRound(0).start,true)
 for(const [bridge,next] of [[book,'next'],[{...book,best},'next'],[{...book,last},'garden'],
     [{...book,last,water},'festival'],[{...book,last,best,water,flower:'lotus'},'chooseLook']]){
   const j={solo,save:{...init('hr'),bridge},preview:{},territory:false}
   assert.ok(shapeOfBackup(j))
   const restored=restoreBackup(JSON.parse(JSON.stringify(publicBackup(j))),[])
   assert.ok(shapeOfBackup(restored))
   assert.deepEqual(restored.save.bridge,bridge)
   check(restored.save,next)
 }
})
