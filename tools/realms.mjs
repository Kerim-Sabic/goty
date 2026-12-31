import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.GAME_URL||'http://localhost:8137/'
const folder='design-log/'+(process.argv[2]||'realms')
await mkdir(folder,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,220))})
await page.goto(base,{waitUntil:'domcontentloaded'})
await page.getByTestId('drop').waitFor({timeout:30000})
await page.getByTestId('drop').tap()
for (const realm of ['Petalreach','Meridian','Emberfall','Frostveil','Sunken Crown','Cloudbreak']){
 await page.getByTestId('realm-title').getByText(realm,{exact:true}).or(page.getByText(realm,{exact:true})).first().waitFor({timeout:10000})
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))})
 await page.evaluate((delay)=>new Promise(done=>{let t=performance.now();function frame(){if(performance.now()-t>delay)done();else requestAnimationFrame(frame)}frame()}),realm==='Petalreach'?1340:575)
 await page.screenshot({path:folder+'/'+realm.replace(' ','-')+'.png'})
 console.log(realm)
 await page.getByTestId('next-realm').tap()
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
