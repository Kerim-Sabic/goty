import test from 'node:test'
import assert from 'node:assert/strict'
import {init,blank,atlasCards,reward} from '../packages/game-core/progress.ts'
import {ids} from '../packages/game-core/common.ts'
import {addSection,newBook,routeRound,wearLook,wornKeeper,surveyProgress,harborProgress,earnedCollections,awardedCollections} from '../packages/game-core/expedition.ts'
import {collections,findOutfit,wardrobeWorld,isRewardSet} from '../packages/game-core/realmWardrobe.ts'
import {heroSelection} from '../packages/game-core/petalLooks.ts'
import {shapeOfBackup,restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
const state=save=>({save,territory:false,solo,preview:{}})
const cards=Array.from({length:24},(_,i)=>({id:'card-'+i,name:'Card '+i}))
function practice(){
 let save={...init(),bridge:newBook('en')}
 for(let i=0;i<24;i++)save=reward(save,{game:ids[i%ids.length],score:0,ms:5000,day:'2026-12-31',seed:i,mode:'endless'},[cards[i]])
 for(let i=0;i<3;i++)save.bridge=addSection(save.bridge,i,routeRound(i).start,true)
 return save
}
test('48 distinct identities map to their realm and one of 24 free or 24 preview slots',()=>{
 const ids=new Set()
 for(const [world,{looks}] of collections.entries()){
   assert.equal(looks.length,8)
   for(const x of looks){
     assert.ok(!ids.has(x.id))
     ids.add(x.id)
     assert.equal(findOutfit(x.id).look,x)
     assert.equal(isRewardSet(x.set),x.index<4)
     assert.equal(wardrobeWorld(x.id),world)
     assert.equal(looks[x.index%4].role,x.role)
   }
 }
 assert.equal(ids.size,48)
 for(const key of [undefined,'bad','constructor','__proto__'])assert.equal(findOutfit(key),undefined)
})
test('a single settlement can reveal four collections without a second reward or any preview unlock',()=>{
 const stats=Object.fromEntries(ids.map((k,i)=>[k,{...blank,count:[4,4,2,1][i]??0,best:i<2?70:i===2?69:0}]))
 const save={...init(),stats,atlas:cards.slice(0,23),rounds:11}
 const previous=earnedCollections(save)
 assert.deepEqual(previous,[0])
 const settled=reward(save,{game:ids[2],score:70,ms:5000,day:'2026-12-31',seed:1,mode:'endless'},[cards[23]])
 const snapshot=structuredClone(settled)
 assert.deepEqual(awardedCollections(previous,settled),[2,3,4,5])
 assert.deepEqual(awardedCollections(undefined,settled),[])
 assert.deepEqual(awardedCollections(earnedCollections(settled),settled),[])
 assert.deepEqual(settled,snapshot)
 assert.deepEqual(previous,[0])
 for(const world of awardedCollections(previous,settled)){
   for(const x of collections[world].looks)assert.equal(!!wearLook(settled,x.id),x.index<4)
 }
})
test('Winter Survey needs three completed rounds in each of three games',()=>{
 const save=practice()
 for(let active=0;active<=8;active++){
   const stats=Object.fromEntries(ids.map((k,i)=>[k,{...blank,count:i<active?3:2}]))
   assert.equal(surveyProgress(stats),active)
   for(const x of collections[4].looks){
     const player={...save,stats},patch=wearLook(player,x.id)
     assert.equal(!!patch,active>=3&&x.index<4)
     if(patch)assert.equal(wornKeeper({...player,...patch}),x)
   }
 }
 assert.equal(surveyProgress({scale:{count:600},line:{count:2},top:{count:3.4},lasso:{count:Infinity},foo:{count:4}}),1)
})
test('Harbor Crew uses 24 unique Atlas finds and normalizes the old specimen IDs',()=>{
 const save=practice()
 const old=[cards[0],{...cards[0],art:'scale/apple'},{...cards[0],art:'scale/apple',id:'scale:card-0'}]
 assert.equal(harborProgress(old),2)
 assert.equal(harborProgress(old),atlasCards(old).length)
 assert.equal(harborProgress([null,{},cards[0],cards[0]]),1)
 for(let n=0;n<=24;n++){
   const player={...save,atlas:cards.slice(0,n).flatMap(x=>[x,x])}
   assert.equal(harborProgress(player.atlas),n)
   for(const x of collections[5].looks)assert.equal(!!wearLook(player,x.id),n===24&&x.index<4)
 }
})
test('switch every pair of earned looks, preserve identity on a backup, reject unearned items',()=>{
 const base=practice()
 const all=collections.flatMap(s=>s.looks)
 for(const first of all.filter(x=>x.index<4)){
   const a={...base,...wearLook(base,first.id)}
   assert.equal(wornKeeper(a),first)
   const backup=JSON.parse(JSON.stringify(publicBackup(state(a))))
   assert.equal(wornKeeper(restoreBackup(backup,[]).save),first)
   assert.equal(heroSelection(a,first,a.role,[0,1]).wearing,first)
   for(const x of all){
     const patch=wearLook(a,x.id)
     if(x.index>=4||x===first){assert.equal(patch,undefined);continue}
     const b={...a,...patch}
     assert.equal(wornKeeper(b),x)
     assert.equal(shapeOfBackup(state(b)),true)
     assert.deepEqual([b.ridgeOutfit,b.stationOutfit,b.realmOutfit,b.bridge?.outfit].filter(Boolean),[x.id])
     for(const k of ['rounds','xp','stats','owned','atlas','history'])assert.equal(b[k],base[k])
     assert.equal(b.bridge.steps,base.bridge.steps)
   }
   if(first.set==='harbor'||first.set==='survey'){
     for(const change of [{atlas:[],stats:{}},{skin:1},{role:first.role==='mage'?'rogue':'mage'},{ridgeOutfit:collections[0].looks[0].id}]){
       const wrong={...a,...change}
       assert.equal(wornKeeper(wrong),undefined)
       assert.equal(shapeOfBackup(state(wrong)),false)
     }
   }
 }
})
