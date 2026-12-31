import test from 'node:test'
import assert from 'node:assert/strict'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'
import {shapeOfBackup,publicBackup} from '../packages/game-core/backup.ts'
const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
const local=()=>({save:init(),territory:false,solo,preview:{}})
test('personal saves omit purchases and notification opt-in, leaving this device alone',()=>{
 const j=local()
 j.save.owned=['capital-sun','divine-knight']
 j.save.skin=4
 j.save.landmark='sun'
 j.save.settings.alerts=true
 const copy=publicBackup(j)
 assert.deepEqual(copy.save.owned,[])
 assert.equal(copy.save.skin,0)
 assert.equal(copy.save.landmark,undefined)
 assert.equal(copy.save.settings.alerts,false)
 assert.equal(j.save.skin,4)
 assert.equal(j.save.settings.alerts,true)
 assert.ok(shapeOfBackup(JSON.parse(JSON.stringify(copy))))
})
test('invalid backups are rejected before replacing a local save',()=>{
 for(const bad of [null,{},42,{...local(),solo:{}},{...local(),save:{...init(),crew:1}},{...local(),save:{...init(),world:99}}]){
   assert.equal(shapeOfBackup(bad),false)
   assert.throws(()=>publicBackup(bad))
 }
})
