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
test('the same Wikidata entry can describe two distinct cards, and the old tower never duplicates',()=>{
 const cards=[{id:'Q7',name:'Mug',art:'scale/mug'},{id:'Q7',name:'Mug'},{id:'witlands-tower',art:'scale/tower',name:'Tower'}]
 const migrated=atlasCards(cards)
 assert.deepEqual(migrated.map(c=>c.id),['scale:Q7','Q7','scale:witlands-tower'])
 assert.deepEqual(atlasCards([...cards,...migrated]),migrated)
})
