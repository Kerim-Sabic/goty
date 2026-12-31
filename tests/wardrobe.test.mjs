import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {openSql,u} from '../server/testkit.mjs'
import {rights,mirrorRights,planTerms} from '../packages/game-core/receipts.ts'
import {seasonSku,seasonDates} from '../packages/game-core/seasons.ts'
import {deliverable,matchesProduct} from '../packages/game-core/catalog.ts'
const at=Date.UTC(2026,11,17),plan='plus-month'
test('date-bound passes restore across seasons but cannot be reused or dated after the deadline',()=>{
 const {start,end}=seasonDates(at)
 const id=seasonSku(at),later=seasonSku(end)
 assert.notEqual(id,later)
 assert.equal(end-start,28*86400000)
 const sku={identifier:id,productCategory:'NON_SUBSCRIPTION',priceString:'€5.99',subscriptionPeriod:null}
 assert.ok(matchesProduct(sku,start))
 assert.ok(!matchesProduct(sku,end))
 assert.ok(!matchesProduct({...sku,identifier:'season'},start))
 assert.ok(!deliverable('season-2026-04-31'))
 const sample=(time)=>({entitlements:{[id]:{product_identifier:id,expires_date:null}},
    non_subscriptions:{[id]:[{purchase_date:new Date(time).toISOString(),is_sandbox:false}]}})
 assert.deepEqual(rights(sample(start),end+86400000),[id])
 assert.deepEqual(rights(sample(end-1),end),[id])
 assert.deepEqual(rights(sample(end),end+86400000),[])
 assert.deepEqual(rights(sample(start-1),end),[])
 const cancel=sample(at)
 cancel.non_subscriptions[id][0].refunded_at=new Date(end).toISOString()
 assert.deepEqual(rights(cancel,end),[])
})
test('explicit claims survive expiry, have no sale SKU and cannot replace a different role',()=>{
 const owned=['monthly-1']
 assert.ok(!deliverable(owned[0]))
 const mage={skin:6,role:'mage',owned:[]}
 assert.equal(mirrorRights(mage,owned,at).skin,6)
 assert.equal(mirrorRights({...mage,role:'rogue'},owned,at).skin,0)
 assert.equal(mirrorRights(mage,[plan],at).skin,0)
 assert.deepEqual(mirrorRights(mage,['monthly-12','monthly-01'],at).owned,[])
 const term={purchase_date:'2026-12-01',is_sandbox:true}
 assert.deepEqual(planTerms({subscriptions:{[plan]:term}}),[])
 assert.equal(planTerms({subscriptions:{[plan]:term}},true)[0].sandbox,true)
})
const sql=await openSql()
test.after(async()=>sql.close?.())
test('sql: monthly collection serializes claims, separates test receipts and revokes only refunded terms',{skip:sql.skip},async()=>{
 await sql.fresh()
 for(const name of ['20261231200000_save_and_store.sql','20270101002000_wardrobe.sql']){
  await sql.admin.query(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'))
 }
 const term={id:plan,start:at-1000,refunded:false,sandbox:false}
 async function call({user=u.ann,items=[plan],t=at,month=null,terms=[term],sandbox=false}={}){
  const query='select public.reconcile_wardrobe($1,$2,$3,$4,$5,$6) as inventory'
  return (await sql.service.query(query,[user,items,t,month,JSON.stringify(terms),sandbox])).rows[0].inventory
 }
 assert.deepEqual(await call(),[plan])
 assert.deepEqual(await call({month:1}),[plan])
 const claimed=['monthly-11',plan]
 const twice=await Promise.all([call({month:11}),call({month:11})])
 assert.deepEqual(twice,[claimed,claimed])
 assert.deepEqual(await call({t:at+2000,items:[]}),['monthly-11'])
 assert.deepEqual(await call({t:at+1000,items:[plan],month:11}),['monthly-11'])
 assert.deepEqual(await call({t:at+3000,items:[],terms:[{...term,start:at,refunded:true}]}),['monthly-11'])
 assert.deepEqual(await call({t:at+4000,items:[],terms:[{...term,refunded:true}]}),[])
 assert.deepEqual(await call({user:u.bob,items:['monthly-5']}),[])
 const sim={user:u.cy,terms:[{...term,sandbox:true}],month:11}
 assert.deepEqual(await call({...sim,sandbox:true}),claimed)
 assert.deepEqual(await call({user:u.cy,items:[],t:at+1}),[])
 await assert.rejects(sql.asRole('authenticated',u.cy,q=>q('select * from public.monthly_wardrobe')),e=>e.code==='42501')
 await assert.rejects(sql.asRole('authenticated',u.cy,q=>q("select public.reconcile_wardrobe($1,'{}',100,1,'[]',true)",[u.cy])),e=>e.code==='42501')
 await sql.admin.query('delete from auth.users where id=$1',[u.cy])
 assert.equal((await sql.admin.query('select * from public.monthly_wardrobe')).rowCount,0)
})
