import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {accountState, createPurchaseSync} from '../../../server/purchaseSync.ts'
const env=(name:string)=>Deno.env.get(name)??''
const token=env('REVENUECAT_REST_V1')
// One client for the function's life. It holds no session, only the service key.
const client=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}})
const handle=createPurchaseSync({
 webhookSecret:env('REVENUECAT_WEBHOOK_AUTH'),configured:!!token,sandbox:env('ALLOW_SANDBOX')==='true',
 ledgerKey:env('COMMERCE_LEDGER_KEY'),now:Date.now,
 async userFromToken(jwt){
  try{
   const {data,error}=await client.auth.getUser(jwt)
   if(error)return typeof error.status==='number'&&error.status<500?null:'unavailable'
   return data.user?{id:data.user.id}:null
  }catch{return 'unavailable'}
 },
 async account(id){
  try{return accountState(await client.auth.admin.getUserById(id))}catch{return 'unavailable'}
 },
 async subscriber(id){
  // v1 gets OR CREATES the customer, so this runs only for an account checked live just before.
  try{
   const res=await fetch('https://api.revenuecat.com/v1/subscribers/'+encodeURIComponent(id),
    {headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(8000)})
   return res.ok?await res.json():null
  }catch{return null}
 },
 async reconcile(args){
  const {data,error}=await client.rpc('reconcile_wardrobe',args)
  return error?null:{owned:data}
 },
 async recordSale(player,entry){
  const {error}=await client.rpc('record_sale',{player,entry})
  return !error
 },
})
Deno.serve(handle)
