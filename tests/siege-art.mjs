// A short Siege flash must not spend its first frames waiting on the two props.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {flashFor} from '../packages/game-core/siege.ts'

const host=process.env.GAME_URL||'http://127.0.0.1:8150/'
assert.match(host,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const dir=process.argv[2]||'.cache/siege-art'
await mkdir(dir,{recursive:true})
assert.equal(flashFor(81,0,0,'heavy').item,'backpack')
const checks=[]
for(const driver of [webkit,chromium]){
 const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
 try{
  for(const [width,height] of [[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true})
   const props=new Set()
   page.on('response',r=>{
    const asset=r.url().match(/\/scale\/(backpack|cone)\./)
    if(asset&&r.ok())props.add(asset[1])
   })
   await page.goto(host+'?game=siege&seed=81&locale='+(width===320?'sr&large=1':'en'),{waitUntil:'domcontentloaded'})
   const attack=page.getByTestId('choice-heavy')
   await attack.waitFor()
   await page.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{}))))
   const prepared=props.size
   await attack.tap()
   const flash=page.getByTestId('flash-scale')
   await flash.waitFor()
   assert.match(await flash.innerText(),width===320?/Подеси висину десно/:/Set the height on the right/)
   const frames=await flash.evaluate(async el=>{
    const samples=[]
    for(let i=0;i<12;i++){
     await new Promise(requestAnimationFrame)
     const urls=Array.from(el.querySelectorAll('*'),x=>getComputedStyle(x).backgroundImage).join(' ')
     samples.push(['cone','backpack'].filter(name=>urls.includes('/scale/'+name+'.')).length)
    }
    return samples
   })
   const row={driver:driver.name(),width,prepared,initial:frames[0],last:frames.at(-1)}
   console.log(row)
   checks.push(row)
   await page.screenshot({path:dir+'/'+driver.name()+'-'+width+'.png'})
   await page.close()
  }
 }finally{await browser.close()}
}
for(const c of checks){
 assert.equal(c.prepared,2,'Both props should load before choosing a stone')
 assert.equal(c.initial,2)
 assert.equal(c.last,2)
}
