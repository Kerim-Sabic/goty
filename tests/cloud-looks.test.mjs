import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {cloudLook,cloudLooks} from '../packages/game-core/cloudLooks.ts'

test('Cloudbreak follows the eight studio briefs in order, with stable local IDs',()=>{
 const briefs=JSON.parse(readFileSync(new URL('../docs/studio/v2-input.json',import.meta.url),'utf8')).looks.slice(8,16)
 assert.equal(cloudLooks.length,8)
 for(const [index,look] of cloudLooks.entries()){
  const [role,name]=briefs[index].split('|')[0].split(' · ')
  assert.equal(look.index,index)
  assert.equal(look.role,role.toLowerCase())
  assert.equal(look.set,index<4?'ridge':'stratosphere')
  assert.equal(look.name.en,name)
  assert.equal(look.id,'cloudbreak.'+look.role+'.'+name.toLowerCase().replaceAll(' ','-')+'.v1')
  assert.equal(cloudLook(look.id),look)
  for(const label of [look.name,look.companion]){
   for(const locale of ['en','bs','hr','sr'])assert.ok(label[locale].trim())
   assert.match(label.sr,/^[\p{Script=Cyrillic} ]+$/u)
  }
 }
 for(const key of [undefined,'','cloudbreak.knight.trail-steward.v2','petalreach.knight.reed-marshal.v1',0])assert.equal(cloudLook(key),undefined)
})
test('one portrait, pet and cheer sheet per look under the asset budget',()=>{
 let bytes=0
 for(const look of cloudLooks){
  const prefix='cloudbreak-wear/'+look.index
  assert.deepEqual([look.art,look.pet,look.cheer],[prefix,prefix+'-pet',prefix+'-cheer'])
  for(const tag of [look.art,look.pet,look.cheer]){
   const size=statSync(new URL('../assets/'+tag+'.webp',import.meta.url)).size
   assert.ok(size>1000)
   bytes+=size
  }
 }
 assert.ok(bytes<=2500000,bytes+' bytes')
})
