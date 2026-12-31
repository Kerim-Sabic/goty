// Serve the two isolated web exports on loopback before running.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {scalePractice,band} from '../packages/game-core/scalePresentation.ts'
import {chain} from '../packages/game-core/scale.ts'
const before=process.env.BEFORE??'http://127.0.0.1:8350/'
const after=process.env.AFTER??'http://127.0.0.1:8351/'
for(const url of [before,after])assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const profiles=[[320,568,'sr',23],[390,844,'en',8],[430,932,'bs',12],[1024,768,'hr',9]]
const out='.cache/quality/mesa/scale'
await mkdir(out,{recursive:true})
async function run(engine){
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{
  const clean=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'})
  clean.setDefaultTimeout(7000)
  await clean.route('**/*',r=>new URL(r.request().url()).origin+'/'===after?r.continue():r.abort())
  await clean.goto(after+'?expedition=1')
  await clean.getByTestId('drop').waitFor()
  assert.equal(await clean.getByTestId('size-fine').count(),0)
  await clean.getByTestId('drop').click()
  await clean.getByTestId('route-next').waitFor()
  console.log(engine.name(),'clean expedition PASS')
  await clean.close()
  for(const [width,height,locale,seed] of profiles){
   const compact=width===320,desktop=width>500
   const p=await browser.newPage({viewport:{width,height},hasTouch:!desktop,isMobile:!desktop,locale,serviceWorkers:'block',
     reducedMotion:compact?'reduce':'no-preference',colorScheme:desktop?'light':'dark'})
   const id=k=>p.getByTestId(k),rail=id('ruler')
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(6500)
   await p.route('**/*',r=>[before,after].includes(new URL(r.request().url()).origin+'/')?r.continue():r.abort())
   await p.addInitScript(({locale,compact})=>localStorage.setItem('witlands.save.1',JSON.stringify({
      captured:true,locale,large:compact,reduced:compact,sound:false,music:false
   })),{locale,compact})
   const painted=()=>p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     for(let i=0;i<7;i++)await new Promise(requestAnimationFrame)
   })
   async function shot(k){
    await painted()
    await p.screenshot({path:out+'/'+engine.name()+'-'+width+'-'+k+'.png'})
   }

   const url='?game=scale&mode=endless&seed='+seed+'&locale='+locale
   async function open(base,rev){
     await p.goto(base+url+(rev?'&scaleRev=sight-1':''))
     await rail.waitFor()
     await painted()
     assert.equal(await id('size-fine').count(),Number(base===after&&rev))
   }
   await open(before,false)
   await shot('A')
   const original=await rail.getAttribute('aria-valuenow')
   await open(after,false)
   assert.equal(await rail.getAttribute('aria-valuenow'),original)
   await open(after,true)
   await shot('B')
   const round=scalePractice.generate(seed,'easy',locale,'endless')
   const {unit}=chain[round.piece],{step}=band(unit)
   const val=async()=>Number(await rail.getAttribute('aria-valuenow'))
   const expect=async n=>p.waitForFunction(n=>Number(document.querySelector('[data-testid=ruler]').getAttribute('aria-valuenow'))===n,n)
   const start=round.start,initial=await id('guess').textContent()
   await expect(start)
   const box=await rail.boundingBox(),x=box.x+30,y=box.y+20
   const down=async()=>{await p.mouse.move(x,y);await p.mouse.down()}
   const move=()=>p.mouse.move(x+45,y,{steps:3})
   const cta=await id('drop').boundingBox()
   assert.ok(cta.height>=44&&cta.y+cta.height<=height+1)
   if(!desktop)await p.touchscreen.tap(Math.round(x),Math.round(y))
   await down()
   await painted()
   assert.equal(await id('guess').textContent(),initial)
   await move()
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
   await p.mouse.up()
   await painted()
   assert.equal(await id('guess').textContent(),initial)
   await down();await move();await p.mouse.up();await painted()
   const coarse=await val()
   assert.ok(coarse>start)
   await id('size-reset').click()
   await expect(start)
   await id('size-fine').click()
   await down();await move();await p.mouse.up();await painted()
   assert.ok(await val()>start&&await val()<coarse)
   await id('size-reset').click()
   await id('size-plus').click()
   await expect(+(start+step).toFixed(2))
   await id('size-minus').click()
   await expect(start)
   await rail.focus()
   if(seed===8){
    for(const key of ['Home','PageUp','PageUp',...Array(5).fill('Shift+ArrowRight'),'ArrowLeft','ArrowLeft'])await p.keyboard.press(key)
    await expect(3.48)
    await p.keyboard.press('Enter')
    await id('scale-stamp').waitFor()
    assert.match(await p.locator('body').innerText(),/0.01 m too big/)
    assert.equal(await id('scale-stamp').getAttribute('aria-label'),'100 / 100')
    await shot('near')
   }else{
    await p.keyboard.press('ArrowRight')
    await expect(+(start+step).toFixed(2))
    if(compact){
     await id('size-reset').click()
     const scene=await id('scale-scene').boundingBox()
     await p.mouse.move(140,scene.y+100)
     await p.mouse.down()
     await p.mouse.move(140,scene.y+56)
     await p.mouse.up()
     await painted()
     assert.ok(await val()>start)
    }
    await id('drop').click()
   }
   await id('scale').waitFor({state:'hidden'})
   assert.doesNotMatch(await p.locator('body').innerText(),/Round rejected/)
   assert.deepEqual(errors,[])
   await p.close()
   console.log(engine.name(),width,locale,'PASS')
  }
 }finally{await browser.close()}
}
await Promise.all([run(chromium),run(webkit)])
