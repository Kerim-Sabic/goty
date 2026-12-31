// Two isolated local exports. No seeded save and no account.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const before=process.env.BEFORE??'http://127.0.0.1:8364/'
const after=process.env.AFTER??'http://127.0.0.1:8351/'
for(const x of [before,after])assert.match(x,/^http:\/\/127\.0\.0\.1:\d+\/$/)

function observe(){
 const t=window.tally={draw:0,made:0,freed:0,bytes:0,peak:0,frames:[],fetches:[]}
 let installed=false
 function instrument(){
 if(installed||!window.CanvasKit?.MakeImageFromEncoded)return
 installed=true
 const kit=window.CanvasKit
 const factory=kit.MakeImageFromEncoded
 kit.MakeImageFromEncoded=function(...args){
   const image=factory.apply(this,args)
   if(!image)return image
   const bytes=image.width()*image.height()*4
   t.made++;t.bytes+=bytes;t.peak=Math.max(t.peak,t.bytes)
   const release=image.delete
   image.delete=function(...a){
     t.freed++;t.bytes-=bytes
     return release.apply(this,a)
   }
   return image
 }
 }
 const load=window.fetch
 window.fetch=function(...a){
   instrument()
   if(String(a[0]).includes('/realm/atlas/'))t.fetches.push(String(a[0]).split('/').at(-1).split('.')[0])
   return load.apply(this,a)
 }
 for(const proto of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype,CanvasRenderingContext2D.prototype]){
   for(const key of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced','putImageData']){
     if(!proto?.[key])continue
     const call=proto[key]
     proto[key]=function(...args){
       if(this.canvas?.closest?.('[data-testid=map]'))t.draw++
       return call.apply(this,args)
     }
   }
 }
 const id=k=>document.querySelector('[data-testid="'+k+'"]')
 const start=performance.now()
 function frame(){
   instrument()
   if(id('map')&&t.frames.length<100){
     const launch=id('attack')
     t.frames.push({ms:Math.round(performance.now()-start),made:t.made,draw:t.draw,terrain:id("first-terrain")?.dataset.painted==="true",
       plots:document.querySelectorAll('[data-testid^=plot-]').length,
       scores:document.querySelectorAll('[data-testid^=score-]').length,
       enabled:!!launch&&launch.getAttribute('aria-disabled')!=='true'&&!launch.disabled})
   }
   if(!t.stop)requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
const paint=n=>new Promise(done=>{
 function frame(){if(--n>0)requestAnimationFrame(frame);else done()}
 requestAnimationFrame(frame)
})
async function run(browser,url,width,stress=false){
 const engine=browser.browserType().name(),patched=url===after
 const dir='.cache/quality/mesa/island/'+new URL(url).port+'/'+engine+'-'+width+(stress?'-fault':'')
 await mkdir(dir,{recursive:true})
 const context=await browser.newContext({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:width===320?'reduce':'no-preference'})
 const errors=[],row={engine,width,patched,stress,errors}
 let fail=stress,release,blocked
 const held=new Promise(resolve=>release=resolve)
 const intercepted=new Promise(resolve=>blocked=resolve)
 await context.route('**/*',async r=>{
   const u=new URL(r.request().url())
   if(u.origin!==new URL(url).origin)return r.abort()
   if(fail&&/\/atlas\/(128|256)-6\./.test(u.pathname))return r.abort()
   if(stress&&/\/atlas\/(128|256)-7\./.test(u.pathname)){
     blocked()
     await held
   }
   return r.continue()
 })
 const p=await context.newPage()
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const snap=k=>p.screenshot({path:dir+'/'+k+'.png'})
 const ready=async()=>{
   await id('plot-7').waitFor()
   await p.waitForFunction(()=>document.querySelector('[data-testid=attack]')?.getAttribute('aria-disabled')!=='true')
   await p.evaluate(paint,3)
 }
 try{
   await p.addInitScript(observe)
   await p.goto(url+'?expedition=survey'+(width===320?'&large=1':''))
   await id('survey-lock').waitFor()
   await tap('survey-lock')
   await tap('survey-back')
   await tap('route-map')
   await id('map').waitFor()
   await snap('entry')
   if(stress){
     await id('island-retry').waitFor()
     assert.equal(await id('plot-7').count(),0)
     assert.ok(await id('attack').isDisabled())
     await snap('failed')
     fail=false
     await tap('island-retry')
   }
   await ready()
   await p.evaluate(paint,10)
   await snap('settled')
   row.initial=await p.evaluate(()=>{window.tally.stop=true;return window.tally})
   row.bare=row.initial.frames.filter(f=>!f.draw&&!f.terrain).length
   row.detached=row.initial.frames.filter(f=>!f.draw&&(f.plots||f.scores)).length
   if(patched){
     if(!stress){
       assert.ok(row.initial.fetches.includes((width===320?'128':'256')+'-6'))
       assert.equal(row.bare,0)
     }
     assert.ok(row.initial.draw>0)
     assert.equal(row.detached,0)
     assert.ok(!row.initial.frames.some(f=>!f.draw&&f.enabled))
   }
   const count=()=>p.evaluate(()=>{const {made,freed,peak,bytes,draw,fetches}=window.tally;return {made,freed,peak,bytes,draw,fetches:fetches.length}})
   row.first=await count()
   if(stress){
     await tap('next-realm')
     await Promise.race([intercepted,new Promise((_,reject)=>{const guard=setTimeout(()=>reject(Error('request lost')),8000);intercepted.then(()=>clearTimeout(guard))})])
     assert.equal(await id('plot-7').count(),0)
     await tap('previous-realm')
     await ready()
     release()
     await p.evaluate(paint,10)
     assert.match(await p.locator('body').innerText(),/Petalreach/)
     await snap('cancelled')
   }else{
     const loops=width===390?12:3
     for(let j=0;j<loops;j++){
       await tap('tab-Play')
       await tap('tab-Map')
       await ready()
     }
     row.repeat=await count()
     if(patched){
       assert.equal(row.repeat.made,row.first.made)
       assert.equal(row.repeat.fetches,row.first.fetches)
     }
     if(patched){
       row.realms=[]
       for(let j=0;j<12;j++){
         await tap('next-realm')
         await ready()
         const name=['Meridian','Emberfall','Frostveil','Sunken Crown','Cloudbreak','Petalreach'][j%6]
         assert.ok((await p.locator('body').innerText()).includes(name))
         row.realms.push({name,...await count()})
         if(j<6)await snap(name)
       }
       assert.ok(row.realms.at(-1).freed>0)
       assert.ok(row.realms.at(-1).bytes<=(width===320?8:14)*1024*1024)
     }
   }
   assert.deepEqual(errors,[])
   console.log(engine,width,patched?'B':'A',stress?'fault':'normal',row.detached,row.bare,row.first.made,row.repeat?.made,row.realms?.at(-1)?.bytes)
 }catch(e){
   console.error(engine,width,e.message.slice(0,320))
   row.failure=e.stack
   process.exitCode=1
   await snap('error').catch(()=>{})
 }finally{
   release()
   await writeFile(dir+'/trace.json',JSON.stringify(row,null,2))
   await context.close()
 }
}
for(const driver of [chromium,webkit]){
 if(process.env.BROWSER&&process.env.BROWSER!==driver.name())continue
 const browser=await driver.launch()
 try{
   for(const width of [390,320]){
     if(process.env.WIDTH&&+process.env.WIDTH!==width)continue
     if(!process.env.ONLY_AFTER)await run(browser,before,width)
     await run(browser,after,width)
     if(width===390)await run(browser,after,width,true)
   }
 }finally{await browser.close()}
}
