import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(status:number)=>Response.json({deleted:status===200},{status,headers})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply(405)
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
 if(!token)return reply(401)
 const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
 const body=await req.json().catch(()=>null)
 if(body?.confirm!=='delete')return reply(400)
 const {data,error}=await client.auth.getUser(token)
 if(error||!data.user)return reply(401)
 if(body.user!==data.user.id)return reply(409)
 const deletion=await client.auth.admin.deleteUser(data.user.id)
 return reply(deletion.error?503:200)
})
