// Run against the shared loopback export. No preloaded profiles or remote traffic.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const base=process.env.GAME_URL??'http://127.0.0.1:8362/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const root='.cache/quality/mesa/stress/'+new URL(base).port
const profiles=[[320,568,'sr'],[360,640,'bs'],[375,667,'hr'],[390,844,'en'],[393,852,'sr'],[412,915,'hr'],[430,932,'bs'],[768,1024,'sr'],[1366,768,'en']]
const languages={sr:'Српски',bs:'Bosanski',hr:'Hrvatski',en:'English'}
const frames=n=>new Promise(done=>{
  function frame(){if(--n<=0)done();else requestAnimationFrame(frame)}
  requestAnimationFrame(frame)
})
// Check centers inside the visible viewport of each scroll container. Off-screen
// list entries are reachable by scrolling and are not covered buttons.
function scan(){
 const findings=[],sizes=[],W=innerWidth,H=innerHeight
 const rect=e=>e.getBoundingClientRect()
 const controls=document.querySelectorAll('[role=button],[role=switch],[role=tab],[role=slider]')
 for(const e of controls){
   const r=rect(e),x=r.x+r.width/2,y=r.y+r.height/2
   if(!r.width||!r.height||e.matches('[aria-disabled=true],:disabled'))continue
   let hidden=false
   for(let p=e.parentElement;p;p=p.parentElement){
     const style=getComputedStyle(p),a=rect(p)
     if((/auto|scroll/.test(style.overflowY)&&(y<a.top||y>a.bottom))||
        (/auto|scroll/.test(style.overflowX)&&(x<a.left||x>a.right)))hidden=true
   }
   if(hidden)continue
   const key=e.dataset.testid||e.ariaLabel||e.textContent.slice(0,32)
   const hit=document.elementFromPoint(x,y)
   const issue=(reason,detail)=>findings.push([key,reason,detail])
   sizes.push([key,...[r.x,r.y,r.width,r.height].map(Math.round)])
   if(r.width<43.5||r.height<43.5)issue('small',[r.width,r.height])
   if(r.left<-.9||r.right>W+.9||r.bottom>H+.9||r.top<-.9)issue('edge',sizes.at(-1).slice(1))
   if(!hit||(!e.contains(hit)&&!hit.contains(e)&&(!e.closest('[role=button]')||e.closest('[role=button]')!==hit.closest('[role=button]'))))issue('blocked',hit?.closest('[data-testid]')?.dataset.testid)
   if(!e.ariaLabel&&!e.textContent.trim())issue('unnamed')
   if([...e.querySelectorAll('div')].some(d=>d.childNodes.length===1&&d.firstChild.nodeType===3&&d.scrollWidth>d.clientWidth+2&&d.clientWidth))issue('text overflow')
 }
 const cells=[]
 for(let i=0;i<8;i++){
   let populated=0
   for(let j=0;j<6;j++){
    const x=W/2+(j-2.5)*Math.min(W,450)/6,y=H*(i+.5)/8
    if(document.elementsFromPoint(x,y).some(n=>n.matches('img,[role=button],[role=switch]')||getComputedStyle(n).backgroundImage.includes('url(')||n.firstChild?.nodeType===3))populated++
   }
   cells.push(populated)
 }
 if(!sizes.length||!document.body.innerText.trim()||cells.every(n=>!n))findings.push(['screen','empty'])
 if(document.documentElement.scrollWidth>W+1)findings.push(['screen','horizontal'])
 return {sizes,cells,findings,nodes:document.querySelectorAll('*').length}
}

async function profile(browser,[width,height,locale]){
 const engine=browser.browserType().name(),dir=root+'/'+engine+'-'+width
 await mkdir(dir,{recursive:true})
 const mobile=width<1000
 const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,locale:'en',serviceWorkers:'block'})
 await context.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 if(width===320)await context.addInitScript(()=>{
   window.audioStarts=0
   const watch=(target,key)=>{
     const original=target[key]
     target[key]=function(...args){window.audioStarts++;return original.apply(this,args)}
   }
   watch(HTMLMediaElement.prototype,'play')
   if(window.AudioContext){
     const create=AudioContext.prototype.createBufferSource
     AudioContext.prototype.createBufferSource=function(...args){
       const source=create.apply(this,args)
       watch(source,'start')
       return source
     }
   }
 })
 const page=await context.newPage()
 page.setDefaultTimeout(6500)
 const row={engine,width,height,locale,errors:[],shots:{},navigation:0,scenes:0}
 page.on('pageerror',e=>row.errors.push(e.message))
 const id=k=>page.getByTestId(k)
 const press=async control=>{
   const el=typeof control==='string'?id(control):control
   if(mobile)await el.tap()
   else await el.click()
 }
 const selected=async k=>assert.equal(await id(k).getAttribute('aria-pressed'),'true',k)
 const checkTab=async name=>{
   assert.equal(await id('navigation').locator('[aria-pressed=true]').count(),1)
   await selected('tab-'+name)
 }
 async function go(name){
   await press('tab-'+name)
   await checkTab(name)
   row.navigation++
 }
 async function record(name){
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
   await page.evaluate(frames,4)
   row.shots[name]=await page.evaluate(scan)
   await page.screenshot({path:dir+'/'+name+'.png'})
 }
 const settings=()=>press(page.locator('[role=button]:not([data-testid])').first())
 const switchTo=async (key,on)=>{
   const el=id('toggle-'+key)
   if(await el.getAttribute('aria-checked')!==String(on)){
     await el.focus()
     if(mobile)await el.tap()
     else await page.keyboard.press('Space')
   }
   assert.equal(await el.getAttribute('aria-checked'),String(on),key)
 }
 async function stress(){
   const cd=engine==='chromium'?await context.newCDPSession(page):null
   const memory=async()=>({
     nodes:await page.locator('*').count(),
     ...(cd?await cd.send('Runtime.getHeapUsage'):{})
   })
   await page.evaluate(()=>{
     window.sample=[]
     window.changes=[]
     for(const key of ['visibilitychange','freeze','resume'])document.addEventListener(key,()=>window.changes.push([key,document.visibilityState]))
     let last
     function loop(t){
       if(last)window.sample.push(t-last)
       last=t
       requestAnimationFrame(loop)
     }
     requestAnimationFrame(loop)
   })
   row.memory=[]
   row.focus=[]
   for(let cycle=0;cycle<52;cycle++){
     for(const k of ['Play','Crew','Hero','Map']){
       const button=id('tab-'+k)
       if(cycle%10===0){
         await button.focus()
         await page.keyboard.press('Enter')
         await checkTab(k)
         await page.evaluate(frames,2)
         row.focus.push([k,await page.evaluate(()=>document.activeElement.dataset.testid||document.activeElement.tagName)])
         row.navigation++
       }else await go(k)
     }
     if(cycle===4||cycle===26||cycle===51)row.memory.push(await memory())
   }
   for(let j=0;j<52;j++){
     const before=await page.locator('body').innerText()
     await press(j<26?'next-realm':'previous-realm')
     assert.notEqual(await page.locator('body').innerText(),before,'realm unchanged')
     row.scenes++
   }
   row.timing=await page.evaluate(()=>{
     const a=window.sample.slice().sort((a,b)=>a-b)
     return {count:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],over50:a.filter(t=>t>50).length,max:a.at(-1)}
   })
   if(cd){
     await cd.send('Page.setWebLifecycleState',{state:'frozen'})
     await cd.send('Page.setWebLifecycleState',{state:'active'})
     await page.evaluate(frames,3)
     row.visibility=await page.evaluate(()=>window.changes)
     await cd.detach()
   }
   await go('Play')
   await press('pick-scale')
   await press('mode-daily')
   await record('daily-return')
   assert.match(await id('mode-description').innerText(),/Daily score\s+\d+/)
   assert.match(await id('launch').innerText(),/endless/i)
   await go('Map')
   await record('recovered')
 }
 try{
   await page.goto(base)
   await id('drop').waitFor()
   await record('fresh')
   const pad=await id('scale-scene').boundingBox(),x=pad.x+pad.width*.5,y=pad.y+pad.height*.7
   const initial=await id('guess').innerText()
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-46,{steps:3})
   await page.evaluate(frames,3)
   assert.notEqual(await id('guess').innerText(),initial)
   await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
   await page.mouse.up()
   await page.evaluate(frames,3)
   assert.equal(await id('guess').innerText(),initial)
   if(width===320){
     // Exercise the app's background handler even in headless engines
     // where bringing another tab forward doesn't hide this document.
     await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-38)
     await page.evaluate(frames,3)
     assert.notEqual(await id('guess').innerText(),initial)
     await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
     await page.mouse.up()
     await page.evaluate(frames,3)
     assert.equal(await id('guess').innerText(),initial)
   }
   await id('ruler').focus()
   await page.keyboard.press('ArrowRight')
   await page.evaluate(frames,3)
   assert.notEqual(await id('guess').innerText(),initial)
   await press('drop')
   await id('navigation').waitFor()
   await checkTab('Map')
   await settings()
   await switchTo('sound',false)
   await switchTo('music',false)
   await switchTo('score',false)
   await switchTo('reduced',true)
   await switchTo('large',true)
   await press(page.getByText(languages[locale],{exact:true}))
   await record('settings')
   await press('back-map')
   await id('map-expedition').waitFor()
   await record('map')
   if(width===320){
     row.plots=[]
     for(const index of [0,1,2,3,4,5,6,8,9,10,11,12,13,7]){
       const k='plot-'+index
       const r=await id(k).boundingBox()
       await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
       await page.evaluate(frames,2)
       await selected(k)
       row.plots.push(index)
     }
   }
   for(const name of ['Crew','Hero','Play']){
     await go(name)
     await record(name)
     if(!mobile&&name==='Hero'){
       const ranks=page.getByRole('button',{name:'My ranks',exact:true})
       await ranks.scrollIntoViewIfNeeded()
       await ranks.click({trial:true})
       await record('ranks-visible')
     }
   }
   if(width===320){
     row.picker=[]
     const options=page.locator('[data-testid^=pick-]')
     assert.equal(await options.count(),8)
     for(const slot of await options.all()){
       const k=await slot.getAttribute('data-testid')
       await slot.scrollIntoViewIfNeeded()
       await page.evaluate(frames,3)
       const r=await slot.boundingBox()
       assert.ok(r.x>=-1&&r.x+r.width<=width+1,k+' clipped')
       await press(slot)
       await selected(k)
       assert.equal(await page.locator('[data-testid^=pick-][aria-pressed=true]').count(),1)
       row.picker.push([k,r.width,r.height])
     }
     await record('last-pick')
     row.mutedStarts=await page.evaluate(()=>window.audioStarts)
     await press('pick-nobody')
     await selected('pick-nobody')
     await page.evaluate(frames,5)
     assert.equal(await page.evaluate(()=>window.audioStarts),row.mutedStarts)
   }
   await press('pick-scale')
   await press('mode-daily')
   await selected('mode-daily')
   await press('launch')
   await id('drop').waitFor()
   await record('daily')
   await press('drop')
   await id('result-return').waitFor()
   await record('results')
   await press('result-return')
   await id('map-expedition').waitFor()
   await press('map-expedition')
   for(let i=0;i<3;i++){
     await press('route-next')
     await press('drop')
     await id('route-next').waitFor()
   }
   await press('route-outfits')
   await press('petal-2')
   await record('outfit')
   await press('petal-back')
   await press('route-map')
   await press('map-scores')
   await record('scores')
   await press('map-scores')
   await checkTab('Map')
   await page.reload()
   await id('navigation').waitFor()
   await settings()
   for(const key of ['large','reduced','sound','score','music']){
    assert.equal(await id('toggle-'+key).getAttribute('aria-checked'),String(['large','reduced'].includes(key)),key)
   }
   if(width===320&&engine==='chromium'&&row.picker){
     await switchTo('sound',true)
     await press('back-map')
     await go('Play')
     if(await id('game-strip').count()){
       const cd=await context.newCDPSession(page)
       const box=await id('game-strip').boundingBox()
       const state=()=>page.evaluate(()=>({
         sounds:window.audioStarts,
         x:document.querySelector('[data-testid=game-strip]').scrollLeft,
         selected:document.querySelector('[data-testid^=pick-][aria-pressed=true]').dataset.testid
       }))
       await page.evaluate(frames,24)
       const from=await state(),sign=from.x>16?1:-1
       const touch=(type,x)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:box.y+box.height/2}]})
       await touch('touchStart',160)
       for(let i=1;i<=8;i++){
         await touch('touchMove',160+i*sign*12)
         await page.evaluate(frames,1)
       }
       await touch('touchEnd')
       await page.evaluate(frames,18)
       const to=await state()
       await press('pick-line')
       await page.evaluate(frames,22)
       const tap=await state()
       row.slide={from,to,tap}
       await cd.detach()
       assert.notEqual(from.x,to.x)
       assert.equal(to.selected,from.selected)
       assert.equal(to.sounds,from.sounds)
       assert.ok(tap.sounds>to.sounds&&tap.selected==='pick-line')
     }
   }else await press('back-map')
   if(width===390)await stress()
   assert.deepEqual(row.errors,[])
   if(row.focus)assert.deepEqual(row.focus.filter(([k,v])=>v!=='tab-'+k),[],'tab focus lost')
   if(row.picker)assert.ok(row.picker.every(([,w,h])=>w>=44&&h>=44),'undersized picker')
   for(const shot of Object.values(row.shots))assert.ok(!shot.findings.some(([,issue])=>['empty','horizontal','text overflow','unnamed'].includes(issue)))
   row.complete=true
 }catch(e){
   row.failure=e.stack
   await page.screenshot({path:dir+'/failure.png'}).catch(()=>{})
   console.error(engine,width,e.message.slice(0,300))
   process.exitCode=1
 }finally{
   await writeFile(dir+'/report.json',JSON.stringify(row,null,2))
   await context.close()
 }
 console.log(engine,width,row.complete,row.navigation,row.scenes,Object.entries(row.shots).filter(([,s])=>s.findings.length).map(([k,s])=>[k,s.findings.length]))
}
for(const driver of [chromium,webkit]){
 if(process.env.BROWSER&&process.env.BROWSER!==driver.name())continue
 const browser=await driver.launch()
 try{
   for(const spec of profiles)if(!process.env.WIDTH||+process.env.WIDTH===spec[0])await profile(browser,spec)
 }finally{await browser.close()}
}
