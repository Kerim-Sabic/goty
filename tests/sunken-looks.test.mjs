import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {sunkenLooks,sunkenLook} from '../packages/game-core/sunkenLooks.ts'

const concepts=JSON.parse(readFileSync(new URL('../docs/studio/v2-input.json',import.meta.url),'utf8')).looks.slice(40,48)
const pets=['Sandpiper','Seahorse','Hermit crab','Pelican','Pearl ray','Lanternfish','Silver shrimp','Miniature whale']

test('Sunken Crown respects the original eight pairs and role order',()=>{
 assert.equal(sunkenLooks.length,8)
 for(const [index,item] of sunkenLooks.entries()){
  const [heading,gesture]=concepts[index].split('|')
  assert.equal(item.index,index)
  assert.equal(item.role,['knight','mage','rogue','barbarian'][index%4])
  assert.equal(item.role,heading.split(' · ')[0].toLowerCase())
  assert.equal(item.name.en,heading.split(' · ')[1])
  assert.equal(item.companion.en,pets[index])
  assert.ok(gesture.toLowerCase().includes(pets[index].toLowerCase()))
  assert.equal(item.set,index<4?'harbor':'abyss')
  assert.equal(item.id,'sunken.'+item.role+'.'+item.name.en.toLowerCase().replaceAll(' ','-')+'.v1')
  assert.equal(sunkenLook(item.id),item)
 }
 for(const id of [undefined,'','0','sunken.mage.buoy-warden.v1','sunken.knight.buoy-warden.v2','meridian.knight.stationmaster.v1']){
  assert.equal(sunkenLook(id),undefined)
 }
})

test('Localized labels distinguish every hero and companion',()=>{
 for(const lang of ['en','bs','hr','sr'])for(const field of ['name','companion']){
  const labels=sunkenLooks.map(x=>x[field][lang])
  assert.equal(new Set(labels).size,8)
  for(const word of labels){
   assert.ok(word.trim()&&word.trim()===word)
   assert.match(word,lang==='sr'?/^[\p{Script=Cyrillic} ]+$/u:/^[\p{Script=Latin} ]+$/u)
  }
 }
})

test('Every assigned asset is present and stays within the wardrobe budget',()=>{
 let bytes=0
 for(const item of sunkenLooks){
  const base='sunken-wear/'+item.index
  const tags=[item.art,item.pet,item.cheer]
  assert.deepEqual(tags,[base,base+'-pet',base+'-cheer'])
  for(const key of tags){
   const size=statSync(new URL('../assets/'+key+'.webp',import.meta.url)).size
   assert.ok(size>1000)
   bytes+=size
  }
 }
 assert.ok(bytes<=2500000,String(bytes))
})
