import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
if(before)assert.ok(['8671','8672'].includes(new URL(base).port))
const actions=['map-scores','first-lock','share-win','war-map']
async function run(browser,locale){
 const compact=locale==='sr',engine=browser.browserType().name()
 const ctx=await browser.newContext({viewport:compact?{width:320,height:568}:{width:1000,height:800},
   locale,isMobile:compact,hasTouch:true,reducedMotion:'reduce',acceptDownloads:false,serviceWorkers:'block'})
 const errors=[],p=await ctx.newPage(),id=k=>p.getByTestId(k),tr=k=>translate(locale,k)
 p.setDefaultTimeout(10000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('download',()=>errors.push('download'))
 p.on('popup',()=>errors.push('popup'))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
   const r=route.request()
   if(r.method()!=='GET'||new URL(r.url()).origin+'/'!==base){errors.push(r.method());return route.abort()}
   if(r.resourceType()!=='document')return route.continue()
   const response=await route.fetch({maxRedirects:0})
   return route.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const active=()=>p.evaluate(()=>document.activeElement?.dataset.testid||document.activeElement?.getAttribute('aria-label')||document.activeElement?.tagName)
 async function returned(k){
   if(compact)return
   if(!before)await p.waitForFunction(key=>document.activeElement?.dataset.testid===key,k,{timeout:2500})
   const current=await active()
   assert.equal(current,before?'BODY':k)
   console.log(engine,'return from',k,current)
 }
 const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 const focus=async k=>{
   await id(k).focus()
   assert.ok(await id(k).evaluate(e=>document.activeElement===e),k)
 }
 const press=async k=>{
   if(compact)return id(k).tap()
   await focus(k);await p.keyboard.press('Enter')
 }
 const state=()=>p.evaluate(()=>{
   const {save,preview}=JSON.parse(localStorage.getItem('witlands.journey.2'))
   return [save.rounds,save.history,save.xp,save.scouts,preview]
 })
 async function inspect(fresh){
   await id('plot-7').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await frame()
   const labels=[compact?'Бодови':'Scores',tr('Lockpick'),tr('Share'),tr('War map')]
   const icons=[]
   let edge=0
   for(const [i,k] of actions.entries()){
     const button=id(k)
     if(!fresh&&i===2){assert.equal(await button.count(),0);continue}
     assert.equal(await button.getAttribute('role'),'button')
     assert.equal(await button.getAttribute('aria-label'),labels[i])
     const {left,right,hit,images,text}=await button.evaluate(e=>{
       const b=e.getBoundingClientRect()
       const hit=b.width>=44&&b.height>=44&&b.top>=0&&b.bottom<=innerHeight&&b.right<=innerWidth&&
         [4,b.width/2,b.width-4].every(x=>e.contains(document.elementFromPoint(b.left+x,b.top+b.height/2)))
       const images=[...e.querySelectorAll('img')].map(img=>{
         const r=img.getBoundingClientRect()
         return img.naturalWidth&&r.width>=20&&r.height>=20&&r.left>=b.left&&r.right<=b.right&&
           r.top>=b.top&&r.bottom<=b.bottom&&img.alt===''&&img.src
       })
       return {left:b.left,right:b.right,hit,images,text:e.innerText.trim()}
     })
     assert.ok(hit&&left>=edge,k+' '+[left,right,edge])
     edge=right
     if(!compact&&!fresh)assert.equal(text,labels[i])
     if((!before||new URL(base).port!=='8671')&&(compact||fresh||i!==0)){
       assert.equal(images.length,1,k)
       assert.ok(images[0],k);icons.push(images[0])
     }
   }
   assert.equal(new Set(icons).size,icons.length)
 }
 try{
   await p.goto(base+'?locale='+locale+(compact?'&large=1':''))
   await id('size-plus').tap();await id('drop').tap()
   await inspect(true)
   const saved=await state()
   assert.equal(saved[0],1)
   assert.ok(saved[1][0].score>42)
   const scores=()=>p.locator('[data-testid^="score-"]').count()
   const initial=await scores()
   assert.equal(initial,2)
   assert.equal(await id('map-scores').getAttribute('aria-pressed'),'false')
   assert.ok(await id('map-scores').evaluate(e=>document.getElementById(e.getAttribute('aria-describedby'))?.textContent.trim()))
   if(process.env.CAPTURE&&engine==='chromium'&&compact)await p.screenshot({path:'.cache/quality/cipher/iu'+new URL(base).port+'.png'})
   const box=await id('map-scores').boundingBox()
   await p.mouse.move(box.x+12,box.y+22);await p.mouse.down()
   await p.mouse.move(box.x+12,box.y-60,{steps:5});await p.mouse.up()
   assert.equal(await scores(),initial)
   await press('map-scores')
   await frame()
   assert.equal(await scores(),14)
   assert.equal(await id('map-scores').getAttribute('aria-pressed'),'true')
   if(!compact){
     await p.keyboard.press('Tab')
     assert.ok(await id('first-lock').evaluate(e=>document.activeElement===e))
   }
   await press('map-scores')
   assert.equal(await scores(),initial)
   assert.equal(await id('map-scores').getAttribute('aria-pressed'),'false')
   await press('share-win');await id('moment').waitFor()
   await press('moment-exit');await inspect(true)
   await returned('share-win')
   if(!compact){
     await p.keyboard.press('Tab')
     assert.equal(await active(),before?'plot-0':'war-map')
   }
   if(compact){
     await p.setViewportSize({width:568,height:234})
     await p.waitForFunction(()=>innerWidth===568&&document.querySelector('[data-testid=map]').getBoundingClientRect().width===568)
     await inspect(true)
   }
   await press('first-lock');await id('lockpick-tries').waitFor()
   const back=p.getByRole('button',{name:tr('Back'),exact:true})
   if(compact)await back.tap()
   else await back.press('Enter')
   await inspect(false)
   await returned('first-lock')
   await press('war-map');await id('overview').waitFor()
   await press('islands');await inspect(false)
   await returned('war-map')
   await p.reload();await inspect(false)
   assert.deepEqual(await state(),saved)
   assert.deepEqual(errors,[])
   console.log(engine,locale,'win, share preview, lock, war, home, reload OK')
 }catch(e){console.log((await p.locator('body').innerText()).slice(-440));throw e}
 finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{for(const locale of ['sr','en'])await run(browser,locale)}
 finally{await browser.close()}
}
