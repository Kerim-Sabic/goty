// Two pages, one real local guest. Only aggregate progress leaves the context.
import {chromium,webkit} from 'playwright'
import {isDeepStrictEqual as same} from 'node:util'
import {mkdir,writeFile} from 'node:fs/promises'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base))throw Error('Local playtest only')
console.log('Testing local port',new URL(base).port)
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const dir='.cache/quality/mesa/tab-progress/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(dir,{recursive:true})
const key='witlands.journey.2'
const check=(v,label)=>{if(!v)throw Object.assign(Error(label),{label})}
const scenarios=['local','connected','lost','race','stale-loss','stale-success','stale-local','parallel']
const select=process.env.CASES?.split(',')??scenarios
check(select.every(k=>scenarios.includes(k)),'unknown case')
const rows=[]
async function run(browser,name){
 const small=browser.browserType()===webkit
 const ctx=await browser.newContext({isMobile:true,hasTouch:true,serviceWorkers:'block',
   viewport:small?{width:320,height:568}:{width:390,height:844},locale:small?'sr-RS':'en-US',reducedMotion:'reduce'})
 const tag=browser.browserType().name()+'-'+name
 const id=(p,k)=>p.getByTestId(k), tap=(p,k)=>id(p,k).tap()
 const lost=['lost','race','stale-loss','parallel'].includes(name),local=name==='local'||name==='stale-local'
 const competing=name.startsWith('stale-')
 const parallel=name==='parallel'
 let release,timeout
 const both=new Promise(resolve=>{release=resolve})
 const starts=[],finishes=[],errors=[],row={tag}
 let guest,hellos=0,stage='boot',armed=false
 const read=p=>p.evaluate(k=>{
   const raw=localStorage.getItem(k),j=JSON.parse(raw)
   return {save:j.save,scouts:j.solo.players.traveller.scouts,queue:j.unconfirmed??[],marker:j.lastSettlement,
     mirror:localStorage.getItem(k+'.recovery')===raw,session:sessionStorage.getItem(k)!==null}
 },key)
 const summary=({save:s,scouts,queue,marker,mirror,session})=>({
   rounds:s.rounds,xp:s.xp,history:s.history.length,scouts,queued:queue.length,marker:!!marker,sound:s.settings.sound,mirror,session})
 const progress=({save:{settings,...save},scouts,queue,marker})=>({save,scouts,queue,marker})
 async function boot(p,reload=false){
   const [r]=await Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),
     reload?p.reload():p.goto(base+(small?'?large=1':''))])
   const body=await r.json()
   check(body.ok,'daily status')
   return body.games.scale
 }
 async function change(p){
   await p.bringToFront()
   const el=id(p,'toggle-sound'),prev=await el.getAttribute('aria-checked')
   await el.tap()
   await p.waitForFunction(old=>document.querySelector('[data-testid=toggle-sound]')?.getAttribute('aria-checked')!==old,prev)
   row.warning=await id(p,'storage-warning').isVisible()
 }
 const shot=async(p,label)=>p.screenshot({path:dir+'/'+tag+'-'+label+'.png',mask:[p.locator('input,textarea')]})
 try{
   ctx.setDefaultTimeout(11000)
   ctx.on('page',p=>p.on('pageerror',()=>errors.push('page')))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url())
     if(u.origin+'/'!==base)return route.abort()
     if(req.method()==='GET')return route.continue()
     if(u.pathname!=='/_play')return route.abort()
     const ask=req.postDataJSON()
     if(['daily.status','sync','look.set'].includes(ask.op))return route.continue()
     if(!['hello','round.start','round.finish'].includes(ask.op))return route.abort()
     try{
       const response=await route.fetch({maxRedirects:0,maxRetries:0})
       const body=await response.json()
       if(!body.ok||response.status()!==200)errors.push('host reply')
       if(ask.op==='hello'){
         if(!body.user||guest&&guest!==body.user)errors.push('guest changed')
         guest=body.user
         hellos++
       }else if(ask.op==='round.start')starts.push(body.ticket)
       else{
         finishes.push({ask,body})
         if(parallel&&body.repeat){
           // Both real requests must be in flight before releasing either response.
           if(finishes.length===2)timeout=setTimeout(()=>{errors.push('missing second request');release()},5500)
           if(finishes.length===3){clearTimeout(timeout);release()}
           await both
         }
         if(armed&&body.ok&&response.status()===200){
           armed=false
           return route.abort('connectionreset')
         }
       }
       await route.fulfill({response})
     }catch{errors.push('network');await route.abort().catch(()=>{})}
   })
   const b=await ctx.newPage()
   await boot(b)
   await id(b,'drop').tap({timeout:20000})
   await id(b,'map').waitFor()
   stage='settings'
   await b.locator('[role=button]:not([data-testid])').first().tap()
   await id(b,'toggle-sound').waitFor()
   const a=await ctx.newPage()
   stage='second tab'
   await boot(a)
   await tap(a,'tab-Play')
   await tap(a,'pick-scale')
   await tap(a,lost?'mode-daily':'mode-endless')
   const initial=await read(a)
   row.initial=summary(initial)
   check(hellos===2&&same(initial,await read(b))&&!initial.queue.length,'shared starting profile')
   stage='launch'
   // Switch offline only for launch so artwork can still load on loopback.
   if(local){
     await ctx.setOffline(true)
     await a.waitForFunction(()=>navigator.onLine===false)
   }
   stage='launch tap'
   await tap(a,'launch')
   stage='ruler'
   await id(a,'ruler').waitFor()
   if(local)await ctx.setOffline(false)
   check(local?starts.length===0:starts.length===1&&starts[0].mode===(lost?'daily':'endless'),'ticket type')
   if(local){
     stage='restore art'
     const retry=id(a,'scale-art-retry')
     await retry.or(a.locator('[data-testid=drop]:not([aria-disabled=true])')).first().waitFor()
     if(await retry.isVisible())await retry.tap()
   }
   stage='adjust'
   const rail=id(a,'ruler')
   await tap(a,await rail.getAttribute('aria-valuenow')===await rail.getAttribute('aria-valuemax')?'size-minus':'size-plus')
   if(competing){
     stage='competing setting'
     await boot(b,true)
     await id(b,'map').waitFor()
     await b.locator('[role=button]:not([data-testid])').first().tap()
     await change(b)
     row.competing=summary(await read(b))
     await a.bringToFront()
   }
   stage='lock'
   armed=lost
   await id(a,'drop').click({delay:320})
   await id(a,lost?'retry-finish':'results').waitFor()
   const current=await read(a)
   row.lock=summary(current)
   check(!armed&&finishes.length===(local?0:1),'finish count')
   if(!local){
     const f=finishes[0]
     check(f.body.ok&&!f.body.repeat&&f.ask.key===starts[0].key,'first settlement')
     row.hostScore=f.body.score
   }
   const validQueue=j=>j.queue.length===1&&j.queue[0].ticket.key===starts[0].key&&same(j.queue[0].moves,finishes[0].ask.moves)
   const paid=j=>j.save.rounds===initial.save.rounds+1&&j.save.history.length===initial.save.history.length+1&&
     same(j.save.history.slice(1),initial.save.history)&&j.save.history[0].game==='scale'&&
     j.save.xp===initial.save.xp+10+Math.ceil(j.save.history[0].score*.6)&&j.scouts===initial.scouts+1&&
     j.save.scouts===j.scouts&&!j.queue.length&&(local?j.marker===initial.marker:
       j.marker===starts[0].key&&j.save.history[0].score===row.hostScore)
   if(!lost)check(paid(current)||before&&competing&&current.save.rounds===initial.save.rounds,'completed round absent')
   else check(current.save.rounds===initial.save.rounds&&current.save.xp===initial.save.xp,'premature credit')
   if(competing){
     row.submitWarning=await id(a,'storage-warning').isVisible()
     await shot(a,lost?'verify':'results')
   }else{
     stage='stale edit'
     await change(b)
     await shot(b,'setting')
   }
   const after=await read(b)
   row.after=summary(after)
   check(same(progress(current),progress(after))&&same(after,await read(a)),'older tab overwrote journey')
   stage='reload'
   const reader=name==='race'||parallel?b:a
   await reader.bringToFront()
   const daily=await boot(reader,true)
   if(lost)row.serverRecorded=daily?.score===row.hostScore
   const missing=lost&&!validQueue(after)
   await id(reader,lost&&!missing?'recover-finish':'navigation').waitFor()
   const loaded=await read(reader)
   row.reload=summary(loaded)
   check(same(progress(loaded),progress(after)),'reload drift')
   if(lost){
     check(row.serverRecorded,'host daily missing')
     if(missing){
       await tap(reader,'tab-Play')
       await tap(reader,'pick-scale')
       await tap(reader,'mode-daily')
       await id(reader,'mode-description').waitFor()
       await shot(reader,'daily')
       row.resume=await id(reader,'resume-finish').isVisible()
       check(name==='stale-loss'&&before&&!row.resume&&row.competing.sound!==row.initial.sound,'pending recovery missing')
     }else{
       stage='retry'
       if(parallel){
         await Promise.all([tap(reader,'retry-finish'),tap(a,'retry-finish')])
         await Promise.all([id(a,'results').waitFor(),id(reader,'results').waitFor()])
         check(finishes.length===3&&finishes.slice(1).every(f=>f.body.repeat),'concurrent replay count')
       }else{
         await tap(reader,'retry-finish')
         await id(reader,'results').waitFor()
       }
       const settled=await read(reader)
       check(paid(settled),'retry credit')
       row.paid=summary(settled)
       if(name==='race'){
         stage='second retry'
         await a.bringToFront()
         if(await id(a,'retry-finish').isVisible()){
           await tap(a,'retry-finish')
           await id(a,'results').waitFor()
         }
         check(same(progress(settled),progress(await read(a))),'second retry changed reward')
       }
       stage='final reload'
       await reader.reload()
       await id(reader,'navigation').waitFor()
       check(same(progress(settled),progress(await read(reader))),'reward drift')
       check(finishes.length>=2&&finishes.slice(1).every(f=>f.body.repeat&&f.body.score===row.hostScore&&same(f.ask,finishes[0].ask)),'replay mismatch')
     }
   }
   if(competing){
     check(row.competing.sound!==row.initial.sound&&row.reload.sound===row.competing.sound,'competing edit absent')
     if(!before)check(!row.submitWarning,'unexpected stale warning')
     if(before)check(row.submitWarning&&(lost?missing:!paid(loaded)),'expected historical stale submission')
   }
   row.finishes=finishes.length
   row.repeats=finishes.filter(f=>f.body.repeat).length
   check(hellos>=3&&!errors.length&&after.mirror&&!after.session,'transport or storage')
   row.outcome=missing?'lost recovery':!lost&&!paid(loaded)?'lost result':'preserved'
   console.log(tag,row.outcome,row.warning,row.finishes,row.repeats)
 }catch(e){
   row.error=stage+' '+(e.label??e.name)
   console.error(tag,row.error,e.stack?.match(/tab-progress.mjs:\d+/)?.[0])
   process.exitCode=1
 }finally{
   clearTimeout(timeout)
   rows.push(row)
   await writeFile(dir+'/'+(process.env.ENGINE||process.env.CASES?'subset':'summary')+'.json',JSON.stringify(rows,null,2))
   await ctx.close()
 }
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue
 const browser=await engine.launch()
 try{for(const scenario of select)await run(browser,scenario)}finally{await browser.close()}
}
check(rows.length,'no profiles')
