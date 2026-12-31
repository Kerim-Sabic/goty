// A disposable loopback host owns every guest and match in this check.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {once} from 'node:events'

const root=resolve(process.argv[2]??'.'), web=process.argv[3]??'web'
const host=spawn(process.execPath,['--no-warnings','tools/host.mjs',web,'auto'],{
 cwd:root,windowsHide:true,stdio:['ignore','pipe','inherit']
})
const closed=once(host,'exit')
try{
 const origin=await new Promise((ok,fail)=>{
   const timeout=setTimeout(()=>fail(Error('host startup timed out')),10000)
   let text=''
   host.stdout.on('data',data=>{
     text+=data.toString()
     const match=text.match(/Open (http:\/\/127\.0\.0\.1:81[56]\d)\//)
     if(match){clearTimeout(timeout);ok(match[1])}
   })
   host.once('error',e=>{clearTimeout(timeout);fail(e)})
   host.once('exit',()=>{clearTimeout(timeout);fail(Error('host exited before check'))})
 })
 async function guest(){
   const hello=await fetch(origin+'/',{redirect:'error',signal:AbortSignal.timeout(5000)})
   assert.equal(hello.status,200)
   await hello.arrayBuffer()
   const cookie=hello.headers.get('set-cookie')
   assert.match(cookie,/; HttpOnly; SameSite=Strict/)
   const send=async body=>{
     const res=await fetch(origin+'/_play',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
       headers:{cookie:cookie.split(';')[0],origin,'content-type':'application/json'},body:JSON.stringify(body)})
     assert.equal(res.status,200)
     const answer=await res.json()
     assert.equal(answer.ok,true,answer.error)
     return answer
   }
   return {send,user:(await send({op:'hello'})).user}
 }
 const seen=new Set()
 for(const [size,parties] of [[1,5],[5,1],[5,3],[5,6]]){
   const count=size*2*parties
   const people=await Promise.all(Array.from({length:count},guest))
   assert.equal(new Set(people.map(p=>p.user)).size,count)
   const start=performance.now()
   const join={op:'siege.join',size,crew:false,bots:false}
   const first=await Promise.all(people.map(p=>p.send(join)))
   const elapsed=performance.now()-start
   const live=await Promise.all(people.map(p=>p.send(join)))
   const reads=await Promise.all(people.map((p,i)=>p.send({op:'siege.state',match:live[i].match.id})))
   const groups=new Map()
   for(const [i,entry] of live.entries()){
     const m=entry.match
     assert.equal(m.status,'live')
     assert.equal(m.humans,2*size)
     assert.equal(m.bots.length,0)
     for(const r of [first[i],reads[i]]){
       assert.equal(r.match.id,m.id)
       assert.equal(r.match.seat,m.seat)
     }
     assert(!seen.has(m.id))
     if(!groups.has(m.id))groups.set(m.id,new Set())
     groups.get(m.id).add(m.seat)
   }
   assert.equal(groups.size,parties)
   for(const [match,seats] of groups){
     assert.equal(seats.size,2*size)
     seen.add(match)
   }
   console.log(count,'guests',parties,'full',size+'v'+size,'matches in',Math.round(elapsed),'ms, each seat stable')
 }
}finally{
 if(host.exitCode==null)host.kill()
 await closed
}
