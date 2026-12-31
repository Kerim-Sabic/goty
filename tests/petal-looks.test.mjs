import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {canEquipPetal,petalLooks,petalLook} from '../packages/game-core/petalLooks.ts'

const slugs=['reed-marshal','lotus-cartographer','koi-courier','lockmaster','moon-gate','lantern-orchard','silk-acrobat','parade-lion']
const roles=['knight','mage','rogue','barbarian']

test('both collections cover each role in order and have unique localized names and companions',()=>{
 assert.equal(petalLooks.length,8)
 for(const [i,x] of petalLooks.entries()){
  assert.equal(x.id,'petalreach.'+roles[i%4]+'.'+slugs[i]+'.v1')
  assert.equal(x.index,i)
  assert.equal(x.role,roles[i%4])
  assert.equal(x.art,'petalreach/'+i)
  assert.equal(x.cheer,x.art+'-cheer')
  assert.equal(x.pet,x.art+'-pet')
  assert.equal(petalLook(x.id),x)
 }
 for(const l of ['en','bs','hr','sr'])for(const key of ['name','companion']){
  const labels=petalLooks.map(x=>x[key][l])
  assert.equal(new Set(labels).size,8)
  assert.ok(labels.every(x=>x?.trim()&& (l!=='sr'||!/[a-z]/i.test(x))))
 }
})

test('only completed crossings can wear a Canal Keeper, never a Festival trial or a near match',()=>{
 for(const [i,x] of petalLooks.entries()){
  assert.equal(canEquipPetal(x.id,true),i<4)
  for(const flag of [false,null,undefined,1,'true'])assert.equal(canEquipPetal(x.id,flag),false)
  for(const fake of [x.id+' ',x.id.replace('v1','v2'),x.id.toUpperCase(),x.index,x.art,'__proto__',undefined]){
   assert.equal(petalLook(fake),undefined)
   assert.equal(canEquipPetal(fake,true),false)
  }
 }
})

test('all WebP canvases are static transparent art with the contracted dimensions',()=>{
 const image=(key,w,h)=>{
  const data=readFileSync(new URL('../assets/'+key+'.webp',import.meta.url))
  assert.equal(data.toString('ascii',8,16),'WEBPVP8X')
  assert.equal(data[20]&0x12,0x10)
  assert.equal(data.readUIntLE(24,3)+1,w)
  assert.equal(data.readUIntLE(27,3)+1,h)
 }
 for(const look of petalLooks){
  image(look.art,512,512)
  image(look.cheer,1024,768)
  image(look.pet,256,256)
 }
 image('petalreach/plinth',768,288)
})
