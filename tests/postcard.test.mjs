import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readIsland,encodeIsland,heldTiles,islandChallenge} from '../packages/game-core/postcard.ts'
import {ids} from '../packages/game-core/common.ts'
import {roles} from '../packages/game-core/progress.ts'
const card={world:5,crew:3,role:'mage',skin:17,landmark:'moon',held:heldTiles(80,{0:64,1:74}),game:'line',seed:0xffffffff,locale:'sr'}
test('link holds a visual snapshot, never credentials, a claim or the owner’s score',()=>{
 assert.equal(card.held,385)
 for(const game of ids)for(const role of roles)for(const locale of ['en','bs','hr','sr'])for(const skin of [0,1,2,3,4,5+roles.indexOf(role),17]){
  const sample={...card,game,role,locale,skin}
  const wire=encodeIsland({...sample,owned:['starter'],email:'test',best:98,key:'private',account:'123'})
  assert.deepEqual(readIsland(wire),sample)
  const t=islandChallenge(readIsland(wire),'en')
  assert.equal(t.seed,sample.seed)
  assert.equal(t.locale,['lockpick','nobody','lasso'].includes(game)?locale:'en')
  assert.equal(t.mode,'endless')
  assert.equal(t.visit,true)
  assert.equal(t.key,undefined)
 }
})
test('invalid worlds, mixed roles, forged scores or extra fields never open a visit',()=>{
 for(const patch of [{world:6},{role:'bad'},{skin:5},{skin:19},{game:'bad'},{locale:'cs'},{seed:NaN},{seed:-1},{held:0},{held:65535},{crew:-1},{landmark:'none'},{seed:2**32}]){
  assert.equal(readIsland(encodeIsland({...card,...patch})),undefined)
 }
 for(const x of [null,{},[],encodeIsland(card)+'.key','i1.0','.','i1.0.0.0.0.0.74.scale.0.sr\n','x'.repeat(1000)])assert.equal(readIsland(x),undefined)
})
