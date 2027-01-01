// Start the private host with npm run playtest, then pass its port here.
// Let one real timer run out in each browser. Only a fresh rare hit earns a cheer.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'

const [port,only='both']=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port)&&+port<65536)
assert(['chromium','webkit','both'].includes(only))
const root='http://127.0.0.1:'+port+'/'
const kitchen=root+'?game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=field-3&locale=en'

for(const engine of [chromium,webkit]){
 if(only!=='both'&&only!==engine.name())continue
 const browser=await engine.launch()
 try{
  for(const route of ['compare','keep','weaker','timeout']){
   const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
   page.setDefaultTimeout(7000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin+'/'===root||u.protocol==='data:'||u.protocol==='blob:')return route.continue()
    errors.push('Blocked '+u.protocol)
    return route.abort()
   })
   const id=k=>page.getByTestId(k)
   async function tap(key){
    await page.locator('[data-testid="'+key+'"]:not([aria-disabled=true])').tap()
   }
   async function pose(expected){
    // Read the visible image, independently of the label and game state.
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-testid="arena-art"] > *'))
      .some(x=>getComputedStyle(x).opacity==='1'&&x.querySelector('img')?.naturalWidth>0))
    const sources=await id('arena-art').evaluate(async el=>{
     const values=[]
     for(const child of el.children){
      const image=child.querySelector('img')
      if(image&&getComputedStyle(child).opacity==='1'){
       await image.decode()
       values.push(new URL(image.src).pathname.split('/').at(-1).split('.')[0])
      }
     }
     return values
    })
    assert.deepEqual(sources,[expected],engine.name()+' '+route+' '+expected)
   }
   async function answer(word){
    await id('answer').fill(word)
    await tap('answer-submit')
    await id('rare-points').waitFor()
   }
   await page.goto(kitchen)
   // WebKit and the cold Skia bundle can take longer than a tap.
   await id('answer').waitFor({timeout:15000}).catch(async error=>{
    console.error(engine.name(),route,errors,(await page.locator('body').innerText()).slice(0,160))
    throw error
   })
   await pose('host')
   await answer('spoon')
   assert.equal(await id('rare-points').innerText(),'32')
   await tap('rare-beat')
   await answer('dzezva')
   await pose('ovation')
   assert.equal(await id('rare-change').innerText(),'New best')
   if(route==='compare')await tap('rare-compare')
   else{
    await tap('rare-beat')
    await id('rare-bank').waitFor()
    if(route==='weaker')await answer('air fryer')
    if(route==='keep')await tap('rare-bank')
   }
   await id('nobody-missed').waitFor({timeout:route==='timeout'?25000:6000})
   await pose(route==='compare'?'ovation':'think')
   assert.equal(await id('rare-points').innerText(),'84')
   assert.equal(await id('rare-change').innerText(),route==='compare'?'New best':'Best kept')
   assert.deepEqual(errors,[])
   console.log(engine.name(),route,'84',await id('rare-change').innerText())
   await page.close()
  }
 }finally{await browser.close()}
}
