// Real guest requests only. Hold a completed repeat response across another settlement.
import {chromium,webkit} from 'playwright'
import {isDeepStrictEqual as same} from 'node:util'
import {mkdir,writeFile} from 'node:fs/promises'
import {ownsFinish} from '../src/finishQueue.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
if(new URL(base).href!==base||!/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/.test(base))throw Error('Use the approved local playtest')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const out='.cache/quality/mesa/tab-late-reply/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const key='witlands.journey.2'
const check=(ok,label)=>{if(!ok)throw Object.assign(Error(label),{label})}
const id=(p,k)=>p.getByTestId(k),tap=(p,k)=>id(p,k).tap()
const state=p=>p.evaluate(k=>{
 const raw=localStorage.getItem(k),j=JSON.parse(raw)
 return {save:j.save,scouts:j.solo.players.traveller.scouts,queue:j.unconfirmed??[],
   marker:j.lastSettlement,mirror:raw===localStorage.getItem(k+'.recovery')}
},key)
const counts=({save:s,scouts,queue,mirror})=>({rounds:s.rounds,xp:s.xp,history:s.history.length,
  scouts,sound:s.settings.sound,pending:queue.length,mirror})
async function run(browser,local,deferred=false){
 const small=browser.browserType()===webkit
 const tag=browser.browserType().name()+'-'+(deferred?'late-press':local?'local':'connected')
 const lastRepeat=deferred?1:2
 const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   isMobile:true,hasTouch:true,serviceWorkers:'block',locale:small?'sr-RS':'en-US',reducedMotion:'reduce'})
 ctx.setDefaultTimeout(12000)
 const row={tag,host:[]},errors=[],held=Promise.withResolvers(),release=Promise.withResolvers()
 let stage='boot',guest,hellos=0,daily,later,original,repeatAt,delivered=false
 const a=await ctx.newPage(),b=await ctx.newPage()
 const shot=(page,name)=>page.screenshot({path:out+'/'+tag+'-'+name+'.png',mask:[page.locator('input,textarea')]})
 async function boot(page,reload=false){
   const ready=page.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status')
   await Promise.all([ready,reload?page.reload():page.goto(base+(small?'?large=1':''))])
 }
 async function play(page){
   const rail=id(page,'ruler')
   await rail.waitFor()
   if(local&&page===b){
     await ctx.setOffline(false)
     const retry=id(page,'scale-art-retry')
     await retry.or(page.locator('[data-testid=drop]:not([aria-disabled=true])')).first().waitFor()
     if(await retry.isVisible())await retry.tap()
   }
   const prev=await rail.getAttribute('aria-valuenow')
   await tap(page,prev===await rail.getAttribute('aria-valuemax')?'size-minus':'size-plus')
   await page.waitForFunction(v=>document.querySelector('[data-testid=ruler]').getAttribute('aria-valuenow')!==v,prev)
   await id(page,'drop').click({delay:310})
 }
 function paid(prev,next,ticket,verdict){
   const s=next.save,last=s.history[0],old=prev.save
   check(next.mirror&&!next.queue.length&&next.marker===(ticket?.key??prev.marker),'settlement marker')
   check(s.rounds===old.rounds+1&&same(s.history.slice(1),old.history)&&
     last.mode===(ticket===daily?'daily':'endless')&&last.game==='scale'&&
     s.xp===old.xp+10+Math.ceil(last.score*.6)&&s.stats.scale.count===old.stats.scale.count+1&&
     s.stats.scale.total===old.stats.scale.total+last.score&&next.scouts===prev.scouts+1&&
     s.scouts===next.scouts&&same(s.settings,old.settings),'reward delta')
   check(s.daily[daily.day+'/scale']===row.host[0].score,'Daily drift')
   if(ticket)check(last.seed===ticket.seed&&last.score===verdict.score&&last.ms===verdict.ms,'wrong history')
 }
 try{
   ctx.on('weberror',()=>errors.push('page error'))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url())
     if(url.origin+'/'!==base)return route.abort()
     if(req.method()==='GET')return route.continue()
     if(url.pathname!=='/_play')return route.abort()
     const ask=req.postDataJSON()
     if(['daily.status','look.set','sync'].includes(ask.op))return route.continue()
     if(!['hello','round.start','round.finish'].includes(ask.op))return route.abort()
     try{
       const page=req.frame().page()
       if(ask.op==='round.finish'){
         const j=await state(page)
         check(j.queue.length===1&&j.queue[0].ticket.key===ask.key&&ownsFinish(j.queue[0],guest)&&
           same(j.queue[0].moves,ask.moves),'dispatch journal')
         if(ask.key===daily.key){
           check(!original||same(original,ask),'changed retry')
           original??=ask
         }else check(later&&ask.key===later.key,'unknown finish')
       }
       const response=await route.fetch({maxRetries:0,maxRedirects:0})
       const body=await response.json()
       check(response.status()===200&&body.ok,'host failure')
       if(ask.op==='hello'){
         check(body.user&&(!guest||guest===body.user),'identity changed')
         guest=body.user
         hellos++
       }else if(ask.op==='round.start'){
         const t=body.ticket
         check(t.key&&t.id==='scale'&&t.locale===(small?'sr':'en'),'wrong deal')
         if(!daily){check(t.mode==='daily'&&page===a,'first deal');daily=t}
         else{check(!local&&!later&&page===b&&t.mode==='endless'&&t.key!==daily.key,'later deal');later=t}
       }else{
         const n=row.host.length
         row.host.push({tab:page===a?'A':'B',repeat:!!body.repeat,score:body.score,ms:body.elapsedMs})
         if(n===0){
           check(!body.repeat&&page===a&&ask.key===daily.key,'original')
           return route.abort('connectionreset')
         }
         if(n<=lastRepeat){
           check(page===(n===lastRepeat?b:a)&&ask.key===daily.key&&body.repeat&&body.score===row.host[0].score&&
             body.elapsedMs===row.host[0].ms,'repeat mismatch')
           if(n<lastRepeat){
             repeatAt=performance.now()
             held.resolve()
             await release.promise
             row.holdMs=Math.round(performance.now()-repeatAt)
             await route.fulfill({response})
             delivered=true
             return
           }
         }else check(n===lastRepeat+1&&page===b&&!body.repeat&&ask.key===later?.key,'extra finish')
       }
       await route.fulfill({response})
     }catch(e){
       errors.push(e.label??'transport')
       held.resolve()
       await route.abort().catch(()=>{})
     }
   })
   await boot(a)
   await id(a,'drop').tap({timeout:20000})
   await id(a,'map').waitFor()
   const start=await state(a)
   row.initial=counts(start)
   stage='lost success'
   for(const k of ['tab-Play','pick-scale','mode-daily','launch'])await tap(a,k)
   await play(a)
   await id(a,'retry-finish').waitFor()
   const pending=await state(a)
   row.pending=counts(pending)
   check(same(pending.save,start.save)&&pending.scouts===start.scouts&&pending.queue.length===1,'initial pending')
   stage='reopen'
   await boot(b)
   await id(b,'recover-finish').waitFor()
   check(hellos===2&&same(await state(b),pending),'recovery state')
   if(!deferred){
     stage='hold'
     await a.bringToFront()
     await tap(a,'retry-finish')
     let deadline
     try{await Promise.race([held.promise,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error()),9000)})])}
     finally{clearTimeout(deadline)}
     check(!errors.length&&row.host.length===2,'repeat was not held')
   }
   stage='fast retry'
   await b.bringToFront()
   await tap(b,'retry-finish')
   await id(b,'results').waitFor()
   const first=await state(b)
   row.first=counts(first)
   paid(start,first,daily,row.host[0])
   stage='second round'
   if(local)await ctx.setOffline(true)
   await tap(b,'retry')
   await play(b)
   await id(b,'results').waitFor()
   const second=await state(b)
   paid(first,second,later,row.host[lastRepeat+1])
   row.second=counts(second)
   stage='setting'
   await tap(b,'result-return')
   await id(b,'map').waitFor()
   await b.locator('[role=button]:not([data-testid])').first().tap()
   await tap(b,'toggle-sound')
   await b.waitForFunction(([k,old])=>JSON.parse(localStorage.getItem(k)).save.settings.sound!==old,[key,start.save.settings.sound])
   const expected=await state(b)
   row.edited=counts(expected)
   check(same(await state(a),expected)&&expected.marker===second.marker&&!expected.queue.length&&
     same(expected.save.history,second.save.history),'before release')
   stage='late response'
   await a.bringToFront()
   if(deferred){
     stage='late retry press'
     await tap(a,'retry-finish')
     await id(a,'finish-ended').waitFor()
   }else{
     const reply=a.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='round.finish')
     release.resolve()
     await reply
   }
   const retry=id(a,'retry-finish')
   await retry.or(id(a,'results')).or(id(a,'finish-ended')).or(id(a,'navigation')).first().waitFor()
   row.retryVisible=await retry.isVisible()
   row.resultsVisible=await id(a,'results').isVisible()
   await shot(a,'late')
   if(!deferred)check(delivered&&row.holdMs<12000,'missed delivery deadline')
   if(!before&&!local){
     const text=small?'Ова рунда више није на чекању.':'This round is no longer pending.'
     check(await id(a,'finish-ended').innerText()===text,'wrong terminal state')
   }
   const late=await state(a)
   row.late=counts(late)
   check(same(late,expected),'late reply changed progress')
   if(row.retryVisible){
     stage='second press'
     const n=row.host.length
     await tap(a,'retry-finish')
     await retry.or(id(a,'results')).first().waitFor()
     await shot(a,'again')
     row.repeated=await retry.isVisible()
     check(n===row.host.length&&same(await state(a),expected),'extra retry changed progress')
   }
   stage='safe exit'
   if(await id(a,'finish-later').isVisible())await tap(a,'finish-later')
   else if(await id(a,'result-return').isVisible())await tap(a,'result-return')
   await id(a,'navigation').waitFor()
   if(!await id(a,'play-room').isVisible())await tap(a,'tab-Play')
   await id(a,'play-room').waitFor()
   row.staleResume=await id(a,'resume-finish').isVisible()
   row.retryAfterExit=await retry.isVisible()
   row.exit=counts(await state(a))
   if(!small&&!before&&!local){
     const expectedBest=expected.save.stats.scale.best
     await a.getByText(new RegExp('Best '+expectedBest+'$')).first().waitFor()
     row.best=expectedBest
   }
   await shot(a,'exit')
   check(same(await state(a),expected),'exit changed saved progress')
   stage='reload'
   for(const p of [a,b]){
     await boot(p,true)
     await id(p,'map').waitFor()
     const final=await state(p)
     row[p===a?'reloadA':'reloadB']=counts(final)
     check(same(final,expected)&&!await id(p,'recover-finish').count(),'reload drift')
     await tap(p,'tab-Play')
     await id(p,'play-room').waitFor()
     check(!await id(p,'resume-finish').count(),'phantom resume')
   }
   check(!errors.length&&hellos>=4&&row.host.length===lastRepeat+(local?1:2),'unexpected traffic')
   check(!row.retryAfterExit&&(before||!row.staleResume),'stale recovery on exit')
   check(before&&!local?row.retryVisible&&row.repeated:!row.retryVisible,'stale retry')
   row.pass=true
   console.log(tag,'PASS',deferred?'no redispatch':row.holdMs+' ms',expected.save.xp,'XP',row.retryVisible?'retry shown':'closed')
 }catch(e){
   row.failure=stage+' / '+(errors[0]??e.label??e.name)
   console.error(tag,row.failure,e.stack?.match(/late-reply.mjs:\d+/)?.[0])
   process.exitCode=1
 }finally{
   release.resolve()
   await ctx.close()
   await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
 }
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
   await run(browser,false)
   await run(browser,true)
   if(!before)await run(browser,false,true)
 }finally{await browser.close()}
}
