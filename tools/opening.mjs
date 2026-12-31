import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.GAME_URL||'http://localhost:8137/'
const output='design-log/'+(process.argv[2]||'play-1')
await mkdir(output,{recursive:true})
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
async function test(width,height,theme,mouse=false){
 const prefix=output+'/'+width+'-'+theme
 const page=await browser.newPage({viewport:{width,height},isMobile:!mouse,hasTouch:!mouse,colorScheme:theme})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,350))})
 page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,210))})
 page.on('response',res=>{if(res.status()>=400)console.log(res.status(),res.url().slice(0,120))})
 const id=key=>page.getByTestId(key)
 const press=async key=>mouse?id(key).click():id(key).tap()
 const shot=tag=>page.screenshot({path:prefix+'-'+tag+'.png'})
 try{
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000})
  await id('drop').waitFor({timeout:15000})
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode()))})
  const ready=await page.evaluate(()=>performance.now())
  await shot('cat')
  const before=await id('guess').textContent()
  const theatre=await id('scale-scene').boundingBox()
  assert.ok(theatre.height>150,'no room for comparison')
  assert.equal(before,'22 cm')
  const box=await id('ruler').boundingBox()
  if(mouse){
    await page.mouse.move(box.x+box.width*.28,box.y+24);await page.mouse.down()
    await page.mouse.move(box.x+box.width*.52,box.y+24,{steps:5})
    await page.waitForFunction(v=>document.querySelector('[data-testid=guess]')?.textContent!==v,before,{timeout:2000})
    await page.mouse.up()
  }else await page.touchscreen.tap(box.x+box.width*.52,box.y+26)
  await page.waitForFunction(value=>document.querySelector('[data-testid="guess"]')?.textContent!==value,before,{timeout:2500})
  const guess=await id('guess').textContent()
  await press('drop')
  await id('map').waitFor({timeout:4000})
  await page.waitForFunction(()=>document.querySelectorAll('canvas').length>0)
  const capture=await page.evaluate(()=>performance.now())
  await page.getByText(/Grove captured/).first().waitFor({timeout:4000})
  await page.evaluate(()=>new Promise(done=>{let t=performance.now();function frame(){if(performance.now()-t>1180)done();else requestAnimationFrame(frame)}frame()}))
  await shot('map')
  const start=await page.evaluate(()=>performance.now())
  await press('attack')
  await id('drop').waitFor({timeout:1900})
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const restart=await page.evaluate(()=>performance.now())-start
  assert.match(await page.locator('body').innerText(),/Size the TV/)
  await page.evaluate(()=>new Promise(done=>{let t=performance.now();function frame(){if(performance.now()-t>500)done();else requestAnimationFrame(frame)}frame()}))
  await shot('television')
  await press('drop')
  await page.getByText(/Size the fridge/).waitFor({timeout:4000})
  await page.evaluate(()=>new Promise(done=>{let t=performance.now();function frame(){if(performance.now()-t>570)done();else requestAnimationFrame(frame)}frame()}))
  await shot('fridge')
  await page.reload()
  await id('map').waitFor({timeout:7000})
  const result={width,height,theme,mouse,ready,guess,capture,restart,errors}
  console.log(result);await writeFile(prefix+'.json',JSON.stringify(result,null,2))
  assert.equal(errors.length,0);assert.ok(capture<10000);assert.ok(restart<400)
 }catch(e){await shot('failure');console.error((await page.locator('body').innerText()).slice(0,400));throw e}finally{await page.close()}
}
try{
 await test(390,844,'light')
 if(process.env.ALL)for(const args of [[360,740,'dark'],[1366,768,'light',true],[430,932,'dark']])await test(...args)
}finally{await browser.close()}
