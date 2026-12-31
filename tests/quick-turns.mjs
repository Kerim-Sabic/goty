// Local guest UI. Only the three expiry cases substitute an isolated host clock.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {isDeepStrictEqual as same} from 'node:util'
import {createLocal} from '../server/local.ts'
import {registry,deal,pluginOf} from '../server/registry.ts'
import {effectiveTests} from '../packages/game-core/perfect.ts'
import {sliceOffset} from '../packages/game-core/slicePresentation.ts'
import {topTurns} from '../packages/game-core/top.ts'

const baseline=process.argv.includes('--baseline')
const base=process.env.GAME_URL??`http://127.0.0.1:${baseline?8427:8428}/`
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const out='.cache/quality/mesa/quick/'+new URL(base).port+'/'
const storage='witlands.journey.2'
const cases=['top-miss','top-pointer','top-repeat','perfect-calm','lasso-calm','perfect-daily','lasso-daily','top-later','top-expiry','top-overdue','top-committed']
const selected=process.env.CASES?.split(',')??cases
assert.ok(selected.every(k=>cases.includes(k)))
const engines=[chromium,webkit].filter(e=>!process.env.ENGINE||process.env.ENGINE===e.name())
assert.ok(engines.length)

async function exercise(browser,name){
 const [game,kind]=name.split('-'),daily=!['repeat','calm'].includes(kind)
 const mode=daily?'daily':'endless',expiry=['expiry','overdue'].includes(kind)
 const small=browser.browserType()===webkit,locale=small?'sr':'en'
 const tag=browser.browserType().name()+'-'+name
 const c=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   serviceWorkers:'block',hasTouch:true,isMobile:true,locale,reducedMotion:'reduce'})
 const p=await c.newPage(),issues=[],finishes=[],starts=[],trace=[]
 const id=n=>p.getByTestId(n),click=n=>id(n).click(),see=n=>id(n).waitFor(),key=k=>p.keyboard.press(k)
 const shot=n=>p.screenshot({path:out+tag+'-'+n+'.png'})
 const rejected=p.getByText(small?'Рунда није прихваћена':'Round rejected',{exact:true})
 const exit=p.getByRole('button',{name:small?'Врати се':'Return',exact:true})
 p.setDefaultTimeout(7500)
 let guest,status,clock=Date.parse('2026-12-31T12:00Z'),drop=kind==='later'||kind==='overdue'
 const local=expiry||kind==='committed'?createLocal({now:()=>clock}):null
 p.on('pageerror',e=>issues.push(e.name))
 await c.routeWebSocket('**/*',s=>{issues.push('socket');s.close()})
 await c.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){issues.push('external');return r.abort()}
   if(req.method()==='GET')return r.continue()
   if(url.pathname!=='/_play'){issues.push('write');return r.abort()}
   const ask=req.postDataJSON()
   if(!['hello','round.start','round.finish','daily.status','look.set','sync'].includes(ask.op)){
     issues.push('unexpected op');return r.abort()
   }
   if(drop&&ask.op==='round.finish'){
     drop=false;finishes.push({ask});return r.abort('connectionreset')
   }
   const response=local?null:await r.fetch({maxRedirects:0,maxRetries:0})
   const reply=local?await local.call('quick-guest',ask):null
   const body=reply?reply.body:await response.json()
   if(ask.op==='hello'){
     if(!body.user||guest&&guest!==body.user)issues.push('guest changed')
     guest=body.user
   }
   if(ask.op==='daily.status')status=body.games[game]
   if(ask.op==='round.start')starts.push(body.ticket)
   if(ask.op==='round.finish'){
     finishes.push({ask,body})
     trace.push([body.error??(body.repeat?'repeat':'ok'),body.now-starts.at(-1).issuedAt])
     if(kind==='committed'&&finishes.length===1&&body.ok)return r.abort('connectionreset')
   }else if(!body.ok)issues.push(body.error)
   return reply?r.fulfill({status:reply.status,json:body}):r.fulfill({response})
 })
 const boot=reload=>Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),reload?p.reload():p.goto(base)])
 const state=()=>p.evaluate(k=>{
   const j=JSON.parse(localStorage.getItem(k))
   return {save:j.save,scouts:j.solo.players.traveller.scouts,marker:j.lastSettlement,queue:j.unconfirmed??[]}
 },storage)

 const lobby=async()=>{
   if(!await id('play-room').count())await click('tab-Play')
   await see('play-room')
   await click('pick-'+game);await click('mode-'+mode)
 }
 const launch=async()=>{
   const count=starts.length
   await click('launch')
   await see({top:'top-left',perfect:'perfect-cta',lasso:'tile-0'}[game])
   assert.equal(starts.length,count+1)
   const t=starts.at(-1)
   assert.ok(t?.key&&t.mode===mode&&t.id===game&&t.locale===locale)
   return t
 }
 const observe=()=>rejected.or(id('results')).or(id('retry-finish')).or(id('finish-later')).first().waitFor()
 try{
   await p.addInitScript(s=>{
     if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,large:s,reduced:true,calm:true,sound:false,music:false}))
   },small)
   await boot(false)
   await see('navigation')
   if(small){
     await p.evaluate(k=>{
       const j=JSON.parse(localStorage.getItem(k))
       j.save.locale='sr'
       localStorage.setItem(k,JSON.stringify(j))
     },storage)
     await boot(true)
   }
   await lobby()
   const before=await state()
   assert.ok(before.save.settings.calm&&!before.save.rounds)
   const t=await launch(),entry=registry[game],d={...t,game},round=deal(entry,d,t.snapshot)
   const turns=game==='top'?topTurns(round):[]
   const miss=turns[0]?.winner?'ArrowLeft':'ArrowRight'
   if(game==='top'&&!local){
     // Elapsed between the choice event and removal of its reveal controls.
     // DOM mutation times approximate presentation and cannot date a display scan.
     await p.evaluate(()=>{
       let choice,shown
       const next=()=>document.querySelector('[data-testid="top-next"]')
       window.reveals=[]
       function press(e){
         if(!next()&&((e.type==='keydown'&&['ArrowLeft','ArrowRight'].includes(e.key))||
           e.target.closest?.('[data-testid="top-left"],[data-testid="top-right"]'))){
           choice=performance.now()
         }
       }
       document.addEventListener('keydown',press,true)
       document.addEventListener('click',press,true)
       new MutationObserver(()=>{
         const now=performance.now()
         if(next())shown??=now
         else if(shown!==undefined){
           window.reveals.push([choice===undefined?null:Math.round(now-choice),Math.round(now-shown)])
           shown=choice=undefined
         }
       }).observe(document.body,{childList:true,subtree:true})
     })
   }
   if(kind==='miss'){ // Send both key presses without a deliberate gap.
     await key(miss)
     await key('Enter')
   }else if(kind==='pointer'){
     await click(turns[0].winner?'top-left':'top-right')
     await click('top-next')
   }else if(kind==='repeat'){
     const correct=turns[0].winner?'top-right':'top-left'
     await id(correct).dblclick({delay:35})
     await see('top-next')
     await click('top-next')
     await see('top-left') // The next pair becomes interactive after the reveal.
     const arrow=turns[1].winner?'ArrowLeft':'ArrowRight'
     await key(arrow);await key(arrow)
     await click('top-next')
   }else if(game==='top'){
     if(kind==='expiry')clock=t.expiresAt+1
     if(kind==='committed')clock+=300
     await id(turns[0].winner?'top-left':'top-right').click({delay:160})
     await click('top-next')
   }else if(game==='perfect'){
     for(let i=0;i<3;i++){
       const score=id('perfect-craft-score'),cta='perfect-cta'
       await score.waitFor({state:'hidden'})
       const pad=p.locator('[data-testid=circle-pad],[data-testid=slice-pad]').first()
       if(await pad.count()){
         // The same keyboard stroke works with touch emulation and a mouse.
         await pad.click({trial:true})
         await pad.focus()
         const arc=await id('circle-pad').count()
         if(arc)await pad.press('ArrowRight',{delay:20})
         else {
           // A floating tile need not cross the centre of the slate. Start at
           // its left margin and traverse the midpoint of its visible height.
           const test=effectiveTests(round,true)[i]
           assert.equal(test.kind,'slice')
           const ys=test.vertices.map(v=>v.y)
           const y=sliceOffset(test,round).y+(Math.min(...ys)+Math.max(...ys))/2
           const rows=Math.round((y-.5)/.05)
           for(let j=0;j<4;j++)await key('ArrowLeft')
           for(let j=0;j<Math.abs(rows);j++)await key(rows<0?'ArrowUp':'ArrowDown')
         }
         await pad.press('Space',{delay:15})
         if(arc){
           let x=0,y=0
           for(let i=1;i<=32;i++){
             const a=i*Math.PI/16
             const u=Math.round(6-6*Math.cos(a)),v=Math.round(6*Math.sin(a))
             while(x!==u){await key(x<u?'ArrowRight':'ArrowLeft');x+=Math.sign(u-x)}
             while(y!==v){await key(y<v?'ArrowDown':'ArrowUp');y+=Math.sign(v-y)}
           }
         }else for(let j=0;j<20;j++)await key('ArrowRight')
         await pad.press('Space',{delay:15})
       }else{
         const watch=await id('stopwatch-touch').count(),color=await id('color-target').count()
         await click(cta)
         if(watch)await p.waitForFunction(()=>/0[.,][3-9]/.test(document.querySelector('[data-testid=stopwatch-readout]')?.textContent||''))
         if(watch||color)await click(cta)
       }
       await score.waitFor()
       await click(cta)
     }
   }else if(game==='lasso'){
     for(const g of round.groups){
       for(const i of g.members){
         const tile=id('tile-'+i)
         await tile.and(p.locator(':not([aria-disabled=true])')).waitFor()
         await tile.click()
         await tile.and(p.locator('[aria-pressed=true]')).waitFor()
       }
       await click('lasso-pull')
       await id('lasso-pull').and(p.locator('[aria-disabled=true]')).or(id('results')).or(id('retry-finish')).or(id('lasso-continue')).first().waitFor()
     }
     if(!round.timed)await click('lasso-continue')
   }
   await observe()
   if(game==='top'&&!local){
     const reveals=await p.evaluate(()=>window.reveals)
     trace.push(['reveal',...reveals.map(pair=>pair.join('/'))])
     if(!baseline){
       assert.equal(reveals.length,kind==='repeat'?2:1)
       for(const [press] of reveals)assert.ok(press>=155,'comparison advanced before its hold elapsed')
     }
   }
   if(await rejected.count()){
     trace.push('local')
     await shot('local')
     assert.equal(finishes.length,0)
     assert.ok(same(await state(),before))
     await exit.click()
     await see('play-room')
     await boot(true)
     assert.equal(status.state,'started')
     await lobby()
     assert.ok((await launch()).key===t.key,'Daily ticket changed')
     await id(turns[0].winner?'top-left':'top-right').click({delay:180})
     await click('top-next')
     await observe()
   }
   assert.equal(finishes.length,1)
   const first=finishes[0]
   assert.ok(first.ask.key===t.key)
   if(game==='top')assert.deepEqual(first.ask.moves.picks,kind==='repeat'?[turns[0].winner,1-turns[1].winner]:[1-turns[0].winner])
   if(['overdue','committed'].includes(kind)){
     const pending=await state()
     assert.equal(pending.queue.length,1)
     assert.ok(same({...pending,queue:[]},before))
     clock=t.expiresAt+1
     await boot(true)
     await see('recover-finish')
     assert.equal(finishes.length,1)
     await click('retry-finish')
     await observe()
     assert.equal(finishes.length,2)
     assert.ok(same(finishes[1].ask,first.ask))
   }
   if(expiry){
     assert.equal(finishes.at(-1).body.error,'expired')
     if(!baseline){
       await see('finish-ended')
       await p.getByText(small?'Рунда је истекла':'Round expired',{exact:true}).waitFor()
     }
     await shot('expired')
     if(!baseline){
       const box=await id('finish-later').boundingBox()
       assert.ok(box&&box.height>=44&&box.y>=0&&box.y+box.height<=p.viewportSize().height,'terminal Back off screen')
     }
     assert.ok(same(await state(),before))
     if(await id('retry-finish').count()){
       trace.push('expired-retry-visible')
       assert.ok(baseline,'expired ticket offered Retry')
       const count=finishes.length
       const sent=p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='round.finish')
       await click('retry-finish')
       await sent
       await see('finish-later')
       assert.equal(finishes.length,count+1)
       assert.equal(finishes.at(-1).body.error,'expired')
       assert.ok(same(await state(),before))
       await shot('expired-again')
     }
     const sentCount=finishes.length
     await click('finish-later')
     await see('play-room')
     assert.equal(await id('resume-finish').count(),0)
     await boot(true)
     assert.equal(status.state,'done')
     assert.equal(status.score,undefined)
     await lobby()
     assert.ok(same(await state(),before))
     assert.equal(await id('resume-finish').count(),0)
     assert.equal(finishes.length,sentCount)
     await click('launch')
     await see('top-left')
     assert.equal(starts.at(-1).mode,'endless','expired Daily did not lead to Endless')
     await click('top-back')
     await see('play-room')
     assert.ok(same(await state(),before))
   }else{
     if(!first.body?.ok){
       assert.equal(first.body?.error,kind==='later'?undefined:'too_fast')
       await shot('verify')
       const pending=await state()
       assert.ok(same({...pending,queue:[]},before))
       assert.ok(pending.queue.length===1&&pending.queue[0].ticket.key===t.key&&same(pending.queue[0].moves,first.ask.moves))
       if(kind==='later'||game==='lasso'){
         const issued=starts.length
         await click('finish-later')
         await see('resume-finish')
         await boot(true)
         await see('recover-finish')
         await click('finish-later')
         if(kind==='later'){
           await lobby()
           await click('launch')
         }else await click('resume-finish')
         assert.equal(starts.length,issued)
         await see('recover-finish')
         assert.ok(same(await state(),pending))
         assert.equal(finishes.length,1)
       }
       await id('retry-finish').click({delay:220})
       await see('results')
       assert.equal(finishes.length,2)
       assert.ok(same(finishes[1].ask,first.ask),'changed retry')
     }
     const body=finishes.at(-1).body
     assert.ok(body.ok&&!!body.repeat===(kind==='committed'))
     if(body.repeat){
       assert.equal(body.elapsedMs,first.body.elapsedMs)
       assert.equal(body.score,first.body.score)
     }
     const plugin=pluginOf(entry,d)
     const input={round,moves:first.ask.moves,elapsedMs:body.elapsedMs}
     assert.ok(plugin.validate(input))
     assert.equal(plugin.score(input),body.score)
     if(game==='top'){
       assert.equal(body.score,kind==='repeat'?10:0)
       if(!baseline)assert.ok(!trace.some(event=>event[0]==='too_fast'),'rapid Top That still reached host too early')
     }
     await p.waitForFunction(v=>document.querySelector('[data-testid=result-score]')?.textContent===String(v),body.score)
     await shot('result')
     const after=await state(),s=after.save
     assert.ok(after.marker===t.key&&!after.queue.length)
     assert.equal(s.history.length,1)
     assert.equal(s.history[0].score,body.score)
     assert.equal(s.history[0].ms,body.elapsedMs)
     assert.equal(s.rounds,1)
     assert.equal(s.stats[game].count,1)
     assert.ok(s.history[0].game===game&&s.history[0].mode===mode&&s.history[0].seed===t.seed)
     assert.deepEqual(s.owned,before.save.owned)
     assert.equal(s.xp,before.save.xp+10+Math.ceil(body.score*.6))
     assert.equal(s.scouts,before.save.scouts+1)
     assert.equal(after.scouts,before.scouts+1)
     if(daily)assert.equal(s.daily[t.day+'/'+game],body.score)
     const count=finishes.length
     assert.equal(starts.length,trace.includes('local')?2:1)
     await boot(true)
     if(daily){
       assert.equal(status.state,'done')
       assert.equal(status.score,body.score)
     }
     await lobby()
     assert.equal(await id('resume-finish').count(),0)
     assert.ok(same(await state(),after))
     assert.equal(finishes.length,count)
   }
   if(!baseline)assert.ok(!trace.includes('local'),'fast action reached local rejection')
   assert.deepEqual(issues,[])
   console.log(tag,'PASS',trace)
 }catch(e){
   console.error(tag,trace,issues,e.message.split('\n')[0],e.stack.match(/quick-turns.mjs:\d+/)?.[0])
   await shot('failure')
   process.exitCode=1
 }finally{await c.close()}
}
for(const engine of engines){
 const b=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{for(const name of selected)await exercise(b,name)}
 finally{await b.close()}
}
