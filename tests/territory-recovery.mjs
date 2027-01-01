// Interrupt only the browser's atlas requests. The local game, clock and saves are real.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const base=process.env.GAME_URL??'http://127.0.0.1:8571/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base),'numeric loopback only')
const root=new URL(base),mode=process.argv[2]?.slice(2)
assert(process.argv.length===3&&['--before','--strict'].includes(process.argv[2]))
const dir='.cache/quality/nabke/territory-recovery/'+root.port+'-'+mode+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const storage='witlands.journey.2'

// Use the screen transform and clipping ancestors. Layout width alone hides camera scaling.
function measure(e){
 const r=e.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2
 let left=0,right=innerWidth,top=0,bottom=innerHeight
 for(let t=e.parentElement;t;t=t.parentElement){
   const b=t.getBoundingClientRect(),style=getComputedStyle(t)
   if(style.overflowX!=='visible'){left=Math.max(left,b.left);right=Math.min(right,b.right)}
   if(style.overflowY!=='visible'){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)}
 }
 const el=[...e.querySelectorAll('div')].find(n=>!n.children.length&&n.textContent.trim())??e
 const scale=r.width/e.offsetWidth
 const hit=document.elementFromPoint(cx,cy)
 return {rect:[r.x,r.y,r.width,r.height].map(Math.round),center:[cx,cy],
   font:Math.round(parseFloat(getComputedStyle(el).fontSize)*scale*10)/10,
   fits:r.left>=left-1&&r.right<=right+1&&r.top>=top-1&&r.bottom<=bottom+1,
   hit:e.contains(hit),under:hit?.closest('[data-testid]')?.dataset.testid,
   disabled:e.getAttribute('aria-disabled')==='true'}
}
async function run(browser,locale,count){
 const sr=locale==='sr',viewport=sr?{width:568,height:234}:{width:390,height:844}
 const tag=browser.browserType().name()+'-'+locale+'-'+count
 const row={tag,viewport,issues:[],views:{},faults:[],taps:[],connected:false}
 const check=(ok,what)=>{if(!ok&&!row.issues.includes(what))row.issues.push(what)}
 const ctx=await browser.newContext({viewport,locale:sr?'sr-RS':'en-US',hasTouch:true,isMobile:true,
   colorScheme:sr?'dark':'light',serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(5500)
 const id=k=>p.getByTestId(k)
 const shot=k=>p.screenshot({path:dir+'/'+tag+'-'+k+'.png'})
 const frames=(count=4)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),count)
 // Allow the 265 ms recenter animation to finish before sampling the painted board.
 const settle=()=>p.waitForTimeout(375)
 let phase='init',fault
 const tap=async k=>{
   phase=k
   const e=id(k)
   await e.waitFor()
   await frames()
   let b=await e.evaluate(measure)
   if(!b.hit||!b.fits){
     await e.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}))
     await frames()
     b=await e.evaluate(measure)
   }
   assert(b.hit&&!b.disabled)
   row.taps.push(k)
   await p.touchscreen.tap(...b.center)
   await frames()
 }
 function hold(sheet){
   let release
   const gate=new Promise(done=>{release=done})
   const trace={sheet,held:0,failed:0,resumed:0}
   row.faults.push(trace)
   fault={gate,trace,release,online:false}
 }
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin){row.forbidden=true;return r.abort()}
   const f=fault
   if(req.method()==='GET'){
     if(f&&u.pathname.includes('/atlas/'+f.trace.sheet+'.')&&u.pathname.endsWith('.webp')){
       if(f.online){f.trace.resumed++;return r.continue()}
       f.trace.held++
       await f.gate
       f.trace.failed++
       return r.abort('failed')
     }
     return r.continue()
   }
   if(req.method()!=='POST'||u.pathname!=='/_play'){row.forbidden=true;return r.abort()}
   const {op}=req.postDataJSON()
   if(['daily.status','sync','look.set'].includes(op))return r.continue()
   if(op!=='hello'){row.forbidden=true;return r.abort()}
   const res=await r.fetch({maxRedirects:0}),reply=await res.json()
   row.connected=!!(res.ok()&&reply.ok&&reply.user)
   await r.fulfill({response:res})
 })
 p.on('pageerror',()=>{row.scriptError=true})
 const plots=p.locator('[data-testid^="plot-"]')
 const board=()=>id('war-board').evaluate(measure)
 async function view(label,retry=false){
   phase=label
   const el=id(retry?'island-retry':'island-loading')
   await el.waitFor({state:'attached'})
   await frames()
   const b=await el.evaluate(measure)
   const s=row.views[label]={...b,board:(await board()).rect,text:await el.innerText(),plots:await plots.count(),
     action:await id('attack').getAttribute('aria-disabled')}
   await shot(label)
   const expected=retry?(sr?'Учитај острво поново':'Reload island'):(sr?'Учитавање острва…':'Loading island…')
   check(s.text.trim()===expected,label+' copy')
   assert.equal(s.plots,0)
   check(s.action==='true',label+' action enabled')
   const [x,y,w,h]=s.rect
   // The title, mode buttons, lower action and split panel can obscure an in-bounds rect.
   check(s.fits&&x>=0&&x+w<=(sr?268:390)&&y>=(sr?44:150)&&y+h<=(sr?234:640),label+' clipped')
   check(s.font>=14,label+' small type')
   if(retry){
     check(s.hit&&!s.disabled,label+' unreachable')
     check(w>=44&&h>=44,label+' small target')
   }
   return s
 }
 // No snapshots of user identifiers, cookies or ticket data.
 const read=()=>p.evaluate(k=>{
   const {save,realm,solo,territory}=JSON.parse(localStorage.getItem(k))
   const w=save.crew==null?solo:realm
   const me=w.players.traveller
   const {locale,rounds,history,xp,scouts,owned,heroSkins,opened,role,skin,crew,world}=save
   return {territory,world,board:w.tiles.length,crew,locale,large:new URL(location.href).searchParams.has('large')||save.settings.large,
     personal:{rounds,entries:history.length,xp,scouts,owned,heroSkins,opened,role,skin},
     reserves:{soloScouts:solo.players.traveller.scouts,banners:me.banners,scouts:me.scouts,gold:w.crews[me.crew].gold}}
 },storage)
 async function pan(){
   phase='pan'
   const from=await board()
   const x=sr?85:108,y=sr?115:385,dx=sr?125:175,dy=sr?73:155
   if(browser.browserType()===chromium){
     const cdp=await ctx.newCDPSession(p)
     const send=(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:
       [{x:x+i*dx/10,y:y+i*dy/10,id:1}]})
     await send('touchStart',0)
     for(let i=1;i<=10;i++)await send('touchMove',i)
     await send('touchEnd')
     await cdp.detach()
   }else{
     await p.mouse.move(x,y)
     await p.mouse.down()
     await p.mouse.move(x+dx,y+dy,{steps:10})
     await p.mouse.up()
   }
   await settle()
   const to=await board()
   row.pan={from:from.rect,to:to.rect}
   assert(Math.hypot(to.center[0]-from.center[0],to.center[1]-from.center[1])>20)
 }
 async function zoom(far){
   const initial=await board()
   await tap('overview')
   await settle()
   const end=await board()
   assert(far?end.rect[2]<initial.rect[2]/2:end.rect[2]>initial.rect[2]*2)
 }
 async function recover(stage,world,far){
   const slow=await view(stage+'-slow')
   assert(fault.trace.held>0&&fault.trace.failed===0)
   assert.equal((await read()).world,world)
   const expectedWidth=far?row.overview[2]:row.close[2]
   assert(Math.abs(slow.board[2]-expectedWidth)<=1)
   if(stage==='pan')assert.deepEqual(slow.board,row.pan.to)
   fault.release()
   let b=await view(stage+'-retry',true)
   assert(fault.trace.failed>0&&fault.trace.resumed===0)
   // Never scroll, force-click or dispatch a synthetic event to reach Retry.
   // If offscreen, diagnose, then use the actual camera toggle to complete the baseline.
   if(!b.hit&&!far){
     await zoom(true)
     far=true
     b=await view(stage+'-fallback',true)
   }
   phase=stage+' restore'
   assert(b.hit&&!b.disabled)
   fault.online=true
   row.taps.push('island-retry')
   await p.touchscreen.tap(...b.center)
   await id('plot-'+(count-1)).waitFor()
   await frames()
   assert.equal(await plots.count(),count)
   assert.equal(await id('island-retry').count()+await id('island-loading').count(),0)
   assert.equal(await plots.and(p.locator('[aria-pressed=true]')).count(),1)
   assert.notEqual(await id('attack').getAttribute('aria-disabled'),'true')
   assert(fault.trace.resumed>0)
   assert.deepEqual(await read(),{...row.before,world})
   fault.trace.restored=true
   await shot(stage+'-restored')
   return far
 }
 try{
   await p.goto(root.href+'?locale='+locale+(sr?'&large=1':''),{waitUntil:'domcontentloaded'})
   await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   hold('mist')
   if(count===169){
     await tap('tab-Crew')
     await tap('board-169')
     await tap('join')
   }else await tap('war-map')
   await id('war-board').waitFor()
   const before=row.before=await read()
   assert(before.territory&&before.world===1&&before.board===count&&before.locale===locale&&before.large===sr)
   assert(before.personal.rounds===1&&before.personal.entries===1&&before.personal.scouts===(count===91?1:0)&&before.reserves.soloScouts===1)
   assert.equal(count===91,before.crew==null)
   row.close=(await board()).rect
   if(await recover('entry',1,false))await zoom(false)
   await pan()
   hold('256-7')
   await tap('next-realm')
   if(!await recover('pan',2,false))await zoom(true)
   row.overview=(await board()).rect
   hold('256-3')
   await tap('next-realm')
   await recover('overview',3,true)
   await tap('islands')
   await id('plotNext').waitFor()
   await frames()
   row.after=await read()
   assert.deepEqual(row.after,{...before,world:3,territory:false})
   assert.equal(await plots.count(),14)
   assert.equal(await id('war-board').count(),0)
   await shot('island')
   row.complete=true
 }catch(e){
   row.error=phase+' '+e.name+' '+e.stack?.match(/territory-recovery\.mjs:(\d+)/)?.[1]
   await shot('error').catch(()=>{})
 }finally{
   fault?.release()
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.error??'done',row.issues.join(', '))
   rows.push(row)
   if(!row.complete||row.error||row.scriptError||row.forbidden||!row.connected||mode==='strict'&&row.issues.length)process.exitCode=1
 }
}
const rows=[]
await Promise.all([chromium,webkit].map(async type=>{
 const browser=await type.launch()
 try{for(const n of [91,169])await Promise.all(['sr','en'].map(l=>run(browser,l,n)))}
 finally{await browser.close()}
}))
const views=rows.flatMap(r=>Object.entries(r.views))
const retries=views.filter(([name])=>name.endsWith('-retry')).map(([,v])=>v)
const summary={
  completed:rows.filter(r=>r.complete).length,
  scenarios:retries.length,missedCenters:retries.filter(b=>!b.hit).length,
  undersized:retries.filter(b=>b.rect[3]<44||b.rect[2]<44).length,
  fallbacks:views.filter(([name])=>name.endsWith('-fallback')).length,
  restored:rows.reduce((n,r)=>n+r.faults.filter(t=>t.restored).length,0),
  withIssues:rows.filter(r=>r.issues.length).length,
}
console.log(summary)
await writeFile(dir+'/summary.json',JSON.stringify(summary,null,2))
assert.equal(new Set(rows.map(r=>r.tag)).size,8)
assert.equal(summary.completed,8)
assert.equal(summary.scenarios,24)
assert.equal(summary.restored,24)
