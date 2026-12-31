// Real Daily requests, private guest per case. Persist only redacted observations.
import {chromium,webkit} from 'playwright'
import {isDeepStrictEqual as same} from 'node:util'
import {mkdir,writeFile} from 'node:fs/promises'
import {ownsFinish} from '../src/finishQueue.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/',key='witlands.journey.2'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base))throw Error('Local playtest only')
console.log('Testing local port',new URL(base).port)
const dir='.cache/quality/mesa/tab-journal/'+new URL(base).port
await mkdir(dir,{recursive:true})
const check=(ok,label)=>{if(!ok)throw Object.assign(Error(label),{label})}
const profiles=[chromium,webkit].filter(e=>!process.env.ENGINE||e.name()===process.env.ENGINE)
const cases=['before','after','sound'].filter(k=>!process.env.CASES||process.env.CASES.split(',').includes(k))
check(profiles.length&&cases.length,'empty selection')

// Capture the primary synchronously at fetch entry, before interception can add delay.
// The quota exception affects only localStorage's journey key in the submitting tab.
function probe(key){
 const trace=window.journalProbe={sent:[],blocked:0}
 const write=Storage.prototype.setItem,send=window.fetch
 trace.quota=on=>{
   Storage.prototype.setItem=on?function(k,v){
     if(this===localStorage&&k===key){
       trace.blocked++
       throw new DOMException('Test storage pressure','QuotaExceededError')
     }
     return write.apply(this,arguments)
   }:write
 }
 window.fetch=function(url,init){
   if(url==='/_play'&&init?.method==='POST'&&JSON.parse(init.body).op==='round.finish'){
     trace.sent.push(JSON.parse(localStorage.getItem(key)).unconfirmed??[])
   }
   return send.apply(this,arguments)
 }
}
const state=p=>p.evaluate(k=>{
 const raw=localStorage.getItem(k),j=JSON.parse(raw)
 return {save:j.save,scouts:j.solo.players.traveller.scouts,queue:j.unconfirmed??[],
   marker:j.lastSettlement,mirror:raw===localStorage.getItem(k+'.recovery')}
},key)
function counts({save,scouts,queue,mirror}){
 return {rounds:save.rounds,xp:save.xp,history:save.history.length,scouts,pending:queue.length,sound:save.settings.sound,mirror}
}
async function run(browser,name){
 const small=browser.browserType()===webkit,tag=browser.browserType().name()+'-'+name
 const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   locale:small?'sr-RS':'en-US',isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 ctx.setDefaultTimeout(14000)
 const row={tag,dispatch:[],host:[]},errors=[],accepted=Promise.withResolvers(),release=Promise.withResolvers()
 let guest,ticket,original,firstReceipt,stage='setup',hellos=0
 const id=(p,k)=>p.getByTestId(k),tap=(p,k)=>id(p,k).tap()
 const shot=(p,k)=>p.screenshot({path:dir+'/'+tag+'-'+k+'.png',mask:[p.locator('input,textarea')]})
 const root=base+(small?'?large=1':'')
 async function boot(p,reload=false){
   const status=p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status')
   await Promise.all([status,reload?p.reload():p.goto(root)])
 }
 const a=await ctx.newPage()
 const quota=on=>a.evaluate(v=>window.journalProbe.quota(v),on)
 const valid=(q,ask)=>q.length===1&&q[0].ticket.key===ticket.key&&ask.key===ticket.key&&
   q[0].ticket.mode==='daily'&&q[0].ticket.id==='scale'&&q[0].ticket.seed===ticket.seed&&
   ownsFinish(q[0],guest)&&!ownsFinish(q[0],'different-test-player')&&same(q[0].moves,ask.moves)
 try{
   await a.addInitScript(probe,key)
   ctx.on('weberror',()=>errors.push('page error'))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url())
     if(u.origin+'/'!==base)return route.abort()
     if(req.method()==='GET')return route.continue()
     if(u.pathname!=='/_play')return route.abort()
     const ask=req.postDataJSON()
     if(['daily.status','look.set','sync'].includes(ask.op))return route.continue()
     if(!['hello','round.start','round.finish'].includes(ask.op))return route.abort()
     try{
       if(ask.op==='round.finish'){
         const sent=await req.frame().page().evaluate(()=>window.journalProbe.sent.shift())
         row.dispatch.push(valid(sent,ask))
         check(row.dispatch.at(-1),'missing owner or answer at dispatch')
         check(!original||same(original,ask)&&same(firstReceipt,sent),'retry changed answer')
         original??=ask
         firstReceipt??=sent
       }
       const response=await route.fetch({maxRedirects:0,maxRetries:0})
       const body=await response.json()
       check(response.status()===200&&body.ok,'host rejection')
       if(ask.op==='hello'){
         check(body.user&&(!guest||guest===body.user),'guest mismatch')
         guest=body.user
         hellos++
       }else if(ask.op==='round.start'){
         check(!ticket&&body.ticket?.id==='scale'&&body.ticket.mode==='daily'&&body.ticket.key,'unexpected deal')
         ticket=body.ticket
       }else{
         row.host.push({repeat:!!body.repeat,score:body.score,ms:body.elapsedMs})
         check(body.daily?.day===ticket.day,'daily mismatch')
         if(row.host.length===1&&name!=='before'){
           accepted.resolve()
           await release.promise
         }
       }
       await route.fulfill({response})
     }catch(e){
       errors.push(e.label??'transport')
       accepted.resolve()
       await route.abort().catch(()=>{})
     }
   })
   stage='onboarding'
   await boot(a)
   await id(a,'drop').tap({timeout:20000})
   await id(a,'map').waitFor()
   const start=await state(a)
   row.initial=counts(start)
   check(start.queue.length===0&&hellos===1,'unexpected initial state')
   stage='Daily'
   for(const k of ['tab-Play','pick-scale','mode-daily','launch'])await tap(a,k)
   const rail=id(a,'ruler')
   const v=await rail.getAttribute('aria-valuenow')
   await tap(a,v===await rail.getAttribute('aria-valuemax')?'size-minus':'size-plus')
   await a.waitForFunction(v=>document.querySelector('[data-testid=ruler]').getAttribute('aria-valuenow')!==v,v)
   check(ticket?.locale===(small?'sr':'en'),'locale')
   if(name==='before')await quota(true)
   stage='lock'
   await id(a,'drop').click({delay:310})
   if(name!=='before'){
     stage='hold accepted response'
     let timer
     try{
       await Promise.race([accepted.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),15000)})])
     }finally{clearTimeout(timer)}
     check(!errors.length&&row.host.length===1&&!row.host[0].repeat,'first acceptance')
     const held=await state(a)
     row.held=counts(held)
     check(same(held.queue,firstReceipt)&&same(held.save,start.save)&&held.marker===start.marker,'held journal')
     if(name==='after')await quota(true)
     else{
       stage='second tab'
       const b=await ctx.newPage()
       await boot(b)
       await id(b,'recover-finish').waitFor()
       await tap(b,'finish-later')
       await tap(b,'tab-Map')
       await id(b,'map').waitFor()
       await b.locator('[role=button]:not([data-testid])').first().tap()
       await tap(b,'toggle-sound')
       await b.waitForFunction(([k,old])=>JSON.parse(localStorage.getItem(k)).save.settings.sound!==old,[key,start.save.settings.sound])
       const edited=await state(b)
       row.edited=counts(edited)
       check(same(edited.queue,firstReceipt)&&edited.save.rounds===start.save.rounds&&
         same(edited,await state(a))&&hellos===2,'shared edit')
       await shot(b,'edited')
       await a.bringToFront()
     }
     release.resolve()
   }
   if(name!=='sound'){
     stage='retry prompt'
     await id(a,'retry-finish').waitFor()
     const blocked=await state(a)
     row.blocked=counts(blocked)
     row.exceptions=await a.evaluate(()=>window.journalProbe.blocked)
     await shot(a,'blocked')
     check(row.exceptions>0&&same(blocked.save,start.save)&&blocked.scouts===start.scouts&&blocked.marker===start.marker,'blocked write paid')
     if(name==='before'){
       check(!row.dispatch.length&&!blocked.queue.length&&await a.evaluate(()=>!window.journalProbe.sent.length),'premature dispatch')
     }else check(same(blocked.queue,firstReceipt)&&row.dispatch.length===1,'lost receipt')
     await quota(false)
     if(name==='after'){
       stage='reload pending'
       await boot(a,true)
       await id(a,'recover-finish').waitFor()
       check(same((await state(a)).queue,firstReceipt)&&row.dispatch.length===1,'pending reload')
       await shot(a,'recover')
     }
     await tap(a,'retry-finish')
   }
   stage='settlement'
   await id(a,'results').waitFor()
   const paid=await state(a),s=paid.save,h=s.history[0],f=row.host[0]
   row.result=counts(paid)
   check(row.host.length===(name==='after'?2:1)&&row.dispatch.length===row.host.length&&!f.repeat&&
     row.host.slice(1).every(r=>r.repeat&&r.score===f.score&&r.ms===f.ms),'host idempotence')
   check(paid.mirror&&!paid.queue.length&&paid.marker===ticket.key&&
     s.rounds===start.save.rounds+1&&s.xp===start.save.xp+10+Math.ceil(f.score*.6)&&
     s.scouts===start.scouts+1&&s.scouts===paid.scouts&&same(s.history.slice(1),start.save.history)&&
     h.game==='scale'&&h.mode==='daily'&&h.seed===ticket.seed&&h.score===f.score&&h.ms===f.ms&&
     s.daily[ticket.day+'/scale']===f.score,'durable grant')
   check(s.settings.sound===(name==='sound'?!start.save.settings.sound:start.save.settings.sound),'setting reverted')
   stage='final reload'
   await a.reload()
   await id(a,'map').waitFor()
   const reloaded=await state(a)
   row.reloaded=counts(reloaded)
   check(same(reloaded,paid)&&!await id(a,'recover-finish').count()&&!await id(a,'resume-finish').count(),'reload drift')
   check(!errors.length&&hellos>=2&&row.dispatch.length===(name==='after'?2:1),'unexpected activity')
   row.pass=true
   console.log(tag,'PASS',row.dispatch.length,'dispatches',s.xp-start.save.xp,'XP')
 }catch(e){
   row.failure=stage+' / '+(errors[0]??e.label??e.name)
   console.error(tag,row.failure)
   process.exitCode=1
 }finally{
   release.resolve()
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
 }
}
for(const engine of profiles){
 const browser=await engine.launch()
 try{for(const name of cases)await run(browser,name)}finally{await browser.close()}
}
