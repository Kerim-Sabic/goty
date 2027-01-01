// Run against a loopback export. Prepare a 71-round local fixture with the real
// reward and chest code. The last chest and next round use only visible controls.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {reward,collect,nextPrize} from '../packages/game-core/progress.ts'
import {grove} from '../packages/game-core/grove.ts'
import {newBook,validBook} from '../packages/game-core/expedition.ts'
import {estimate} from '../packages/game-core/crossing.ts'
import {canalRound} from '../packages/game-core/canalRoutes.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {translate} from '../src/words.ts'
import {groveWords} from '../src/groveCopy.ts'

const [port,only]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port))
const base='http://127.0.0.1:'+port+'/'
const root='.cache/quality/golden-grove/'+port+'-'+Date.now()
await mkdir(root,{recursive:true})
const key='witlands.journey.2'
console.log(root)
function prepare(save,bank){
 assert.equal(save.rounds,1)
 for(const [game,n] of [['scale',47],['perfect',12],['top',11]])for(let i=0;i<n;i++){
   save=reward(save,{game,score:64,ms:11000,day:'2027-01-01',seed:i,mode:'endless'})
   if(save.opened<11)save=collect(save)
 }
 if(bank){
   const {guess,score}=estimate(0,3)
   const last={guess,score,seed:0}
   const bridge={...newBook(save.locale),last,best:last,water:solveLine(canalRound(bank)),flower:'koi'}
   assert(validBook(bridge))
   save={...save,bridge}
 }
 assert.equal(save.opened,11)
 assert.equal(save.rounds,71)
 assert(!grove(save))
 assert.equal(grove(collect(save)).petals,4)
 return save
}
const rows=[]
async function journey(browser,[locale,width,height,bank]){
 const tag=browser.browserType().name()+'-'+locale
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale,
   serviceWorkers:'block',reducedMotion:locale==='en'?'no-preference':'reduce'})
 const errors=[]
 page.setDefaultTimeout(11000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(['blob:','data:'].includes(u.protocol))return route.continue()
   if(u.origin+'/'!==base||req.method()!=='GET'||u.pathname==='/_play'){
     errors.push('Unexpected '+req.method()+' '+u.pathname)
     return route.abort()
   }
   if(!req.isNavigationRequest())return route.continue()
   const response=await route.fetch({maxRedirects:0})
   return route.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const id=k=>page.getByTestId(k),tap=k=>id(k).tap()
 const button=s=>page.getByRole('button',{name:translate(locale,s),exact:true})
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready)
   await page.screenshot({path:root+'/'+tag+'-'+name+'.png'})
 }
 async function check(k){
   const b=await id(k).evaluate(el=>{
     const r=el.getBoundingClientRect()
     return {w:r.width,h:r.height,visible:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,
       hit:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}
   })
   assert(b.w>=44&&b.h>=44&&b.visible&&b.hit,tag+' '+k+' '+JSON.stringify(b))
 }
 async function map(){
   await id('plotNext').waitFor()
   await id('map-blossom').waitFor()
   await page.waitForFunction(()=>document.querySelector('[data-testid="tab-Map"]')?.getAttribute('aria-pressed')==='true')
   await page.waitForTimeout(330)
   const gift=id('installed-koi')
   if(bank){
     await gift.waitFor()
     const a=await gift.boundingBox(),b=await id('map-blossom').boundingBox()
     assert(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y,'gift covered')
   }
   assert.equal(await page.locator('[data-testid^=plot-]').count(),14)
 }
 try{
   await page.goto(base+'?locale='+locale+(locale==='sr'||locale==='bs'?'&large=1':''))
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   const fixture=prepare(await read(),bank)
   await page.evaluate(([k,save])=>{
     const j=JSON.parse(localStorage.getItem(k))
     localStorage.setItem(k,JSON.stringify({...j,save}))
   },[key,fixture])
   await page.reload()
   await id('plotNext').waitFor()
   assert.equal(await id('map-blossom').count(),0)
   const before=await read()
   assert.equal(before.locale,locale)
   assert.equal(before.opened,11)
   const prize=nextPrize(before)
   await tap('tab-Hero')
   await tap('chest')
   await button('Open chest').tap()
   const wear=button('Wear it')
   await wear.waitFor()
   await wear.tap()
   const worn={...collect(before),...prize,chosen:true}
   await id('chest').waitFor()
   assert.deepEqual(await read(),worn)
   assert((await id('chest').innerText()).includes(groveWords(locale).title))
   await shot('hero')
   await tap('chest')
   await id('grove-total').waitFor()
   assert.match(await id('grove-total').innerText(),/4\s*\/\s*5/)
   await page.waitForTimeout(800)
   await shot('choice')
   const total=await id('grove-total').boundingBox(),action=await id('grove-play-top').boundingBox()
   assert(total.y>=0&&total.y+total.height<=height,'count clipped')
   assert(action.y+action.height<=(await id('grove-show').boundingBox()).y,'top choice overlaps action')
   await check('grove-back')
   await check('grove-show')
   await check('grove-play-top')
   await tap('grove-show')
   await map()
   assert.deepEqual(await read(),worn)
   await shot('bank')
   await tap('tab-Hero')
   await tap('chest')
   await tap('grove-play-top')
   let answers=0
   while(answers<10){
     await id('top-left').or(id('result-return')).first().waitFor()
     if(await id('result-return').isVisible())break
     await tap('top-left')
     answers++
     await tap('top-next')
   }
   await id('result-return').waitFor()
   const finished=await read()
   assert.equal(finished.rounds,72)
   assert.equal(finished.stats.top.count,12)
   assert.equal(finished.history[0].game,'top')
   assert.equal(finished.history[0].mode,'endless')
   assert.equal(finished.opened,12)
   for(const k of ['owned','heroSkins','bridge','daily'])assert.deepEqual(finished[k],worn[k])
   assert.equal(grove(finished).petals,5)
   await check('result-petal')
   assert((await id('result-petal').boundingBox()).height<=52,'Petal and arrow should fit one row')
   await check('retry')
   await check('result-return')
   assert.match(await id('result-petal').innerText(),/5\s*\/\s*5/)
   assert((await id('result-petal').innerText()).includes(groveWords(locale).petals))
   await page.waitForTimeout(650)
   await shot('earned')
   if(locale==='en'||locale==='bs')await tap('result-petal')
   else{
     await tap('result-return')
     await map()
     await tap('tab-Hero')
     await tap('chest')
   }
   assert.deepEqual(await read(),finished)
   await id('grove-total').waitFor()
   assert.match(await id('grove-total').innerText(),/5\s*\/\s*5/)
   assert.equal(await page.locator('[data-testid^=grove-play-]').count(),0)
   await page.waitForTimeout(800)
   await shot('full')
   await tap('grove-show')
   await map()
   await page.reload()
   await map()
   const saved=await read()
   assert.equal(saved.rounds,72)
   assert.equal(grove(saved).petals,5)
   assert.deepEqual(saved.bridge,finished.bridge)
   await shot('after-reload')
   assert.deepEqual(errors,[])
   rows.push({tag,width,height,bank,answers,score:finished.history[0].score})
   console.log(tag,'OK',answers,'taps',finished.history[0].score,'points')
 }catch(e){
   await shot('failure').catch(()=>{})
   console.log(tag,errors.slice(0,3),String(e).slice(0,275))
   throw e
 }finally{await page.close()}
}
for(const driver of [chromium,webkit]){
 if(only&&driver.name()!==only)continue
 const browser=await driver.launch()
 try{
   for(const spec of [['en',390,844],['sr',320,568,'north'],['bs',568,234,'east'],['hr',640,320,'north']])
     await journey(browser,spec)
 }finally{await browser.close()}
}
await writeFile(root+'/report.json',JSON.stringify(rows,null,2),{flag:'wx'})
