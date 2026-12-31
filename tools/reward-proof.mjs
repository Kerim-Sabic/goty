import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
const base=process.env.GAME_URL||'http://localhost:8137/'
const out='design-log/'+(process.argv[2]||'pin-play')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(8500)
const id=k=>page.getByTestId(k),tap=name=>page.getByRole('button',{name,exact:true}).first().tap()
const profile=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
const shot=async name=>{await page.evaluate(async()=>{await new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d)));await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>null)));await new Promise(d=>requestAnimationFrame(d))});await page.screenshot({path:out+'/'+name+'.png'})}
try{
 for(let i=0;i<4;i++){
   await page.goto(i===0?base:base+'?game=scale&seed=0',{waitUntil:'domcontentloaded'})
   const box=await id('ruler').boundingBox()
   await page.touchscreen.tap(box.x+14+(box.width-28)*16/30,box.y+25)
   await page.getByText('30 cm',{exact:true}).first().waitFor({timeout:1200}).catch(()=>{})
   assert.equal(await id('guess').innerText(),'30 cm')
   await id('drop').tap()
   await id(i===0?'map':'retry').waitFor()
 }
 assert.equal((await profile()).keepsakes.xp,280)
 await tap('Back to map');await tap('Hero');await tap('Season rewards')
 await id('tier-4').tap();await shot('available')
 await id('pin-reward').tap();await tap('Back')
 assert.equal((await profile()).keepsakes.pin,4)
 await page.locator('img[src*="regalia"]').first().waitFor({state:'attached'})
 await shot('equipped')
 await page.goto(base);await tap('Hero');await tap('Season rewards')
 await id('tier-1').tap();await shot('preview')
 assert.equal(await id('pin-reward').innerText(),'Preview in shop')
 await id('pin-reward').tap();await id('product-season').waitFor()
 await page.getByText('Season Pass',{exact:true}).first().waitFor()
 assert.equal((await profile()).keepsakes.pin,4)
 assert.deepEqual(errors,[])
 console.log('Four real scores, free pin, equip, reload persistence, locked item and exact pass route passed')
} catch(e){console.error((await page.locator('body').innerText()).slice(0,190),errors);await shot('failure');throw e}
finally{await browser.close()}
