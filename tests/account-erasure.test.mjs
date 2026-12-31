import assert from 'node:assert/strict'
import test from 'node:test'
import {createPurchaseSync} from '../server/purchaseSync.ts'
import {accountErasure,billingErasure} from '../server/accountErasure.ts'

const owner='00000000-0000-4000-8000-000000000001'
const other='00000000-0000-4000-8000-000000000002'
const project='projFixture'
const customer={object:'customer',id:owner,project_id:project}
const alias=id=>({object:'customer.alias',id})
const list={object:'list',items:[alias(owner),alias('$RCAnonymousID:fixture')],next_page:null}
const config={REVENUECAT_PROJECT_ID:project,REVENUECAT_ERASE:'true',REVENUECAT_ERASE_V2:'dummy'}
const setting=overrides=>billingErasure(key=>({...config,...overrides})[key]??'')
function fixture({billing=setting(),mark=true,remove=true,erasing=false,queue=[]}={}){
 const calls=[]
 let id=owner
 const handle=accountErasure({
   billing,
   async user(auth){return auth==='fixture'?{id,erasing}:null},
   async mark(account){assert.equal(account,owner);calls.push('mark');erasing=mark;return mark},
   async remove(account){assert.equal(account,owner);calls.push('remove');return remove},
   async pause(ms){assert.ok(ms>0&&ms<=700)},
   async send(path,options){
     const suffix='/aliases?limit=100'
     const aliases=path.endsWith(suffix)
     calls.push(aliases?'aliases':options.method)
     assert.equal(options.headers.Authorization,'Bearer dummy')
     assert.equal(options.redirect,'error')
     assert.equal(path,'https://api.revenuecat.com/v2/projects/'+project+'/customers/'+owner+(aliases?suffix:''))
     const result=queue.shift()
     assert.notEqual(result,undefined)
     if(result instanceof Error)throw result
     return typeof result==='number'?new Response(null,{status:result}):Response.json(result)
   }
 })
 const request=async(status,body={confirm:'delete',user:owner},auth='fixture')=>{
   const res=await handle(new Request('http://localhost/',{method:'POST',headers:{Authorization:'Bearer '+auth},body:JSON.stringify(body)}))
   assert.equal(res.status,status,calls.join(' '))
   assert.equal(res.headers.get('cache-control'),'no-store')
   assert.deepEqual(await res.json(),{deleted:status===200})
 }
 return {calls,request,change:value=>{id=value}}
}

test('explicit confirmation, authentication and matching owner precede all provider work',async()=>{
 const f=fixture()
 await f.request(401,undefined,'bad')
 await f.request(400,{user:owner})
 await f.request(409,{confirm:'delete',user:other})
 f.change(other)
 await f.request(409)
 assert.deepEqual(f.calls,[])
})

test('billing requires explicit server configuration. Non-billing projects preserve account deletion',async()=>{
 const disabled=billingErasure(()=>'')
 assert.equal(disabled,'disabled')
 const f=fixture({billing:disabled})
 await f.request(200)
 assert.deepEqual(f.calls,['remove'])
 await fixture({billing:disabled,erasing:true}).request(503)
 for(const billing of [setting({REVENUECAT_ERASE:'false'}),setting({REVENUECAT_PROJECT_ID:'proj/other'}),
    setting({REVENUECAT_ERASE_V2:''}),billingErasure(key=>key==='REVENUECAT_REST_V1'?'set':'')]){
   assert.equal(billing,'incomplete')
   const locked=fixture({billing})
   await locked.request(503)
   assert.deepEqual(locked.calls,[])
 }
})

test('queued provider request stays pending until a v2 read confirms absence',async()=>{
 const f=fixture({queue:[customer,list,200,customer,customer,404]})
 await f.request(200)
 assert.deepEqual(f.calls,['GET','aliases','mark','DELETE','GET','GET','GET','remove'])
 const gone=fixture({queue:[404,404]})
 await gone.request(200)
 assert.deepEqual(gone.calls,['GET','mark','GET','remove'])
 const raced=fixture({queue:[404,customer]})
 await raced.request(503)
 assert.deepEqual(raced.calls,['GET','mark','GET'])
})

test('foreign identities, ambiguous aliases and incomplete lists cannot initiate deletion',async()=>{
 for(const entry of [{...customer,id:other},{...customer,project_id:'projOther'},{}]){
   const f=fixture({queue:[entry]})
   await f.request(409)
   assert.deepEqual(f.calls,['GET'])
 }
 for(const aliases of [{...list,items:[alias(other)]},{...list,items:[alias('invalid')]},{...list,items:[{}]},
      {...list,next_page:'/more'},{...list,next_page:undefined},{}]){
   const f=fixture({queue:[customer,aliases]})
   await f.request(409)
   assert.deepEqual(f.calls,['GET','aliases'])
 }
})

test('unconfirmed writes keep the auth identity for an authenticated retry',async()=>{
 for(const queue of [[401],[503],[customer,429],[customer,list,429],[customer,list,200,403],
  [customer,list,200,customer,customer,customer],[customer,list,new Error('provider text')]]){
   const f=fixture({queue})
   await f.request(503)
   assert.equal(f.calls.includes('remove'),false)
 }
 const noMark=fixture({mark:false,queue:[customer,list]})
 await noMark.request(503)
 assert.deepEqual(noMark.calls,['GET','aliases','mark'])
 const failed=fixture({remove:false,queue:[customer,list,200,404]})
 await failed.request(503)
 const retry=fixture({queue:[customer,list,200,customer,customer,customer,404,404]})
 await retry.request(503)
 await retry.request(200)
 for(const call of ['mark','DELETE','remove'])assert.equal(retry.calls.filter(x=>x===call).length,1)
})

test('real transfer and renewal handlers cannot recreate a pending or deleted customer',async()=>{
 const hook='fixture-webhook-for-local-sync'
 const queue=[customer,list,200,404]
 let state='live',lookups=0
 const sync=createPurchaseSync({
   configured:true,webhookSecret:hook,account:async()=>state,
   subscriber:async()=>{lookups++;return null}
 })
 const deliver=async(type)=>sync(new Request('http://localhost/',{method:'POST',
   headers:{authorization:hook},body:JSON.stringify({event:type==='TRANSFER'
     ?{type,transferred_from:[owner],transferred_to:['$RCAnonymousID:fixture']}:{type,app_user_id:owner}})}))
 const erase=accountErasure({
   user:async()=>({id:owner,erasing:false}),billing:setting(),pause:async()=>{},
   mark:async()=>{state='erasing';return true},
   remove:async()=>{state='absent';return true},
   send:async(_url,init)=>{
     if(init.method==='DELETE'){
       for(const op of ['TRANSFER','RENEWAL'])assert.equal((await deliver(op)).status,503)
     }
     const r=queue.shift()
     return typeof r==='number'?new Response(null,{status:r}):Response.json(r)
   }
 })
 const result=await erase(new Request('http://localhost/',{method:'POST',headers:{authorization:'Bearer test'},
   body:JSON.stringify({confirm:'delete',user:owner})}))
 assert.equal(result.status,200)
 for(const op of ['TRANSFER','RENEWAL','EXPIRATION'])assert.equal((await deliver(op)).status,200)
 assert.equal(lookups,0)
 assert.equal(queue.length,0)
})
