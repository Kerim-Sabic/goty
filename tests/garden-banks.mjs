import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {canalRound} from '../packages/game-core/canalRoutes.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {validBook,keepersEarned} from '../packages/game-core/expedition.ts'
import {wordsFor} from '../src/bridgeCopy.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'Set GAME_URL to the approved loopback build')
const engine=process.env.BROWSER??'chromium'
assert.ok(['chromium','webkit'].includes(engine))
const routes={north:solveLine(canalRound('north')),east:solveLine(canalRound('east'))}
const key='witlands.journey.2'

async function journey(browser,locale,width,height){
 const context=await browser.newContext({locale,viewport:{width,height},hasTouch:true,isMobile:true,
  reducedMotion:locale==='en'?'no-preference':'reduce',serviceWorkers:'block',acceptDownloads:false})
 await context.routeWebSocket('**/*',socket=>socket.close())
 await context.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  return req.method()==='GET'&&url.origin+'/'===base&&!url.pathname.startsWith('/_play')
    ?route.continue():route.abort()
 })
 const p=await context.newPage(),t=wordsFor(locale),errors=[]
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>errors.push(e.message))
 const id=name=>p.getByTestId(name)
 const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const label=name=>id(name).getAttribute('aria-label')
 const touch=async name=>{
  await id(name).waitFor()
  if(await id('network-notice').isVisible())await id('network-notice').tap()
  await id(name).tap()
 }
 async function trace(cells){
  const count=cells.length
  await p.waitForFunction(n=>parseInt(document.querySelector('[data-testid="garden-count"]')?.textContent)===n,count)
  const filled=await p.locator('[data-testid^="pool-"]').evaluateAll((nodes,water)=>nodes
   .filter(el=>el.getAttribute('aria-label')?.split(' · ').includes(water))
   .map(el=>Number(el.dataset.testid.slice(5))),t('filled'))
  assert.deepEqual(filled,[...cells].sort((a,b)=>a-b))
  const bank=cells[1]===5?'north':cells[1]===11?'east':null
  for(const side of ['north','east']){
   assert.equal(await id('garden-bank-'+side).count(),Number(bank===side))
   assert.equal(await id(side==='north'?'dam-10-11':'dam-5-10').count(),Number(bank===side))
   assert.equal(await id('garden-'+side).count(),Number(!bank))
  }
 }
 async function choices(){
  await trace([10])
  for(const side of ['north','east']){
   const button=id('garden-'+side)
   assert.equal(await label('garden-'+side),t(side))
   assert.equal(await button.evaluate(e=>document.getElementById(e.getAttribute('aria-describedby'))?.textContent),t(side+'Hint'))
   assert.ok((await button.innerText()).includes(t(side)))
   const proposed=button.getByTestId('gift-preview-'+side)
   await proposed.locator('img').evaluate(i=>i.decode())
   assert.equal(await button.locator('[data-testid^="installed-"]').count(),0)
   const gift=await proposed.boundingBox(),view=await button.getByTestId('crossing-scene').boundingBox()
   assert.ok(Math.abs((gift.x+gift.width/2-view.x)/view.width-(side==='north'?.356:.644))<.015)
   const box=await button.boundingBox()
   assert.ok(box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width+.5)
  }
 }
 async function hint(cell,rewind=false){
  await touch('garden-clue')
  if(rewind)assert.notEqual(t('rewind'),t('reset'))
  const mark=t(rewind?'toRing':'spring')
  await p.waitForFunction(([n,text])=>document.querySelector('[data-testid="pool-'+n+'"]')
   ?.getAttribute('aria-label')?.split(' · ').includes(text),[cell,mark])
  assert.equal(await label('garden-clue'),t(rewind?'toRing':'clue'))
  assert.equal((await id('garden-clue').innerText()).trim(),t(rewind?'rewind':'clue'))
 }
 // Real drag, then loss of capture before release. No synthetic save or pointer path.
 async function cancelDrag(){
  const board=id('garden-board')
  await board.scrollIntoViewIfNeeded()
  const r=await board.boundingBox()
  const point=i=>[r.x+(i%5+.5)*r.width/5,r.y+(Math.floor(i/5)+.5)*r.height/5]
  if(engine==='chromium'){
   const cdp=await context.newCDPSession(p)
   const send=(type,cell)=>cdp.send('Input.dispatchTouchEvent',{type,
    touchPoints:cell===undefined?[]:[{x:point(cell)[0],y:point(cell)[1]}]})
   await send('touchStart',10)
   await send('touchMove',11)
   await trace([10,11])
   await send('touchCancel')
   await cdp.detach()
  }else{
   await p.mouse.move(...point(10))
   await board.evaluate(el=>el.addEventListener('pointermove',event=>{
    if(el.hasPointerCapture(event.pointerId))el.releasePointerCapture(event.pointerId)
   },{once:true}))
   await p.mouse.down()
   await p.mouse.move(...point(11))
   await trace([10,11])
   await p.mouse.move(...point(12))
   await p.mouse.up()
  }
  await choices()
 }
 async function complete(side,keys){
  const path=routes[side]
  await touch('garden-'+side)
  await trace(path.slice(0,2))
  await hint(path[2])
  for(let i=2;i<path.length;i++){
   if(keys)await p.keyboard.press(({'1':'ArrowRight','-1':'ArrowLeft','5':'ArrowDown','-5':'ArrowUp'})[path[i]-path[i-1]])
   else await touch('pool-'+path[i])
  }
  await id('garden-market').or(id('market')).or(id('garden-north')).waitFor()
  assert.equal(await id('garden-north').count(),0,'Last tile unexpectedly restarted Garden')
  assert.equal(await id('market').count(),0,'Last tile activated Market without a separate tap')
  await id('garden-market').waitFor()
  await p.waitForFunction(([k,water])=>JSON.stringify(JSON.parse(localStorage.getItem(k)).save.bridge?.water)===JSON.stringify(water),[key,path])
  if(height<720){
   const market=id('garden-market'),redraw=id('garden-redraw')
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   const a=await market.boundingBox(),b=await redraw.boundingBox()
   assert.equal((await market.innerText()).trim(),t('festival'))
   assert.ok(a.x>=0&&a.x+a.width<=b.x&&b.x+b.width<=width+.5&&Math.abs(a.y-b.y)<1)
   for(const box of [a,b])assert.ok(box.height>=44&&box.y>=0&&box.y+box.height<=height+.5,JSON.stringify(box))
  }
  const save=await read()
  assert.ok(validBook(save.bridge))
  return save
 }
 // Measure relative to the stage, including the compact map scene.
 async function position(screen,side){
  const root=id(screen),gift=root.getByTestId('installed-koi'),scene=root.getByTestId('crossing-scene')
  await gift.waitFor()
  await gift.scrollIntoViewIfNeeded()
  const mini=screen==='map-crossing'||screen.startsWith('garden-bank-')
  await gift.locator('img').evaluate(img=>img.decode())
  if(mini)await scene.getByTestId('crossing-mini').locator('img').evaluate(img=>img.decode())
  const fish=scene.getByTestId('crossing-koi')
  if(!mini&&locale==='en'){
   // Observe a visible frame of the free swimmer, distinct from the installed gift.
   await fish.locator('img').evaluate(img=>img.decode())
   await p.waitForFunction(el=>Number(getComputedStyle(el).opacity)>.15,await fish.elementHandle())
   const gap=await root.evaluate((el,left)=>{
    const box=name=>el.querySelector('[data-testid="'+name+'"]').getBoundingClientRect()
    const a=box('installed-koi'),b=box('crossing-koi')
    return left?b.left-a.right:a.left-b.right
   },side==='north')
   assert.ok(gap>0,screen+' '+side+' swimmer clearance '+gap)
  }else if(mini)assert.equal(await fish.count(),0)
  const g=await gift.boundingBox(),b=await scene.boundingBox()
  const x=(g.x+g.width/2-b.x)/b.width
  assert.ok(g.width>0&&g.height>0&&g.y>=b.y-.5&&g.y+g.height<=b.y+b.height+.5)
  assert.ok(side==='north'?x>.25&&x<.45:x>.55&&x<.75,screen+' '+side+' '+x)
  return +x.toFixed(3)
 }
 async function inspect(side,save){
  await id('market-result').waitFor()
  assert.equal((await id('market-result').innerText()).trim(),t('koi')+' · '+t(side))
  const market=await position('market',side)
  await touch('market-done')
  const hub=await position('route-stage',side)
  await touch('route-map')
  const map=await position('map-crossing',side)
  if(p.url()===base)await p.reload()
  else await p.goto(base)
  const returned=await position('map-crossing',side)
  assert.deepEqual(await read(),save)
  await touch('map-expedition')
  assert.ok(Math.abs(await position('route-stage',side)-hub)<.02)
  return {market,hub,map,returned}
 }
 async function redraw(){
  await touch('route-edit')
  await id('market-result').waitFor()
  await touch('garden-back')
  await touch('garden-redraw')
  await choices()
 }
 try{
  await p.goto(base+'?expedition=survey')
  await touch('survey-lock')
  await touch('survey-garden')
  await choices()
  await p.waitForFunction(k=>!!JSON.parse(localStorage.getItem(k))?.save.bridge?.last,key)
  const start=await read()
  assert.equal(start.locale,locale)
  assert.equal(start.rounds,0)
  assert.ok(start.bridge.last&&!start.bridge.water&&!start.bridge.flower)
  await cancelDrag()
  await touch('pool-11')
  await trace([10,11])
  await hint(6)
  await trace([10,11])
  await touch('garden-undo')
  await choices()
  await p.keyboard.press('ArrowRight')
  await trace([10,11])
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('Backspace')
  await trace([10,11])
  const dead=[10,11,6,1,2,7,12]
  for(const cell of dead.slice(2))await touch('pool-'+cell)
  await trace(dead)
  await hint(6,true)
  await trace(dead)
  await touch('garden-clue')
  await trace([10,11,6])
  await hint(5)
  await touch('garden-reset')
  await choices()
  await touch('garden-north')
  await hint(0)
  await touch('pool-6')
  await hint(5,true)
  await touch('garden-clue')
  await trace([10,5])
  await p.keyboard.press('Backspace')
  await choices()
  assert.deepEqual(await read(),start)
  const first=await complete('north',false)
  assert.deepEqual(first,{...start,bridge:{...start.bridge,water:routes.north}})
  assert.equal(keepersEarned(first.bridge),false)
  await touch('garden-market')
  await touch('gift-koi')
  await touch('market-place')
  await id('market-result').waitFor()
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.bridge.flower==='koi',key)
  const saved={...first,bridge:{...first.bridge,flower:'koi'}}
  assert.deepEqual(await read(),saved)
  assert.ok(keepersEarned(saved.bridge))
  const left=await inspect('north',saved)
  await redraw()
  await touch('garden-north')
  const previewNorth=await position('garden-bank-north','north')
  await touch('garden-reset')
  await choices()
  await touch('garden-east')
  await touch('pool-6')
  await trace([10,11,6])
  const previewEast=await position('garden-bank-east','east')
  assert.deepEqual(await read(),saved)
  await touch('garden-back')
  await position('route-stage','north')
  assert.deepEqual(await read(),saved)
  await redraw()
  const moved=await complete('east',true)
  assert.deepEqual(moved,{...saved,bridge:{...saved.bridge,water:routes.east}})
  assert.ok(keepersEarned(moved.bridge))
  await touch('garden-market')
  const right=await inspect('east',moved)
  assert.ok(previewEast-previewNorth>.2)
  for(const stage of Object.keys(left))assert.ok(right[stage]-left[stage]>.2)
  assert.deepEqual(errors,[])
  console.log(engine,locale,width,height,{left,right,previewNorth,previewEast})
 }catch(error){
  console.error(engine,locale,await p.locator('body').innerText(),errors)
  throw error
 }finally{await context.close()}
}

const browser=await ({chromium,webkit})[engine].launch()
try{
 for(const profile of [['en',390,844],['sr',320,568],['bs',320,568],['hr',360,640]])await journey(browser,...profile)
}finally{await browser.close()}
