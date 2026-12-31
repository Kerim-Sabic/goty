import {chromium} from 'playwright'
import {mkdir,access} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [version='v1',letters='ABCD',scenes='map,stadium,siege',viewport='390x844']=process.argv.slice(2)
const [width,height]=viewport.split('x').map(Number)
const url=process.env.GAME_URL||'http://localhost:8137/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:Number(process.env.DPR||1),isMobile:true,hasTouch:true})
let broken=false
async function render(id){
 const page=await context.newPage()
 const folder='design-log/'+version+'/'+id
 await mkdir(folder,{recursive:true})
 page.on('pageerror',e=>{broken=true;console.error(String(e).slice(0,2000))})
 page.on('response',r=>{if(!r.ok()&&r.status()!=304)console.error(r.status(),r.url().slice(0,120))})
 page.on('console',m=>{if(m.type()==='error') console.error(m.text().slice(0,500))})
 for(const scene of scenes.split(',')){
   const file=folder+'/'+scene+'.png'
   if(!process.env.REPLACE)await access(file).then(()=>{throw Error(file+' exists')},()=>{})
   await page.goto(url+'?gate='+scene+'&d='+id+(process.env.SPOT?'&spot='+process.env.SPOT:'')+(version==='v1'?'':'&v2=1'),{timeout:95000,waitUntil:'domcontentloaded'})
   try{
    await page.getByTestId('gate-'+scene).waitFor({timeout:75000})
    await page.waitForLoadState('networkidle',{timeout:9000}).catch(()=>{})
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode()))})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    if(version!=='v1'&&scene==='siege')assert.ok((await page.locator('body').innerText()).includes("damage"),"Stale UI")
    if(scene==='map')assert.ok(await page.locator('canvas').count())
    else assert.ok(await page.evaluate(([scene,spot])=>Array.from(document.images).some(i=>i.src.includes(scene==='siege'?'battle':spot?'arena':'day') && i.naturalWidth>0),[scene,process.env.SPOT]),'Missing scene')
    await page.screenshot({path:file})
    console.log(file)
   }catch(e){
    console.error((await page.locator('body').innerText()).slice(0,1250))
    await page.screenshot({path:'.cache/gate-error-'+id+'.png'})
    throw e
   }
 }
 await page.close()
}
try{await Promise.all([...letters].map(render));assert.equal(broken,false)}finally{await browser.close()}
