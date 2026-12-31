// Run against an exported playtest with no store credentials.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
const url=process.env.GAME_URL||'http://127.0.0.1:8340/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const root='.cache/quality/bridge/'+new URL(url).port+'/'+driver.name()
await mkdir(root,{recursive:true})
const browser=await driver.launch(),errors=[],timeline=[]
try{
 for(const [width,height,locale,arm] of [[390,844,'en','1'],[320,568,'sr','relative'],[360,740,'bs','1'],[430,932,'hr','relative']]){
  const still=locale!=='en'
  const page=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,reducedMotion:still?'reduce':'no-preference'})
  page.setDefaultTimeout(8500)
  await page.addInitScript(low=>{
    if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({large:low,calm:low,reduced:low,sound:false,haptics:false}))
  },still)
  const id=k=>page.getByTestId(k),read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  const frames=n=>page.evaluate(n=>new Promise(done=>{function step(){if(!--n)done();else requestAnimationFrame(step)}requestAnimationFrame(step)}),n)
  const snap=async name=>{
    await page.evaluate(()=>document.fonts.ready)
    await frames(4)
    const seats=await page.getByRole('button').evaluateAll(xs=>xs.map(el=>{const {x,y,width,height}=el.getBoundingClientRect();return {name:el.getAttribute('aria-label'),x,y,width,height}}))
    await page.screenshot({path:root+'/'+locale+'-'+name+'.png'})
    timeline.push({name,locale,width,height,still,arm,clock:await page.evaluate(()=>performance.now()),seats})
    if(name!=='map')for(const t of seats)assert.ok(t.x>-.6&&t.x+t.width<width+.6&&t.y>-.6&&t.y+t.height<height+.6,JSON.stringify({name,locale,t}))
  }
  page.on('pageerror',e=>errors.push(e.message))
  try{
   await page.goto(url+'?expedition='+arm+'&locale='+locale)
   await id('drop').waitFor()
   await snap('idle')
   const box=await id('scale-scene').boundingBox(),x=box.x+box.width*.72,y=box.y+box.height*.72
   await page.mouse.move(x,y)
   await page.mouse.down()
   await page.mouse.move(x,y+(locale==='sr'?92:-74),{steps:5})
   await snap('drag')
   await page.mouse.up()
   if(arm==='relative')assert.equal(await id('ruler').count(),0)
   await id('drop').tap()
   await id('scale-stamp').waitFor()
   assert.equal((await read()).rounds,1)
   await snap('answer')
   if(locale==='sr')await page.reload()
   await id('route-next').waitFor()
   await snap('section1')
   assert.equal((await read()).bridge.steps[0].adjusted,true)
   if(locale==='sr')assert.equal((await read()).started,false)
   await id('route-map').tap()
   await id('map-crossing').waitFor()
   await frames(22)
   await snap('map')
   await id('map-scores').tap()
   assert.equal(await page.locator('[data-testid^="score-"]').count(),14)
   await id('map-expedition').tap()
   for(const section of [2,3]){
    await id('route-next').tap()
    await id('drop').waitFor()
    if(section===2)await page.keyboard.press('ArrowRight')
    await id('drop').tap()
    if(section===2)await id('reveal-skip').tap()
    await id('route-next').waitFor()
    const s=await read()
    assert.equal(s.rounds,section)
    assert.equal(s.bridge.steps.length,section)
    assert.equal(s.bridge.steps.at(-1).adjusted,section===2)
    await snap('section'+section)
   }
   await id('finish-jade').tap()
   await id('finish-lantern').tap()
   assert.equal((await read()).bridge.finish,'jade')
   await snap('preview')
   await page.reload()
   await id('finish-jade').waitFor()
   assert.equal((await read()).bridge.finish,'jade')
   assert.equal((await read()).rounds,3)
   await snap('after')
   await id('route-details').tap()
   await snap('details')
   console.log(locale,width,'3 voluntary locks, single grant, inspection, persisted finish')
  }catch(e){await page.screenshot({path:root+'/'+locale+'-failure.png'});console.error((await page.locator('body').innerText()).slice(0,230));throw e}
  finally{await page.close()}
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await writeFile(root+'/frames.json',JSON.stringify(timeline,null,2))
}
