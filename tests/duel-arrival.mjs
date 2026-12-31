// UI-only guests. Never emit URLs, guest IDs, tickets, payloads or raw Playwright errors.
import assert from 'node:assert/strict'
import {isDeepStrictEqual as same} from 'node:util'
import {webkit} from 'playwright'
import {createLocal} from '../server/local.ts'
import {mkdir,writeFile} from 'node:fs/promises'
const base=process.env.GAME_URL??'http://127.0.0.1:8484/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Expected numeric loopback host with a port and trailing slash')
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'),'Choose --before or --strict')
const out='.cache/quality/mesa/duel-arrival/'+new URL(base).port+(before?'-before/':'-strict/')
const storage='witlands.journey.2'
const check=(value,label)=>{if(!value)throw Object.assign(Error(label),{label})}
await mkdir(out,{recursive:true})

async function exercise(browser,locale){
 const small=locale==='sr',tag='webkit-'+locale,local=createLocal()
 const held=Promise.withResolvers(),release=Promise.withResolvers()
 let probing=false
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
   const see=k=>id(k).waitFor(),click=k=>id(k).click()
   const x={id,see,click,p,seat,finishes:[],starts:[],views:[],joins:0}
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
     if(url.origin+'/'!==base)return route.abort()
     if(req.method()==='GET')return route.continue()
     if(url.pathname!=='/_play')return route.abort()
     const ask=req.postDataJSON()
     if(ask.op==='round.finish'){
       x.finishes.push(ask)
       if(!seat)return route.abort('connectionreset')
     }
     if(ask.op==='duel.join')x.joins++
     const {body,status}=await local.call('00000000-0000-4000-8000-00000000000'+seat,ask)
     if(ask.op==='hello'){
       if(x.guest&&body.user!==x.guest)errors.push('guest changed')
       x.guest=body.user
     }
     if(body.duel)x.views.push(body.duel)
     if(body.ticket&&ask.op==='duel.start')x.starts.push(body.ticket)
     if(probing&&!seat&&ask.op==='duel.state'&&body.duel?.id===duel){
       held.resolve()
       await release.promise
     }
     await route.fulfill({status,json:body}).catch(()=>{})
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
   await x.click('duel-ready')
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

 // Four identical animation frames, measuring the actual target and the old centre.
 async function measure(p,point){
   return p.evaluate(async point=>{
     await document.fonts.ready
     const button=document.querySelector('[data-testid=duel-join]')
     let prev='',stable=0
     for(let i=0;i<120;i++){
       await new Promise(requestAnimationFrame)
       const {x,y,width,height}=button.getBoundingClientRect()
       const rect=[x,y,width,height],key=rect.join()
       stable=key===prev?stable+1:1
       if(stable===4){
         const center=[Math.round(x+width/2),Math.round(y+height/2)]
         const hits=button.contains(document.elementFromPoint(...(point||center)))
         return {rect,center,hits,fonts:document.fonts.status,loads:window.fontLoads}
       }
       prev=key
     }
     throw Error('unstable')
   },point)
 }

 try{
   const a=await player(0),b=await player(1)
   await a.load(root)
   await a.id('drop').click({timeout:20000})
   await a.see('map')
   stage='create'
   await playMenu(a)
   await a.click('duel-live')
   await a.see('duel-code')
   code=await a.id('duel-code').innerText()
   duel=a.views[0].id
   stage='join'
   await b.load(invitation())
   await b.join()
   check(a.guest&&b.guest&&a.guest!==b.guest,'guest isolation')
   stage='rival'
   await Promise.all([a,b].map(openRound))
   await lock(b)
   await b.see('duel-me')
   await adjust(a)
   await lock(a)
   await a.see('retry-finish')
   const pending=await a.state()
   check(pending.queue.length===1&&pending.queue[0].ticket.key===a.starts[0].key,'pending')
   stage='defer'
   await a.load()
   await a.see('recover-finish')
   await a.click('finish-later')
   await a.id('retry-finish').waitFor({state:'hidden'})
   const p=a.p
   await p.addInitScript(()=>{
     window.events=[]
     window.fontLoads=0
     document.fonts.addEventListener('loadingdone',()=>window.fontLoads++)
     for(const type of ['pointerdown','pointerup','pointercancel','click']){
       document.addEventListener(type,e=>{
         const target=e.target.closest('[data-testid]')?.dataset.testid
         const name=['duel-join','friends','duels'].includes(target)?target:'other'
         window.events.push(type+' '+name)
       },true)
     }
   })
   stage='hold recent'
   probing=true
   await a.load(invitation())
   await a.see('duel-entry')
   check(await a.id('duel-entry').inputValue()===code,'prefill')
   let timeout
   try{
     await Promise.race([held.promise,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error()),6000)})])
   }finally{clearTimeout(timeout)}
   const first=await measure(p)
   check(first.hits,'first hit')
   await a.shot('held')
   stage='release recent'
   await p.mouse.move(...first.center)
   await p.mouse.down()
   probing=false
   release.resolve()
   await p.getByText(code,{exact:false}).first().waitFor()
   const last=await measure(p,first.center)
   await a.shot('settled')
   await p.mouse.up()
   const events=await p.evaluate(()=>window.events)
   const hit=events.includes('click duel-join')
   console.log(tag,JSON.stringify({first,last,events}))
   if(!hit){
     await a.shot('released')
     check(a.joins===0,'unexpected join')
     await p.touchscreen.tap(...last.center)
   }
   stage='resume'
   await a.see('duel-resume')
   check(a.joins===1&&a.starts.length===1&&a.finishes.length===1&&same(await a.state(),pending),'resume invariant')
   check(!errors.length,'browser or session')
   await a.click('duel-resume')
   await a.see('retry-finish')
   const dy=last.rect[1]-first.rect[1]
   await writeFile(out+tag+'.json',JSON.stringify({first,last,events,dy,joins:a.joins,resumed:true},null,2))
   return {dy,hit,inside:last.hits}
 }catch(e){
   throw Error(tag+' '+stage+' '+(e.label??e.name))
 }finally{
   release.resolve()
   for(const ctx of contexts)await ctx.close()
 }
}
const browser=await webkit.launch()
try{
 const results=[]
 for(const lang of ['sr','en'])results.push(await exercise(browser,lang))
 if(before)assert.ok(results.some(r=>!r.hit&&!r.inside),'expected a missed press')
 else assert.ok(results.every(r=>r.hit&&r.inside&&Math.abs(r.dy)<1),'Join shifted or missed')
}finally{await browser.close()}
