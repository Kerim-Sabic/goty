import assert from 'node:assert/strict'
import test from 'node:test'
import {storageKey,safetyKey,openSave} from '../src/saveSlot.ts'
import {atlasCards} from '../packages/game-core/progress.ts'
const make=(xp=0)=>({save:{version:2,xp}})
const first=v=>make(v?.best)
const decode=j=>j?.save?.version===2&&Number.isInteger(j.save.xp)?j:undefined
function device(){
 const values=new Map()
 const store={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
 return {store,values,open:()=>openSave(()=>store,decode,first)}
}
test('damaged progress is archived before restoring the last known good save',()=>{
 const {open,values}=device()
 const saved=make(402)
 assert.equal(open().write(saved),undefined)
 values.set(storageKey,'{damaged')
 const restored=open()
 assert.deepEqual(restored.journey,saved)
 assert.equal(restored.notice,'recovered')
 assert.equal(restored.write(saved),undefined)
 assert.ok([...values].some(([k,v])=>k.startsWith(storageKey+'.damaged.')&&v==='{damaged'))
 assert.deepEqual(open().journey,saved)
 values.delete(storageKey)
 assert.deepEqual(open().journey,make(),'intentional reset ignores any mirror')
})
test('recovery never writes over a newer format, a different tab or an unwritable slot',()=>{
 const {open,values,store}=device()
 const active=open(),other=open()
 active.write(make(30))
 assert.equal(other.write(make(60)),'changed')
 assert.deepEqual(open().journey,make(30))
 const newer=JSON.stringify({save:{version:3,xp:60}})
 values.set(storageKey,newer)
 const future=open()
 assert.equal(future.notice,'newer')
 assert.equal(future.write(make()),'newer')
 assert.equal(values.get(storageKey),newer)
 values.set(storageKey,'{')
 store.setItem=()=>{throw Error('out of space')}
 assert.equal(open().write(make()),'blocked')
 assert.equal(values.get(storageKey),'{')
 assert.equal(openSave(()=>{throw Error('denied')},decode,first).notice,'blocked')
})
test('legacy progress and a first-ever corrupted profile still work',()=>{
 const {open,values}=device()
 values.set('witlands.save.1','{"best":25}')
 assert.deepEqual(open().journey,make(25))
 values.set(storageKey,'[]')
 const clean=open()
 assert.equal(clean.notice,'damaged')
 assert.equal(clean.write(make(100)),undefined)
 assert.equal(values.get(safetyKey),JSON.stringify(make(100)))
})
test('an interrupted cleanup repairs the stale mirror on restart before progress changes',()=>{
 const {open,values,store}=device()
 const current=make(136)
 const withPending={...current,unconfirmed:[{owner:'a'},{owner:'b'}]}
 const pruned={...current,unconfirmed:[{owner:'b'}]}
 open().write(withPending)
 // Simulate termination after the primary has committed and before the mirror.
 values.set(storageKey,JSON.stringify(pruned))
 const writes=[]
 const set=store.setItem
 store.setItem=(key,v)=>{writes.push(key);set(key,v)}
 const session=open()
 assert.deepEqual(session.journey,pruned)
 assert.equal(session.write(session.journey),undefined)
 assert.equal(session.write(session.journey),undefined)
 assert.deepEqual(writes,[safetyKey])
 values.set(storageKey,'{bad')
 assert.deepEqual(open().journey,pruned)
})
test('a temporary mirror failure retries separately without undoing a primary save or a newer tab',()=>{
 const {open,values,store}=device()
 const current=open()
 const set=store.setItem
 let denied=true
 store.setItem=(k,v)=>{
  if(denied&&k===safetyKey)throw Error('mirror unavailable')
  set(k,v)
 }
 assert.equal(current.write(make(17)),undefined)
 assert.equal(values.get(storageKey),JSON.stringify(make(17)))
 assert.equal(values.has(safetyKey),false)
 denied=false
 assert.equal(current.write(make(17)),undefined)
 assert.equal(values.get(safetyKey),JSON.stringify(make(17)))
 open().write(make(23))
 assert.equal(current.write(make(17)),'changed')
 assert.equal(values.get(safetyKey),JSON.stringify(make(23)))
})
test('mirror repair does not downgrade a newer format or rewrite a healthy copy',()=>{
 const {open,values,store}=device()
 open().write(make(10))
 const newer=JSON.stringify({save:{version:3,xp:20}})
 let writes=0
 store.setItem=()=>{writes++}
 open().write(make(10))
 values.set(safetyKey,newer)
 open().write(make(10))
 assert.equal(values.get(safetyKey),newer)
 assert.equal(writes,0)
})
test('the same Wikidata entry can describe two distinct cards, and the old tower never duplicates',()=>{
 const cards=[{id:'Q7',name:'Mug',art:'scale/mug'},{id:'Q7',name:'Mug'},{id:'witlands-tower',art:'scale/tower',name:'Tower'}]
 const migrated=atlasCards(cards)
 assert.deepEqual(migrated.map(c=>c.id),['scale:Q7','Q7','scale:witlands-tower'])
 assert.deepEqual(atlasCards([...cards,...migrated]),migrated)
})

test('narrow edits apply to the latest device save without discarding other changes',()=>{
 const {open,values}=device()
 const a=open()
 a.write(make(43))
 const b=open()
 const newer={...make(87),sound:false,pending:['other']}
 b.write(newer)
 assert.equal(a.write(make(50)),'changed')
 const result=a.edit(make(43),v=>({...v,save:{...v.save,xp:v.save.xp+44}}))
 assert.equal(result.ok,true)
 assert.deepEqual(result.before,newer)
 assert.deepEqual(result.value,{...newer,...make(131)})
 assert.equal(values.get(storageKey),values.get(safetyKey))
 assert.deepEqual(open().journey,result.value)
 assert.equal(b.write(newer),'changed')
 assert.equal(a.write(result.value),undefined)
})

test('editing fails closed on deleted, corrupt, unknown and explicitly refused data',()=>{
 for(const [value,issue] of [[null,'changed'],['{','changed'],['{"save":{"version":3}}','newer']]){
  const {open,values}=device(),session=open()
  session.write(make(1))
  if(value===null)values.delete(storageKey)
  else values.set(storageKey,value)
  const before=new Map(values)
  assert.deepEqual(session.edit(make(1),()=>assert.fail('cannot edit unreadable data')),{ok:false,issue})
  assert.deepEqual(values,before)
 }
 const {open,values}=device(),a=open()
 a.write(make(12));open().write(make(99))
 assert.deepEqual(a.edit(make(12),()=>undefined),{ok:false,issue:'changed'})
 assert.equal(a.write(make(0)),'changed')
 assert.equal(values.get(storageKey),JSON.stringify(make(99)))
})

test('a second writer during preparation wins and the failed editor can try again',()=>{
 const {open,values}=device(),a=open()
 a.write(make(2));const b=open()
 const interrupted=a.edit(make(2),v=>{b.write(make(9));return make(v.save.xp+1)})
 assert.deepEqual(interrupted,{ok:false,issue:'changed'})
 assert.deepEqual(open().journey,make(9))
 assert.equal(a.edit(make(2),v=>make(v.save.xp+1)).ok,true)
 assert.equal(values.get(storageKey),JSON.stringify(make(10)))
 assert.equal(values.get(storageKey),values.get(safetyKey))
})

test('silent and thrown quota failures cannot report a durable answer',()=>{
 for(const deny of [()=>{},()=>{throw Error('full')}]){
  const {open,store,values}=device(),tab=open()
  tab.write(make(43))
  const set=store.setItem,record=v=>({...v,pending:['ticket']})
  store.setItem=deny
  assert.deepEqual(tab.edit(make(43),record),{ok:false,issue:'blocked'})
  assert.deepEqual(open().journey,make(43))
  assert.equal(values.get(storageKey),values.get(safetyKey))
  store.setItem=set
  assert.equal(tab.edit(make(43),record).ok,true)
  assert.deepEqual(open().journey,record(make(43)))
 }
})
