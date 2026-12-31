import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {meridianLooks,meridianLook} from '../packages/game-core/meridianLooks.ts'

const source=JSON.parse(readFileSync(new URL('../docs/studio/v2-input.json',import.meta.url),'utf8'))
const order=['knight','mage','rogue','barbarian']
const pets=['Clockwork pigeon','Brass cricket','Mechanical gecko','Copper mouse',
 'Tuxedo beetle','Silver moth','Black songbird','Wind-up bear']

test('Meridian pairs keep the studio role order, English names and stable IDs',()=>{
 assert.equal(meridianLooks.length,8)
 for(const [i,x] of meridianLooks.entries()){
  const [heading,action]=source.looks[16+i].split('|')
  const [role,name]=heading.split(' · ')
  assert.equal(x.role,order[i%4])
  assert.equal(x.role,role.toLowerCase())
  assert.equal(x.index,i)
  assert.equal(x.set,i<4?'station':'concert')
  assert.equal(x.name.en,name)
  assert.equal(x.companion.en,pets[i])
  assert.ok(action.toLowerCase().includes(x.companion.en.toLowerCase()))
  assert.equal(x.id,'meridian.'+x.role+'.'+name.toLowerCase().replaceAll(' ','-')+'.v1')
  assert.equal(meridianLook(x.id),x)
 }
 for(const key of [undefined,0,'','stationmaster','meridian.knight.stationmaster.v2','meridian.mage.stationmaster.v1','cloudbreak.mage.weather-scribe.v1']){
  assert.equal(meridianLook(key),undefined)
 }
})

test('all four locales distinguish the eight names and their companions',()=>{
 for(const locale of ['en','bs','hr','sr']){
  for(const key of ['name','companion']){
   const labels=meridianLooks.map(x=>x[key][locale])
   assert.equal(new Set(labels).size,8)
   for(const label of labels){
    assert.ok(label.trim().length>0)
    if(locale==='sr')assert.match(label,/^[\p{Script=Cyrillic} ]+$/u)
   }
  }
 }
})

test('each index has a distinct portrait, cheer and companion within the wardrobe budget',()=>{
 let bytes=0
 for(const x of meridianLooks){
  const base='meridian-wear/'+x.index
  assert.deepEqual([x.art,x.cheer,x.pet],[base,base+'-cheer',base+'-pet'])
  for(const tag of [x.art,x.cheer,x.pet]){
   const size=statSync(new URL('../assets/'+tag+'.webp',import.meta.url)).size
   assert.ok(size>1000)
   bytes+=size
  }
 }
 assert.ok(bytes<=2500000,bytes+' bytes')
})
