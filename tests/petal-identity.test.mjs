import test from 'node:test'
import assert from 'node:assert/strict'
import {heroSelection,petalLooks} from '../packages/game-core/petalLooks.ts'
import {wornKeeper,newBook} from '../packages/game-core/expedition.ts'

const skins=Array.from({length:18},(_,i)=>i)
const earned=look=>({role:look.role,skin:0,bridge:{...newBook('en'),outfit:look.id,
 steps:[0,1,2].map(i=>({key:String(i),guess:1,adjusted:true}))}})
test('Keeper and base have distinct, reversible slots for all four roles',()=>{
 for(const look of petalLooks.slice(0,4)){
  const save=earned(look)
  const at=choice=>heroSelection(save,wornKeeper(save),look.role,skins,choice)
  const start=at()
  assert.equal(start.wearing,look)
  assert.equal(start.equipped,true)
  const base=at(start.step(1))
  assert.equal(base.skin,0)
  assert.equal(base.equipped,false)
  assert.equal(base.wearing,undefined)
  assert.equal(at(base.step(-1)).wearing,look)
  let cur=start
  for(const id of skins){
   cur=at(cur.step(1))
   assert.equal(cur.choice,id)
   assert.equal(cur.equipped,false)
  }
  assert.equal(at(cur.step(1)).wearing,look)
 }
})
test('stale or unearned previews cannot replace another role, base or paid styles',()=>{
 for(const look of petalLooks){
  const save=earned(look)
  for(const s of [{...save,bridge:undefined},{...save,bridge:{...save.bridge,steps:[]}},
    {...save,role:petalLooks[(look.index+1)%4].role},...skins.slice(1).map(skin=>({...save,skin}))]){
   const selected=heroSelection(s,wornKeeper(s),s.role,skins,'keeper')
   assert.equal(selected.wearing,undefined)
   assert.equal(selected.choice,s.skin)
   assert.equal(selected.equipped,true)
   assert.equal(selected.step(1),(s.skin+1)%skins.length)
  }
  if(look.set==='festival')assert.equal(heroSelection(save,look,save.role,skins).wearing,undefined)
  const other=petalLooks[(look.index+1)%4].role
  const alt=heroSelection(save,wornKeeper(save),other,[0,1,2,3,4],'keeper')
  assert.equal(alt.equipped,false)
  assert.equal(alt.wearing,undefined)
  assert.equal(alt.step(-1),4)
 }
})
