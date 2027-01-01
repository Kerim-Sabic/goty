import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=process.env.GAME_URL??'http://127.0.0.1:8551/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(url))
const root=new URL(url),mode=process.argv[2]?.slice(2)
assert(['before','strict'].includes(mode))
const languages=process.argv.includes('--languages')
const dir='.cache/quality/nabke/play-short/'+root.port+'-'+mode+(languages?'-languages':'')
await mkdir(dir,{recursive:true})

function measure(){
 const el=k=>document.querySelector('[data-testid="'+k+'"]')
 const field=el('playfield'),items={}
 for(const e of document.querySelectorAll('[role=button],[data-testid=navigation],[data-testid=game-strip]')){
   const k=e.dataset.testid||(el('scale')?.contains(e)?'exit':null)
   if(!k)continue
   const {x,y,width:w,height:h}=e.getBoundingClientRect()
   const hit=(u,v)=>e.contains(document.elementFromPoint(u,v))
   const center=[x+w/2,y+h/2]
   const fits=x>=-1&&y>=-1&&x+w<=innerWidth+1&&y+h<=innerHeight+1
   const lines=[...e.querySelectorAll('div')].filter(n=>!n.children.length&&n.textContent.trim())
   const textFits=lines.length>0&&lines.every(n=>{
     const r=document.createRange()
     r.selectNodeContents(n)
     const b=r.getBoundingClientRect()
     return b.left>=x-2&&b.top>=y-2&&b.right<=x+w+2&&b.bottom<=y+h+2
   })
   items[k]={x,y,w,h,center,fits,hit:hit(...center),full:fits&&hit(center[0],y+2)&&hit(center[0],y+h-2),
     selected:e.getAttribute('aria-pressed')==='true',textFits}
 }
 const labels={}
 for(const k of ['play-title','play-rule','mode-description']){
   const node=el(k)
   if(!node)continue
   const r=document.createRange()
   r.selectNodeContents(node)
   const {left:x,top:y,right,bottom}=r.getBoundingClientRect()
   labels[k]=[x,y,right,bottom]
 }
 const scroll=[]
 for(let n=el('pick-scale');n&&n!==field;n=n.parentElement){
   if(n.scrollHeight>n.clientHeight&&['auto','scroll'].includes(getComputedStyle(n).overflowY)){
     const {x,y,width:w,height:h}=n.getBoundingClientRect()
     scroll.push({x,y,w,h,top:n.scrollTop,max:n.scrollHeight-n.clientHeight})
   }
 }
 return {offset:field.scrollTop,max:field.scrollHeight-field.clientHeight,browser:scrollY,scroll,items,labels}
}

async function run(browser,lang,width,height){
 const engine=browser.browserType().name(),sr=lang==='sr'||languages,key=[engine,lang,width,height].join('-')
 const viewport={width,height},row={key,issues:[],views:{},starts:[],picks:[]}
 const check=(v,msg)=>{if(!v&&!row.issues.includes(msg))row.issues.push(msg)}
 const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:sr,locale:({en:'en-US',sr:'sr-RS',bs:'bs-BA',hr:'hr-HR'})[lang],
   colorScheme:sr?'dark':'light',serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin)return r.abort()
   if(req.method()==='GET')return r.continue()
   if(req.method()!=='POST'||u.pathname!=='/_play')return r.abort()
   const {op,game:id,mode}=req.postDataJSON()
   if(op==='round.start'&&mode==='endless'&&id==='scale')row.starts.push(id)
   else if(!['hello','daily.status','sync','look.set'].includes(op)){
     check(false,'unexpected operation')
     return r.abort()
   }
   if(op!=='hello')return r.continue()
   const res=await r.fetch({maxRedirects:0,maxRetries:0}),data=await res.json()
   row.connected=!!(res.ok()&&data.ok&&data.user)
   await r.fulfill({response:res})
 })
 const p=await ctx.newPage()
 const cdp=sr&&engine==='chromium'?await ctx.newCDPSession(p):null
 p.setDefaultTimeout(6000)
 p.on('pageerror',()=>check(false,'page error'))
 const id=k=>p.getByTestId(k)
 const frames=(count=4)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),count)
 const view=()=>p.evaluate(measure)
 const shot=async name=>{
   await frames()
   const s=row.views[name]=await view()
   await p.screenshot({path:dir+'/'+key+'-'+name+'.png'})
   return s
 }
 const tap=async k=>{
   const b=(await view()).items[k]
   if(!b?.hit)throw Error('miss '+k)
   if(sr)await p.touchscreen.tap(...b.center)
   else await p.mouse.click(...b.center)
   await frames()
 }
 let phase='intro'
 try{
   await p.goto(root.href+'?locale='+lang+(sr?'&large=1':''),{waitUntil:'domcontentloaded'})
   const ready=()=>p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   await ready()
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await frames(12)
   await tap('tab-Play')
   phase='play'
   await id('play-room').waitFor()
   await frames(12)
   const first=await shot('first')
   const games=['nobody','lockpick','scale','touchdown','lasso','line','perfect','top']
   const tabs=['Map','Play','Crew','Hero'].map(t=>'tab-'+t)
   const modes=['daily','endless','duel','war'].map(m=>'mode-'+m)
   const save=()=>p.evaluate(()=>{
     const {save}=JSON.parse(localStorage.getItem('witlands.journey.2'))
     return [save.rounds,save.history.length,save.xp,save.scouts]
   })
   const saved=await save()
   const visible=b=>b?.full&&b.hit&&b.w>=43.9&&b.h>=43.9
   const verify=(s,game,selected='endless')=>{
     const b=s.items
     check(!s.max&&!s.offset&&!s.browser,'outer scroll')
     check(tabs.every(k=>visible(b[k])&&b[k].textFits),'dock hidden')
     check(tabs.every(k=>b[k]?.selected===(k==='tab-Play')),'active tab')
     if(mode==='strict'){
     const top=b['game-strip'].y+b['game-strip'].h,bottom=b.navigation.y
     const inside=([x,y,r,d])=>x>=0&&r<=width&&y>=top-1&&d<=bottom+1
     const title=s.labels['play-title'],rule=s.labels['play-rule']
     check(title&&rule&&inside(title)&&inside(rule)&&rule[1]-title[3]>=43,'preview crowded '+game)
     if(s.labels['mode-description'])check(inside(s.labels['mode-description']),'description cut')
     for(const k of ['staff-practice','precision-entry','play-events'])if(b[k])check(visible(b[k]),k+' hidden')
   }
   check(modes.every(k=>visible(b[k])&&b[k].textFits),'modes hidden')
     check(['launch','play-room'].every(k=>visible(b[k])&&b[k].textFits),'launch hidden')
     check(games.every(g=>b['pick-'+g]?.selected===(g===game)),'wrong game')
     check(modes.every(k=>b[k]?.selected===(k==='mode-'+selected)),'wrong mode')
     if(b.navigation&&first.items.navigation)check(Math.abs(b.navigation.y-first.items.navigation.y)<1,'dock moved')
   }
   const wheel=async (x,y,dy)=>{
     // Mobile WebKit has no wheel input in Playwright. Scroll the real field by pixels.
     if(sr&&engine==='webkit'){
       await id('playfield').evaluate((e,d)=>e.scrollBy(0,d),dy)
     }else{
       await p.mouse.move(x,y)
       await p.mouse.wheel(0,Math.round(dy))
     }
     await frames(9)
   }
   const reach=async k=>{
     for(let i=0;i<4;i++){
       const s=await view(),b=s.items[k]
       if(b?.hit&&b.full)return
       if(!b)throw Error('miss '+k)
       row.scrolls??=[]
       row.scrolls.push(k)
       const panel=s.scroll[0]
       const outer=!!s.max
       const dy=outer?b.center[1]-height/2:panel?b.center[1]-panel.y-panel.h/2:0
       const x=outer?s.items.navigation.x+9:panel?.x+12,y=outer?height/2:panel?.y+panel?.h/2
       if(!dy)break
       await wheel(x,y,dy)
     }
     if(!(await view()).items[k]?.full)check(false,'partial '+k)
   }
   const use=async k=>{await reach(k);await tap(k)}
   verify(first,'scale')
   phase='strip'
   check(games.every(g=>visible(first.items['pick-'+g])),'strip hidden')
   for(const game of games){
     await use('pick-'+game)
     const s=['nobody','top'].includes(game)?await shot(game):await view()
     verify(s,game)
     if(s.items['pick-'+game]?.selected)row.picks.push(game)
   }
   if(mode==='strict'){
   for(const pick of ['duel','war','endless']){
     await use('mode-'+pick)
     verify(await view(),'top',pick)
   }
 }
 phase='daily'
   const label=()=>id('launch').getAttribute('aria-label')
   const endlessLabel=await label()
   await use('mode-daily')
   const dailyLabel=await label()
   check(dailyLabel&&endlessLabel&&dailyLabel!==endlessLabel,'daily action')
   const daily=await shot('daily')
   verify(daily,'top','daily')
   if(cdp){
     const contact=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:Math.round(width/2),y}]:[]})
     await contact('touchStart',height-54)
     for(let y=height-65;y>22;y-=14){await contact('touchMove',y);await frames(1)}
     await contact('touchEnd')
   }
   await wheel(width/2,height/2,440)
   await frames(10)
   verify(await shot('bottom'),'top','daily')
   phase='turn'
   await p.setViewportSize({width:320,height:568})
   await frames(12)
   const portrait=await shot('portrait')
   check(portrait.items['pick-top']?.selected&&portrait.items['mode-daily']?.selected,'portrait selection')
   check(visible(portrait.items['pick-top']),'portrait last hidden')
   await p.setViewportSize(viewport)
   await frames(12)
   verify(await shot('turned'),'top','daily')
   phase='endless'
   await use('mode-endless')
   check(await label()===endlessLabel,'endless action')
   await use('pick-scale')
   verify(await shot('endless'),'scale')
   phase='launch'
   await use('launch')
   await ready()
   await frames(14)
   const game=await shot('game')
   check(!game.offset&&row.starts.length===1,'session')
   phase='leave'
   await tap('exit')
   await id('arcade').waitFor()
   await frames(12)
   verify(await shot('back'),'scale')
   phase='return'
   await use('tab-Map')
   await id('plotNext').waitFor()
   const map=await shot('map')
   check(visible(map.items['tab-Map'])&&map.items['tab-Map'].selected&&!map.offset,'map return')
   check(saved[0]===1&&JSON.stringify(saved)===JSON.stringify(await save()),'personal progress')
 }catch(e){
   row.error=phase+' '+(e.message.startsWith('miss ')?e.message:e.name)
   await shot('error').catch(()=>{})
 }finally{
   await ctx.close()
   await writeFile(dir+'/'+key+'.json',JSON.stringify(row,null,2))
   console.log(key,row.error??'done',row.picks.length,row.issues.join(', '))
   const layout=new Set(['outer scroll','dock hidden','modes hidden','launch hidden','strip hidden','dock moved'])
   if(row.error||!row.connected||row.picks.length!==8||row.starts.length!==1||
     row.issues.some(i=>mode==='strict'||!layout.has(i)))process.exitCode=1
 }
}
await Promise.all([chromium,webkit].map(async type=>{
 const browser=await type.launch()
 try{
   for(const [w,h] of languages?[[550,234],[640,280],[704,320]]:[[568,234],[568,320],[844,390]])
     await Promise.all((languages?['bs','hr']:['en','sr']).map(l=>run(browser,l,w,h)))
 }finally{await browser.close()}
}))
