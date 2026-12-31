import test from 'node:test'
import assert from 'node:assert/strict'
import {init} from '../packages/game-core/progress.ts'
import {deliverable} from '../packages/game-core/catalog.ts'
import {mirrorRights} from '../packages/game-core/receipts.ts'
import {monthlyOutfit,chooseMonthly,outfitAsset,activeMonthly} from '../packages/game-core/monthly.ts'
import {resolveHeroSprite} from '../src/clip.ts'
import {existsSync} from 'node:fs'
test('twelve monthly portraits, cheer animations, calendars and share clips',()=>{
 const user={...init(),owned:['plus-year']}
 for(let i=0;i<12;i++){
  const look=monthlyOutfit(i),now=Date.UTC(2027,i,1)
  assert.ok(existsSync('assets/'+look.art+'.webp'))
  assert.ok(existsSync('assets/'+look.art+'-cheer.webp'))
  assert.equal(chooseMonthly(init(),i,now),undefined)
  assert.equal(chooseMonthly(user,i,now-1),undefined)
  assert.deepEqual(activeMonthly(user,look.role,i),look)
  const picked=chooseMonthly(user,i,now)
  assert.equal(outfitAsset(picked.role,picked.skin),look.art)
  assert.equal(resolveHeroSprite(look.art).animKey,look.art+'-cheer')
  assert.equal(mirrorRights({...user,...picked},[]).skin,0)
 }
 assert.throws(()=>monthlyOutfit(12))
 assert.equal(resolveHeroSprite('monthly/12').heroKey,'wardrobe/knight-0')
})
test('undelivered catalog previews cannot request a charge',()=>{
 for(const id of ['festival','monument','deluxe','comet','falcon','other'])assert.equal(deliverable(id),false)
 for(const id of ['capital-sun','divine-rogue','plus-year','season'])assert.equal(deliverable(id),true)
})
