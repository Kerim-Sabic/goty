// node tests/personal-terrain.mjs PORT [chromium|webkit]
// Same real Grove from a cold guest, with and without optional bitmap support.
// Only the HTML multiplayer switch is removed. Renderers share all asset bytes.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {PNG} from 'pngjs'
import {chromium,webkit} from 'playwright'

const [port,engine='both']=process.argv.slice(2)
assert(/^[1-9]\d{3,4}$/.test(port)&&Number(port)<=65535&&['chromium','webkit','both'].includes(engine))
const origin='http://127.0.0.1:'+port
const out='.cache/quality/personal-terrain/'+port+'-'+Date.now()+'-'+process.pid
await mkdir(out,{recursive:true})
console.log(out)

function compare(a,b){
 const {width:w,height:h,data:left}=PNG.sync.read(a)
 const other=PNG.sync.read(b)
 assert.deepEqual([other.width,other.height],[w,h])
 // Use the entire middle strip, including the flags and controlled plots.
 let n=0,total=0,off=0
 for(let y=Math.ceil(.27*h);y<.72*h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4
   let d=0
   for(let k=i;k<i+3;k++)d+=Math.abs(left[k]-other.data[k])
   n++
   total+=d/3
   if(d>75)off++
 }
 return {mean:+(total/n).toFixed(3),off25:+(off/n).toFixed(5)}
}

const results=[]
async function sample(browser,mode,width,height,dpr){
 const tag=browser.browserType().name()+'-'+mode+'-'+width+'-'+dpr
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,isMobile:true,
    hasTouch:true,locale:'en',reducedMotion:'reduce',serviceWorkers:'block'})
 const errors=[],sheets=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(['blob:','data:'].includes(u.protocol))return route.continue()
   if(u.origin!==origin||req.method()!=='GET'||u.pathname==='/_play'){
     errors.push('unexpected '+req.method()+' '+u.pathname)
     return route.abort()
   }
   if(req.isNavigationRequest()){
      const response=await route.fetch({maxRedirects:0})
      const html=await response.text()
      return route.fulfill({response,body:html.replace('<meta name="witlands-local" content="in-memory">','')})
   }
   if(u.pathname.includes('/atlas/'))sheets.push(u.pathname)
   return route.continue()
 })
 await page.addInitScript(mode=>{
   window.refusals=0
   window.gl=0
   if(mode==='skia')Object.defineProperty(window,'createImageBitmap',{value:undefined})
   if(mode==='reject')window.createImageBitmap=()=>{window.refusals++;return Promise.reject(Error('decode unavailable'))}
   if(mode==='preview'){
     const draw=CanvasRenderingContext2D.prototype.drawImage
     CanvasRenderingContext2D.prototype.drawImage=function(...args){
       if(this.canvas.dataset.testid==='first-terrain'){
         window.refusals++
         throw Error('Optional preview failed')
       }
       return draw.apply(this,args)
     }
   }
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){
     if(type.startsWith('webgl'))window.gl++
     if((mode==='canvas'||mode==='preview')&&type==='2d'&&this.dataset.testid==='personal-terrain'){
        if(mode==='canvas')window.refusals++
        return null
     }
     return get.call(this,type,...args)
   }
 },mode)
 const id=k=>page.getByTestId(k)
 const ready=()=>page.waitForFunction(()=>{
   const by=k=>document.querySelector('[data-testid="'+k+'"]')
   return by('attack')&&by('attack').getAttribute('aria-disabled')!=='true'&&
     document.querySelectorAll('[data-testid^="plot-"]').length===14&&by('score-7')?.textContent.includes('62')
 })
 try{
   await page.goto(origin+'/?locale=en')
   await id('size-plus').tap()
   await id('drop').tap()
   await ready()
   await page.waitForTimeout(1400)
   if(mode==='rotate'){
     assert.equal(await id('personal-terrain').count(),0,tag+' compact Skia')
     assert(sheets.some(path=>/\/128-6\./.test(path)))
     await page.setViewportSize({width:390,height:844})
     await id('personal-terrain').waitFor()
     await ready()
     assert(sheets.some(path=>/\/256-6\./.test(path)))
   }
   const shot=await page.screenshot({path:out+'/'+tag+'.png'})
   const fast=mode==='fast'||mode==='rotate'
   const raster=id('personal-terrain')
   assert.equal(await raster.count(),Number(fast),tag)
   const ctx=await page.evaluate(()=>({gl:window.gl,refusals:window.refusals}))
   assert.equal(ctx.gl>0,!fast||mode==='rotate',tag+' renderer')
   if(['reject','canvas','preview'].includes(mode))assert(ctx.refusals>0,tag+' must exercise fallback')
   const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
   const before=await read()
   assert.equal(before.rounds,1)
   assert.equal(new Set(sheets).size,sheets.length,'duplicate atlas GET before first reveal')
   if(fast){
     const resolution=()=>raster.evaluate(c=>[c.width,c.height,Math.round(c.clientWidth*devicePixelRatio),Math.round(c.clientHeight*devicePixelRatio)])
     const checkSize=async()=>{
       const [w,h,expectedW,expectedH]=await resolution()
       assert(w*h>0&&w===expectedW&&h===expectedH,tag+' native pixel size')
     }
     await checkSize()
     const viewport=page.viewportSize()
     await page.setViewportSize({width:viewport.width+28,height:viewport.height+42})
     await ready()
     await page.waitForTimeout(120)
     await checkSize()
     await id('plotNext').tap()
     await id('plotPrevious').tap()
     await ready()
     await id('tab-Play').tap()
     await id('tab-Map').tap()
     await ready()
     assert.equal(await raster.count(),1,tag+' revisit')
     await raster.evaluate(c=>c.dispatchEvent(new Event('contextlost')))
     await raster.waitFor({state:'detached'})
     await ready()
     assert(await page.evaluate(()=>window.gl>0),tag+' recovery')
   }
   assert.deepEqual(await read(),before,tag+' save')
   assert.deepEqual(errors,[],tag)
   results.push({tag,...ctx,sheets:sheets.length})
   console.log(tag,'OK')
   return shot
 }catch(e){await page.screenshot({path:out+'/'+tag+'-failure.png'}).catch(()=>{});throw e}
 finally{await page.close()}
}

for(const driver of [chromium,webkit]){
 if(engine!=='both'&&driver.name()!==engine)continue
 const browser=await driver.launch()
 try{
  for(const shape of [[390,844,1],[320,568,2]]){
    const original=await sample(browser,'skia',...shape)
    const current=await sample(browser,'fast',...shape)
    const delta=compare(original,current)
    console.log('Grove difference',delta)
    results.at(-1).pixelComparison=delta
    assert(delta.mean<5&&delta.off25<.045,'Check island colour, size, masks and alignment')
  }
  await sample(browser,'rotate',568,234,1)
  for(const fallback of ['reject','canvas','preview'])await sample(browser,fallback,390,844,1)
 }finally{await browser.close()}
}
await writeFile(out+'/report.json',JSON.stringify(results,null,2),{flag:'wx'})
