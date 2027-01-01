import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew,build,HOUR,costs} from '../packages/game-core/world.ts'
import {opponents} from '../packages/game-core/practice.ts'
import {translate} from '../src/words.ts'
import {fairText} from '../src/FairCopy.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8560/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base))
const root=new URL(base),mode=process.argv[2]?.slice(2)
const more=process.argv.includes('--languages')
assert(['before','strict'].includes(mode))
const dir='.cache/quality/nabke/crew-short/'+root.port+'-'+mode+'-'+Date.now()
console.log(dir)
await mkdir(dir,{recursive:true})
const storage='witlands.journey.2'

// Intersect the element with each scrolling parent and the real viewport.
function bounds(e){
 const r=e.getBoundingClientRect()
 let left=0,right=innerWidth,top=0,bottom=innerHeight
 const scroll=[]
 for(let t=e.parentElement;t;t=t.parentElement){
   const b=t.getBoundingClientRect(),s=getComputedStyle(t)
   if(s.overflowX!=='visible'){left=Math.max(left,b.left);right=Math.min(right,b.right)}
   if(s.overflowY!=='visible'){
     top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)
     if(t.scrollHeight>t.clientHeight+1)scroll.push([t.dataset.testid??'inner',t.scrollTop,t.scrollHeight-t.clientHeight])
   }
 }
 const cx=r.x+r.width/2,cy=r.y+r.height/2
 return {rect:[r.x,r.y,r.width,r.height].map(Math.round),scroll,center:[cx,cy],
   fits:r.x>=left-1&&r.right<=right+1&&r.y>=top-1&&r.bottom<=bottom+1,
   visible:Math.round(Math.max(0,Math.min(r.bottom,bottom)-Math.max(top,r.top))),
   selected:e.getAttribute('aria-pressed')==='true',disabled:e.getAttribute('aria-disabled')==='true',
   hit:e.contains(document.elementFromPoint(cx,cy))}
}

async function run(browser,locale,built){
 const sr=locale==='sr',large=sr||more
 const viewport=more?{width:550,height:234}:sr?{width:568,height:234}:{width:844,height:390}
 const tag=[browser.browserType().name(),locale,built?'built':'fresh'].join('-')
 const row={tag,viewport,views:{},issues:[],taps:[],connected:false}
 const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:true,
   locale,colorScheme:sr?'dark':'light',serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(5000)
 const id=k=>p.getByTestId(k)
 const button=text=>p.getByRole('button',{name:translate(locale,text),exact:true})
 const check=(ok,msg)=>{if(!ok&&!row.issues.includes(msg))row.issues.push(msg)}
 const frames=(count=4)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),count)
 const shot=async (name,extra={})=>{
   await frames()
   const v=row.views[name]={}
   for(const k of ['tab-Map','tab-Crew','board-91','board-169','join','capital','building-market',
      'fair-open','fair-sheet','fair-back','fair-balance','fair-review','fair-confirm','fair-cancel']){
     if(await id(k).count())v[k]=await id(k).evaluate(bounds)
   }
   for(const [k,el] of Object.entries(extra))v[k]=await el.evaluate(bounds)
   await p.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
   return v
 }
 let phase='boot'
 const expose=async(k,el=id(k))=>{
   phase=k
   await el.waitFor()
   await frames()
   let b=await el.evaluate(bounds)
   if(!b.fits||!b.hit){
     await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}))
     await frames(7)
     b=await el.evaluate(bounds)
   }
   return b
 }
 const tap=async(k,el=id(k))=>{
   const b=await expose(k,el)
   row.taps.push({k,...b})
   assert.ok(b.hit&&!b.disabled)
   check(b.fits,k+' partly clipped at tap')
   await p.touchscreen.tap(...b.center)
   await frames()
 }
 const read=()=>p.evaluate(k=>{
   const {save,realm,solo,territory}=JSON.parse(localStorage.getItem(k)),m=realm??solo
   const team=m.crews[m.players.traveller.crew]
   return {crew:save.crew,small:m.small,territory,gold:team.gold,buildings:team.buildings,
     lights:m.lanterns?.count??0,stage:m.lanterns?.stage??0,
     personal:[save.rounds,save.history.length,save.xp,solo.players.traveller.scouts],
     scouts:save.scouts,activeScouts:m.players.traveller.scouts}
 },storage)
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin)return r.abort()
   // The separate personal fixture uses the same offline host marker removal as lantern-personal.
   if(built&&req.resourceType()==='document'&&req.method()==='GET'){
     const res=await r.fetch({maxRedirects:0})
     return r.fulfill({response:res,body:(await res.text()).replace('<meta name="witlands-local" content="in-memory">','')})
   }
   if(req.method()==='GET')return r.continue()
   if(built||u.pathname!=='/_play'||req.method()!=='POST'){row.forbidden=true;return r.abort()}
   const {op}=req.postDataJSON()
   if(['daily.status','sync','look.set'].includes(op))return r.continue()
   if(op!=='hello'){row.forbidden=true;return r.abort()}
   const res=await r.fetch({maxRedirects:0}),reply=await res.json()
   row.connected=!!(res.ok()&&reply.ok&&reply.user)
   await r.fulfill({response:res})
 })
 p.on('pageerror',()=>{row.scriptError=true})
 try{
   if(built){
     const start=Date.UTC(2026,11,31),now=start+36*HOUR
     const save={...init(locale),started:true,chosen:true}
     Object.assign(save.settings,{sound:false,music:false,haptics:false,reduced:true,large})
     let solo=opponents(joinCrew(createWorld(319,true,start),'traveller',0,start),'traveller')
     for(const name of ['watchtower','road','harbor'])solo=build(solo,0,name,'scale',now)
     await p.addInitScript(([k,data])=>{
       if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(data))
     },[storage,{solo,save,territory:true,preview:{}}])
     await p.clock.setFixedTime(new Date(now))
     await p.goto(root.href)
     await id('navigation').waitFor()
     const close=button('Close replay')
     if(await close.isVisible())await tap('close',close)
   }else{
     await p.goto(root.href+'?locale='+locale+(large?'&large=1':''),{waitUntil:'domcontentloaded'})
     await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
     await tap('size-plus')
     await tap('drop')
     await id('plotNext').waitFor()
   }
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await frames(15)
   await tap('tab-Crew')
   await id('crew-content').waitFor()
   const entry=await shot('entry')
   const dock=(v,k)=>check(v['tab-Map'].hit&&v['tab-Map'].fits&&v['tab-Crew'].fits,k+' dock hidden')
   dock(entry,'entry')
   assert.ok(entry['tab-Crew'].selected)
   const before=row.before=await read()
   const red=button('Red Foxes')
   if(!built){
     assert.equal(before.personal[0],1)
     assert.equal(before.crew,null)
     check(entry['board-91'].fits&&entry['board-169'].fits,'map choices clipped')
     check(entry.join.fits,'join clipped')
     await tap('board-169')
     assert.equal(await id('board-169').getAttribute('aria-pressed'),'true')
     if(mode==='strict'){
       const all=await shot('large',{last:button('Sea Wolves')})
       check(all.last.fits&&all.last.hit&&all.join.fits,'expanded choices clipped')
     }
     await tap('board-91')
     assert.equal(await id('board-91').getAttribute('aria-pressed'),'true')
     await tap('red',red)
     assert.equal(await red.getAttribute('aria-pressed'),'true')
     const join=await id('join').getAttribute('aria-label')
     assert.equal(join,translate(locale,'Join Red Foxes'))
     await shot('choice',{red})
   }
   await tap('capital')
   await id('building-market').waitFor()
   const price=k=>button('Costs '+costs[k]+' gold')
   phase='capital-ready'
   const cap=await shot('capital',built?{}:{cost:price('watchtower')})
   dock(cap,'capital')
   if(!built){
     assert.equal(cap.cost.disabled,true)
     check(cap.cost.fits,'first cost hidden')
     await tap('building-market')
     const market=await shot('market',{cost:price('market')})
     assert.equal(market.cost.disabled,true)
     assert.ok(market['building-market'].selected)
     check(market.cost.fits,'market cost hidden')
     await price('market').evaluate(e=>e.scrollIntoView({block:'center'}))
     await frames(5)
     const reached=await shot('cost',{cost:price('market')})
     assert.ok(reached.cost.hit&&reached.cost.fits)
   }
   await tap('fair-open')
   await id('fair-stage-0').waitFor()
   await frames(12)
   const fair=await shot('fair')
   check(fair['fair-back'].fits&&fair['fair-back'].hit,'fair back hidden')
   check(fair['fair-sheet'].fits,'fair exceeds viewport')
   const back=async()=>{
     const b=await expose('fair-back')
     if(b.hit)await tap('fair-back')
     else{
       check(false,'back unreachable')
       row.dismissedOutside=true
       await p.touchscreen.tap(16,Math.round(viewport.height/2))
     }
     await id('fair-sheet').waitFor({state:'detached'})
   }
   if(built){
     assert.deepEqual(before.buildings,['watchtower','road','harbor'])
     assert.ok(before.gold>=50)
     assert.ok((await id('fair-sheet').innerText()).includes(fairText(locale,'personal')))
     const review=await expose('fair-review')
     const amount=await id('fair-review').innerText()
     assert.ok(amount.includes('50'))
     if(!review.hit){
       // Preserve only the observed compact baseline failure. No synthetic click.
       assert.ok(sr&&review.visible===0&&!review.scroll.length&&!review.disabled)
       row.blocked=true
       check(false,'review unreachable')
       await shot('blocked')
       await back()
       assert.deepEqual(await read(),before)
     }else{
       const ask=async name=>{
         await tap('fair-review')
         await p.locator('[data-testid=fair-confirm]:not([aria-disabled=true])').waitFor()
         const v=await shot(name)
         check(v['fair-sheet'].fits&&v['fair-cancel'].fits&&v['fair-confirm'].fits,'cut confirmation')
         const text=await id('fair-sheet').innerText()
         assert.ok(text.includes(before.gold+' → '+(before.gold-50)))
         assert.ok(text.includes(fairText(locale,'spend')))
       }
       await ask('review')
       if(mode==='strict'){
         await p.setViewportSize({width:320,height:568})
         await frames(8)
         assert.equal(await id('fair-confirm').count(),1)
         assert.deepEqual(await read(),before)
         await p.setViewportSize(viewport)
         await frames(8)
         const turned=await shot('turned')
         check(turned['fair-confirm'].fits&&turned['fair-cancel'].fits,'lost confirmation on rotation')
         assert.deepEqual(await read(),before)
       }
       await tap('fair-cancel')
       await id('fair-review').waitFor()
       assert.deepEqual(await read(),before)
       await ask('confirm')
       await tap('fair-confirm')
       await id('fair-stage-1').waitFor()
       await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).solo.lanterns?.count===1,storage)
       await id('fair-lit').waitFor()
       assert.equal(await id('fair-review').count(),0)
       await shot('lit')
       await back()
       assert.deepEqual(await read(),{...before,gold:before.gold-50,lights:1,stage:1})
     }
   }else{
     assert.equal(await id('fair-review').count(),0)
     assert.equal(await id('fair-note').innerText(),fairText(locale,'build'))
     const note=await expose('fair-note')
     check(note.fits,'build requirement unreachable')
     await back()
     assert.deepEqual(await read(),before)
   }
   await tap('tab-Map')
   await id('map').waitFor()
   await id(built?'war-board':'plotNext').waitFor()
   const map=await shot('return')
   assert.ok(map['tab-Map'].selected)
   if(!built){
     await tap('tab-Crew')
     await tap('red',red)
     await tap('join')
     await id('war-board').waitFor()
     await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.crew===1,storage)
     const joined=await shot('joined')
     assert.ok(joined['tab-Map'].selected)
     await tap('tab-Crew')
     await id('capital').waitFor()
     await shot('member')
     await tap('tab-Map')
     await id('war-board').waitFor()
   }
   phase='saved'
   row.after=await read()
   assert.deepEqual(before.personal,row.after.personal)
   // Scouts follow the active map. The earned scout must remain on the reserved solo board.
   assert.equal(row.after.scouts,row.after.activeScouts)
   if(!built)assert.ok(row.after.crew===1&&row.after.small&&row.after.gold===0&&row.after.personal[3]===1)
   row.complete=true
 }catch(e){
   row.error=phase+' '+e.name
   await p.screenshot({path:dir+'/'+tag+'-error.png'}).catch(()=>{})
 }finally{
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.error??(row.blocked?'review blocked':'done'),row.taps.length,row.issues.join(', '))
   if(!row.complete||row.error||row.forbidden||row.scriptError||!built&&!row.connected||mode==='strict'&&row.issues.length)process.exitCode=1
 }
}
await Promise.all([chromium,webkit].map(async type=>{
 const browser=await type.launch()
 try{
   for(const built of [false,true])await Promise.all((more?['hr','bs']:['en','sr']).map(l=>run(browser,l,built)))
 }finally{await browser.close()}
}))
