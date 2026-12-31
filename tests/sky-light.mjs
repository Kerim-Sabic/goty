import {chromium,webkit} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url=process.env.GAME_URL||'http://127.0.0.1:8345/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const root='.cache/quality/skies/'+new URL(url).port+'/'+driver.name()
await mkdir(root,{recursive:true})
const browser=await driver.launch(),errors=[]
const worlds=['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']
const lighting={dawn:6,noon:12,golden:18,night:22}
try{
 const page=await browser.newPage({locale:'en',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'UTC'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,attempts:1,best:70,haptics:false,sound:false,calm:true}))
 })
 const id=n=>page.getByTestId(n),day=Date.UTC(2026,11,31)
 page.setDefaultTimeout(6300)
 const meta=[]
 for(const [phase,hr] of Object.entries(lighting)){
  await page.clock.setFixedTime(day+hr*3600000)
  await page.goto(url)
  await id('map').waitFor()
  const close=page.getByRole('button',{name:'Close replay'})
  if(phase!=='dawn')await close.waitFor({timeout:1750}).catch(()=>{})
  if(await close.isVisible())await close.click()
  for(const name of worlds){
   for(let i=0;i<6&&!await id('sky-'+name+'-'+phase).count();i++)await id('next-realm').click()
   await id('sky-'+name+'-'+phase).waitFor()
   await page.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>null)))
   })
   await page.waitForTimeout(280)
   const anchor=await id('realm-title').innerText()
   const phaseMask=await id('sky-'+name+'-'+phase).boundingBox()
   assert.ok(phaseMask.width>=389&&phaseMask.height>=620)
   const asset=phase+'-'+name+'.png'
   await page.screenshot({path:root+'/'+asset})
   meta.push({phase,name,anchor,phaseMask,asset,gameTime:day+hr*3600000,browser:driver.name(),motion:'calm'})
  }
  console.log(phase,'6/6')
 }
 for(const [width,height] of [[320,568],[360,740],[430,932],[1024,768],[844,390]]){
  await page.setViewportSize({width,height})
  await id('next-realm').click()
  await page.waitForTimeout(270)
  await page.screenshot({path:root+'/'+width+'.png'})
  assert.ok((await id('tab-Play').boundingBox()).y<height)
 }
 assert.deepEqual(errors,[])
 await writeFile(root+'/states.json',JSON.stringify(meta,null,2))
 const board=await browser.newPage({viewport:{width:1100,height:986}})
 let html='<style>body{margin:8px;background:#08172a;color:#ffe3a3;font:600 12px system-ui}section{display:flex;gap:3px;margin:3px 0}img{display:block;width:176px}label{display:block;line-height:20px}</style>'
 for(const phase of Object.keys(lighting)){
   html+='<label>'+phase.toUpperCase()+'</label><section>'
   for(const name of worlds)html+='<img src="data:image/png;base64,'+(await readFile(root+'/'+phase+'-'+name+'.png')).toString('base64')+'">'
   html+='</section>'
 }
 await board.setContent(html)
 await board.screenshot({path:root+'/all.png',fullPage:true})
}finally{await browser.close()}
