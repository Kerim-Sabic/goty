import test from 'node:test'
import assert from 'node:assert/strict'
import {init,blank} from '../packages/game-core/progress.ts'
import {ids} from '../packages/game-core/common.ts'
import {addSection,newBook,kilnEarned,routeRound,wearLook,wornKeeper} from '../packages/game-core/expedition.ts'
import {heroSelection,petalLooks} from '../packages/game-core/petalLooks.ts'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {meridianLooks} from '../packages/game-core/meridianLooks.ts'
import {emberLooks} from '../packages/game-core/emberLooks.ts'
import {shapeOfBackup,restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

function guest(rounds){
 const save=init()
 for(let n=0;n<rounds;n++){
   const id=ids[n%ids.length]
   save.stats[id]={...blank,count:(save.stats[id]?.count??0)+1}
   save.rounds++
 }
 return save
}
const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
const state=save=>({save,territory:false,solo,preview:{}})

test('only finished rounds count toward the four kiln looks',()=>{
 for(const invalid of [undefined,null,-1,11,11.99,12.5,NaN,Infinity,'12',2**54])assert.equal(kilnEarned(invalid),false)
 for(const rounds of [0,1,11,12,13,99])for(const look of emberLooks){
   const save=guest(rounds)
   save.owned=['plus-year','divine-knight']
   const before=structuredClone(save),patch=wearLook(save,look.id)
   assert.deepEqual(save,before)
   if(rounds<12||look.set!=='kiln'){assert.equal(patch,undefined);continue}
   const worn={...save,...patch}
   assert.equal(wornKeeper(worn),look)
   assert.equal(heroSelection(worn,look,worn.role,[0,1]).wearing,look)
   assert.equal(wearLook(worn,look.id),undefined)
   assert.equal(worn.bridge,undefined)
   assert.deepEqual(worn.owned,before.owned)
   assert.deepEqual(worn.stats,before.stats)
   assert.equal(worn.rounds,rounds)
 }
})

test('the four collections share one equipment slot through backup and restore',()=>{
 const save=guest(12)
 save.bridge=newBook('en')
 for(let i=0;i<3;i++)save.bridge=addSection(save.bridge,i,routeRound(i).start,true)
 let next=save
 for(const family of [petalLooks,emberLooks,cloudLooks,emberLooks,meridianLooks,emberLooks,petalLooks]){
   for(const look of family.slice(0,4)){
     next={...next,...wearLook(next,look.id)}
     const copy=JSON.parse(JSON.stringify(publicBackup(state(next))))
     assert.equal(shapeOfBackup(copy),true)
     next=restoreBackup(copy,[]).save
     assert.deepEqual(next.bridge.steps,save.bridge.steps)
     assert.equal(wornKeeper(next),look)
     assert.deepEqual([next.bridge?.outfit,next.ridgeOutfit,next.stationOutfit,next.realmOutfit].filter(Boolean),[look.id])
   }
 }
})

test('restored looks reject unearned, conflicting and preview items',()=>{
 const look=emberLooks[0],save={...guest(12),role:look.role,skin:0,realmOutfit:look.id}
 assert.equal(shapeOfBackup(state(save)),true)
 for(const invalid of [{realmOutfit:null},{ridgeOutfit:cloudLooks[0].id},{stationOutfit:meridianLooks[0].id},{skin:1},
   {role:emberLooks[1].role},{realmOutfit:emberLooks[4].id},{realmOutfit:'invalid'},{rounds:11}]){
   const value={...save,...invalid}
   assert.equal(wornKeeper(value),undefined)
   assert.equal(shapeOfBackup(state(value)),false)
 }
})
