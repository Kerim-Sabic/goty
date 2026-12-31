import test from 'node:test'
import assert from 'node:assert/strict'
import {init,blank} from '../packages/game-core/progress.ts'
import {ids} from '../packages/game-core/common.ts'
import {addSection,newBook,stationProgress,routeRound,wearLook,wornKeeper} from '../packages/game-core/expedition.ts'
import {heroSelection,petalLooks} from '../packages/game-core/petalLooks.ts'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {shapeOfBackup,restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

import {meridianLooks} from '../packages/game-core/meridianLooks.ts'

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

test('Station counts at most one qualifying best per game and rewards exploring every game',()=>{
 for(let n=0;n<=8;n++)for(let high=0;high<=n;high++){
   const save=traveller(n)
   save.owned=['plus-year','divine-knight']
   ids.slice(0,n).forEach((game,i)=>{save.stats[game].best=i<high?70:69})
   const earned=high>=3||n===8
   assert.deepEqual(stationProgress(save.stats),{played:n,high,earned})
   for(const look of meridianLooks){
     const before=structuredClone(save),patch=wearLook(save,look.id)
     assert.deepEqual(save,before)
     if(!earned||look.set!=='station'){assert.equal(patch,undefined);continue}
     const after={...save,...patch}
     assert.equal(after.bridge,undefined)
     assert.equal(wornKeeper(after),look)
     assert.equal(wearLook(after,look.id),undefined)
     assert.equal(heroSelection(after,look,after.role,[0,1]).wearing,look)
     assert.equal(wornKeeper({...after,skin:1}),undefined)
     assert.deepEqual(after.owned,before.owned)
     assert.deepEqual(after.stats,before.stats)
   }
 }
 assert.deepEqual(stationProgress({scale:{count:8,best:70},top:{count:0,best:95},lasso:{count:1,best:101},line:{count:2,best:89.6}}),{high:1,played:3,earned:false})
})

test('three-way equipment changes survive a backup without changing the bridge',()=>{
 const save=traveller(8)
 save.bridge=newBook('en')
 for(let i=0;i<3;i++)save.bridge=addSection(save.bridge,i,routeRound(i).start,true)
 let next=save
 for(const profile of [cloudLooks,meridianLooks,petalLooks,meridianLooks,cloudLooks,petalLooks]){
   for(const look of profile.slice(0,4)){
     next={...next,...wearLook(next,look.id)}
     assert.deepEqual(next.bridge.steps,save.bridge.steps)
     const copy=JSON.parse(JSON.stringify(publicBackup(journey(next))))
     assert.equal(shapeOfBackup(copy),true)
     next=restoreBackup(copy,[]).save
     assert.equal(wornKeeper(next),look)
     assert.deepEqual([next.bridge?.outfit,next.ridgeOutfit,next.stationOutfit].filter(Boolean),[look.id])
   }
 }
})
test('a conflicting, preview-only, wrong-class or unearned outfit cannot be restored',()=>{
 const look=meridianLooks[0],save={...traveller(8),role:look.role,skin:0,stationOutfit:look.id}
 for(const invalid of [{stationOutfit:null},{ridgeOutfit:cloudLooks[0].id},{skin:1},{role:meridianLooks[1].role},
   {stationOutfit:meridianLooks[4].id},{stationOutfit:'invalid'},{stats:traveller(7).stats}]){
   const value={...save,...invalid}
   assert.equal(wornKeeper(value),undefined)
   assert.equal(shapeOfBackup(journey(value)),false)
 }
})
