// Use a loopback game export. The save is earned through real rounds.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {translate} from '../src/words.ts'
const base=process.env.GAME_URL??'http://127.0.0.1:8263/'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/quality/founder/'+new URL(base).port+'/'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch()
const errors=[]
try{
 for(const [width,height,locale] of [[320,568,'sr'],[390,844,'en'],[430,932,'bs'],[1366,768,'hr']]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:width<600,reducedMotion:width===320?'reduce':'no-preference',locale})
  p.setDefaultTimeout(6000)
  const id=t=>p.getByTestId(t),btn=t=>p.getByRole('button',{name:translate(locale,t),exact:true}).first()
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  p.on('pageerror',e=>errors.push(e.message.slice(0,110)))
  await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
  const capture=async step=>{
    await p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(im=>im.decode().catch(()=>null)))
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    })
    await p.screenshot({path:out+'/'+locale+'-'+step+'.png'})
  }
  try{
   const query='locale='+locale+(width===320?'&large=1':'')
   for(let i=0;i<3;i++){
    await p.goto(base+'?'+(i?'game=scale&seed=0&':'')+query)
    await id('drop').tap()
    await id(i?'retry':'map').waitFor()
    assert.equal((await save()).rounds,i+1)
   }
   await btn('Back to map').tap()
   await btn('Hero').tap()
   await id('chest').tap()
   assert.equal(await id('chest-try').count(),0)
   await btn('Open chest').tap()
   await id('chest-try').waitFor()
   await capture('unlocked')
   const before=await save()
   assert.equal(before.opened,1)
   assert.ok(before.heroSkins.includes(before.role+'-1'))
   await id('chest-try').tap()
   await id('fitting-after').waitFor()
   await capture('try')
   assert.equal(await id('fitting-after').getAttribute('aria-pressed'),'true')
   await id('fitting-before').tap()
   assert.equal(await id('fitting-before').getAttribute('aria-pressed'),'true')
   await capture('before')
   await id('fitting-after').tap()
   await id('try-cheer').tap()
   const after=await save()
   assert.deepEqual(after,before,'a fitting must not mutate progress or inventory')
   await id('fitting-done').tap()
   await btn('Back').waitFor()
   await capture('shop')
   if(process.env.STOREFRONT){
    await id('shop-preview').tap()
    await id('fitting-done').tap()
    await btn('Back').tap()
    await btn('Wear it').tap()
    await id('chest').waitFor()
    assert.equal((await save()).skin,1)
   }
   assert.deepEqual(errors,[])
   console.log(engine.name(),locale,width,'free chest independent, before/after and shop passed')
  }catch(e){
   await capture('failure')
   console.log((await p.locator('body').innerText()).slice(0,360),errors);throw e
  }finally{await p.context().close()}
 }
}finally{await browser.close()}
