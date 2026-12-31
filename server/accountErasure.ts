// Used by the account-delete function. No user-supplied URL, provider id,
// project or alias is allowed to choose the customer being removed.
type User={id:string,erasing:boolean}
type Billing={project:string,token:string}
type Deps={
 user:(token:string)=>Promise<User|null>
 mark:(id:string)=>Promise<boolean>
 remove:(id:string)=>Promise<boolean>
 billing:Billing|'disabled'|'incomplete'
 send:(url:string,options:RequestInit)=>Promise<Response>
 pause:(ms:number)=>Promise<void>
}

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const anonymous=/^\$RCAnonymousID:[a-zA-Z0-9_-]{1,128}$/
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(status:number)=>Response.json({deleted:status===200},{status,headers})

export function billingErasure(env:(key:string)=>string):Deps['billing']{
 const project=env('REVENUECAT_PROJECT_ID'),token=env('REVENUECAT_ERASE_V2')
 const enabled=env('REVENUECAT_ERASE')
 if(enabled==='true'&&/^proj[a-zA-Z0-9_-]{1,251}$/.test(project)&&token&&!/\s/.test(token))return {project,token}
 if(project||token||env('REVENUECAT_REST_V1')||env('REVENUECAT_WEBHOOK_AUTH')||enabled&&enabled!=='false')return 'incomplete'
 return 'disabled'
}

async function eraseBilling(deps:Deps,config:Billing,user:User){
 const {id}=user
 const path='https://api.revenuecat.com/v2/projects/'+config.project+'/customers/'+id
 const request=(method:'DELETE'|'GET',suffix='')=>deps.send(path+suffix,{
   method,headers:{Authorization:'Bearer '+config.token,Accept:'application/json'},
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)
 })
 // V1 reads may create a subscriber. Only query the non-creating v2 API.
 const probe=async()=>{
   const res=await request('GET')
   if(res.status===404)return 'absent'
   if(res.status!==200)return 'unavailable'
   const customer=await res.json()
   if(customer?.object!=='customer'||customer.project_id!==config.project||customer.id!==id)return 'conflict'
   return 'present'
 }
 const state=await probe()
 if(state==='unavailable')return 503
 if(state==='conflict')return 409
 if(state==='present'){
   const response=await request('GET','/aliases?limit=100')
   if(response.status!==200)return 503
   const data=await response.json()
   // The provider removes linked aliases as a group. Never follow a cursor to
   // another URL or remove a record shared with another identified player.
   if(data?.object!=='list'||!Array.isArray(data.items)||data.next_page!==null||data.items.length>100)return 409
   for(const alias of data.items){
     if(alias?.object!=='customer.alias'||typeof alias.id!=='string'||(alias.id!==id&&!anonymous.test(alias.id)))return 409
   }
 }
 // Keep the auth user available for an authenticated retry. A pending
 // operation cannot retrieve subscriber info or receive new entitlements.
 if(!user.erasing&&!await deps.mark(id))return 503
 if(state==='absent'){
   // Recheck after setting the marker, in case a subscriber just appeared.
   return await probe()==='absent'?200:503
 }
 const deletion=await request('DELETE')
 if(deletion.status!==200&&deletion.status!==404)return 503
 for(const delay of [0,250,700]){
   if(delay)await deps.pause(delay)
   const check=await probe()
   if(check==='absent')return 200
   if(check!=='present')break
 }
 return 503
}

export function accountErasure(deps:Deps){
 return async function handle(req:Request):Promise<Response>{
   if(req.method==='OPTIONS')return new Response(null,{headers})
   if(req.method!=='POST')return reply(405)
   const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
   if(!token)return reply(401)
   try{
     const body=await req.json().catch(()=>null)
     if(body?.confirm!=='delete')return reply(400)
     const user=await deps.user(token)
     if(!user||!uuid.test(user.id))return reply(401)
     if(body.user!==user.id)return reply(409)
     if(deps.billing==='incomplete'||(user.erasing&&deps.billing==='disabled'))return reply(503)
     if(deps.billing!=='disabled'){
       const status=await eraseBilling(deps,deps.billing,user)
       if(status!==200)return reply(status)
     }
     return reply(await deps.remove(user.id)?200:503)
   }catch{return reply(503)}
 }
}
