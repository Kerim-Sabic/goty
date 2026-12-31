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
