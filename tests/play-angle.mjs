// node tests/play-angle.mjs <local export directory> [--shots]
// --sanity checks only the game rules, with no browser or file export.
import assert from 'node:assert/strict'
import {mkdir,realpath} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {angleAt,angleCorrection,angleRound,turn} from '../packages/game-core/angleTrial.ts'
import {trialScore} from '../packages/game-core/instinct.ts'

const score=(seed,value)=>trialScore({kind:'create',seed},value)
const initial=angleRound('create',137)
assert.deepEqual([initial.target,initial.base,initial.start],[137,49,212.4])
assert.deepEqual([137,137.1,142,317].map(n=>score(137,n)),[100,99,87,0])
assert.equal(angleCorrection(359.9,0),.1)
assert.equal(angleAt(100,100,200,49),null)
const cycle=Array.from({length:360},(_,i)=>angleRound('create',137*(i+1)%360).target)
assert.equal(new Set(cycle).size,360)
assert.deepEqual(cycle.slice(0,3),[137,274,51])

const [folder,flag]=process.argv.slice(2)
if(folder==='--sanity'){
 console.log('Core only · 137° · 100/99/87/0 points · 360 different requests')
}else{
 assert(folder&&!/^(?:[/\\]{2}|[a-z]+:\/\/)/i.test(folder),'Pass a local playable build folder')
 const file=pathToFileURL(await realpath(join(folder,'angle.html')))
 assert.equal(file.host,'')
 const root=flag==='--shots'?'.cache/quality/play-angle/'+Date.now():null
 if(root){
   await mkdir('.cache/quality/play-angle',{recursive:true})
   await mkdir(root)
   console.log(root)
 }
 const {chromium,webkit}=await import('playwright')
 for(const engine of [chromium,webkit]){
   const browser=await engine.launch({headless:true})
   try{await exercise(browser,file.href,root)}
   finally{await browser.close()}
 }
}

async function exercise(browser,url,root){
 const engine=browser.browserType().name(),issues=[],results=[]
 const ctx=await browser.newContext({offline:true,serviceWorkers:'block',locale:'en-US',
   hasTouch:true,isMobile:true,reducedMotion:'reduce',viewport:{width:320,height:568}})
 await ctx.route('**/*',route=>{
   const req=route.request()
   if(req.method()==='GET'&&((req.url()===url&&req.resourceType()==='document')||req.url().startsWith('data:')))return route.continue()
   issues.push('Unexpected '+req.method()+' '+req.resourceType())
   return route.abort()
 })
 await ctx.routeWebSocket('**/*',ws=>{issues.push('Socket');ws.close()})
 const page=await ctx.newPage()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,160))})
 page.on('popup',()=>issues.push('Popup'))
 const id=k=>page.locator('#'+k),board=id('instinct-board')
 const tap=k=>id(k).tap(),key=k=>page.keyboard.press(k)
 const text=k=>id(k).innerText()
 const shot=async tag=>{if(root)await page.screenshot({path:join(root,engine+'-'+tag+'.png')})}
 const settle=()=>page.evaluate(async()=>{
   await document.fonts.ready
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))
 })
 async function layout(tag,done){
   await settle()
   const actual=await page.evaluate(()=>{
     const doc=document.documentElement,errors=[]
     if(doc.scrollWidth>innerWidth+1||doc.scrollHeight>innerHeight+1)
       errors.push(['scroll',doc.scrollWidth,doc.scrollHeight,innerWidth,innerHeight])
     const nodes='.brand,h1,#angle-instruction,#angle-error,#angle-readings p,button,#instinct-board'
     let buttons=0,headings=0
     for(const el of document.querySelectorAll(nodes)){
       if(!el.getClientRects().length)continue
       const b=el.getBoundingClientRect(),name=el.id||el.className||el.tagName
       if(b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5||
         el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)errors.push([name,'clip',b.toJSON()])
       if(el.matches('h1'))headings++
       if(el.matches('button')){
         buttons++
         if(!el.innerText&&!el.getAttribute('aria-label'))errors.push([name,'unnamed'])
         if(b.width<44||b.height<44||el.disabled)errors.push([name,'target',b.width,b.height])
       }
       if(el.matches('button,#instinct-board')&&!el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))
         errors.push([name,'covered'])
     }
     const face=document.getElementById('instinct-board').getBoundingClientRect()
     if(Math.abs(face.width-face.height)>.1||face.width<160)errors.push(['dial',face.width,face.height])
     return {errors,buttons,headings,width:innerWidth,height:innerHeight}
   })
   assert.deepEqual(actual.errors,[],tag)
   assert.equal(actual.headings,1,tag)
   assert.equal(actual.buttons,done?1:5,tag)
   assert.deepEqual(page.viewportSize(),{width:actual.width,height:actual.height})
   assert.equal(page.url(),url)
   assert.deepEqual(issues,[])
   await shot(tag)
 }

 // Read the rendered hand, not a game variable. The angle is relative to
 // the fixed white ray. An over-180° wedge must follow the long path.
 const face=()=>board.evaluate(el=>{
   const part=id=>el.querySelector('#angle-'+id)
   function rotation(id){
     const m=part(id).getScreenCTM()
     return Math.atan2(m.b,m.a)*180/Math.PI
   }
   const revealed=getComputedStyle(el.querySelector('.answer')).display!=='none'
   return {base:rotation('origin'),hand:rotation('hand'),grip:rotation('grip'),
     sweep:part('sweep').getTotalLength(),target:revealed?rotation('solution'):null,
     trace:revealed&&part('trace').hasAttribute('d')?part('trace').getTotalLength():0}
 })
 async function bearing(round,n,done=false){
   const a=await face()
   assert.equal(turn(a.base),round.base)
   assert.equal(turn(a.hand-a.base),n)
   assert.equal(turn(a.grip-a.base),n)
   assert(Math.abs(a.sweep-87*n*Math.PI/180)<1,'Sweep length '+a.sweep+' for '+n)
   if(done){
     assert.equal(turn(a.target-a.base),round.target)
     assert(Math.abs(a.trace-129*Math.abs(angleCorrection(n,round.target))*Math.PI/180)<1,'Correction arc')
   }else assert.equal(a.target,null)
 }
 async function fresh(seed,tag){
   const round=angleRound('create',seed)
   await id('instinct-submit').waitFor()
   await layout(tag,false)
   assert.equal(await page.locator('.brand span').innerText(),'Instinct · Angle')
   assert.equal(await text('angle-request'),round.target+'°')
   assert.equal(await board.getAttribute('role'),'slider')
   assert.equal(await id('angle-solution').getAttribute('transform'),null)
   for(const k of ['angle-score','angle-choice','angle-target','angle-error'])assert.equal(await id(k).textContent(),'')
   for(const k of ['aria-label','aria-valuetext'])assert.doesNotMatch(await board.getAttribute(k),/[0-9°]/)
   await bearing(round,round.start)
   return round
 }
 async function review(seed,n,tag){
   const r=angleRound('create',seed),delta=angleCorrection(n,r.target),expected=score(seed,n)
   await id('angle-again').waitFor()
   await layout(tag,true)
   assert.equal(await text('angle-choice'),n+'°')
   assert.equal(await text('angle-target'),r.target+'°')
   assert.equal(await text('angle-score'),String(expected))
   assert.equal(await text('angle-error'),delta?Math.abs(delta)+'° off · Turn '+(delta<0?'left':'right'):'Exact match')
   assert.equal(await board.getAttribute('role'),'img')
   await bearing(r,n,true)
   results.push({tag,n,expected})
 }
 async function point(r,n,radius=.42){
   const b=await board.boundingBox(),a=(r.base+n)*Math.PI/180
   const x=Math.round(b.x+b.width*(.5+radius*Math.sin(a)))
   const y=Math.round(b.y+b.height*(.5-radius*Math.cos(a)))
   return {x,y,value:angleAt(x-b.x,y-b.y,b.width,r.base)}
 }
 async function touch(r,n){
   const p=await point(r,n)
   await page.touchscreen.tap(p.x,p.y)
   await bearing(r,p.value)
   return p.value
 }
 async function adjust(from,to){
   await board.focus()
   const ticks=Math.round(angleCorrection(from,to)*10)
   let left=Math.abs(ticks)
   for(const [amount,plus,minus] of [[100,'PageUp','PageDown'],[10,'ArrowRight','ArrowLeft'],[1,'Shift+ArrowUp','Shift+ArrowDown']]){
     while(left>=amount){await key(ticks>0?plus:minus);left-=amount}
   }
 }
 try{
   await page.goto(url)
   const a=await fresh(137,'start')
   for(const [k,n] of [['left',211.4],['right',212.4],['left-fine',212.3],['right-fine',212.4]]){
     await tap('angle-'+k)
     await bearing(a,n)
   }
   await adjust(a.start,142)
   await tap('instinct-submit')
   await review(137,142,'miss')
   assert.equal(await id('angle-trace').evaluate(el=>getComputedStyle(el).animationName),'none')
   await board.tap()
   await page.setViewportSize({width:568,height:250})
   await review(137,142,'miss-wide')
   await tap('angle-again')
   const b=await fresh(274,'replay-wide')
   const start=await touch(b,350)
   const grab=await point(b,start+6,.35),pivot=await point(b,0,0),end=await point(b,14)
   const drag=async()=>{
     await page.mouse.move(grab.x,grab.y)
     await page.mouse.down()
     assert(await id('instinct-submit').isDisabled())
     await bearing(b,start)
     await page.mouse.move(pivot.x,pivot.y)
     await bearing(b,start)
     await page.mouse.move(end.x,end.y)
   }
   await drag()
   await key('Escape')
   await page.mouse.up()
   await bearing(b,start)
   assert(await id('instinct-submit').isEnabled())
   await drag()
   await page.mouse.up()
   const crossed=turn(end.value+angleCorrection(grab.value,start))
   assert(start>340&&crossed<15)
   await bearing(b,crossed)
   await adjust(crossed,0)
   await key('Shift+ArrowLeft')
   await bearing(b,359.9)
   await key('Shift+ArrowRight')
   await bearing(b,0)
   const guess=await touch(b,269)
   await tap('instinct-submit')
   await review(274,guess,'reflex')
   await tap('angle-again')
   await fresh(51,'third')
   await page.setViewportSize({width:390,height:844})
   await page.emulateMedia({reducedMotion:'no-preference'})
   await page.reload()
   await fresh(137,'reload')
   await adjust(a.start,136.9)
   await key('Enter')
   await review(137,136.9,'near')
   await page.reload()
   await fresh(137,'new')
   await adjust(a.start,137)
   await key('Enter')
   await review(137,137,'exact')
   assert.deepEqual(issues,[])
   console.log(engine,JSON.stringify(results))
 }catch(e){
   await shot('failure').catch(()=>{})
   console.error(engine,issues)
   throw e
 }finally{await ctx.close()}
}
