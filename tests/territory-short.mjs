import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chain,scale} from '../packages/game-core/scale.ts'
import {attackTicket,nextHex,canScout,canAttack,inspectHex} from '../packages/game-core/world.ts'
const root=new URL(process.env.GAME_URL??'http://127.0.0.1:8568/')
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(process.env.GAME_URL??root.href))
const mode=process.argv[2]?.slice(2)
const expanded=mode==='crew'||mode==='edges'
assert((expanded||['before','strict'].includes(mode))&&process.argv.length===3)
const dir='.cache/quality/mesa/territory-short/'+root.port+'/'+mode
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

async function run(browser,locale){
 const sr=locale==='sr',large=locale!=='en'
 const viewport=mode==='edges'?{width:550,height:234}:sr?{width:568,height:234}:{width:844,height:390}
 const tag=[browser.browserType().name(),locale].join('-')
 const row={tag,viewport,views:{},issues:[],taps:[],connected:false}
 const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:true,
   locale,colorScheme:sr?'dark':'light',serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(5000)
 const id=k=>p.getByTestId(k)
 const check=(ok,msg)=>{if(!ok&&!row.issues.includes(msg))row.issues.push(msg)}
 const frames=(count=4)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),count)

 let phase='boot'
 const shot=label=>p.screenshot({path:dir+'/'+tag+'-'+label+'.png'})
 const settle=()=>p.evaluate(()=>new Promise(done=>{
   const start=performance.now()
   function tick(){if(performance.now()-start>380)done();else requestAnimationFrame(tick)}
   tick()
 }))
 const read=()=>p.evaluate(k=>{
   const {save,solo,territory}=JSON.parse(localStorage.getItem(k)),me=solo.players.traveller
   return {territory,scouts:save.scouts,soloScouts:me.scouts,banners:me.banners,visible:solo.crews[me.crew].visible,
     personal:[save.rounds,save.history.length,save.history[0]?.score,save.xp,save.crew??null]}
 },storage)

 const scroll=async y=>{
   await id('playfield').evaluate((e,y)=>{e.scrollTop=y},y)
   await frames()
 }
 const tap=async k=>{
   phase=k
   const el=id(k)
   await el.waitFor()
   await frames()
   let b=await el.evaluate(bounds)
   const entry={k,before:b}
   row.taps.push(entry)
   if(!b.fits||!b.hit){
     await el.evaluate(n=>{
       for(let e=n.parentElement;e;e=e.parentElement){
         if(!['auto','scroll'].includes(getComputedStyle(e).overflowY))continue
         const r=n.getBoundingClientRect(),v=e.getBoundingClientRect()
         e.scrollTop+=r.y+r.height/2-v.y-v.height/2
       }
     })
     await frames()
     entry.after=b=await el.evaluate(bounds)
   }
   assert(b.hit&&!b.disabled)
   await p.touchscreen.tap(...b.center)
   await frames()
 }
 const view=async (label,count=91)=>{
   phase=label
   await settle()
   const v=await p.evaluate(()=>{
     const board=document.querySelector('[data-testid=war-board]').getBoundingClientRect()
     const plots=Array.from(document.querySelectorAll('[data-testid^=plot-]'),el=>{
       const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
       const n=Number(el.dataset.testid.slice(5))
       const hit=document.elementFromPoint(x,y)?.closest('[data-testid^=score-],[data-testid^=plot-]')?.dataset.testid
       return {n,x,y,width:r.width,height:r.height,hit:hit==='plot-'+n||hit==='score-'+n,selected:el.getAttribute('aria-pressed')==='true'}
     })
     const field=document.querySelector('[data-testid=playfield]')
     return {board:[board.x,board.y,board.width,board.height].map(Math.round),offset:field.scrollTop,range:field.scrollHeight-field.clientHeight,
       count:plots.length,hits:plots.filter(t=>t.hit).length,active:plots.find(t=>t.selected),plots}
   })
   assert.equal(v.count,count)
   assert(v.active)
   for(const k of ['overview','islands','frontier','attack','tab-Map','map-scout','map-banner','map-status','score-'+v.active.n]){
     if(await id(k).count())v[k]=await id(k).evaluate(bounds)
   }
   const {plots,...summary}=v
   row.views[label]=summary
   await shot(label)
   return v
 }
 // Touch injection in Chromium, mouse drag in WebKit. Every pick is a touchscreen tap.
 const cdp=browser.browserType()===chromium?await ctx.newCDPSession(p):null
 async function drag(x,y,dx,dy){
   const at=i=>({x:Math.round(x+i*dx/10),y:Math.round(y+i*dy/10)})
   if(cdp){
     const touch=(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[{...at(i),id:1}]})
     await touch('touchStart',0)
     for(let i=1;i<=10;i++)await touch('touchMove',i)
     await touch('touchEnd')
   }else{
     await p.mouse.move(x,y)
     await p.mouse.down()
     await p.mouse.move(x+dx,y+dy,{steps:10})
     await p.mouse.up()
   }
 }
 function ready(v,label,target){
   assert.equal(v.active.n,target)
   check(v.active.hit,label+' selected centre')
   for(const k of ['attack','islands','overview','tab-Map'])
     check(v[k]?.fits&&v[k].hit&&v[k].rect[3]>=44,label+' '+k)
   check(v['map-scout']?.fits,label+' scout count')
   check(v['map-status']?.fits,label+' status')
 }
 async function pick(v,n){
   const plot=v.plots.find(t=>t.n===n)
   assert(plot?.hit)
   row.taps.push({k:'plot-'+n,center:[plot.x,plot.y]})
   await p.touchscreen.tap(plot.x,plot.y)
   await id('plot-'+n).and(p.locator('[aria-pressed=true]')).waitFor()
 }
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin)return r.abort()
   if(req.method()==='GET')return r.continue()
   if(u.pathname!=='/_play'||req.method()!=='POST'){row.forbidden=true;return r.abort()}
   const {op}=req.postDataJSON()
   if(['daily.status','sync','look.set'].includes(op))return r.continue()
   if(op!=='hello'){row.forbidden=true;return r.abort()}
   const res=await r.fetch({maxRedirects:0}),reply=await res.json()
   row.connected=!!(res.ok()&&reply.ok&&reply.user)
   await r.fulfill({response:res})
 })
 p.on('pageerror',()=>{row.scriptError=true})
 try{
   await p.goto(root.href+'?locale='+locale+(large?'&large=1':''),{waitUntil:'domcontentloaded'})
   await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await tap('tab-Crew')
   await id('crew-content').waitFor()
   await tap('campaign')
   await id('war-board').waitFor()
   await p.locator('[data-testid^=plot-][aria-pressed=true]').waitFor()
   const before=row.before=await read()
   const w=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).solo,storage)
   const target=nextHex(w,'traveller')
   assert(canScout(w,'traveller',target))
   const first=await view('first')
   assert(before.territory&&before.personal[0]===1&&before.personal[4]===null)
   assert(before.scouts===1&&before.soloScouts===1)
   ready(first,'first',target)
   assert.equal(await id('score-'+target).count(),0)
   const origin=first.plots.filter(t=>t.hit).sort((a,b)=>Math.abs(a.x-viewport.width/2)+Math.abs(a.y-viewport.height*.7)-Math.abs(b.x-viewport.width/2)-Math.abs(b.y-viewport.height*.7))[0]
   assert(origin)
   const dx=origin.x>viewport.width/2?-60:60
   row.drag={kind:cdp?'touch':'mouse',x:origin.x,y:origin.y,dx,dy:-48}
   await drag(origin.x,origin.y,dx,-48)
   const moved=await view('pan')
   check(Math.abs(first.board[0]-moved.board[0])>=10,'pan did not move')
   assert.equal(moved.active.n,target)
   assert.deepEqual(await read(),before)
   phase='post-pan selection'
   const candidate=moved.plots.find(t=>t.hit&&t.n!==target&&canScout(w,'traveller',t.n))
      ??moved.plots.find(t=>t.hit&&t.n!==target)
   assert(candidate)
   await pick(moved,candidate.n)
   await settle()
   assert.deepEqual(await read(),before)
   await tap('overview')
   let all=await view('overview')
   check(all.hits===91,'overview '+all.hits+'/91')
   if(all.hits<91&&all.range){
     await scroll(all.offset+all.board[1]+(all.board[3]-viewport.height)/2)
     all=await view('middle')
   }
   const home=w.crews[w.players.traveller.crew].capital
   phase='overview pick'
   await pick(all,home)
   const capital=await view('capital')
   assert.equal(capital.active.n,home)
   await tap('frontier')
   const frontier=await view('frontier')
   assert.equal(frontier.active.n,target)
   check(frontier.active.hit,'frontier selected centre')
   await p.setViewportSize(sr?{width:320,height:568}:{width:390,height:844})
   const portrait=await view('portrait')
   ready(portrait,'portrait',target)
   await p.setViewportSize(viewport)
   const back=await view('rotated')
   ready(back,'rotated',target)
   assert.deepEqual(await read(),before)
   await tap('attack')
   phase='scout'
   await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.scouts===0,storage)
   const after=row.after=await read()
   assert.deepEqual(after,{...before,scouts:0,soloScouts:0,visible:[...before.visible,target]})
   const updated=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).solo,storage)
   const known=inspectHex(updated,updated.players.traveller.crew,target)
   assert(known.visible)
   const revealed=await view('scouted')
   assert.equal(revealed.active.n,target)
   row.attackable=canAttack(updated,'traveller',target)
   if(known.score!=null){
     const badge='score-'+target
     assert((await id(badge).innerText()).includes(String(known.score)))
     check(revealed[badge]?.fits&&revealed[badge].hit,'scouted badge')
     if(!revealed[badge]?.fits){
       await scroll(revealed.offset+revealed[badge].center[1]-viewport.height/2)
       const centered=await view('badge')
       assert(centered[badge].fits&&centered[badge].hit)
     }
   }
   check(revealed.attack.fits&&revealed.attack.hit,'next action')
   await tap('islands')
   await id('plotNext').waitFor()
   assert.deepEqual(await read(),{...after,territory:false})
   await shot('island')
   phase='reload'
   await p.reload()
   await id('plotNext').waitFor()
   await tap('war-map')
   await id('war-board').waitFor()
   await id('plot-'+target).waitFor()
   const latest=await view('reload')
   check(latest.active.hit,'reload selected centre')
   assert.equal(await id('map-scout').innerText(),'0')
   assert.deepEqual(await read(),after)
   if(expanded){
     // The larger personal realm is separate from the guest's solo save.
     // No shared campaign, fabricated state or scripted service responses.
     const board=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).realm,storage)
     await tap('tab-Crew')
     await tap('board-169')
     await tap('join')
     await id('war-board').waitFor()
     const initial=await board(),me=initial.players.traveller
     assert.equal(initial.tiles.length,169)
     const n=nextHex(initial,'traveller')
     const ticket=attackTicket(initial,'traveller',n,initial.now)
     assert.equal(ticket.game,'scale')
     const origin=await view('crew',169)
     ready(origin,'crew',n)
     const names=new Set()
     for(let i=0;i<6;i++){
       const title=id('realm-title')
       names.add(await title.innerText())
       check(await title.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'realm title clipped '+i)
       await tap('next-realm')
     }
     assert.equal(names.size,6)
     await tap('overview')
     const region=await view('expedition',169)
     check(region.hits===169,'overview '+region.hits+'/169')
     await pick(region,n)
     const near=await view('chosen',169)
     ready(near,'chosen',n)
     await tap('attack')
     await id('ruler').waitFor()
     await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
     const {lo,hi,truth}=chain[scale.generate(ticket.seed,'medium',locale,'war').piece]
     const dial=await id('ruler').boundingBox()
     await p.touchscreen.tap(dial.x+14+(dial.width-28)*(truth-lo)/(hi-lo),dial.y+dial.height*.5)
     await tap('drop')
     await id('share-war').waitFor()
     await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.rounds===2,storage)
     const won=await board()
     assert.equal(won.tiles[n].owner,me.crew)
     assert.equal(won.players.traveller.banners,me.banners-1)
     const held=await view('held',169)
     ready(held,'held',n)
     check(held['score-'+n]?.fits,'returned badge')
     await tap('overview')
     const rival=won.crews[1].capital
     await pick(await view('won',169),rival)
     const hidden=await view('rival',169)
     assert.equal(hidden.active.n,rival)
     assert.equal(await id('land-owner').count(),0)
     await tap('attack')
     await id('land-owner').waitFor()
     const final=await board()
     assert.equal(final.players.traveller.scouts,won.players.traveller.scouts-1)
     const scouted=await view('enemy',169)
     ready(scouted,'enemy',rival)
     check((await id('land-owner').evaluate(bounds)).fits,'enemy tag')
     await p.reload({waitUntil:'domcontentloaded'})
     await id('war-board').waitFor()
     const persisted=await board()
     assert.equal(persisted.tiles[n].owner,me.crew)
     assert.equal(persisted.players.traveller.scouts,final.players.traveller.scouts)
     assert.equal(persisted.players.traveller.banners,me.banners-1)
     row.crew={realms:names.size,hits:region.hits,banners:[me.banners,persisted.players.traveller.banners],
       scouts:[won.players.traveller.scouts,persisted.players.traveller.scouts],captured:n}
   }
   row.complete=true
 }catch(e){
   row.error=phase+' '+e.name+' '+(e.stack.match(/territory-short.mjs:(\d+)/)?.[1]??'')
   await shot('error')
 }finally{
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.error??'complete',row.issues)
   if(!row.complete||row.error||!row.connected||row.forbidden||row.scriptError||mode!=='before'&&row.issues.length)process.exitCode=1
 }
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{for(const locale of mode==='edges'?['bs','hr']:['sr','en'])await run(browser,locale)}finally{await browser.close()}
}
