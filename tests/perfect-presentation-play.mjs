// Serve the two isolated web exports on loopback before running.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {generate,evaluateSlice,polygonCentroid} from '../packages/game-core/perfect.ts'
import {sliceOffset,canonicalCut} from '../packages/game-core/slicePresentation.ts'
const before=process.env.BEFORE??'http://127.0.0.1:8350/'
const after=process.env.AFTER??'http://127.0.0.1:8351/'
for(const url of [before,after])assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const profiles=[[320,568,'sr',4],[390,844,'en',6],[430,932,'bs',8],[1280,800,'hr',5]]
const out='.cache/quality/mesa/slice'
await mkdir(out,{recursive:true})
async function run(engine){
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{
  for(const [width,height,locale,seed] of profiles){
   const compact=width===320,desktop=width>500
   const p=await browser.newPage({viewport:{width,height},hasTouch:!desktop,isMobile:!desktop,locale,serviceWorkers:'block',
     reducedMotion:compact?'reduce':'no-preference',colorScheme:desktop?'light':'dark'})
   const id=k=>p.getByTestId(k),pad=id('slice-pad'),score=id('perfect-craft-score')
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(6500)
   await p.route('**/*',r=>[before,after].includes(new URL(r.request().url()).origin+'/')?r.continue():r.abort())
   await p.addInitScript(({locale,compact})=>localStorage.setItem('witlands.save.1',JSON.stringify({
      captured:true,locale,large:compact,reduced:compact,sound:false,music:false
   })),{locale,compact})
   const round=generate(seed,'medium',locale,'endless','slice')
   const t=round.tests[0],offset=sliceOffset(t,round),cy=polygonCentroid(t.vertices).y+offset.y
   const painted=()=>p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     for(let i=0;i<7;i++)await new Promise(requestAnimationFrame)
   })
   async function shot(k){
    await painted()
    await p.screenshot({path:out+'/'+engine.name()+'-'+width+'-'+k+'.png'})
   }
   async function open(url,mode='endless'){
    await p.goto(url+'?game=perfect&difficulty=medium&locale='+locale+'&mode='+mode+'&seed='+seed+'&variant=slice')
    await pad.waitFor()
    await p.locator('canvas').first().waitFor()
    await painted()
    if(compact)assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings.large),true)
   }
   async function cut(y,interrupt=false){
    const b=await pad.boundingBox()
    const line=i=>p.mouse.move(b.x+b.width*i,b.y+b.height*y,{steps:i>.5?14:1})
    await line(.01)
    await p.mouse.down()
    await line(.99)
    if(interrupt)await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await p.mouse.up()
    await painted()
    if(interrupt)assert.equal(await score.count(),0)
   }
   async function check(k,y,off){
    const ev=evaluateSlice(t,canonicalCut({x:.01,y},{x:.99,y},off),'medium')
    await score.waitFor()
    const n=parseInt(await score.innerText())
    assert.ok(Math.abs(n-ev.score)<=5,[k,width,n,ev.score].join(' '))
    await shot(k)
    const badge=id('slice-ratio-0')
    if(await badge.count()){
     const a=await badge.boundingBox(),b=await id('slice-ratio-1').boundingBox(),box=await pad.boundingBox()
     assert.ok(Math.abs(a.x-b.x)>=a.width||Math.abs(a.y-b.y)>=a.height)
     for(const v of [a,b])assert.ok(v.x>=box.x&&v.y>=box.y&&v.x+v.width<=box.x+box.width&&v.y+v.height<=box.y+box.height)
    }
    const cta=await id('perfect-cta').boundingBox()
    assert.ok(cta.y+cta.height<=height&&cta.height>=44)
    await id('perfect-cta').click()
    await pad.waitFor({state:'hidden'})
    return n
   }
   try{
    await open(before)
    await shot('A')
    await cut(.5)
    const baseline=await check('A-result',.5,{x:0,y:0})
    await open(after)
    await shot('B')
    await cut(.5)
    const revised=await check('B-midpoint',.5,offset)
    await open(after)
    if(desktop)await pad.click()
    else await pad.tap()
    await painted()
    assert.equal(await score.count(),0)
    await cut(cy,true)
    const y=Math.round(cy*100)/100
    if(desktop){
     await pad.focus()
     const go=async (key,n)=>{for(let i=0;i<n;i++)await p.keyboard.press(key)}
     await p.keyboard.press('Space')
     await go('ArrowRight',3)
     await p.keyboard.press('Escape')
     assert.equal(await score.count(),0)
     await go('ArrowLeft',7)
     await go(y>.5?'Shift+ArrowDown':'Shift+ArrowUp',Math.round(Math.abs(y-.5)*100))
     await p.keyboard.press('Space')
     await go('ArrowRight',20)
     await shot('keyboard')
     await p.keyboard.press('Space')
    }else await cut(y)
    const assisted=await check('B-result',y,offset)
    await open(after,'duel')
    await cut(.5)
    const duel=await check('duel-result',.5,{x:0,y:0})
    assert.equal(duel,baseline)
    assert.deepEqual(errors,[])
    console.log(engine.name(),width,locale,'old midpoint, revised midpoint, aimed, duel midpoint',baseline,revised,assisted,duel)
   }catch(e){await shot('error');throw e}
   finally{await p.unrouteAll({behavior:'ignoreErrors'});await p.context().close()}
  }
 }finally{await browser.close()}
}
await Promise.all([run(chromium),run(webkit)])
