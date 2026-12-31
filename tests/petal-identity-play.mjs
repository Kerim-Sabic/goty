// Exercise a fresh, isolated guest on a local Expo export. Only language,
// sound and accessibility preferences are seeded. Play supplies the award.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8351/'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/)
const before=new URL(base).port==='8367'
const key='witlands.journey.2'
const folder='.cache/quality/mesa/identity'
await mkdir(folder,{recursive:true})
const played=async(p)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
const ready=async p=>p.evaluate(async()=>{
 await document.fonts.ready
 await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
})

async function exercise(b,locale,width,height,setting){
 const context=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:width<=430,locale,
  reducedMotion:setting==='reduced'?'reduce':'no-preference',serviceWorkers:'block'})
 const p=await context.newPage()
 const id=name=>p.getByTestId(name)
 const tap=async n=>id('petal-'+n).tap()
 const errors=[]

 const tag=(before?'before-':'after-')+b.browserType().name()+'-'+locale
 const shot=async name=>{
  await ready(p)
  await p.screenshot({path:folder+'/'+tag+'-'+name+'.png'})
 }
 p.setDefaultTimeout(10000)
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
 try{
  await p.goto(base+'?expedition=1')
  await id('drop').waitFor()
  await p.waitForFunction(k=>localStorage.getItem(k)!=null,key)
  await p.evaluate(([k,l,s])=>{
   const current=JSON.parse(localStorage.getItem(k))
   current.save.locale=l
   Object.assign(current.save.settings,{sound:false,music:false,large:l!=='en',calm:s==='calm',reduced:s==='reduced'})
   localStorage.setItem(k,JSON.stringify(current))
  },[key,locale,setting])
  await p.reload()
  for(let i=0;i<3;i++){
   await id('drop').tap()
   await id('expedition').waitFor()
   if(i<2){
    assert.equal(await id('route-outfits').count(),0)
    await id('route-next').tap()
   }
  }
  const index=['hr','bs','en','sr'].indexOf(locale),x=petalLooks[index]
  const button=name=>p.getByRole('button',{name:translate(locale,name),exact:true}).last()
  const art=name=>p.locator('img[src*="/'+name+'."]').first()
  await id('route-outfits').tap()
  await tap(index)
  await tap('equip')
  await p.waitForFunction(([k,s])=>JSON.parse(localStorage.getItem(k))?.save.bridge.outfit===s,[key,x.id])
  const worn=await played(p)
  assert.equal(worn.role,x.role)
  await tap(index+4)
  await tap('compare')
  await shot('trial')
  assert.equal(await id('petal-equip').count(),0)
  await tap('back')
  assert.deepEqual(await played(p),worn)
  await p.reload()
  await id('route-outfits').tap()
  assert.equal(await id('petal-title').textContent(),x.name[locale])
  await tap('back')
  await id('route-map').tap()
  await art(x.art).waitFor()
  await shot('map')
  await button('Hero').tap()
  await id('hero-keepers').waitFor({state:'attached'})
  await shot('hero')
  await button('Next outfit').tap()
  await button('Previous outfit').tap()
  await shot('cycle')
  assert.equal(await id('choose-hero').count(),before?1:0)
  assert.deepEqual(await played(p),worn)
  if(!before){
   const pose=id('hero-pose')
   await pose.locator('img[src*="/'+x.art+'."]').waitFor()
   await pose.tap()
   await art(x.cheer).waitFor()
   await shot('cheer')
   if(setting!=='motion'){
    assert.equal(await pose.getAttribute('aria-pressed'),'true')
    await pose.tap()
   }
   await art(x.cheer).waitFor({state:'detached'})
   await button('Next outfit').tap()
   await id('choose-hero').tap()
   await p.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)).save.bridge.outfit,key)
   const plain=await played(p)
   assert.equal(plain.skin,0)
   assert.equal(plain.role,x.role)
   assert.deepEqual(plain.owned,worn.owned)
   assert.deepEqual(plain.bridge.steps,worn.bridge.steps)
   await id('hero-keepers').tap()
   await tap(index)
   await tap('equip')
   await p.waitForFunction(([k,s])=>JSON.parse(localStorage.getItem(k)).save.bridge.outfit===s,[key,x.id])
   assert.equal(await id('petal-title').textContent(),x.name[locale])
  }
  await p.goto(base+'?game=scale&mode=endless&seed=8&locale='+locale)
  const rail=id('ruler')
  await rail.waitFor()
  const box=await rail.boundingBox()
  await p.touchscreen.tap(box.x+14+(box.width-28)*.48,box.y+box.height/2)
  await id('drop').tap()
  await id('results').waitFor()
  if(setting==='motion')await art(x.cheer).waitFor()
  await shot('result')
  await art(x.art).waitFor()
  await id('share').tap()
  await id('moment-card').waitFor()
  await art(setting==='motion'?x.cheer:x.art).waitFor()
  await shot('share')
  await id('moment-exit').tap()
  await id('results').waitFor()
  assert.equal((await played(p)).bridge.outfit,x.id)
  assert.deepEqual(errors,[])
  console.log(tag,setting,'equip, trial, reload, map, picker, result OK')
 }catch(e){
  await shot('error').catch(()=>{})
  console.error(tag,errors,(await p.locator('body').innerText()).slice(0,250))
  throw e
 }finally{
  await p.unrouteAll({behavior:'ignoreErrors'})
  await context.close()
 }
}
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{
  await exercise(b,'en',390,844,'motion')
  await exercise(b,'sr',320,568,'calm')
  if(!before){
   await exercise(b,'hr',430,932,'reduced')
   await exercise(b,'bs',820,1060,'motion')
  }
 }finally{await b.close()}
}
