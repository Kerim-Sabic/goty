// Private Endless challenge, no service calls. Real touch taps in both engines.
// Chromium permits full contact paths via CDP. WebKit uses mouse for paths.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {lasso,lassoView} from '../packages/game-core/lasso.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8510/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Use numeric loopback')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const reduced=process.argv.includes('--reduced')
const out='.cache/quality/mesa/lasso/'+new URL(base).port+'/'+(before?'before':'strict')+(reduced?'-reduced':'')
await mkdir(out,{recursive:true})
const same=(a,b)=>a.join()===b.join()
const target=[0,1,4,5]
const results=[]
async function run(driver,browser,locale){
 const sr=locale==='sr',seed=sr?194:109,tag=driver.name()+'-'+locale
 const viewport=sr?{width:320,height:568}:{width:390,height:844}
 const round=lasso.generate(seed,'easy',locale,'endless')
 const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,serviceWorkers:'block',locale:sr?'sr-RS':'en-US',reducedMotion:reduced?'reduce':'no-preference'})
 const p=await ctx.newPage()
 const cdp=driver===chromium?await ctx.newCDPSession(p):null
 const row={tag,seed,issues:[],path:cdp?'touch':'mouse'}
 const check=(ok,label)=>{if(!ok)row.issues.push(label)}
 const id=k=>p.getByTestId(k)
 const shot=async k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png'})
 const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 const picked=()=>p.locator('[data-testid^="tile-"][aria-pressed=true]').evaluateAll(es=>es.map(e=>Number(e.dataset.testid.slice(5))).sort((a,b)=>a-b))
 const box=k=>id(k).boundingBox()
 const tile=i=>box('tile-'+i)
 const center=b=>({x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)})
 const tap=async(i,dx=0,dy=0)=>{
   const {x,y}=center(await tile(i))
   await p.touchscreen.tap(x+dx,y+dy)
 }
 const reset=async()=>{
   if((await picked()).length)await id('lasso-drop').tap()
   await frame()
   check(!(await picked()).length,'drop failed')
 }
 const send=(type,contacts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:contacts})
 const start=async pt=>{
   if(cdp)await send('touchStart',[{...pt,id:1}])
   else{await p.mouse.move(pt.x,pt.y);await p.mouse.down()}
 }
 const move=pt=>cdp?send('touchMove',[{...pt,id:1}]):p.mouse.move(pt.x,pt.y)
 const end=()=>cdp?send('touchEnd',[]):p.mouse.up()
 async function drag(points){
   await start(points[0])
   for(const pt of points.slice(1))await move(pt)
   // Wait for a delivered move to produce a strand before sampling its end.
   await p.waitForFunction(()=>[...document.querySelectorAll('[data-testid=lasso-sand] img')].filter(el=>el.src.includes('strand')).length>3)
   await frame()
 }
 async function stable(){
   await p.waitForFunction(()=>{
     const nodes=[...document.querySelectorAll('[data-testid^="tile-"]')]
     if(nodes.length!==16)return false
     const rects=()=>nodes.map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].join()}).join()
     const rect=rects()
     window.quietFrames=window.lastRect===rect?window.quietFrames+1:0
     window.lastRect=rect
     if(window.quietFrames<6)return false
     window.quietFrames=0
     return nodes.every(n=>Number(getComputedStyle(n.parentElement).opacity)===1)
   })
 }
 const rope=()=>p.evaluate(()=>{
   const marks=[...document.querySelectorAll('[data-testid=lasso-sand] img')].filter(el=>el.src.includes('strand'))
   const rect=marks.at(-1)?.getBoundingClientRect()
   return {count:marks.length,loaded:marks.filter(m=>m.naturalWidth>0).length,
     tip:rect?[Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)]:null}
 })
 const ropeDone=()=>p.waitForFunction(()=>![...document.querySelectorAll('[data-testid=lasso-sand] img')].some(el=>el.src.includes('strand')))
 let stage='open'
 try{
   p.setDefaultTimeout(6000)
   p.on('pageerror',()=>row.issues.push('page error'))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
   await p.goto(base+'?game=lasso&mode=endless&difficulty=easy&seed='+seed+'&locale='+locale+(sr?'&large=1':''),{waitUntil:'domcontentloaded'})
   await id('tile-15').waitFor({timeout:16000})
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await stable()
   const labels=await p.locator('[data-testid^="tile-"]').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))
   if(!same(labels,round.words)||!round.groups.some(g=>same(g.members,target)))throw Error('board mismatch')
   const b=await tile(0),far=await tile(5)
   const minX=2,maxX=Math.round(far.x+far.width+1),minY=Math.round(b.y-3),maxY=Math.round(far.y+far.height+3)
   const pt=(x,y)=>({x:Math.round(x),y:Math.round(y)})
   const line=(from,to,n)=>Array.from({length:n},(_,i)=>pt(from.x+(to.x-from.x)*(i+1)/n,from.y+(to.y-from.y)*(i+1)/n))
   const loop=[pt(minX,minY)]
   for(const corner of [pt(maxX,minY+2),pt(maxX-2,maxY),pt(minX+3,maxY-2),pt(minX,minY+5)])
     loop.push(...line(loop.at(-1),corner,6))
   row.board={tile:b,from:loop[0],to:loop[12]}
   row.targets=await p.evaluate(()=>{
     const nodes=[...document.querySelectorAll('[data-testid^="tile-"]')]
     const bounds=nodes.map(e=>e.getBoundingClientRect())
     const misses=nodes.filter((e,i)=>{
       const {x,y,width:w,height:h}=bounds[i]
       return [[w/2,h/2],[4,h/2],[w-4,h/2],[w/2,4],[w/2,h-4]].some(([dx,dy])=>!e.contains(document.elementFromPoint(x+dx,y+dy)))
     }).length
     return {misses,count:nodes.length,minW:Math.min(...bounds.map(b=>b.width)),minH:Math.min(...bounds.map(b=>b.height))}
   })
   check(!row.targets.misses&&row.targets.count===16,'tile hit testing')
   const lives=()=>id('lasso-ropes').getAttribute('aria-label')
   const full=await lives()
   await shot('board')
   stage='ordinary touches'
   await p.evaluate(()=>{
     const sand=document.querySelector('[data-testid=lasso-sand]')
     window.delays=[]
     let since
     sand.addEventListener('touchend',()=>{since=performance.now()},true)
     new MutationObserver(ms=>{
       if(since!=null&&ms.some(m=>m.attributeName==='aria-pressed')){
         window.delays.push(Math.round(10*(performance.now()-since))/10)
         since=null
       }
     }).observe(sand,{subtree:true,attributes:true,attributeFilter:['aria-pressed']})
   })
   for(const i of [0,1,4,6])await tap(i)
   check(same(await picked(),[0,1,4,6]),'rapid four')
   await tap(6)
   await tap(5)
   check(same(await picked(),target),'quick correction')
   row.tapMs=await p.evaluate(()=>window.delays.slice())
   await reset()
   await tap(15,Math.floor(b.width/2)-5,0)
   check(same(await picked(),[15]),'outer edge tap')
   await reset()
   stage='jitter'
   const mid=center(b)
   row.jitter={}
   for(const dx of [0,5,9,13,20]){
     if(dx===0)await tap(0)
     else{
       await start(mid)
       await move(pt(mid.x+dx,mid.y+1))
       await end()
     }
     await frame()
     row.jitter[dx]=await picked()
     await reset()
   }
   // Contrast a short, single move with the same displacement spread over frames.
   await dragSteps()
   if(!before){
     check(Object.values(row.jitter).every(list=>same(list,[0]))&&same(row.gradual20,[0]),'short stroke')
     await start(mid)
     await move(center(await tile(2)))
     await end()
     await ropeDone()
     row.oneMove=await picked()
     check(same(row.oneMove,[0,1,2]),'one move across words')
     await id('tile-3').focus()
     await p.keyboard.press('Enter')
     check(same(await picked(),[0,1,2,3]),'keyboard after stroke')
     await p.keyboard.press('Escape')
     check(!(await picked()).length,'keyboard release')
     await tap(2)
     check(same(await picked(),[2]),'tap after stroke')
     await reset()
   }
   async function dragSteps(){
     await start(mid)
     for(const point of line(mid,pt(mid.x+20,mid.y+1),5))await move(point)
     await end()
     await frame()
     row.gradual20=await picked()
     await reset()
   }
   stage='cancellation'
   const one=center(await tile(1)),two=center(await tile(2))
   const trace=[mid,...line(mid,two,9)]
   async function recover(label){
     await reset()
     await drag(trace)
     await end()
     await ropeDone()
     row[label]=await picked()
     check(same(row[label],[0,1,2]),label)
     await reset()
   }
   if(cdp){
     await tap(15)
     await drag(trace)
     row.cancelLive=await rope()
     await send('touchCancel',[])
     await ropeDone()
     row.cancel=await picked()
     check(same(row.cancel,[15]),'cancel altered selection')
     await recover('afterCancelStroke')
     stage='two fingers'
     await tap(15)
     await drag([mid,...line(mid,one,6)])
     const other=center(await tile(14))
     const farFinger={...other,id:2},held={...one,id:1}
     row.primary=await rope()
     await send('touchStart',[held,farFinger])
     await send('touchMove',[held,{...farFinger,x:other.x+15}])
     await frame()
     row.secondary=await rope()
     await shot('second')
     await send('touchEnd',[{...farFinger,x:other.x+15}])
     await end()
     await ropeDone()
     row.multiple=await picked()
     const jumped=row.secondary.tip&&Math.hypot(row.secondary.tip[0]-one.x,row.secondary.tip[1]-one.y)>35
     row.jump=!!jumped
     check(before?jumped&&!same(row.multiple,[15]):!jumped&&same(row.multiple,[15]),'second finger')
     await shot('second-up')
     await recover('afterMultiStroke')
   }
   if(!before){
     stage='loss of capture'
     await tap(15)
     await p.evaluate(()=>document.addEventListener('gotpointercapture',e=>{
       window.captured={node:e.target,id:e.pointerId}
     },{capture:true,once:true}))
     await drag(trace)
     row.held=await p.evaluate(()=>{
       const {node,id}=window.captured??{}
       if(!node?.hasPointerCapture(id))return false
       node.releasePointerCapture(id)
       return true
     })
     await move(one)
     await end()
     await ropeDone()
     row.afterLost=await picked()
     check(row.held&&same(row.afterLost,[15]),'lost pointer capture')
     await recover('afterLostStroke')
   }
   stage='rotate'
   await tap(15)
   await drag(trace)
   row.rotateLive=await rope()
   await p.setViewportSize({width:viewport.height,height:viewport.width})
   await p.waitForFunction(()=>innerWidth>innerHeight)
   await stable()
   if(!before)await ropeDone().catch(()=>{})
   row.rotated=await rope()
   await shot('rotated')
   await end()
   await ropeDone()
   await p.setViewportSize(viewport)
   await p.waitForFunction(()=>innerHeight>innerWidth)
   await stable()
   row.afterRotate=await picked()
   check(before?row.rotated.count>0:!row.rotated.count&&same(row.afterRotate,[15]),'rotate')
   await shot('rotate-up')
   await recover('afterRotateStroke')
   stage='edge'
   const left=center(await tile(12)),right=center(await tile(15))
   const across=[pt(2,left.y),...line(pt(2,left.y),pt(viewport.width-2,right.y+3),17)]
   await drag(across)
   await end()
   await ropeDone()
   row.edge=await picked()
   check(same(row.edge,[12,13,14,15]),'bottom sweep')
   await reset()
   check(await lives()===full,'accidental pull')
   stage='enclose'
   await drag(loop)
   await p.waitForFunction(pt=>{
     const end=[...document.querySelectorAll('[data-testid=lasso-sand] img')].filter(el=>el.src.includes('strand')).at(-1)?.getBoundingClientRect()
     return end&&Math.hypot(end.x+end.width/2-pt.x,end.y+end.height/2-pt.y)<18
   },loop.at(-1),{timeout:900}).catch(()=>{})
   row.enclosure=await rope()
   await shot('loop')
   await end()
   await frame()
   row.enclosed=await picked()
   check(same(row.enclosed,target),'enclosure')
   await shot('enclosed')
   const tip=row.enclosure.tip
   check(tip&&Math.hypot(tip[0]-loop.at(-1).x,tip[1]-loop.at(-1).y)<18&&row.enclosure.loaded>10,'enclosure ink')
   stage='pull'
   const pulls=[target,...round.groups.map(g=>g.members).filter(m=>!same(m,target))]
   row.groupTaps=[]
   row.fast=[]
   // Capture the intended geometry before sending input, then actual browser hit
   // targets and geometry at contact. No JS driver calls any app handlers.
   await p.evaluate(()=>{
     const pos=node=>{
       const {x,y,width,height}=node.getBoundingClientRect()
       return [Math.round(x+width/2),Math.round(y+height/2)]
     }
     const at=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid
     window.aim=()=>{
       const tiles=[...document.querySelectorAll('[data-testid^="tile-"]')]
       const centers=tiles.map(pos)
       window.positions??=centers
       const free=tiles.filter(t=>t.getAttribute('aria-hidden')!=='true').sort((a,b)=>
         Number(a.dataset.testid.slice(5))-Number(b.dataset.testid.slice(5)))
       if(!free.length||free.some(t=>t.getAttribute('aria-disabled')==='true'))return false
       const options=free.map((el,k)=>{
         const [x,y]=pos(el),[tx,ty]=window.positions[16-free.length+k]
         return {el,x,y,tx,ty,delta:Math.round(Math.hypot(tx-x,ty-y))}
       }).filter(q=>at(q.x,q.y)===q.el.dataset.testid)
       const best=options.sort((a,b)=>b.delta-a.delta)[0]
       if(!best)return false
       const {el,x,y,tx,ty,delta}=best
       window.pressSample={intended:el.dataset.testid,aim:[x,y],destination:[tx,ty],delta,events:[]}
       return [x,y]
     }
     window.positions=[...document.querySelectorAll('[data-testid^="tile-"]')].sort((a,b)=>Number(a.dataset.testid.slice(5))-Number(b.dataset.testid.slice(5))).map(pos)
     for(const type of ['touchstart','touchend','touchcancel'])document.addEventListener(type,e=>{
       const rec=window.pressSample
       if(!rec)return
       const finger=e.changedTouches[0],el=document.querySelector('[data-testid='+rec.intended+']')
       rec.events.push({type,time:Math.round(e.timeStamp),trusted:e.isTrusted,
         target:e.target.closest('[data-testid]')?.dataset.testid,under:at(finger.clientX,finger.clientY),center:pos(el)})
     },true)
   })
   for(let n=0;n<4;n++){
     if(n)for(const i of pulls[n]){
       const {x,y}=center(await tile(i))
       const hit=await p.evaluate(({x,y})=>{
         const e=document.elementFromPoint(x,y)?.closest('[data-testid]')
         return [e?.dataset.testid,e?.getAttribute('aria-disabled')]
       },{x,y})
       await p.touchscreen.tap(x,y)
       row.groupTaps.push({i,x,y,hit,after:await picked()})
     }
     check(same(await picked(),pulls[n]),'group '+n)
     if(!same(await picked(),pulls[n])){
       await shot('group-miss')
       console.log(tag,'reselecting missed group',n)
       await reset()
       for(const i of pulls[n])await id('tile-'+i).tap()
     }
     const footer=await box('lasso-pull')
     check(footer.y>=0&&footer.y+footer.height<=viewport.height&&footer.height>=44,'pull reach')
     await id('lasso-pull').tap()
     if(n<3){
       await p.waitForFunction(([taken,free])=>{
         const get=i=>document.querySelector('[data-testid=tile-'+i+']')
         return taken.every(i=>get(i)?.getAttribute('aria-hidden')==='true')&&get(free)?.getAttribute('aria-disabled')!=='true'
       },[pulls[n],pulls[n+1][0]])
       const aim=await p.waitForFunction(()=>window.aim())
       const [x,y]=await aim.jsonValue()
       await p.touchscreen.tap(x,y)
       const rec=await p.evaluate(()=>{const r=window.pressSample;window.pressSample=null;return r})
       await stable()
       rec.selected=await picked()
       const i=Number(rec.intended.slice(5)),land=center(await tile(i))
       rec.landed=[land.x,land.y]
       const down=rec.events.find(e=>e.type==='touchstart')
       if(down)rec.remaining=Math.round(Math.hypot(land.x-down.center[0],land.y-down.center[1]))
       rec.missed=!same(rec.selected,[i])
       row.fast.push(rec)
       check(down?.trusted,'missing contact')
       if(!before)check(rec.remaining<=1&&rec.delta<=1,'enabled target still travelling')
       if(rec.missed){
         await shot('fast-'+n)
         check(before,'fast moving target '+n)
       }
       await reset()
       await tap(i)
       rec.retry=await picked()
       check(same(rec.retry,[i]),'stable retry '+n)
       await reset()
       check(await lives()===full,'rope spent')
       if(!n)await shot('bundle')
     }
   }
   stage='results'
   await id('results').waitFor()
   const result=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
   row.result={score:result.score,ms:result.ms,expected:lasso.score({round,moves:{pulls},elapsedMs:result.ms})}
   check(result.game==='lasso'&&result.seed===seed&&lassoView(round,pulls).solved&&row.result.expected===result.score,'verdict')
   await p.getByText(String(row.result.score),{exact:true}).first().waitFor()
   await shot('result')
 }catch(e){
   row.issues.push(stage+' '+e.name+' '+(e.stack?.match(/lasso-touch.mjs:\d+/)?.[0]??''))
   await shot('failed').catch(()=>{})
 }finally{
   await ctx.close()
   results.push(row)
   await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.issues.join('; ')||'PASS',row.fast?.map(r=>[r.remaining,r.missed]),row.result)
 }
}
for(const driver of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==driver.name())continue
 const browser=await driver.launch()
 try{for(const locale of ['sr','en'])await run(driver,browser,locale)}finally{await browser.close()}
}
if(!results.length||results.some(r=>r.issues.length))process.exitCode=1
