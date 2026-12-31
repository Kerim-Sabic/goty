// UI-only guests. Never emit URLs, guest IDs, tickets, payloads or raw Playwright errors.
import assert from 'node:assert/strict'
import {isDeepStrictEqual as same} from 'node:util'
import {chromium,webkit} from 'playwright'
import {replayScale} from '../packages/game-core/scaleRevision.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8434/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Expected numeric loopback host with a port and trailing slash')
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'),'Choose --before or --strict')
const out='.cache/quality/mesa/duel/'+new URL(base).port+(before?'-before/':'-strict/')
const cases=['normal','request','reply','sync-request','sync-reply']
const selected=process.env.CASES?.split(',')??cases
assert.ok(selected.every(k=>cases.includes(k)))
const engines=[chromium,webkit].filter(e=>!process.env.ENGINE||e.name()===process.env.ENGINE)
assert.ok(engines.length)
const storage='witlands.journey.2'
const check=(value,label)=>{if(!value)throw Object.assign(Error(label),{label})}

async function exercise(browser,name){
 const small=browser.browserType()===webkit,locale=small?'sr':'en',sync=name.startsWith('sync-')
 const loss=name.replace('sync-',''),tag=browser.browserType().name()+'-'+name
 const contexts=[],errors=[]
 let code,duel,stage='boot'
 const root=base+(small?'?large=1':'')
 const invitation=()=>base+'?duel='+encodeURIComponent(code)+(small?'&large=1':'')
 async function player(seat){
   const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
     serviceWorkers:'block',locale:small?'sr-RS':'en-US',hasTouch:true,isMobile:true,reducedMotion:'reduce'})
   contexts.push(ctx)
   const p=await ctx.newPage()
   p.setDefaultTimeout(12000)
   const id=k=>p.getByTestId(k)
   const interact=async(k,action)=>{
     try{await action(id(k))}
     catch(e){
       // Only fixed control names and counts. Invitations and tickets are private.
       const controls=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-testid]'))
         .map(el=>el.getAttribute('data-testid')).filter(k=>/^(duels|duel-(entry|join|resume|start|me|ready|again)|guess|recover-finish|retry-finish|navigation|finish-later)$/.test(k))).catch(()=>[])
       const probe=await id(k).evaluate(el=>{
         const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
         return [b.x,b.y,b.width,b.height].map(Math.round).concat([el.getAttribute('aria-disabled')==='true',!!hit&&el.contains(hit)])
       }).catch(()=>null)
       if(code)await x.shot('stalled').catch(()=>{})
       console.error(tag,'seat',seat,'expected',k,'visible screen controls',controls.join(','),probe,'issues',x.starts.length,'finishes',x.finishes.length)
       throw e
     }
   }
   const see=k=>interact(k,el=>el.waitFor()),click=k=>interact(k,el=>el.click())
   const x={id,see,click,p,seat,finishes:[],starts:[],views:[],hellos:0}
   x.state=()=>p.evaluate(k=>{
     const j=JSON.parse(localStorage.getItem(k))
     return {save:j.save,solo:j.solo.players.traveller.scouts,marker:j.lastSettlement,queue:j.unconfirmed??[]}
   },storage)
   x.shot=async label=>{
     await p.evaluate(()=>document.fonts.ready.then(()=>{}))
     await p.screenshot({path:out+tag+'-'+label+'.png',mask:[
       id('duel-code'),id('duel-entry'),p.getByText(code,{exact:false})]})
   }
   x.load=async url=>{
     const ready=p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status')
     await Promise.all([ready,url?p.goto(url):p.reload()])
   }
   x.join=async(expected='duel-me')=>{
     await see('duel-entry')
     check(await id('duel-entry').inputValue()===code,'invite missing')
     await click('duel-join')
     await see(expected)
   }
   p.on('pageerror',()=>errors.push('page'))
   await ctx.routeWebSocket('**/*',socket=>{socket.close();errors.push('socket')})
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url())
     if(url.origin+'/'!==base){errors.push('origin');return route.abort()}
     if(req.method()==='GET')return route.continue()
     if(url.pathname!=='/_play'){errors.push('endpoint');return route.abort()}
     const ask=req.postDataJSON()
     if(!['hello','look.set','daily.status','sync','duel.create','duel.join','duel.state',
       'duel.ready','duel.start','duel.progress','round.finish'].includes(ask.op)){
       errors.push('unexpected action');return route.abort()
     }
     const finish=ask.op==='round.finish'
     const interrupt=finish&&seat===0&&!x.finishes.length&&loss!=='normal'
     if(finish){
       if(ask.key!==x.starts[0]?.key||x.finishes.length&&!same(x.finishes[0].ask,ask)){
         errors.push('wrong submission');return route.abort()
       }
       x.finishes.push({ask})
       if(interrupt&&loss==='request')return route.abort('connectionreset')
     }
     // Only forward requests initiated by the actual UI. No generated tickets or scores.
     let response,body
     try{
       response=await route.fetch({maxRedirects:0,maxRetries:0})
       body=await response.json()
     }catch{
       // Closing a context cancels in-flight status reads. A live transport
       // failure remains a test failure and must not print private URLs.
       if(!p.isClosed()){errors.push('transport');await route.abort().catch(()=>{})}
       return
     }
     if(!body.ok||response.status()!==200)errors.push('unsuccessful reply')
     if(ask.op==='hello'){
       if(!body.user||x.guest&&x.guest!==body.user)errors.push('identity changed')
       x.guest=body.user;x.hellos++
     }
     if(body.duel){
       const d=body.duel
       if(d.seat!==seat||d.sync!==sync||d.game!=='scale'||duel&&d.id!==duel)errors.push('wrong duel')
       x.views.push(d)
     }
     if(ask.op==='duel.start'&&body.ticket)x.starts.push(body.ticket)
     if(finish){
       x.finishes.at(-1).body=body
       if(interrupt&&loss==='reply'&&body.ok&&response.status()===200)return route.abort('connectionreset')
     }
     return route.fulfill({response})
   })
   return x
 }
 async function playMenu(x){
   await x.click('tab-Play')
   await x.see('play-room')
   await x.click('pick-scale')
   await x.click('mode-duel')
   await x.click('launch')
   await x.see('duel-entry')
 }
 async function openRound(x){
   if(sync)await x.click('duel-ready')
   else await x.click('duel-start')
   await x.see('guess')
   const t=x.starts[0]
   check(t?.key&&t.kind==='duel'&&t.mode==='duel'&&t.duel===duel&&t.id==='scale'&&t.locale===locale,'ticket')
   x.pre=await x.state()
   assert.equal(x.pre.queue.length,0)
   x.initial=await x.id('guess').innerText()
 }
 async function adjust(x){
   const rail=x.id('ruler')
   const value=Number(await rail.getAttribute('aria-valuenow'))
   const max=Number(await rail.getAttribute('aria-valuemax'))
   await x.click(value>=max?'size-minus':'size-plus')
   await x.p.waitForFunction(v=>document.querySelector('[data-testid=guess]')?.textContent!==v,x.initial)
   return x.id('guess').innerText()
 }
 async function lock(x){
   await x.id('drop').click({delay:290})
 }
 async function progress(x){
   const response=x.finishes.at(-1).body,ticket=x.starts[0]
   check(response?.ok&&response.duel?.me.done,'not settled')
   const {score,elapsedMs}=response
   const replay=replayScale(ticket,x.finishes[0].ask.moves,elapsedMs)
   check(replay.ok&&replay.score===score,'replay mismatch')
   const {save:b,solo}=x.pre
   await x.p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n+1,[storage,b.rounds])
   const after=await x.state(),s=after.save,h=s.history[0],old=b.stats.scale
   check(after.marker===ticket.key&&!after.queue.length,'wrong marker or pending')
   assert.equal(s.history.length,b.history.length+1)
   check(same(s.history.slice(1),b.history),'changed earlier history')
   check(h.mode==='duel'&&h.game==='scale'&&h.seed===ticket.seed&&h.score===score&&h.ms===elapsedMs,'history mismatch')
   assert.equal(s.xp,b.xp+10+Math.ceil(score*.6))
   assert.equal(s.stats.scale.count,(old?.count??0)+1)
   assert.equal(s.stats.scale.total,(old?.total??0)+score)
   assert.equal(s.scouts,b.scouts+1)
   assert.equal(after.solo,solo+1)
   check(same(b.daily,s.daily)&&same(b.owned,s.owned),'unrelated changes')
   return after
 }
 async function board(x,answers){
   await x.see('duel-again')
   const view=x.views.findLast(d=>d.state==='done')
   check(view?.me.done&&view.rival?.done,'incomplete duel')
   const [a,b]=answers
   const winner=a.score!==b.score?(a.score>b.score?0:1):a.elapsedMs===b.elapsedMs?'draw':a.elapsedMs<b.elapsedMs?0:1
   assert.equal(view.winner,winner)
   for(const [role,seat] of [['me',x.seat],['rival',1-x.seat]]){
     const {score,elapsedMs}=answers[seat]
     assert.equal(view[role].score,score)
     assert.equal(view[role].ms,elapsedMs)
     const label=x.id('duel-'+role)
     assert.equal(await label.innerText(),String(score))
     const time=(elapsedMs/1000).toFixed(3).replace('.',small?',':'.')+(small?' с':' s')
     check((await label.locator('..').innerText()).includes(time),'displayed time')
   }
   assert.equal(await x.id('duel-start').count(),0)
 }

 try{
   const a=await player(0),b=await player(1)
   await a.load(root)
   await a.id('drop').click({timeout:20000})
   await a.see('map')
   stage='create'
   await playMenu(a)
   await a.click(sync?'duel-live':'duel-later')
   await a.see('duel-code')
   code=await a.id('duel-code').innerText()
   duel=a.views[0].id
   stage='join'
   await b.load(invitation())
   await b.join()
   check(a.guest&&b.guest&&a.guest!==b.guest,'guest isolation')
   stage='rival'
   if(sync)await Promise.all([a,b].map(openRound))
   else await openRound(b)
   await lock(b)
   await b.see('duel-me')
   const savedB=await progress(b)
   stage='owner'
   if(!sync)await openRound(a)
   const t=a.starts[0],u=b.starts[0]
   check(t.seed===u.seed&&t.key!==u.key&&a.initial===b.initial,'pair')
   check(sync?t.issuedAt===u.issuedAt:t.target===b.finishes[0].body.score,'start conditions')
   const chosen=await adjust(a)
   check(chosen!==a.initial,'unchanged')
   await lock(a)
   if(loss!=='normal'){
     stage='interruption'
     await a.see('retry-finish')
     await a.shot('lost')
     assert.equal(a.finishes.length,1)
     const first=a.finishes[0]
     assert.equal(!!first.body,loss==='reply')
     const pending=await a.state()
     check(same({...pending,queue:[]},a.pre),'premature credit')
     check(pending.queue.length===(before?0:1),'pending count')
     if(!before){
       const q=pending.queue[0]
       check(q.ticket.key===t.key&&q.ticket.duel===duel&&same(q.moves,first.ask.moves),'saved answer')
     }
     stage='reload'
     await a.load()
     if(before){
       await a.see('navigation')
       assert.equal(await a.id('retry-finish').count(),0)
       check(same(await a.state(),pending),'state on reload')
       stage='reopen'
       await a.load(invitation())
       await a.join(sync&&loss==='request'?'guess':'duel-me')
       if(loss==='request'){
         stage='manual reconstruction'
         if(!sync)await a.click('duel-start')
         await a.see('guess')
         check(a.starts[1]?.key===t.key,'reissued ticket')
         check(await a.id('guess').innerText()===a.initial,'reset')
         check(await adjust(a)===chosen,'reconstruction')
         await lock(a)
       }
     }else{
       await a.see('recover-finish')
       assert.equal(await a.id('drop').count(),0)
       await a.see('retry-finish')
       check(same(await a.state(),pending),'lost pending')
       await a.shot('recover')
       if(loss==='request'||sync){
         stage='later'
         await a.click('finish-later')
         await a.id('retry-finish').waitFor({state:'hidden'})
         if(sync){
           // An incoming invitation has priority over a generic boot prompt.
           // On a live race, rejoining must not restart the timer or the puzzle.
           stage='invite after deferral'
           await a.load(invitation())
           stage='rejoin after deferral'
           await a.join('duel-resume')
           await a.shot('return')
           check(await a.id('guess').count()===0&&a.starts.length===1,'dealt again')
           await a.click('duel-resume')
         }else await a.load(root)
         await a.see('recover-finish')
         check(same(await a.state(),pending),'lost after later')
       }
       stage='retry'
       assert.equal(a.finishes.length,1)
       await a.click('retry-finish')
       await a.see('duel-again')
       const retry=a.finishes[1]?.body
       check(retry?.ok&&!!retry.repeat===(loss==='reply'),'retry')
       if(first.body)check(retry.elapsedMs===first.body.elapsedMs&&retry.score===first.body.score,'changed verdict')
     }
   }
   stage='settlement'
   const gap=before&&loss==='reply'
   await a.see('duel-again')
   const savedA=gap?a.pre:await progress(a)
   const [left,right]=[a,b].map(x=>x.finishes[0].ask.moves.guess)
   check(Number.isFinite(left)&&Number.isFinite(right)&&left!==right,'distinct guesses')
   if(!a.finishes[0].body)check(!a.finishes[1].body.repeat,'unexpected replay')
   const answers=[a.finishes.at(-1).body,b.finishes[0].body]
   stage='boards'
   await Promise.all([a,b].map(x=>board(x,answers)))
   await a.shot('final')
   await b.shot('rival')
   stage='revisit'
   for(const x of [a,b]){
     const expected=x===a?savedA:savedB
     check(same(await x.state(),expected),'progress on board')
     x.views=[]
     await x.load(invitation())
     await x.join()
     await board(x,answers)
     check(same(await x.state(),expected),'progress on invite')
     x.views=[]
     await x.load()
     await x.join()
     await board(x,answers)
     check(same(await x.state(),expected),'progress after revisit')
     check(x.hellos>=3,'identity continuity')
     assert.equal(await x.id('retry-finish').count(),0)
   }
   assert.equal(a.finishes.length,loss==='normal'||gap?1:2)
   assert.equal(a.starts.length,before&&loss==='request'?2:1)
   assert.equal(b.starts.length,1)
   assert.equal(b.finishes.length,1)
   assert.equal(errors.length,0)
   console.log(tag,gap?'missing credit':before&&loss==='request'?'manual re-entry':'settled',
     answers.map(({score,elapsedMs})=>[score,elapsedMs]),'XP',savedA.save.xp-a.pre.save.xp,savedB.save.xp-b.pre.save.xp)
 }catch(e){
   console.error(tag,stage,e.label??e.name,e.stack?.match(/duel-return.mjs:\d+/)?.[0],errors[0]??'')
   process.exitCode=1
 }finally{await Promise.all(contexts.map(c=>c.close()))}
}
for(const engine of engines){
 const browser=await engine.launch()
 try{for(const name of selected)await exercise(browser,name)}
 finally{await browser.close()}
}
