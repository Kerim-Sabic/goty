import test from 'node:test'
import assert from 'node:assert/strict'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'
import {shapeOfBackup,publicBackup,restoreBackup} from '../packages/game-core/backup.ts'
const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
test('a legacy silent journey stays silent when restored on another device',()=>{
 for(const [sound,music] of [[false,true],[false,false],[true,false],[true,true]]){
   const before=local()
   before.save.settings={sound,music,haptics:false}
   const saved=restoreBackup(before,[]).save.settings
   assert.equal(saved.score,sound&&music)
   assert.equal(saved.music,sound&&music)
   assert.equal(saved.haptics,false)
   assert.equal(before.save.settings.score,undefined)
 }
 const newer=local()
 newer.save.settings.sound=false
 newer.save.settings.music=false
 assert.equal(restoreBackup(newer,[]).save.settings.score,true)
})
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

test('restoring progress keeps only verified inventory of the current account',async()=>{
 const {restoreBackup}=await import('../packages/game-core/backup.ts')
 const old=local()
 old.save.owned=['plus-year','capital-sun','divine-knight']
 old.save.skin=4
 old.save.landmark='sun'
 old.save.rounds=37
 const resumed=restoreBackup(old,['divine-rogue','capital-moon','retired'])
 assert.equal(resumed.save.rounds,37)
 assert.deepEqual(resumed.save.owned,['divine-rogue','capital-moon'])
 assert.equal(resumed.save.landmark,undefined)
 assert.equal(resumed.save.skin,0)
 assert.deepEqual(restoreBackup(old,[]).save.owned,[])
 assert.equal(old.save.skin,4)
})

test('reviewed save is bound to one user even when both backups have revision 1',async()=>{
 const {requireAccount}=await import('../packages/game-core/backup.ts')
 assert.equal(requireAccount('first','first'),'first')
 assert.throws(()=>requireAccount('first','other'),/Account changed/)
 assert.throws(()=>requireAccount('first'),/Account changed/)
 assert.throws(()=>requireAccount('',''),/Account changed/)
})
