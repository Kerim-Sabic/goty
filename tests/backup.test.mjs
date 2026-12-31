import test from 'node:test'
import assert from 'node:assert/strict'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'
import {shapeOfBackup,publicBackup,restoreBackup,prepareUpload,savedRevision} from '../packages/game-core/backup.ts'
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
test('read and write receipts bind a positive safe revision to the reviewed account',()=>{
 const row={user_id:'a',revision:1}
 assert.equal(savedRevision('a',row),1)
 for(const value of [null,{}, {...row,user_id:'b'},{revision:1}])assert.throws(()=>savedRevision('a',value),/Account changed/)
 for(const revision of [-1,0,'2',1.2,null,Number.MAX_SAFE_INTEGER+1]){
  assert.throws(()=>savedRevision('a',{...row,revision}),/check the cloud/)
 }
})
test('an upload cannot substitute another local save during authentication or advance an invalid revision',()=>{
 const before=local()
 before.save.owned=['divine-knight']
 const text=JSON.stringify(before),later=JSON.stringify({...before,territory:true})
 for(const changed of [later,null])assert.throws(()=>prepareUpload(4,text,changed),/Save changed/)
 for(const n of [0,-4,1.2,Number.MAX_SAFE_INTEGER,NaN])assert.throws(()=>prepareUpload(n,text,text),/Save changed/)
 assert.throws(()=>prepareUpload(1,'{','{'),/Play a round/)
 const upload=prepareUpload(null,text,text)
 assert.equal(upload.revision,1)
 assert.deepEqual(upload.journey.save.owned,[])
 assert.equal(prepareUpload(4,text,text).revision,5)
})
test('personal saves omit purchases and notification opt-in, leaving this device alone',()=>{
 const j=local()
 j.save.owned=['capital-sun','divine-knight']
 j.save.skin=4
 j.save.landmark='sun'
 j.save.settings.alerts=true
 j.lastSettlement='local-key'
 j.unconfirmed=[{moves:{guess:5},ticket:{key:'device-only'}}]
 const copy=publicBackup(j)
 for(const backup of [copy,restoreBackup(j,[])]){
  assert.ok(!('lastSettlement' in backup))
  assert.ok(!('unconfirmed' in backup))
 }
 assert.equal(j.unconfirmed.length,1)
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
