// Capture actual guest navigation with the same save, text and game art throughout.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {resourceGuide} from '../packages/game-core/resourceGuide.ts'

const base=process.env.GAME_URL
assert.match(base??'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
const origin=new URL(base).origin,dir='.cache/quality/amrudin/surfaces/'+new URL(base).port+'/'
const before=process.argv.includes('--before')
const profiles=[[390,844,'en'],[320,568,'sr'],[430,932,'hr'],[568,234,'sr'],[844,390,'en'],[1280,900,'bs']]
await mkdir(dir,{recursive:true})

async function visit(browser,[width,height,locale]){
 const tag=[browser.browserType().name(),locale,width].join('-')
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:width<1000,locale,
   colorScheme:locale==='en'?'light':'dark',serviceWorkers:'block'})
 const page=await ctx.newPage()
 const row={tag,shots:[],errors:[],checks:[]}
 page.on('pageerror',e=>row.errors.push(e.name))
 await ctx.routeWebSocket('**/*',ws=>ws.close())
 await ctx.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==origin)return r.abort()
   if(r.request().method()==='GET')return r.continue()
   if(u.pathname!=='/_play'||!['hello','look.set','sync','daily.status'].includes(r.request().postDataJSON().op))return r.abort()
   return r.continue()
 })
 const id=k=>page.getByTestId(k)
 page.setDefaultTimeout(10000)
 const frames=(n=6)=>page.evaluate(async n=>{
   await document.fonts.ready
   for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)
 },n)
 async function shot(label){
   await frames(12)
   await page.evaluate(async()=>Promise.all(Array.from(document.images,img=>img.decode().catch(()=>{}))))
   await frames(2)
   await page.screenshot({path:dir+tag+'-'+label+'.png'})
   row.shots.push(label)
 }
 const tap=async k=>{await id(k).tap();await frames(3)}
 const check=async k=>{
   const m=await id(k).evaluate(e=>{
     const r=e.getBoundingClientRect()
     return {x:r.x,y:r.y,w:r.width,h:r.height,visible:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
       hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),overflow:e.scrollWidth-e.clientWidth}
   })
   row.checks.push({k,...m})
   assert(m.visible&&m.hit&&m.w>=43.5&&m.h>=43.5&&m.overflow<=2,tag+' '+k+' '+JSON.stringify(m))
 }
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
 try{
   await page.goto(base+'?locale='+locale+(locale!=='en'?'&large=1':''),{waitUntil:'domcontentloaded'})
   await page.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   await shot('scale')
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await page.waitForTimeout(1400)
   await shot('map')
   const save=await read()
   assert.equal(save.rounds,1)
   for(const k of ['attack','tab-Map','tab-Play','tab-Crew','tab-Hero'])await check(k)
   if(!before)for(const k of ['banner','scout','gold']){
     const key='resource-'+k
     await check(key)
     assert((await id(key).getAttribute('aria-label')).includes(resourceGuide[locale][k].name))
     const previous=await id('map-'+k).innerText()
     assert.match(previous,/^\d+(\s?\/\s?5)?$/)
     await tap(key)
     await id('resource-guide').waitFor()
     assert((await id('resource-guide').innerText()).includes(resourceGuide[locale][k].description))
     await check('resource-close')
     if(k==='scout')await shot('guide')
     assert((await id('resource-guide').innerText()).includes(previous))
     if(k==='banner'){
       await page.keyboard.press('Escape')
       await frames()
       assert.equal(await page.evaluate(()=>document.activeElement?.dataset.testid),key)
     }else await tap('resource-close')
     await id('resource-guide').waitFor({state:'detached'})
     assert.deepEqual(await read(),save)
   }
   for(const tab of ['Play','Crew','Hero']){
     await tap('tab-'+tab)
     await id(({Play:'launch',Crew:'crew-content',Hero:'hero-keepers'})[tab]).waitFor()
     if(tab==='Hero'){
       await check('chest')
       await check('hero-keepers')
     }
     await shot(tab.toLowerCase())
     assert.equal(await id('tab-'+tab).getAttribute('aria-pressed'),'true')
   }
   await tap('tab-Map')
   await id('plotNext').waitFor()
   await shot('return')
   assert.equal((await read()).rounds,1)
   assert.deepEqual(row.errors,[])
   row.complete=true
 }catch(e){
   await page.screenshot({path:dir+tag+'-error.png'}).catch(()=>{})
   row.failure=e.name+' '+e.stack?.match(/surfaces\.mjs:(\d+)/)?.[1]
   console.log(tag,e.message.slice(0,220))
   process.exitCode=1
 }finally{
   await ctx.close()
   await writeFile(dir+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.complete?'pass':row.failure,row.shots.join(' '))
 }
}
for(const engine of process.argv.includes('--pilot')?[chromium]:[chromium,webkit]){
 const browser=await engine.launch()
 try{for(const item of process.argv.includes('--pilot')?profiles.slice(0,2):profiles)await visit(browser,item)}
 finally{await browser.close()}
}
