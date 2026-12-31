import test from 'node:test'
import assert from 'node:assert/strict'
import {init} from '../packages/game-core/progress.ts'
import {deliverable} from '../packages/game-core/catalog.ts'
import {mirrorRights} from '../packages/game-core/receipts.ts'
import {monthlyOutfit,chooseMonthly,outfitAsset,activeMonthly,claimedMonths,canClaimMonth,wearableMonths} from '../packages/game-core/monthly.ts'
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
test('wearing a look is independent of claiming it, and sign-out or revocation removes it',()=>{
 const dec=Date.UTC(2027,0,1)-1,jan=dec+1
 const paid={...init(),owned:['plus-month']}
 const wearing={...paid,...chooseMonthly(paid,11,dec)}
 assert.equal(canClaimMonth(wearing,11,dec),true)
 assert.equal(canClaimMonth(wearing,11,jan),false)
 assert.equal(canClaimMonth(init(),0,jan),false)
 assert.deepEqual(claimedMonths(wearing),[])
 assert.equal(chooseMonthly(wearing,11,jan),undefined)
 const expired=mirrorRights(wearing,['monthly-11'],jan)
 assert.equal(expired.skin,16)
 assert.deepEqual(chooseMonthly(expired,11,jan),{role:'barbarian',skin:16,chosen:true})
 assert.equal(chooseMonthly(expired,0,jan),undefined)
 assert.equal(canClaimMonth({...paid,owned:['plus-year','monthly-0']},0,jan),false)
 const guest=mirrorRights(expired,[],jan)
 assert.deepEqual(wearableMonths(guest,'barbarian',0),[])
 assert.equal(guest.skin,0)
 assert.equal(chooseMonthly(guest,11,jan),undefined)
})
test('all twelve verified assets are permanent, compatible and never double-counted',()=>{
 const owned=Array.from({length:12},(_,month)=>'monthly-'+month)
 for(const [index,role] of ['knight','mage','rogue','barbarian'].entries()){
  const expected=[index+5,index+9,index+13]
  for(let month=0;month<12;month++){
   const paid={...init(),owned:['plus-year',...owned,...owned]}
   assert.deepEqual(wearableMonths(paid,role,month),expected)
   const expired=mirrorRights(paid,owned)
   assert.deepEqual(wearableMonths(expired,role,month),expected)
   assert.equal(chooseMonthly(expired,month,Date.UTC(2028,(month+1)%12,1)).skin,month+5)
  }
  assert.equal(outfitAsset(role,17),'first-flight/'+role)
 }
 const bad={...init(),owned:['monthly-01','monthly-1x','monthly-12','monthly--1','monthly-3','monthly-0','monthly-3']}
 assert.deepEqual(claimedMonths(bad),[0,3])
 assert.deepEqual(wearableMonths({...bad,owned:[...bad.owned,'plus-year']},'knight',8),[5,13])
 assert.deepEqual(wearableMonths(bad,'mage',1),[])
 assert.deepEqual(wearableMonths(bad,'barbarian',9),[8])
 for(const m of [0.25,-1,NaN,12,'0'])assert.equal(chooseMonthly(bad,m,Date.now()),undefined)
 assert.equal(chooseMonthly(bad,0,Number.MAX_SAFE_INTEGER),undefined)
})
