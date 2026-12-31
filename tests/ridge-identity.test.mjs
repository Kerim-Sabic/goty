import test from 'node:test'
import assert from 'node:assert/strict'
import {init,blank} from '../packages/game-core/progress.ts'
import {ids} from '../packages/game-core/common.ts'
import {addSection,newBook,ridgeProgress,routeRound,wearLook,wornKeeper} from '../packages/game-core/expedition.ts'
import {heroSelection,petalLooks} from '../packages/game-core/petalLooks.ts'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {shapeOfBackup,restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

function traveller(n){
 const save=init()
 for(const game of ids.slice(0,n)){
   save.stats[game]={...blank,count:1}
   save.rounds++
 }
 return save
}
const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
const journey=save=>({save,territory:false,solo,preview:{}})

test('Ridge Post counts four distinct games irrespective of score or purchase',()=>{
 for(let n=0;n<=8;n++){
   const save=traveller(n)
   save.owned=['plus-year','divine-knight']
   assert.equal(ridgeProgress(save.stats),n)
   for(const look of cloudLooks){
     const before=structuredClone(save),patch=wearLook(save,look.id)
     assert.deepEqual(save,before)
     if(n<4||look.set==='stratosphere'){assert.equal(patch,undefined);continue}
     const after={...save,...patch}
     assert.equal(after.bridge,undefined)
     assert.equal(wornKeeper(after),look)
     assert.equal(wearLook(after,look.id),undefined)
     assert.equal(heroSelection(after,look,after.role,[0,1]).wearing,look)
     assert.deepEqual(after.owned,before.owned)
     assert.deepEqual(after.stats,before.stats)
     assert.equal(wornKeeper({...after,skin:1}),undefined)
   }
 }
 assert.equal(ridgeProgress({scale:{count:500},unknown:{count:1},top:{count:NaN},lasso:{count:-1},line:{count:1.1}}),1)
})

test('changing families retains the bridge, earned access and private identity through a backup',()=>{
 const save=traveller(4)
 save.bridge=newBook('en')
 for(let i=0;i<3;i++)save.bridge=addSection(save.bridge,i,routeRound(i).start,true)
 for(const keeper of petalLooks.slice(0,4)){
   const first={...save,...wearLook(save,keeper.id)}
   assert.equal(wornKeeper(first),keeper)
   for(const look of cloudLooks.slice(0,4)){
     const next={...first,...wearLook(first,look.id)}
     assert.deepEqual(next.bridge.steps,save.bridge.steps)
     assert.equal(next.bridge.outfit,undefined)
     const transfer=JSON.parse(JSON.stringify(publicBackup(journey(next))))
     const restored=restoreBackup(transfer,[]).save
     assert.equal(wornKeeper(restored),look)
     const back={...restored,...wearLook(restored,keeper.id)}
     assert.equal(back.ridgeOutfit,undefined)
     assert.equal(wornKeeper(back),keeper)
     assert.equal(shapeOfBackup(journey({...first,ridgeOutfit:look.id})),false)
   }
 }
})
test('trial, forged, stale or conflicting choices never become current looks',()=>{
 const save=traveller(3)
 for(const id of [...cloudLooks.map(x=>x.id),null,'','unknown',7]){
   const s={...save,ridgeOutfit:id}
   assert.equal(wornKeeper(s),undefined)
   assert.equal(shapeOfBackup(journey(s)),false)
 }
 for(const look of cloudLooks.slice(4)){
   const s={...traveller(8),role:look.role,ridgeOutfit:look.id}
   assert.equal(shapeOfBackup(journey(s)),false)
 }
 assert.equal(shapeOfBackup(journey(init())),true)
})
