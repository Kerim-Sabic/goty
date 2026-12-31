import {createCommerceLedger,ingestVerifiedCommerce,revenueCatWebhookToCommerceInput,
 type RevenueCatWebhookEvent} from '../packages/game-core/analytics.ts'
import type {Subscriber} from '../packages/game-core/receipts.ts'
import {passWindow} from '../packages/game-core/catalog.ts'

// Called only for an authenticated provider notification after fetching the
// subscriber. No device-supplied input or entitlement diff enters this ledger.
export async function reconciledSale(event:RevenueCatWebhookEvent,player:string,
 subscriber:Subscriber,secret:string,allowTest=false){
 if(typeof secret!=='string'||secret.length<32||!player||!event)return
 const sku=event.product_id,txid=event.transaction_id,test=event.environment==='SANDBOX'
 if(!sku||typeof txid!=='string'||!txid||txid.length>256||!event.store||
  !(event.environment==='PRODUCTION'||test&&allowTest))return
 const plan=sku==='plus-month'||sku==='plus-year'
 if(event.type==='RENEWAL'&&!plan)return
 const term=subscriber.subscriptions?.[sku]
 const candidates=plan?(term?[term]:[]):subscriber.non_subscriptions?.[sku]
 if(!Array.isArray(candidates))return
 const matched=candidates.find(row=>{
  if(!row||row.is_sandbox!==test||!row.purchase_date)return false
  const date=Date.parse(row.purchase_date)
  const window=passWindow(sku)
  if(!Number.isFinite(date)||window&&(date<window.start||date>=window.end))return false
  if(row.store_transaction_id)return row.store_transaction_id===txid
  // v1 sometimes omits the store ID and rounds ISO timestamps to seconds.
  return Number.isSafeInteger(event.purchased_at_ms)&&Math.floor(date/1000)===Math.floor(event.purchased_at_ms!/1000)
 })
 if(!matched)return
 const codec=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',codec.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const tag=async(kind:string,input:string)=>{
  const digest=await crypto.subtle.sign('HMAC',key,codec.encode(JSON.stringify([kind,event.environment,input])))
  return kind+'_'+Array.from(new Uint8Array(digest,0,20),x=>x.toString(16).padStart(2,'0')).join('')
 }
 const [actorKey,transaction_id]=await Promise.all([tag('p',player),tag('t',JSON.stringify([event.store,txid,sku]))])
 const refund=event.type==='REFUND'||event.type==='CANCELLATION'&&
  (event.cancel_reason==='CUSTOMER_SUPPORT'||(event.price_in_purchased_currency??event.price??0)<0)
 if(refund&&!matched.refunded_at&&(event.price_in_purchased_currency??event.price??0)>=0)return
 if(!refund&&((event.price_in_purchased_currency??0)<0||(event.price??0)<0))return
 // Never retain provider event IDs, payment IDs, attributes or raw bodies.
 const result=revenueCatWebhookToCommerceInput({...event,id:undefined,transaction_id,
  type:refund?'REFUND':event.type},{actorKey,serverReconciled:true})
 if(!result.ok)return
 const {record}=result
 if(record.kind==='cancellation'){
  record.grossMinor=null;record.netMinor=null;record.usdCents=null;record.currency=null
 }
 if(ingestVerifiedCommerce(createCommerceLedger(),[record]).counts.accepted!==1)return
 return record
}
