import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {emberLooks,emberLook} from '../packages/game-core/emberLooks.ts'

const studio=JSON.parse(readFileSync(new URL('../docs/studio/v2-input.json',import.meta.url))).looks.slice(24,32)
test('Emberfall IDs, characters and companion names follow the studio brief',()=>{
 assert.equal(emberLooks.length,8)
 for(const [i,brief] of studio.entries()){
  const x=emberLooks[i]
  assert.equal(x.index,i)
  assert.equal(x.set,i<4?'kiln':'eclipse')
  const [heading,action]=brief.split('|')
  const [role,name]=heading.split(' · ')
  assert.equal(x.role,role.toLowerCase())
  assert.equal(x.name.en,name)
  assert.ok(action.toLowerCase().includes(x.companion.en.toLowerCase()))
  const id=['emberfall',x.role,name.toLowerCase().replaceAll(' ','-'),'v1'].join('.')
  assert.equal(emberLook(id),x)
  assert.equal(emberLook(id.replace('v1','v2')),undefined)
 }
 assert.equal(emberLook(),undefined)
 assert.equal(emberLook('meridian.knight.stationmaster.v1'),undefined)
})
test('Each set has one of each class and four complete languages',()=>{
 for(const offset of [0,4])assert.deepEqual(emberLooks.slice(offset,offset+4).map(x=>x.role),['knight','mage','rogue','barbarian'])
 for(const lang of ['en','bs','hr','sr']){
  const words=emberLooks.flatMap(x=>[x.name[lang],x.companion[lang]])
  assert.equal(new Set(words).size,16)
  for(const label of words)assert.match(label,lang==='sr'?/^[\p{Script=Cyrillic} ]+$/u:/^[\p{Script=Latin} ]+$/u)
 }
})
test('All and only the three runtime assets per look are present',()=>{
 const dir=new URL('../assets/emberfall-wear/',import.meta.url)
 const keys=emberLooks.flatMap(x=>{
  const root='emberfall-wear/'+x.index
  assert.deepEqual([x.art,x.pet,x.cheer],[root,root+'-pet',root+'-cheer'])
  return [x.art,x.pet,x.cheer].map(s=>s.split('/')[1]+'.webp')
 })
 assert.deepEqual(readdirSync(dir).sort(),keys.sort())
})
