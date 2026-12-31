import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=process.env.GAME_URL??'http://127.0.0.1:8403/'
const baseline=process.env.BASELINE_URL
const output='.cache/quality/survey-recovery/'
for(const u of [url,baseline].filter(Boolean))assert.match(u,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const shots=['crossing-scene','crossing-posts','crossing-reference','survey-plus','survey-minus','survey-ruler','survey-lock']
const cases=[
 [390,844,'en','rail','hold'],
 [320,568,'sr','posts','retry'],
 [402,874,'hr','canal','online'],
 [430,932,'bs','dusk','retry'],
 [1032,1376,'en','posts','online'],
 [360,640,'sr','rail','leave'],
]
async function run(browser,base,[width,height,locale,asset,mode],compare){
 const tag=[browser.browserType().name(),width,asset,mode].join('-')
 const dir=output+new URL(base).port+'/'
 await mkdir(dir,{recursive:true})
 const ctx=await browser.newContext({locale,viewport:{width,height},isMobile:width<500,hasTouch:true,
  timezoneId:'UTC',reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap(),errors=[]
 p.setDefaultTimeout(10000)
 p.on('pageerror',e=>errors.push(e.message))
 const held=Promise.withResolvers()
 let intercept=!compare,interrupted=0,retried=0
 await p.clock.setFixedTime('2026-12-31T'+(asset==='dusk'?'22':'12')+':15:00Z')
 await p.addInitScript(large=>localStorage.setItem('witlands.save.1',JSON.stringify({
  large,calm:true,reduced:true,sound:false,haptics:false
 })),locale==='sr')
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const path=new URL(r.request().url())
   if(path.origin!==new URL(base).origin)return r.abort()
   if(path.pathname.includes('/crossing/'+asset+'.')&&path.pathname.endsWith('.webp')){
     if(intercept){
       interrupted++
       if(mode!=='hold')return r.abort('failed')
       await held.promise
     }else retried++
   }
   await r.continue()
 })
 const read=async()=>Number((await id('survey-reading').innerText()).replace(',','.').split(' ')[0])
 const snap=name=>p.screenshot({path:dir+tag+'-'+name+'.png'})
 const last=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save.bridge?.last)
 const ready=()=>p.waitForFunction(()=>['crossing-posts','crossing-canal','crossing-reference'].every(name=>{
    const image=document.querySelector('[data-testid="'+name+'"] img')
    return image?.naturalWidth&&image.complete
 })&&!document.querySelector('[data-testid="survey-lock"]')?.matches('[aria-disabled=true]'))
 try{
   await p.goto(base+'?expedition=survey&locale='+locale,{waitUntil:'domcontentloaded'})
   await id('survey-ruler').waitFor()
   if(!compare){
     if(mode!=='hold')await id('survey-retry').waitFor()
     assert.equal(await id('survey-lock').getAttribute('aria-disabled'),'true')
     await tap('survey-plus')
     assert.equal(await read(),3.1)
     await id('survey-lock').evaluate(n=>n.click())
     assert.equal(await id('survey-answer').count(),0)
     assert.ok(!await last())
     if(mode!=='hold')await snap('error')
     intercept=false
     if(mode==='hold')held.resolve()
     if(mode==='online')await p.evaluate(()=>dispatchEvent(new Event('online')))
     if(mode==='retry')await tap('survey-retry')
     if(mode==='leave'){
       await tap('survey-back')
       await id('survey').waitFor({state:'detached'})
       assert.ok(!await last())
       assert.ok(interrupted>0)
       return
     }
   }
   await ready()
   if(!compare){
     assert.ok(interrupted>0)
     assert.ok(retried>0||mode==='hold')
     assert.equal(await read(),3.1)
     await tap('survey-reset')
     await p.waitForFunction(()=>document.querySelector('[data-testid="survey-reading"]')?.innerText.match(/^3[.,]0/))
     await p.waitForFunction(()=>document.querySelector('[data-testid="canal-frame"] img')?.naturalWidth)
   }
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
   const geometry=await Promise.all(shots.map(k=>id(k).boundingBox()))
   await snap('ready')
   if(compare)return geometry

   const ruler=id('survey-ruler'),box=await ruler.boundingBox(),y=box.y+10
   await ruler.evaluate(n=>n.addEventListener('pointerdown',e=>{n.dataset.pointer=String(e.pointerId)}))
   for(const action of ['Escape','blur','hidden','lost']){
     await p.mouse.move(box.x+box.width*.3,y)
     await p.mouse.down()
     await p.mouse.move(box.x+box.width*.81,y,{steps:4})
     await p.waitForFunction(()=>parseFloat(document.querySelector('[data-testid="survey-reading"]')?.innerText)>5)
     const during=await read()
     assert.ok(during>5,'moved before '+action+' '+during+' '+await ruler.getAttribute('data-pointer'))
     await ruler.dispatchEvent('pointercancel',{pointerId:999,bubbles:true})
     await p.keyboard.press('ArrowLeft')
     await id('survey-lock').evaluate(el=>el.click())
     assert.equal(await read(),during)
     assert.ok(!await last())
     if(action==='Escape')await p.keyboard.press(action)
     if(action==='blur')await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
     if(action==='hidden')await p.evaluate(()=>{
       Object.defineProperty(document,'hidden',{configurable:true,value:true})
       document.dispatchEvent(new Event('visibilitychange'))
       delete document.hidden
       document.dispatchEvent(new Event('visibilitychange'))
     })
     if(action==='lost')await ruler.dispatchEvent('lostpointercapture',{pointerId:Number(await ruler.getAttribute('data-pointer')),bubbles:true})
     await p.mouse.up()
     await p.waitForFunction(()=>document.querySelector('[data-testid="survey-reading"]')?.innerText.match(/^3[.,]0/))
     assert.equal(await read(),3,action)
   }
   await p.keyboard.press('PageUp')
   await p.keyboard.press('PageUp')
   assert.equal(await read(),5)
   await tap('survey-lock')
   await id('survey-answer').waitFor()
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save.bridge?.last?.guess===5)
   assert.deepEqual(await last(),{seed:0,score:100,guess:5})
   await snap('answer')
   assert.deepEqual(errors,[])
   return geometry
 }catch(e){
    await snap('error-end')
    console.error(tag,interrupted,retried,errors)
    throw e
 }finally{held.resolve();await ctx.close()}
}
const result=[]
for(const engine of [chromium,webkit].filter(b=>!process.env.BROWSER||process.env.BROWSER===b.name())){
 const browser=await engine.launch()
 try{
   for(const row of cases){
     const before=baseline&&row[4]!=='leave'?await run(browser,baseline,row,true):null
     const after=await run(browser,url,row,false)
     if(before)for(let i=0;i<shots.length;i++)for(const key in before[i]){
       assert.ok(Math.abs(before[i][key]-after[i][key])<=.02,shots[i]+' '+key+' '+before[i][key]+' vs '+after[i][key])
     }
     result.push({browser:engine.name(),row,before,after})
     console.log(engine.name(),row.join(' '),'pass')
   }
 }finally{await browser.close()}
}
await writeFile(output+new URL(url).port+'/proof.json',JSON.stringify({shots,result},null,2))
