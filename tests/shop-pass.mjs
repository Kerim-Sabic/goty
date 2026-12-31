import assert from 'node:assert/strict'
import {webkit, chromium} from 'playwright'
import {translate} from '../src/words.ts'
import {mkdir} from 'node:fs/promises'
const base=process.env.GAME_URL||'http://127.0.0.1:8282/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const out='.cache/mesa-commerce/pass'
await mkdir(out,{recursive:true})
for(const driver of [webkit,chromium]){
 const b=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
 try{
  await Promise.all(['en','bs','hr','sr'].map(async locale=>{
   const p=await b.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,locale,serviceWorkers:'block'})
   await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
   p.setDefaultTimeout(8500)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   const id=v=>p.getByTestId(v)
   const tap=v=>id(v).tap()
   const select=v=>p.getByRole('button',{name:translate(locale,v),exact:true}).last().tap()
   try{
    await p.goto(base+'?large=1',{waitUntil:'domcontentloaded'})
    assert.equal(await p.locator('meta[name=witlands-local]').count(),1)
    await tap('drop');await id('map').waitFor()
    await select('Hero');await select('Shop')
    await tap('section-season')
    await p.waitForFunction(()=>document.querySelector('[data-testid=product-season]')?.getAttribute('aria-pressed')==='true')
    const line=p.getByText(/(10 .*30 .*XP)/).first()
    await line.waitFor()
    const [sw,cw,sh,ch]=await line.evaluate(el=>[el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight])
    assert.ok(sw<=cw+1&&sh<=ch+1)
    assert.equal(await id('shop-action').count(),0)
    for(const key of ['shop-tiers','restore']){
     const rect=await id(key).boundingBox()
     assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=569,key+' should fit on the phone')
    }
    await p.evaluate(async()=>{
     await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    })
    await p.screenshot({path:out+'/'+driver.name()+'-'+locale+'.png'})
    await tap('shop-tiers')
    await id('tier-40').waitFor({state:'attached'})
    assert.equal(await p.locator('[data-testid^=tier-]').count(),40)
    assert.deepEqual(errors,[])
    console.log(driver.name(),locale,'all 40, no checkout, copy',cw,ch)
   }catch(e){console.log(driver.name(),locale,'failed');throw e}
  }))
 }finally{await b.close()}
}
