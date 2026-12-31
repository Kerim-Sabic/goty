import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {frostLooks,frostLook} from '../packages/game-core/frostLooks.ts'

const studio=JSON.parse(readFileSync(new URL('../docs/studio/v2-input.json',import.meta.url))).looks.slice(32,40)
test('Frostveil IDs, characters and companion names follow the studio brief',()=>{
 assert.equal(frostLooks.length,8)
 for(const [i,brief] of studio.entries()){
  const x=frostLooks[i]
  assert.equal(x.index,i)
  assert.equal(x.set,i<4?'survey':'theatre')
  const [heading,action]=brief.split('|')
  const [role,name]=heading.split(' · ')
  assert.equal(x.role,role.toLowerCase())
  assert.equal(x.name.en,name)
  assert.ok(action.toLowerCase().includes(x.companion.en.toLowerCase()))
  const id=['frostveil',x.role,name.toLowerCase().replaceAll(' ','-'),'v1'].join('.')
  assert.equal(frostLook(id),x)
  assert.equal(frostLook(id.replace('v1','v2')),undefined)
 }
 assert.equal(frostLook(),undefined)
 assert.equal(frostLook('meridian.knight.stationmaster.v1'),undefined)
})
test('Each set has one of each class and four complete languages',()=>{
 for(const offset of [0,4])assert.deepEqual(frostLooks.slice(offset,offset+4).map(x=>x.role),['knight','mage','rogue','barbarian'])
 for(const lang of ['en','bs','hr','sr']){
  const words=frostLooks.flatMap(x=>[x.name[lang],x.companion[lang]])
  assert.equal(new Set(words).size,16)
  for(const label of words)assert.match(label,lang==='sr'?/^[\p{Script=Cyrillic} ]+$/u:/^[\p{Script=Latin} ]+$/u)
 }
})
test('All and only the three runtime assets per look are present',()=>{
 const dir=new URL('../assets/frostveil-wear/',import.meta.url)
 const keys=frostLooks.flatMap(x=>{
  const root='frostveil-wear/'+x.index
  assert.deepEqual([x.art,x.pet,x.cheer],[root,root+'-pet',root+'-cheer'])
  return [x.art,x.pet,x.cheer].map(s=>s.split('/')[1]+'.webp')
 })
 assert.deepEqual(readdirSync(dir).sort(),keys.sort())
})
