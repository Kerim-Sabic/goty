import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {reconciledSale} from '../../../server/commerce.ts'
import type {RevenueCatWebhookEvent} from '../../../packages/game-core/analytics.ts'
import {rights,planTerms} from '../../../packages/game-core/receipts.ts'
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const result=(body:object,status=200)=>Response.json(body,{status,headers})
const env=(name:string)=>Deno.env.get(name)??''
const token=env('REVENUECAT_REST_V1')
const webhook=env('REVENUECAT_WEBHOOK_AUTH')
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return result({},405)
 const auth=req.headers.get('authorization')??''
 if(!auth||!token)return result({},401)
 const client=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}})
 try{
  let id:string|undefined,claim:number|null=null
  let notification:RevenueCatWebhookEvent|undefined
  if(webhook&&auth===webhook){
   const {event}=await req.json()
   id=event?.app_user_id
   notification=event
  }else{
   const {data,error}=await client.auth.getUser(auth.replace(/^Bearer /i,''))
   if(error||!data.user)return result({},401)
   id=data.user.id
   const requested=(await req.json().catch(()=>null))?.claimMonth
   if(requested!=null){
    if(!Number.isInteger(requested)||requested!==new Date().getUTCMonth())return result({},400)
    claim=requested
   }
  }
  if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return result({},400)
  // A refund, restore, cancellation, purchase or retry all reconcile the
  // latest full subscriber. A notification is never proof of a purchase.
  const res=await fetch('https://api.revenuecat.com/v1/subscribers/'+encodeURIComponent(id),
   {headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(8000)})
  if(!res.ok)return result({},503)
  const body=await res.json()
  if(!Number.isSafeInteger(body.request_date_ms))return result({},502)
  const sandbox=env('ALLOW_SANDBOX')==='true'
  const items=rights(body.subscriber,Date.now(),sandbox)
  const {data,error}=await client.rpc('reconcile_wardrobe',{player:id,items,as_of:body.request_date_ms,
   claim_month:claim,terms:planTerms(body.subscriber,sandbox),allow_test:sandbox})
  if(error)return result({},503)
  const secret=env('COMMERCE_LEDGER_KEY')
  if(notification&&secret){
   if(secret.length<32)return result({},503)
   const entry=await reconciledSale(notification,id,body.subscriber,secret,sandbox)
   if(entry){
    const {error:failed}=await client.rpc('record_sale',{player:id,entry})
    if(failed)return result({},503)
   }
  }
  return result({owned:data})
 }catch{return result({},502)}
})
