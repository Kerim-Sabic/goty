import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {rights} from '../../../packages/game-core/receipts.ts'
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
  let id:string|undefined
  if(webhook&&auth===webhook){
   const {event}=await req.json()
   id=event?.app_user_id
  }else{
   const {data,error}=await client.auth.getUser(auth.replace(/^Bearer /i,''))
   if(error||!data.user)return result({},401)
   id=data.user.id
  }
  if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return result({},400)
  // A refund, restore, cancellation, purchase or retry all reconcile the
  // latest full subscriber. A notification is never proof of a purchase.
  const res=await fetch('https://api.revenuecat.com/v1/subscribers/'+encodeURIComponent(id),
   {headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(8000)})
  if(!res.ok)return result({},503)
  const body=await res.json()
  if(!Number.isSafeInteger(body.request_date_ms))return result({},502)
  const items=rights(body.subscriber,Date.now(),env('ALLOW_SANDBOX')==='true')
  const {data,error}=await client.rpc('save_store_snapshot',{player:id,items,as_of:body.request_date_ms})
  return error?result({},503):result({owned:data})
 }catch{return result({},502)}
})
