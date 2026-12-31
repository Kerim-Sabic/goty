import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {openSql,u} from '../server/testkit.mjs'
import {reconciledSale} from '../server/commerce.ts'
import {analyzeDataset} from '../tools/analytics.mjs'
const key='fixture'.repeat(6)
const at=Date.parse('2026-12-21T12:00:00.000Z')
const event={type:'NON_RENEWING_PURCHASE',event_timestamp_ms:at+150,purchased_at_ms:at+200,store:'APP_STORE',
 id:'notice-01',product_id:'starter',transaction_id:'store001',currency:'EUR',country_code:'DE',environment:'PRODUCTION',
 price_in_purchased_currency:1.99,price:2.12,app_user_id:u.ann,attributes:{email:'private@example.org'}}
const subscriber=(tx={})=>({non_subscriptions:{starter:[{purchase_date:new Date(at).toISOString(),is_sandbox:false,...tx}]}})
const sale=(patch={},data=subscriber(),user=u.ann,allow=false)=>reconciledSale({...event,...patch},user,data,key,allow)
test('reconciled notifications only, stripped of raw identifiers and linked per verified account and environment',async()=>{
 const a=await sale()
 assert.equal(a.grossMinor,199)
 assert.equal(a.usdCents,212)
 assert.equal(a.platform,'ios')
 for(const s of [u.ann,event.transaction_id,event.id,'private@example.org'])assert.equal(JSON.stringify(a).includes(s),false)
 assert.equal((await sale({id:'notice-02'})).transactionId,a.transactionId)
 assert.equal((await sale({},subscriber(),u.bob)).transactionId,a.transactionId)
 assert.notEqual((await sale({},subscriber(),u.bob)).actorKey,a.actorKey)
 assert.equal(await sale({environment:'SANDBOX'},subscriber({is_sandbox:true})),undefined)
 const b=await sale({environment:'SANDBOX'},subscriber({is_sandbox:true}),u.ann,true)
 assert.notEqual(b.actorKey,a.actorKey)
 assert.notEqual(b.transactionId,a.transactionId)
 for(const e of [{type:'RENEWAL'},{product_id:'season'},{purchased_at_ms:at-5000},{price:-22},{transaction_id:''},{environment:'SANDBOX'},{type:'TEST'}]){
  assert.equal(await sale(e),undefined)
 }
 assert.equal(await sale({},subscriber({store_transaction_id:'different'})),undefined)
 assert.equal(await sale({},{}),undefined)
 assert.equal((await sale({currency:'JPY',price_in_purchased_currency:300})).grossMinor,300)
 assert.equal((await sale({currency:'KWD',price_in_purchased_currency:1.233})).grossMinor,1233)
 const cancel=await sale({type:'CANCELLATION',cancel_reason:'UNSUBSCRIBE'})
 assert.equal(cancel.kind,'cancellation')
 assert.equal(cancel.grossMinor,null)
 const refund=await sale({type:'CANCELLATION',cancel_reason:'CUSTOMER_SUPPORT',price_in_purchased_currency:-1.99})
 assert.equal(refund.kind,'refund')
 assert.equal(refund.transactionId,a.transactionId)
 assert.equal(refund.grossMinor,199)
})
const sql=await openSql()
test.after(async()=>sql.close?.())
test('sql: provider retries settle once, actor deletion, isolated offline reporting and no client writes',{skip:sql.skip},async()=>{
 await sql.fresh()
 await sql.admin.query(await readFile(new URL('../supabase/migrations/20270101004000_commerce.sql',import.meta.url),'utf8'))
 const write=async row=>(await sql.service.query('select public.record_sale($1,$2) ok',[u.ann,row])).rows[0].ok
 const rows=async test=>(await sql.service.query('select public.sales_report_inputs($1) d',[test])).rows[0].d
 const first=await sale()
 assert.equal(await write(first),true)
 assert.equal(await write(first),false)
 await assert.rejects(write({...first,extra:'ignored'}))
 assert.equal(await write(await sale({transaction_id:'store002'})),true)
 assert.equal(await write(await sale({type:'CANCELLATION',cancel_reason:'CUSTOMER_SUPPORT',price_in_purchased_currency:-1.99})),true)
 assert.equal(await write(await sale({environment:'SANDBOX'},subscriber({is_sandbox:true}),u.ann,true)),true)
 assert.equal((await rows(true)).commerceInputs.length,1)
 const data=await rows(false)
 assert.equal(data.commerceInputs.length,3)
 assert.ok(!JSON.stringify(data).includes(u.ann))
 const stats=analyzeDataset(data,{asOf:at+60000})
 assert.equal(stats.reports.production.summary.grossMinor,398)
 assert.equal(stats.reports.production.summary.refundedMinor,199)
 assert.equal(stats.reports.sandbox.summary.grossMinor,0)
 for(const role of ['anon','authenticated']){
  const result=await sql.admin.query("select has_function_privilege($1, 'public.record_sale(uuid,jsonb)', 'execute') as write, has_function_privilege($1,'public.sales_report_inputs(boolean)','execute') as read",[role])
  assert.deepEqual(result.rows,[{write:false,read:false}])
 }
 await sql.admin.query('delete from auth.users where id=$1',[u.ann])
 assert.equal((await rows(false)).commerceInputs.length,0)
 assert.equal((await rows(true)).commerceInputs.length,0)
})
