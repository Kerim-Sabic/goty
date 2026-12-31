import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
const url=process.env.GAME_URL||'http://127.0.0.1:8343/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const root='.cache/quality/bridge/'+new URL(url).port+'/'+driver.name()
await mkdir(root,{recursive:true})
const browser=await driver.launch(),errors=[]
try{
 for(const [width,height,locale,target] of [[390,844,'en',5],[320,568,'sr',8.5],[360,740,'bs',1],[430,932,'hr',3],[1366,768,'en',4.9]]){
  const still=locale!=='en'
  const page=await browser.newPage({viewport:{width,height},locale,isMobile:width<500,hasTouch:true,reducedMotion:still?'reduce':'no-preference'})
  page.setDefaultTimeout(8500)
  await page.addInitScript(low=>{
    if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({large:low,calm:low,reduced:low,sound:false,haptics:false}))
  },still)
  const id=k=>page.getByTestId(k),read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  const snap=async name=>{
   await page.evaluate(()=>document.fonts.ready)
   await page.waitForTimeout(180)
   await page.screenshot({path:root+'/'+width+'-'+name+'.png'})
   const bad=await page.getByRole('button').evaluateAll(nodes=>nodes.map(n=>[n,n.getBoundingClientRect()]).filter(([,r])=>r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||Math.min(r.width,r.height)<43.5).map(([n])=>n.dataset.testid))
   assert.deepEqual(bad,[])
  }
  page.on('pageerror',e=>errors.push(e.message))
  try{
   await page.goto(url+'?expedition=survey&locale='+locale)
   await id('survey-lock').waitFor()
   const reading=async()=>parseFloat((await id('survey-reading').innerText()).replace(',','.'))
   assert.equal(await reading(),3)
   assert.equal(await id('crossing-ghost').count(),0)
   await snap('canal')
   const box=await id('survey-ruler').boundingBox()
   await page.mouse.move(box.x+box.width*.33,box.y+14)
   await page.mouse.down()
   await page.mouse.move(box.x+box.width*.83,box.y+14,{steps:5})
   await page.mouse.up()
   await page.waitForFunction(()=>parseFloat(document.querySelector('[data-testid="survey-reading"]').innerText.replace(',','.'))>5)
   await id('survey-reset').tap()
   await id('survey-minus').tap()
   assert.equal(await reading(),2.9)
   await id('survey-plus').tap()
   assert.equal(await reading(),3)
   await id('survey-ruler').focus()
   if(target===1||target===8.5)await page.keyboard.press(target===1?'Home':'End')
   else if(target>=4){await page.keyboard.press('PageUp');await page.keyboard.press('PageUp');if(target<5)await page.keyboard.press('ArrowLeft')}
   assert.equal(await reading(),target)
   await id('survey-lock').tap()
   await id('crossing-ghost').waitFor()
   await snap('lock')
   const save=await read()
   assert.equal(save.rounds,0)
   const result={seed:0,guess:target,score:Math.max(0,Math.round(100-100*Math.abs(Math.log2(target/5))))}
   assert.deepEqual(save.bridge.last,result)
   if(!still)await id('survey-skip').tap()
   await snap('built')
   await page.reload()
   await id('survey-answer').waitFor()
   assert.deepEqual((await read()).bridge.best,result)
   await id('survey-next').tap()
   await id('survey-ruler').waitFor()
   assert.equal(await id('crossing-ghost').count(),0)
   assert.notEqual(parseFloat((await id('rail-metres').innerText()).replace(',','.')),2)
   await snap('replay')
   await id('survey-lock').tap()
   await id('survey-answer').waitFor()
   assert.notEqual((await read()).bridge.last.seed,0)
   assert.doesNotMatch(await id('survey-answer').innerText(),/5[.,]0 m/)
   console.log(locale,width,target,result.score,'reveal, restore, new span & rail')
  }catch(e){await page.screenshot({path:root+'/'+width+'-interrupted.png'});console.error((await page.locator('body').innerText()).slice(0,230));throw e}
  finally{await page.close()}
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
