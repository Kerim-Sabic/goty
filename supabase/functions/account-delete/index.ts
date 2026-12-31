import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {accountErasure,billingErasure} from '../../../server/accountErasure.ts'

const env=(name:string)=>Deno.env.get(name)??''
const client=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}})
Deno.serve(accountErasure({
 billing:billingErasure(env),
 send:fetch,
 pause:ms=>new Promise(resolve=>setTimeout(resolve,ms)),
 async user(token){
   const {data,error}=await client.auth.getUser(token)
   if(error||!data.user)return null
   return {id:data.user.id,erasing:data.user.app_metadata.erasing===true}
 },
 async mark(id){
   const {data,error}=await client.auth.admin.updateUserById(id,{app_metadata:{erasing:true}})
   return !error&&data.user?.id===id&&data.user.app_metadata.erasing===true
 },
 async remove(id){
   const {error}=await client.auth.admin.deleteUser(id)
   return !error
 }
}))
