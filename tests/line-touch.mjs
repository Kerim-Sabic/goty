// One Line. Private web challenge, static loopback only. No event injection into the DOM.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {line,solveLine,clearPath,undoStep,extendPathToCell,nextWaypointIndex} from '../packages/game-core/line.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8517/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric HTTP loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const out='.cache/quality/mesa/line-touch/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const reports=[]
async function exercise(browser,locale){
 const sr=locale==='sr',type=browser.browserType(),tag=type.name()+'-'+locale
 const viewport=sr?{width:320,height:568}:{width:390,height:844}
 const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport,locale:sr?'sr-RS':'en-US',serviceWorkers:'block'})
 const p=await ctx.newPage(),cdp=type===chromium?await ctx.newCDPSession(p):null
 const round=line.generate(25,'easy',locale,'endless'),solution=solveLine(round)
 const row={tag,drag:cdp?'touch':'mouse',observed:{},issues:[]}
 const check=(flag,label)=>{if(!flag)row.issues.push(label)}
 const id=k=>p.getByTestId('line-'+k),shot=k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png'})
 const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 let stage='open',grid,held
 const point=(i,jitter=0)=>({
   x:Math.round(grid.x+(i%5+.5)*grid.unit+jitter),
   y:Math.round(grid.y+(Math.floor(i/5)+.5)*grid.unit-jitter)
 })
 async function measure(){
   await p.waitForFunction(()=>{
     const board=document.querySelector('[data-testid=line-board]')
     if(!board)return false
     const b=board.getBoundingClientRect(),token=[innerWidth,innerHeight,b.x,b.y,b.width,b.height].join()
     window.still=token===window.geometry?window.still+1:0
     window.geometry=token
     if(window.still<5)return false
     window.still=0
     return true
   })
   grid=await id('board').evaluate(el=>{
     const b=el.getBoundingClientRect(),g=el.querySelector('canvas').getBoundingClientRect()
     return {x:g.x,y:g.y,unit:g.width/5,boardWidth:b.width,boardY:b.y}
   })
   check(grid.unit>36&&Math.abs(grid.unit*5-Math.floor(grid.boardWidth*900/1024))<2,'grid calibration')
   return grid
 }
 const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 async function start(i){
   held={...point(i),id:1}
   if(cdp)await send('touchStart',[held])
   else{await p.mouse.move(held.x,held.y);await p.mouse.down()}
 }
 async function move(i,jitter=0,steps=1){
   const to=point(i,jitter),from=held
   for(let n=1;n<=steps;n++){
     held={id:1,x:Math.round(from.x+(to.x-from.x)*n/steps),y:Math.round(from.y+(to.y-from.y)*n/steps)}
     if(cdp)await send('touchMove',[held])
     else await p.mouse.move(held.x,held.y)
   }
 }
 async function end(cancel=false){
   if(cdp)await send(cancel?'touchCancel':'touchEnd',[])
   else await p.mouse.up()
   held=null
 }
 const tap=async i=>{
   const {x,y}=point(i)
   await p.touchscreen.tap(x,y)
 }
 function model(cells){
   return cells.reduce((path,i)=>extendPathToCell(round,path,i).path,clearPath(round))
 }
 const read=async()=>{
   await frame()
   return id('board').evaluate(board=>{
     const label=board.getAttribute('aria-label').match(/\d+/g).map(Number)
     const progress=document.querySelector('[data-testid=line-progress]').textContent
     const chalk=board.lastElementChild,b=chalk.getBoundingClientRect(),g=board.querySelector('canvas').getBoundingClientRect()
     const active=Number(getComputedStyle(chalk).opacity)>.93
     const head=active?Math.floor((b.x+.09*b.width-g.x)*5/g.width)+5*Math.floor((b.y+.902*b.height-g.y)*5/g.height):null
     return {n:label[0],next:label[2],count:parseInt(progress,10),head}
   })
 }
 async function expect(name,path,drag=false){
   const s=row.observed[name]=await read()
   check(s.n===path.length&&s.count===path.length&&s.next===Math.min(round.waypoints.length,nextWaypointIndex(round,path)+1),name+' count')
   check(s.head===(drag?path.at(-1):null),name+' chalk')
   return s
 }
 async function reset(){
   if((await read()).n>1){
     await id('clear').tap()
     if((await read()).n!==1){
       row.extraClears=(row.extraClears??0)+1
       check(before&&cdp,'missed cleanup Clear')
       await id('clear').tap()
     }
   }
   await expect('reset',clearPath(round))
 }
 async function begin(){
   await start(18)
   await move(19,0,3)
   await move(24,0,3)
   await expect(stage+' prefix',model([19,24]),true)
 }
 try{
   p.setDefaultTimeout(6500)
   p.on('pageerror',()=>row.issues.push('page error'))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',route=>{
     const r=route.request()
     return r.method()==='GET'&&new URL(r.url()).origin+'/'===base?route.continue():route.abort()
   })
   await p.addInitScript(()=>{
     window.contacts=[]
     for(const type of ['pointerdown','pointermove','pointerup','pointercancel','click']){
       document.addEventListener(type,e=>{
         if(e.type==='pointermove'&&!e.buttons)return
         if(type==='click'&&!e.isTrusted)return
         window.contacts.push({type,target:e.target.closest('[data-testid]')?.dataset.testid,primary:e.isPrimary,kind:e.pointerType,trusted:e.isTrusted,x:Math.round(e.clientX),y:Math.round(e.clientY),t:Math.round(e.timeStamp)})
       },true)
     }
   })
   const url=base+'?game=line&mode=endless&difficulty=easy&locale='+locale+'&seed=25'+(sr?'&large=1':'')
   await p.goto(url,{waitUntil:'domcontentloaded'})
   await id('board').waitFor({timeout:18000})
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   row.grid=await measure()
   const history=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history)
   const initialHistory=await history()
   row.controls=await p.evaluate(()=>['undo','clear','exit'].map(action=>{
     const element=document.querySelector('[data-testid=line-'+action+']')
     const {x,y,width,height}=element.getBoundingClientRect()
     return {action,width,height,visible:x>=0&&y>=0&&x+width<=innerWidth&&y+height<=innerHeight}
   }))
   check(row.controls.every(b=>b.visible&&b.height>=44&&b.width>=44),'control bounds')
   await expect('initial',clearPath(round))
   await shot('board')
   stage='tap'
   await tap(13)
   await expect('wall',model([13]))
   await tap(19)
   await expect('tap',model([19]))
   await tap(24)
   await tap(23)
   await expect('corner taps',model([19,24,23]))
   await tap(19)
   await expect('occupied tap',model([19,24,23,19]))
   await id('undo').tap()
   await expect('undo to start',undoStep(round,model([19])))
   stage='corner'
   await start(18)
   for(const i of [19,24,23,22,21,20,15])await move(i,i%2?4:-4)
   const fast=model([19,24,23,22,21,20,15])
   await expect('fast',fast,true)
   await shot('fast')
   await move(20)
   await move(21)
   await expect('backtrack',fast.slice(0,-2),true)
   await end()
   const hitControl=async name=>{
     const b=await id(name).boundingBox()
     const x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2)
     check(x<viewport.width&&y<viewport.height&&b.height>=44,name+' bounds')
     await p.touchscreen.tap(x,y)
   }
   await hitControl('undo')
   row.firstUndo=await read()
   await shot('undo')
   row.afterPaint=await read()
   check(row.afterPaint.n===5||before&&cdp&&row.afterPaint.n===6,'post-drag undo')
   if(row.afterPaint.n===6){
     await hitControl('undo')
     await expect('second undo',undoStep(round,fast.slice(0,-2)))
   }
   await reset()
   row.quick=[]
   for(const action of ['undo','clear']){
     for(const frames of [0,4]){
       await start(18)
       await move(19,0,3)
       await move(24,0,3)
       await move(23,0,3)
       await end()
       for(let f=0;f<frames;f++)await frame()
       await hitControl(action)
       const seen=await read()
       const events=await p.evaluate(()=>window.contacts.slice(-7))
       const press=events.findLast(e=>e.type==='pointerdown'&&e.target==='line-'+action)
       const prev=events.findLast(e=>e.type==='pointerup'&&e.target==='line-board')
       const click=events.some(e=>e.type==='click'&&e.target==='line-'+action)
       const expected=action==='undo'?3:1
       const attempt={action,gapMs:press&&prev?press.t-prev.t:null,click,n:seen.n,expected}
       row.quick.push(attempt)
       check(press?.trusted&&prev?.trusted,'missing input '+action)
       if(seen.n!==expected){
         check(before&&cdp&&seen.n===4&&!click,'lost or repeated '+action)
         await hitControl(action)
         attempt.recovered=(await read()).n
         check(attempt.recovered===expected,'second press '+action)
       }
       await reset()
     }
   }
   if(before&&cdp)check(row.quick.some(v=>v.n===4&&!v.click),'miss not reproduced')
   const prefix=model([19,24])
   if(cdp){
     stage='cancel'
     await begin()
     await end(true)
     await expect('cancel',prefix)
     await tap(23)
     await expect('fresh tap',model([19,24,23]))
     await reset()
     stage='thumb'
     await begin()
     const second={...point(18),id:2}
     await send('touchStart',[held,second])
     row.secondDown=await read()
     const other={...point(22),id:2}
     await send('touchMove',[held,other])
     row.secondMoved=await read()
     await shot('second')
     await send('touchEnd',[other])
     await move(23)
     await end()
     row.secondUp=await read()
     await shot('after-second')
     check([row.secondDown,row.secondMoved,row.secondUp].every(v=>v.n===3&&v.count===3&&v.next===2)&&row.secondUp.head===null,'secondary pointer changed path')
     await tap(23)
     await expect('after thumb',model([19,24,23]))
     await reset()
   }
   stage='rotate'
   await start(18)
   for(const i of solution.slice(1,21))await move(i)
   const portrait=solution.slice(0,21)
   await expect('before rotation',portrait,true)
   const anchor={...held}
   await p.setViewportSize({width:viewport.height,height:viewport.width})
   await p.waitForFunction(()=>innerWidth>innerHeight)
   row.landscape=await measure()
   row.resize=await read()
   await shot('rotate')
   // A small drift inside the original cell, over a different occupied
   // square once the board moves. Keep both positions inside the viewport.
   held={...anchor,x:anchor.x+16}
   row.drift={x:held.x,y:held.y}
   check(held.x<viewport.height&&held.y<viewport.width,'rotation target off screen')
   if(cdp)await send('touchMove',[held])
   else await p.mouse.move(held.x,held.y)
   row.oldMove=await read()
   await end()
   await p.setViewportSize(viewport)
   await p.waitForFunction(()=>innerHeight>innerWidth)
   await measure()
   row.returned=await read()
   await shot('return')
   const col=Math.floor((row.drift.x-row.landscape.x)/row.landscape.unit)
   const r=Math.floor((row.drift.y-row.landscape.y)/row.landscape.unit)
   const stale=extendPathToCell(round,portrait,5*r+col)
   row.staleCell=5*r+col
   check(stale.action==='backtrack','rotation setup')
   if(before)check(row.resize.head===4&&row.returned.n===stale.path.length,'rotation not reproduced')
   else check([row.resize,row.oldMove,row.returned].every(v=>v.head===null&&v.n===21&&v.next===6),'rotation kept stroke')
   check(row.returned.head===null,'chalk after release')
   await reset()
   stage='new stroke'
   await begin()
   await move(20)
   await expect('fast bridge',model([19,24,20]),true)
   await move(24)
   await expect('occupied jump',prefix,true)
   await end()
   await reset()
   check(JSON.stringify(await history())===JSON.stringify(initialHistory),'accidental result')

   stage='solve'
   const first=await p.evaluate(()=>window.contacts.length)
   await start(solution[0])
   // One uninterrupted path, with bounded fingertip offsets on corners.
   for(let i=1;i<solution.length;i++){
     const target=solution[i],offset=[0,4,-3,5,-5][i%5]
     await move(target,offset,3)
     if([6,10,14,18,23].includes(i))await expect('solve '+i,solution.slice(0,i+1),true)
     if(i===23)await shot('last-turn')
   }
   await end()
   await p.getByTestId('results').waitFor()
   const events=await p.evaluate(n=>window.contacts.slice(n).filter(e=>e.type.startsWith('pointer')),first)
   const startEvent=events.find(e=>e.type==='pointerdown'),up=events.find(e=>e.type==='pointerup')
   row.strokeMs=up?.t-startEvent?.t
   row.moves=events.filter(e=>e.type==='pointermove').length
   check(events.every(e=>e.trusted)&&startEvent?.kind===row.drag&&row.strokeMs>0&&
     events.filter(e=>e.type==='pointerdown').length===1,'continuous gesture')
   const saved=await history(),record=saved[0]
   const replay={round,moves:{path:solution},elapsedMs:record.ms}
   row.result={score:record.score,expected:line.score(replay),elapsedMs:record.ms,par:round.parTimeMs}
   check(line.validate(replay)&&record.game==='line'&&record.seed===25&&record.ms>=row.strokeMs&&
     row.result.expected===record.score&&JSON.stringify(saved.slice(1))===JSON.stringify(initialHistory),'verdict')
   await p.getByText(String(record.score),{exact:true}).first().waitFor()
   await shot('result')
   stage='touch traversal'
   // A second fresh presentation gives WebKit a full trusted touch path as taps.
   // Keep the session, history and ordinary game clock intact.
   row.contacts=await p.evaluate(()=>window.contacts)
   await p.reload({waitUntil:'domcontentloaded'})
   await id('board').waitFor({timeout:16000})
   await measure()
   await expect('fresh board',clearPath(round))
   for(let i=1;i<solution.length;i++){
     await tap(solution[i])
     if(i<24)await expect('tap '+i,solution.slice(0,i+1))
   }
   await p.getByTestId('results').waitFor()
   const after=await history(),second=after[0]
   const taps=await p.evaluate(()=>window.contacts.filter(e=>e.type==='pointerdown'))
   row.tapSolve={contacts:taps.length,duration:taps.at(-1).t-taps[0].t,elapsedMs:second.ms,
     expected:line.score({round,moves:{path:solution},elapsedMs:second.ms}),score:second.score}
   check(taps.length===24&&taps.every(e=>e.trusted&&e.kind==='touch'&&e.target==='line-board'),'touch path')
   check(second.game==='line'&&second.seed===25&&row.tapSolve.score===row.tapSolve.expected&&
     JSON.stringify(after.slice(1))===JSON.stringify(saved),'tap result or duplicate')
   await p.getByText(String(second.score),{exact:true}).first().waitFor()
   await shot('tap-result')
 }catch(e){
   row.issues.push(stage+' '+e.name+' '+(e.stack?.match(/line-touch.mjs:\d+/)?.[0]??''))
   await shot('failure').catch(()=>{})
 }finally{
   const trace=await p.evaluate(()=>window.contacts).catch(()=>[])
   if(row.contacts)row.tapContacts=trace
   else row.contacts=trace
   await ctx.close()
   await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
   reports.push(row)
   console.log(tag,row.issues,row.quick?.map(q=>q.n),row.returned?.n,row.strokeMs,row.result,row.tapSolve)
 }
}
for(const driver of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==driver.name())continue
 const browser=await driver.launch()
 try{for(const locale of ['sr','en'])await exercise(browser,locale)}finally{await browser.close()}
}
if(!reports.length||reports.some(r=>r.issues.length))process.exitCode=1
