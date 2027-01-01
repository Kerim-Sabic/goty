// A cloud upload or restore acts on the journey the tab shows, at the revision that tab actually read.
// Serial, low memory: node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/save-identity.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {storageKey,safetyKey,openSave} from '../src/saveSlot.ts'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'
import {shapeOfBackup,publicBackup,restoreBackup,prepareUpload,requireAccount} from '../packages/game-core/backup.ts'

const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
const journey=(xp,more={})=>{const j={save:init(),territory:false,solo,preview:{},...more};j.save.xp=xp;return j}
const wire=v=>JSON.parse(JSON.stringify(v))
function device(){
 const values=new Map(),writes=[]
 const store={getItem:k=>values.get(k)??null,setItem:(k,v)=>{writes.push(k);values.set(k,v)}}
 // Each tab decodes its own copy, as a page load does.
 const open=()=>openSave(()=>store,j=>shapeOfBackup(j)?j:undefined,()=>journey(0))
 return {store,values,writes,open}
}
/** A tab as src/Game.tsx keeps it: the shown journey and the slot it was read through. */
function tab(d){
 const slot=d.open(),t={slot,shown:slot.journey,page:'Settings',
  show(j){t.shown=j;return slot.write(j)},
  // Game.tsx restore: store first, then apply and leave for the map.
  restore(copy,verified=t.shown.save.owned){
   const stored=slot.replace(t.shown,now=>({...restoreBackup(copy,verified),unconfirmed:now.unconfirmed,lastSettlement:now.lastSettlement}))
   if(!stored.ok)return stored.issue
   t.shown=stored.value;t.page='Map'
  }}
 return t
}
const cloudOf=()=>{const c={row:null,calls:[]};return c}
/**
 * The order of src/Account.tsx begin() and commit() with src/cloud.ts syncSave: review what the tab shows, check it
 * again in the same turn the upload reads the device, then prepareUpload after the account check.
 */
async function upload(t,d,cloud,{owner='a',session=()=>'a',between=()=>{},during=()=>{}}={}){
 const reviewed=t.slot.reviewed(t.shown)                    // begin()
 if(!reviewed.ok)return reviewed.issue
 const expected=cloud.row?.revision??null
 await between()                                            // the confirmation is on screen
 requireAccount(owner,session())
 const now=t.slot.reviewed(t.shown)                         // unchanged()
 if(!now.ok)return now.issue
 if(now.raw!==reviewed.raw)return 'Save changed. Review it again.'
 const read=()=>d.store.getItem(storageKey),first=read()    // syncSave, before its first await
 await during()
 requireAccount(owner,session())
 const {journey:copy,revision}=prepareUpload(expected,first,read())
 cloud.calls.push(revision)
 cloud.row={user_id:owner,revision,journey:wire(copy)}
}

test('a stale tab cannot upload: what it shows is not what the device holds',async()=>{
 const d=device(),a=tab(d)
 assert.equal(a.show(journey(10)),undefined)
 const b=tab(d)
 assert.equal(b.show(journey(50)),undefined)
 const held=new Map(d.values),before=d.writes.length,cloud=cloudOf()
 // Tab A still shows 10 XP. The device holds tab B's 50 XP.
 assert.deepEqual(a.slot.reviewed(a.shown),{ok:false,issue:'changed'})
 assert.equal(await upload(a,d,cloud),'changed')
 assert.deepEqual(cloud.calls,[])
 assert.deepEqual(d.values,held)
 assert.equal(d.writes.length,before,'a refused review writes nothing')
 // Tab B shows what the device holds and may upload it.
 assert.equal(await upload(b,d,cloud),undefined)
 assert.equal(cloud.row.journey.save.xp,50)
})

test('another tab writing after the review, or while the account is checked, stops the upload',async()=>{
 for(const when of ['between','during']){
  const d=device(),a=tab(d),cloud=cloudOf()
  a.show(journey(10))
  const b=tab(d)
  const result=await upload(a,d,cloud,{[when]:()=>{b.show(journey(50))}}).catch(e=>e.message)
  assert.equal(result,when==='between'?'changed':'Save changed. Review it again.',when)
  assert.deepEqual(cloud.calls,[],when)
  assert.equal(JSON.parse(d.values.get(storageKey)).save.xp,50,when)
 }
 // The same tab moving on after the review is refused as well.
 const d=device(),a=tab(d),cloud=cloudOf()
 a.show(journey(10))
 assert.equal(await upload(a,d,cloud,{between:()=>{a.show(journey(11))}}),'Save changed. Review it again.')
 assert.deepEqual(cloud.calls,[])
})

test('a matching tab uploads the reviewed copy, without purchases or pending rounds, and advances the revision',async()=>{
 const d=device(),a=tab(d),cloud=cloudOf()
 const mine=journey(10,{lastSettlement:'local-key',unconfirmed:[{ticket:{key:'device-only'}}]})
 mine.save.owned=['capital-sun']
 a.show(mine)
 const before=d.writes.length
 assert.equal(await upload(a,d,cloud),undefined)
 assert.equal(await upload(a,d,cloud),undefined)
 assert.deepEqual(cloud.calls,[1,2])
 assert.equal(cloud.row.journey.save.xp,10)
 assert.deepEqual(cloud.row.journey.save.owned,[])
 assert.ok(!('lastSettlement' in cloud.row.journey)&&!('unconfirmed' in cloud.row.journey))
 assert.equal(d.writes.length,before,'an upload never writes to the device')
})

test('an account change between review and confirmation uploads nothing and writes nothing',async()=>{
 const d=device(),a=tab(d),cloud=cloudOf()
 a.show(journey(10))
 const before=d.writes.length
 let who='a'
 await assert.rejects(upload(a,d,cloud,{session:()=>who,between:()=>{who='b'}}),/Account changed/)
 who='a'
 await assert.rejects(upload(a,d,cloud,{session:()=>who,during:()=>{who=undefined}}),/Account changed/)
 assert.deepEqual(cloud.calls,[])
 assert.equal(d.writes.length,before)
})

test('a restore in a stale tab changes nothing: not the device, not the screen',()=>{
 const d=device(),a=tab(d)
 a.show(journey(10))
 const b=tab(d)
 b.show(journey(50,{unconfirmed:[{ticket:{key:'b-round'}}]}))
 const held=new Map(d.values),before=d.writes.length,shown=a.shown
 assert.equal(a.restore(publicBackup(journey(30))),'changed')
 assert.deepEqual(d.values,held,'tab B keeps its progress and its pending round')
 assert.equal(d.writes.length,before)
 assert.equal(a.shown,shown)
 assert.equal(a.page,'Settings')
 // The builder never runs for a refused review.
 assert.deepEqual(a.slot.replace(a.shown,()=>assert.fail('stale tab must not build a replacement')),{ok:false,issue:'changed'})
})

test('a restore the device cannot keep is reported and never shown',()=>{
 for(const deny of [()=>{},()=>{throw Error('full')}]){
  const d=device(),a=tab(d)
  a.show(journey(10))
  const held=new Map(d.values),shown=a.shown
  d.store.setItem=deny
  assert.equal(a.restore(publicBackup(journey(30))),'blocked')
  assert.deepEqual(d.values,held)
  assert.equal(a.shown,shown)
  assert.equal(a.page,'Settings')
  assert.equal(d.open().journey.save.xp,10,'a reload still finds the earlier progress')
 }
 // A newer format and unreadable storage are refused before anything is built.
 const d=device(),a=tab(d)
 a.show(journey(10))
 const newer=JSON.stringify({save:{version:3}})
 d.values.set(storageKey,newer)
 const late=tab(d)
 assert.equal(late.slot.notice,'newer')
 assert.equal(late.restore(publicBackup(journey(30))),'newer')
 assert.equal(a.restore(publicBackup(journey(30))),'changed')
 assert.equal(d.values.get(storageKey),newer)
 const closed=openSave(()=>{throw Error('denied')},j=>j,()=>journey(0))
 assert.deepEqual(closed.reviewed(closed.journey),{ok:false,issue:'blocked'})
 assert.deepEqual(closed.replace(closed.journey,()=>assert.fail('no storage')),{ok:false,issue:'blocked'})
})

test('a journey this tab could not store is never offered to the cloud',()=>{
 const d=device(),a=tab(d)
 a.show(journey(10))
 const set=d.store.setItem
 d.store.setItem=()=>{throw Error('full')}
 assert.equal(a.show(journey(20)),'blocked')
 // The device still holds 10 XP while the tab shows 20 XP.
 assert.deepEqual(a.slot.reviewed(a.shown),{ok:false,issue:'blocked'})
 d.store.setItem=set
 assert.equal(a.show(a.shown),undefined)
 assert.equal(a.slot.reviewed(a.shown).ok,true)
 // Before its first write a brand-new tab has nothing stored to review.
 const fresh=tab(device())
 assert.deepEqual(fresh.slot.reviewed(fresh.shown),{ok:false,issue:'changed'})
})

test('a restore is on the device before it is shown, keeping local rounds and only verified purchases',()=>{
 const d=device(),a=tab(d)
 const mine=journey(10,{lastSettlement:'local-key',unconfirmed:[{ticket:{key:'device-only'}}]})
 mine.save.owned=['capital-moon']
 a.show(mine)
 const cloud=journey(30,{lastSettlement:'cloud-key',unconfirmed:[{ticket:{key:'foreign'}}]})
 cloud.save.owned=['plus-year','capital-sun']
 cloud.save.rounds=37
 // Observe the order: the device must already hold the restore when the tab applies it.
 let storedWhenApplied
 const replace=a.slot.replace
 a.slot.replace=(...args)=>{const r=replace(...args);storedWhenApplied=d.values.get(storageKey);return r}
 assert.equal(a.restore(wire(cloud)),undefined)
 assert.equal(a.page,'Map')
 assert.equal(storedWhenApplied,JSON.stringify(a.shown))
 assert.equal(d.values.get(storageKey),JSON.stringify(a.shown))
 assert.equal(d.values.get(safetyKey),d.values.get(storageKey))
 assert.equal(a.shown.save.xp,30)
 assert.equal(a.shown.save.rounds,37)
 assert.deepEqual(a.shown.save.owned,['capital-moon'])
 assert.equal(a.shown.lastSettlement,'local-key')
 assert.deepEqual(a.shown.unconfirmed,[{ticket:{key:'device-only'}}])
 // The next render's ordinary save is a no-op, and a reload shows the same journey.
 const before=d.writes.length
 assert.equal(a.show(a.shown),undefined)
 assert.equal(d.writes.length,before)
 assert.deepEqual(d.open().journey,wire(a.shown))
 assert.equal(a.slot.reviewed(a.shown).ok,true)
 // A second tab opened earlier is now the stale one.
 const c=tab(d)
 a.show({...a.shown,territory:true})
 assert.equal(c.restore(publicBackup(journey(5))),'changed')
 assert.equal(JSON.parse(d.values.get(storageKey)).save.xp,30)
})

test('a recovered save is kept: the damaged copy is archived, never replaced by a cloud action',()=>{
 const d=device(),first=tab(d)
 first.show(journey(40))
 d.values.set(storageKey,'{damaged')
 const a=tab(d)
 assert.equal(a.slot.notice,'recovered')
 assert.equal(a.shown.save.xp,40)
 // Until the recovered journey is stored, neither an upload nor a restore may start.
 const held=new Map(d.values)
 assert.equal(a.slot.reviewed(a.shown).ok,false)
 assert.equal(a.restore(publicBackup(journey(30))),'changed')
 assert.deepEqual(d.values,held)
 assert.equal(a.show(a.shown),undefined)
 const archived=()=>[...d.values].filter(([k,v])=>k.startsWith(storageKey+'.damaged.')&&v==='{damaged').length
 assert.equal(archived(),1)
 assert.equal(a.slot.reviewed(a.shown).ok,true)
 assert.equal(a.restore(publicBackup(journey(30))),undefined)
 assert.equal(archived(),1)
 assert.equal(d.open().journey.save.xp,30)
})

test('the screens use the bound save and existing localized wording',()=>{
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
 const account=read('src/Account.tsx'),game=read('src/Game.tsx'),words=read('packages/game-core/words.ts')
 // Account never reads the device by itself: every check goes through the tab's own slot.
 assert.ok(!/localStorage/.test(account))
 assert.match(account,/const reviewed=unchanged\(\)\s*\n\s*await syncSave\(owner,expected\.revision,reviewed\)/)
 assert.ok(account.indexOf('if(refused)throw')<account.indexOf('await reminder(false)'))
 assert.match(read('src/cloud.ts'),/if\(!reviewed\|\|read\(\)!==reviewed\)throw/)
 assert.match(account,/const refused=restore\(data\)\s*\n\s*if\(refused\)throw new DeviceIssue\(refused\)/)
 // Game stores the restore before it applies it or opens the map.
 const restore=game.slice(game.indexOf('restore={copy=>{'),game.indexOf('back={()=>go(back)}'))
 const at=s=>{const i=restore.indexOf(s);assert.ok(i>=0,s);return i}
 assert.ok(at('slot.replace(')<at('if(!stored.ok){')&&at('if(!stored.ok){')<at('saveJourney(')&&at('saveJourney(')<at("go('Map')"))
 assert.match(game,/device=\{\(\)=>\{[^}]*slot\.reviewed\(latestJourney\.current\)/)
 for(const line of ['Progress changed in another tab. Reload to keep saving.','Newer save found. Update Witlands to keep saving.',
  'Storage unavailable. Session only.','Save changed. Review it again.']){
  assert.ok(game.includes(line)||account.includes(line),line)
  const row=words.split('\n').find(l=>l.includes("['"+line+"'"))
  assert.ok(row,line)
  assert.equal(JSON.parse(row.trim().replace(/,$/,'').replace(/'/g,'"')).length,4,line)
 }
})
