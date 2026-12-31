import test from 'node:test'
import assert from 'node:assert/strict'
import {rights,mirrorRights} from '../packages/game-core/receipts.ts'
const now=Date.parse('2026-12-31T00:00:00Z')
const key='divine-mage'
const tx={purchase_date:'2026-12-05',is_sandbox:true}
const purchase={entitlements:{cosmetic:{product_identifier:key,expires_date:null}},non_subscriptions:{[key]:[tx]}}
test('test fixture purchase and restore are idempotent and production rejects test receipts',()=>{
 assert.deepEqual(rights(purchase,now,true),[key])
 assert.deepEqual(rights(purchase,now),[])
 assert.deepEqual(rights(structuredClone(purchase),now,true),[key])
 assert.deepEqual(rights({entitlements:purchase.entitlements},now,true),[])
 assert.throws(()=>rights({owned:[key]},now))
})
test('a refunded non-consumable unequips without removing free progress',()=>{
 const p=structuredClone(purchase)
 p.non_subscriptions[key][0].refunded_at='2026-12-17'
 const inv=rights(p,now,true)
 assert.deepEqual(inv,[])
 const state=mirrorRights({role:'mage',skin:4,owned:[key],xp:125,landmark:'sun'},inv)
 assert.equal(state.skin,0);assert.equal(state.xp,125);assert.equal(state.landmark,undefined)
})
test('subscriptions require current entitlement and verified purchase',()=>{
 const plan='plus-month'
 const sample={entitlements:{plus:{product_identifier:plan,expires_date:'2027-01-01'}},subscriptions:{[plan]:{...tx,is_sandbox:false}}}
 assert.deepEqual(rights(sample,now),[plan])
 assert.deepEqual(rights(sample,now+86400000),[])
 sample.entitlements.plus.grace_period_expires_date='2027-01-03'
 assert.deepEqual(rights(sample,now+86400000),[plan])
 sample.entitlements={}
 assert.deepEqual(rights(sample,now),[])
})

test('a stale preview, a changed renewal term or an unknown price can never reach checkout',async()=>{
 const {matchesProduct}=await import('../packages/game-core/catalog.ts')
 const m={identifier:'plus-month',priceString:'€4.99',productCategory:'SUBSCRIPTION',subscriptionPeriod:'P1M'}
 assert.ok(matchesProduct(m))
 assert.ok(matchesProduct({...m,identifier:'plus-year',subscriptionPeriod:'P1Y'}))
 assert.ok(!matchesProduct({...m,identifier:'plus-year'}))
 assert.ok(!matchesProduct({...m,identifier:key}))
 const cosmetic={...m,identifier:key,subscriptionPeriod:null,productCategory:'NON_SUBSCRIPTION'}
 assert.ok(matchesProduct(cosmetic))
 assert.ok(!matchesProduct({...cosmetic,priceString:'  '}))
 assert.ok(!matchesProduct({...cosmetic,identifier:'deluxe'}))
 assert.ok(!matchesProduct({...cosmetic,identifier:'plus-year'}))
 assert.deepEqual(rights({entitlements:{fake:{product_identifier:'plus-year',expires_date:null}},non_subscriptions:{'plus-year':[tx]}},now,true),[])
 assert.deepEqual(rights({entitlements:{fake:{product_identifier:'deluxe',expires_date:null}},non_subscriptions:{deluxe:[tx]}},now,true),[])
})

test('restore and plan labels describe verified ownership, independent of the item being browsed',async()=>{
 const {restoreNotice,planStatus}=await import('../packages/game-core/catalog.ts')
 assert.equal(restoreNotice([]),'No active purchases found')
 assert.equal(restoreNotice(['retired']),'No active purchases found')
 assert.equal(restoreNotice(['divine-rogue']),'Purchases restored')
 assert.equal(planStatus(['plus-month'],'plus-year'),'You have the monthly plan')
 assert.equal(planStatus(['plus-year'],'plus-month'),'You have the annual plan')
 assert.equal(planStatus(['plus-year'],'plus-year'),'Annual plan active')
 assert.equal(planStatus([],'plus-month'),undefined)
})
