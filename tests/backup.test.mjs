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
 // The chosen look and capital stay in the copy as choices. Without verified rights they open nothing.
 assert.equal(copy.save.skin,4)
 assert.equal(copy.save.landmark,'sun')
 assert.equal(restoreBackup(j,[]).save.skin,0)
 assert.equal(restoreBackup(j,[]).save.landmark,undefined)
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

// ------------------------------------------------------------ paid selections (docs/backup-selections.md)
import {mirrorRights} from '../packages/game-core/receipts.ts'
import {roles} from '../packages/game-core/progress.ts'
import {readSettings} from '../packages/game-core/progress.ts'
const wire=v=>JSON.parse(JSON.stringify(v))
const month=new Date().getUTCMonth()
/** A journey wearing one paid choice. */
const wearing=(skin,role='knight',landmark)=>{const j=local();j.save.skin=skin;j.save.role=role;if(landmark!==undefined)j.save.landmark=landmark;return j}
/** The upload and restore path of src/Account.tsx and src/Game.tsx: prepareUpload, cloud JSON, publicBackup, restoreBackup. */
function roundTrip(j,verified){
 const text=JSON.stringify(j),cloud=wire(prepareUpload(null,text,text).journey)
 return restoreBackup(publicBackup(cloud),verified).save
}
const everything=['starter','dominion','plus-month','plus-year','capital-sun','capital-moon',...roles.map(r=>'divine-'+r),
 ...Array.from({length:12},(_,m)=>'monthly-'+m)]

test('a returning player gets back each paid look and capital the account still owns',()=>{
 const cases=[
  [wearing(17,'mage'),['starter'],{skin:17}],
  ...roles.map(r=>[wearing(4,r),['divine-'+r],{skin:4}]),
  ...Array.from({length:12},(_,m)=>[wearing(5+m,roles[m%4]),['monthly-'+m],{skin:5+m}]),
  [wearing(5+month,roles[month%4]),['plus-month'],{skin:5+month}],
  [wearing(5+month,roles[month%4]),['plus-year'],{skin:5+month}],
  [wearing(0,'knight','sun'),['capital-sun'],{landmark:'sun'}],
  [wearing(0,'knight','moon'),['dominion'],{landmark:'moon'}],
  [wearing(4,'rogue','moon'),['dominion'],{skin:4,landmark:'moon'}],
 ]
 for(const [j,verified,want] of cases){
  const s=roundTrip(j,verified)
  assert.equal(s.skin,want.skin??0,JSON.stringify([j.save.skin,verified]))
  assert.equal(s.landmark,want.landmark,JSON.stringify([j.save.landmark,verified]))
  assert.deepEqual(s,mirrorRights(s,verified),'what is restored is exactly what the live sync keeps')
 }
})

test('nothing is granted: refunded, foreign, mismatched or absent rights restore the free defaults',()=>{
 const other=(month+1)%12
 const cases=[
  [wearing(17),[]],[wearing(17),['dominion','plus-year']],
  [wearing(4,'knight'),['divine-rogue']],[wearing(4,'knight'),['starter']],
  [wearing(5+other,roles[other%4]),['plus-month']],                    // a plan opens only the current month
  [wearing(5+other,roles[other%4]),['monthly-'+((other+1)%12)]],
  [wearing(5+month,roles[(month+1)%4]),['plus-month','monthly-'+month]],   // wrong hero for that month
  [wearing(5+month,roles[month%4]),[]],                                // plan refunded or lapsed, month never claimed
  [wearing(0,'knight','sun'),['capital-moon']],[wearing(0,'knight','sun'),[]],
  [wearing(0,'knight','sun'),['retired','capital-sun-old','monthly-12','season']],
 ]
 for(const [j,verified] of cases){
  const s=roundTrip(j,verified)
  assert.equal(s.skin,0,JSON.stringify([j.save.skin,j.save.role,verified]))
  assert.equal(s.landmark,undefined,JSON.stringify([j.save.landmark,verified]))
 }
 // A refund between upload and restore: the same copy, then the account no longer owns it.
 const j=wearing(17,'knight','sun'),text=JSON.stringify(j),cloud=wire(prepareUpload(null,text,text).journey)
 assert.equal(restoreBackup(cloud,['starter','capital-sun']).save.skin,17)
 const refunded=restoreBackup(cloud,[]).save
 assert.equal(refunded.skin,0);assert.equal(refunded.landmark,undefined);assert.deepEqual(refunded.owned,[])
 // Inventory written into the backup is never trusted, whatever the copy claims to own.
 const forged=wearing(17,'knight','sun');forged.save.owned=everything
 for(const copy of [publicBackup(forged),wire(forged)]){
  const s=restoreBackup(copy,[]).save
  assert.deepEqual(s.owned,[]);assert.equal(s.skin,0);assert.equal(s.landmark,undefined)
 }
 assert.deepEqual(publicBackup(forged).save.owned,[])
})

test('untrusted cloud data: odd types and values never reach a save, even for an account that owns everything',()=>{
 const skins=['17','4',17.5,-1,-0.5,64,1e9,Number.MAX_SAFE_INTEGER+2,null,true,[17],{valueOf:17},{valueOf:'x',toString:'y'},'',NaN,Infinity]
 const landmarks=[['sun'],{toString:'sun'},'Sun','sun ',' sun','__proto__','constructor',42,null,true,'',
  'capital-sun','a'.repeat(40),'sun\u0000','сун']
 for(const skin of skins){
  const j=local();j.save.skin=skin
  const copy=publicBackup(j)
  assert.ok(Number.isSafeInteger(copy.save.skin)&&copy.save.skin>=0,JSON.stringify(skin))
  const s=restoreBackup(j,everything).save
  assert.equal(restoreBackup(wire(j),everything).save.skin,0)
  assert.equal(s.skin,0,'unusable skin '+JSON.stringify(skin))
 }
 for(const landmark of landmarks){
  const j=local();j.save.landmark=landmark
  const copy=publicBackup(j)
  assert.ok(copy.save.landmark===undefined||typeof copy.save.landmark==='string',JSON.stringify(landmark))
  const s=restoreBackup(j,everything).save
  assert.equal(s.landmark,undefined,'unusable landmark '+JSON.stringify(landmark))
  assert.ok(!Object.hasOwn(Object.prototype,'landmark'))
 }
 // Valid numbers outside what mirrorRights knows stay free.
 for(const skin of [18,40,63]){const j=local();j.save.skin=skin;assert.equal(restoreBackup(j,everything).save.skin,0)}
})

test('free and legacy saves are unchanged: the copy equals the earlier stripping rule',()=>{
 const earlier=j=>{const save=mirrorRights(j.save,[]);const c={...j,save:{...save,settings:{...readSettings(save.settings),alerts:false}}}
  delete c.lastSettlement;delete c.unconfirmed;return c}
 for(const skin of [0,1,2,3])for(const role of roles){
  const j=local();j.save.skin=skin;j.save.role=role
  assert.deepEqual(wire(publicBackup(j)),wire(earlier(j)),skin+' '+role)
  const look=v=>({skin:v.save.skin,landmark:v.save.landmark,role:v.save.role})
  assert.deepEqual(look(restoreBackup(j,[])),look(restoreBackup(j,everything)),'rights never change a free look '+skin)
  assert.equal(restoreBackup(j,[]).save.skin,skin)
 }
 // A save from before landmarks and keepsakes existed.
 const legacy=local();delete legacy.save.landmark;delete legacy.save.keepsakes
 assert.deepEqual(wire(publicBackup(legacy)),wire(earlier(legacy)))
 assert.equal('landmark' in wire(publicBackup(legacy)).save,false)
})

test('copies are stable, inputs untouched, and the stored shape still validates',()=>{
 const j=wearing(17,'barbarian','moon')
 const before=JSON.stringify(j),copy=publicBackup(j)
 assert.equal(JSON.stringify(j),before)
 assert.deepEqual(publicBackup(copy),copy)
 assert.deepEqual(restoreBackup(restoreBackup(j,['starter']),['starter']),restoreBackup(j,['starter']))
 assert.ok(shapeOfBackup(wire(copy)))
 // Changing account between upload and restore: only the new account's rights count.
 assert.equal(roundTrip(j,['starter','capital-moon']).skin,17)
 assert.equal(roundTrip(j,['divine-barbarian']).skin,0)
 assert.equal(roundTrip(j,['divine-barbarian']).landmark,undefined)
})
