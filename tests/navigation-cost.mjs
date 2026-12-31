// Run against a loopback production export. Use a fresh context per sample.
// A failed local proxy prevents off-host HTTP without disabling the browser cache.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const ports=(process.env.PORTS??'8363,8351').split(',')
const cycles=Number(process.env.CYCLES??8)
assert.ok(ports.every(p=>/^\d+$/.test(p))&&Number.isInteger(cycles)&&cycles>=1)
const tabs=['Play','Crew','Hero','Map']
const root='.cache/quality/mesa/navigation-cost'
const pct=(values,p)=>values.toSorted((a,b)=>a-b)[Math.ceil(values.length*p)-1]??0

async function sample(browser,port,intercept,pass){
 const base='http://127.0.0.1:'+port+'/'
 const engine=browser.browserType().name()
 const dir=root+'/'+port+'/'+engine+'-'+(intercept?'routed':'cached')+'-'+pass
 await mkdir(dir,{recursive:true})
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 try{
   if(intercept)await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
   const p=await ctx.newPage()
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))errors.push('off-origin')})
   const id=k=>p.getByTestId(k)
   p.setDefaultTimeout(9000)
   await p.goto(base)
   await id('drop').tap()
   await id('navigation').waitFor()
   await p.getByRole('button',{name:'Settings',exact:true}).tap()
   for(const key of ['sound','music','score','large','reduced']){
     const el=id('toggle-'+key)
     if(await el.getAttribute('aria-checked')!==String(['large','reduced'].includes(key)))await el.tap()
   }
   await id('back-map').tap()
   await id('navigation').waitFor()
   // Sample mount costs inside the page. No screenshots, test assertions,
   // network round trips to the driver or forced layout within a timed block.
   const result=await p.evaluate(async({tabs,cycles})=>{
     const frame=()=>new Promise(requestAnimationFrame)
     const el=k=>document.querySelector('[data-testid=tab-'+k+']')
     await document.fonts.ready
     let decodes=0,decodeMs=0,fetches=0,encoded=0,encodeMs=0
     const decode=HTMLImageElement.prototype.decode
     if(decode)HTMLImageElement.prototype.decode=function(...args){
       const start=performance.now()
       decodes++
       return decode.apply(this,args).finally(()=>decodeMs+=performance.now()-start)
     }
     const fetch=window.fetch
     window.fetch=function(...args){
       if(/\.webp/.test(String(args[0])))fetches++
       return fetch.apply(this,args)
     }
     const kit=window.CanvasKit
     if(kit?.MakeImageFromEncoded){
       const make=kit.MakeImageFromEncoded
       kit.MakeImageFromEncoded=function(...args){
         const start=performance.now()
         encoded++
         try{return make.apply(this,args)}finally{encodeMs+=performance.now()-start}
       }
     }
     for(const tab of tabs){
       el(tab).click()
       for(let j=0;j<10;j++)await frame()
     }
     const windows=[],idle=[]
     for(let j=0;j<24;j++){
       const a=await frame()
       idle.push((await frame())-a)
     }
     decodeMs=0
     encodeMs=0
     performance.clearResourceTimings()
     performance.setResourceTimingBufferSize(5000)
     for(let i=0;i<cycles;i++)for(const tab of tabs){
       const button=el(tab),d=decodes,f=fetches,e=encoded
       const first=await frame()
       const start=performance.now()
       button.click()
       await Promise.resolve()
       const sync=performance.now()-start
       const gaps=[]
       let last=first
       for(let j=0;j<6;j++){
         const t=await frame()
         gaps.push(t-last)
         last=t
       }
       if(el(tab)?.getAttribute('aria-pressed')!=='true')throw Error('missed '+tab)
       windows.push({tab,sync,gaps,decodes:decodes-d,fetches:fetches-f,encoded:encoded-e,
        images:document.images.length,nodes:document.querySelectorAll('*').length})
     }
     const art=performance.getEntriesByType('resource').filter(e=>e.name.includes('.webp'))
     return {windows,idle,hasKit:!!kit?.MakeImageFromEncoded,decodeMs,encodeMs,
       artEntries:art.length,transfer:art.reduce((n,e)=>n+(e.transferSize||0),0)}
   },{tabs,cycles})
   const stats={}
   for(const key of [...tabs,'all']){
     const rows=result.windows.filter(r=>key==='all'||r.tab===key)
     const gaps=rows.flatMap(r=>r.gaps)
     const mean=k=>+(rows.reduce((n,r)=>n+r[k],0)/rows.length).toFixed(2)
     stats[key]={switches:rows.length,sync:mean('sync'),gap95:pct(gaps,.95),over50:gaps.filter(x=>x>50).length,
       nodes:mean('nodes'),images:mean('images'),decodeCalls:mean('decodes'),webpFetch:mean('fetches'),kitCalls:mean('encoded')}
   }
   console.log(engine,port,intercept?'routed':'cached',pass,'idle95',pct(result.idle,.95),'webp',result.artEntries,'bytes',result.transfer)
   console.table(stats)
   for(const tab of tabs){
     await id('tab-'+tab).tap()
     await p.evaluate(async()=>{for(let i=0;i<14;i++)await new Promise(requestAnimationFrame)})
     await p.screenshot({path:dir+'/'+tab+'.png'})
   }
   await writeFile(dir+'/measurements.json',JSON.stringify({stats,result,errors},null,2))
   assert.deepEqual(errors,[])
 }finally{await ctx.close()}
}
for(const driver of [webkit,chromium]){
 if(process.env.BROWSER&&driver.name()!==process.env.BROWSER)continue
 const browser=await driver.launch({proxy:{server:'http://127.0.0.1:1',bypass:'127.0.0.1'}})
 try{
   for(const port of ports)await sample(browser,port,false,1)
   if(!process.env.QUICK){
     for(const port of ports.toReversed())await sample(browser,port,false,2)
     for(const port of ports)await sample(browser,port,true,1)
   }
 }finally{await browser.close()}
}
