import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {createRooms,roomStore} from '../../../server/rooms.ts'
import {viaSupabase} from '../../../server/supabase.ts'

const headers={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type',
 'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'
}
const respond=(body:object,status=200)=>Response.json(body,{status,headers})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return respond({ok:false,error:'invalid'},405)
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
 if(!token)return respond({ok:false,error:'auth'},401)
 try{
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {auth:{persistSession:false,autoRefreshToken:false}})
  const {data,error}=await db.auth.getUser(token)
  if(error||!data.user)return respond({ok:false,error:'auth'},401)
  if(!req.body)return respond({ok:false,error:'invalid'})
  const reader=req.body.getReader(),decoder=new TextDecoder()
  let size=0,body=''
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>262144){await reader.cancel();return respond({ok:false,error:'invalid'},413)}
   body+=decoder.decode(value,{stream:true})
  }
  let ask:unknown
  try{ask=JSON.parse(body+decoder.decode())}catch{return respond({ok:false,error:'invalid'})}
  const rooms=createRooms({store:roomStore(viaSupabase(db))})
  return respond(await rooms.call(data.user.id,ask))
 }catch{return respond({ok:false,error:'network'},503)}
})
