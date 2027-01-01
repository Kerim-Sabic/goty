// Delay delivery of a real decoded image across a later selection in the same seat.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const base=process.env.GAME_URL
assert.match(base??'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
const before=process.argv.includes('--before')
const engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/amrudin/wardrobe-order/'+new URL(base).port+'-'+engine.name()+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const browser=await engine.launch()
try{
 for(const [width,height,reduced] of [[390,844,false],[320,568,true],[568,234,true]]){
  const page=await browser.newPage({viewport:{width,height},locale:'en',hasTouch:true,isMobile:true,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(7500)
  await page.routeWebSocket('**/*',s=>s.close())
  await page.route('**/*',async r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin!==new URL(base).origin)return r.abort()
   if(req.resourceType()!=='document')return r.continue()
   const response=await r.fetch({maxRedirects:0})
   return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
  })
  await page.addInitScript(()=>{
   const decode=HTMLImageElement.prototype.decode
   window.held=[]
   HTMLImageElement.prototype.decode=async function(){
    await decode.call(this)
    if(window.hold&&this.src.includes('/cloudbreak-wear/0.')&&!this.isConnected){
     await new Promise(done=>window.held.push(done))
    }
   }
   window.portrait=()=>{
    const plinth=document.querySelector('img[src*="/petalreach/plinth"]')
    const w=plinth.getBoundingClientRect().width/1.01
    return [...document.images].filter(i=>i.naturalWidth&&i.src.includes('/cloudbreak-wear/')&&
     i.getBoundingClientRect().width>w*.9&&i.parentElement.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
     .map(i=>i.src.split('/cloudbreak-wear/')[1].split('.')[0]).join()
   }
  })
  const tap=k=>page.getByTestId(k).tap()
  await page.goto(base+'?locale=en'+(reduced?'&large=1':''))
  for(const k of ['size-plus','drop','tab-Hero','hero-keepers','petal-cloud','petal-1'])await tap(k)
  await page.waitForFunction(()=>document.querySelector('img[src*="/petalreach/plinth"]')&&window.portrait()==='1')
  await page.evaluate(()=>window.hold=true)
  await tap('petal-0')
  await page.waitForFunction(()=>window.held.length>0)
  await tap('petal-1')
  await page.getByRole('button',{name:/Weather Scribe/,pressed:true}).first().waitFor()
  const release=await page.evaluate(async()=>{
   window.hold=false
   const count=window.held.length
   window.held.splice(0).forEach(resume=>resume())
   const states=[]
   for(let i=0;i<15;i++){
    await new Promise(requestAnimationFrame)
    states.push(window.portrait())
   }
   return {count,states}
  })
  await page.screenshot({path:dir+'/'+width+'-released.png'})
  const final=await page.evaluate(()=>window.portrait())
  console.log(width,release.count,release.states.join(' '),'settled',final)
  assert.equal(final,before?'0':'1','The last selected portrait owns the stage')
  if(!before){
   assert(release.states.every(s=>s==='1'))
   await tap('petal-cheer')
   await page.waitForFunction(()=>window.portrait()==='1-cheer')
   if(reduced)await tap('petal-cheer')
   await page.waitForFunction(()=>window.portrait()==='1')
   await page.screenshot({path:dir+'/'+width+'-restored.png'})
  }
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
