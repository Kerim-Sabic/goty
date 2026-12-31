// Run against an offline Expo export served by tools/host.mjs. No app fixture,
// payment provider, existing browser profile or external requests.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8282/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const journeyKey='witlands.journey.2'
const player=async p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k))?.save,journeyKey)
const catalog={
 heroes:['divine-knight','divine-mage','divine-rogue','divine-barbarian','starter'],
 kingdom:['capital-sun','capital-moon'],season:['season'],crew:['plus-month','plus-year']
}

async function run(browser,locale,width,height,large,day){
 const desktop=width>=1024
 const out='.cache/mesa-commerce/journey/'+browser.browserType().name()
 await mkdir(out,{recursive:true})
 const p=await browser.newPage({viewport:{width,height},locale,hasTouch:true,isMobile:!desktop,
   serviceWorkers:'block',reducedMotion:large?'reduce':'no-preference',colorScheme:large?'dark':'light'})
 const errors=[]
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 p.on('pageerror',err=>errors.push(err.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
 p.setDefaultTimeout(10000)
 await p.clock.setFixedTime(new Date(day+'T12:00:00Z'))
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const button=k=>p.getByRole('button',{name:translate(locale,k),exact:true}).last().tap()
 const list=()=>p.locator('[data-testid^=product-]').evaluateAll(xs=>xs.map(el=>el.dataset.testid.slice(8)))
 const selected=async k=>assert.equal(await id(k).getAttribute('aria-pressed'),'true',k)
 const shot=async name=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:out+'/'+locale+'-'+width+'-'+name+'.png'})
 }
 const open=async()=>{
  await id('map').waitFor()
  await button('Hero');await button('Shop')
  await id('storefront').waitFor()
 }
 async function check(){
  const errors=await id('storefront').evaluate(shop=>{
   const issues=[]
   for(const el of shop.querySelectorAll('[role=button]')){
    const rect=el.getBoundingClientRect()
    if(!el.ariaLabel||rect.width<43.9||rect.height<43.9||rect.x<-.1||rect.right>innerWidth+.1)
      issues.push([el.dataset.testid,el.ariaLabel,rect.width,rect.height,rect.x])
    for(const text of el.querySelectorAll('div')){
     if(text.firstChild?.nodeType===3&&text.clientWidth&&text.scrollWidth>text.clientWidth+2)
       issues.push([el.dataset.testid,text.textContent,text.clientWidth,text.scrollWidth])
    }
   }
   return issues
  })
  assert.deepEqual(errors,[],'controls')
  assert.doesNotMatch(await id('storefront').innerText(),/[€$£]/)
  for(const key of ['shop-action','shop-connect','shop-confirm'])assert.equal(await id(key).count(),0,key)
 }
 async function tryOn(product){
  const before=await player(p)
  await selected('product-'+product)
  await tap('shop-preview')
  await id('fitting').waitFor()
  await tap('fitting-before');await selected('fitting-before')
  await tap('fitting-after');await selected('fitting-after')
  await tap('try-cheer');await shot('island-'+product)
  await tap('fitting-done');await selected('product-'+product)
  const after=await player(p)
  for(const k of ['skin','role','landmark','xp','rounds','owned','wishlist'])assert.deepEqual(after[k],before[k],k)
 }
 try{
  await p.goto(base+(large?'?large=1':''))
  assert.equal(await p.locator('meta[name=witlands-local]').count(),1)
  await tap('drop');await open()
  await selected('section-forYou');await selected('product-starter');await check()
  await shot('starter')
  const compare=await id('shop-compare').boundingBox(),footer=await id('shop-status').boundingBox()
  assert.ok(compare.y>=0&&compare.y+compare.height<=footer.y,'Compare above footer')
  await tap('shop-compare');await selected('shop-compare');await shot('compare')
  await tap('shop-compare');await tap('shop-save');await selected('shop-save')
  await tap('shop-saved');assert.deepEqual(await list(),['starter'])
  await p.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.save.wishlist?.includes('starter'),journeyKey)
  await p.reload();await open()
  await tap('shop-saved');await selected('shop-save');await tap('shop-save')
  await tap('return-shop');await tryOn('starter')
  await tap('section-featured');await selected('section-featured')
  const featured=await list()
  assert.equal(featured.length,2);assert.equal(featured[1],'dominion');await check();await shot('featured')
  for(const [group,items] of Object.entries(catalog)){
   await tap('section-'+group);await selected('section-'+group)
   assert.deepEqual((await list()).sort(),items.slice().sort())
   await check()
   if(group==='heroes'){
    await tap('product-divine-mage');await check();await shot('mage')
    await tap('shop-saved');await tap('shop-back')
    await selected('section-heroes');await selected('product-divine-mage')
    await tryOn('divine-mage')
   }
   if(group==='kingdom'){
    await tap('product-capital-moon');await tap('shop-compare');await shot('capital')
    await tryOn('capital-moon')
   }
   if(group==='crew'){
    await tap('product-plus-year');await selected('product-plus-year');await check()
    await tap('shop-compare')
    if(desktop){
     // January on this profile. Watch the animated offer, the still interval
     // and the next cheer. Switching image sources left a blank WebKit frame.
     const sheet=id('shop-stage').locator('img[src*="/0-cheer."]')
     await sheet.waitFor({state:'attached'})
     const loop=await sheet.evaluate(async img=>{
      await img.decode()
      const start=performance.now(),positions=new Set()
      let gaps=0
      do{
       await new Promise(done=>requestAnimationFrame(done))
       if(!img.isConnected||!img.complete||!img.naturalWidth)gaps++
       positions.add(Math.floor(img.parentElement?.getBoundingClientRect().left))
      }while(performance.now()-start<5400)
      return {gaps,positions:positions.size}
     })
     assert.equal(loop.gaps,0)
     assert.ok(loop.positions>1,'cheer moved across sprite cells')
    }
    await shot('plus')
    await tap('restore');await id('shop-status').waitFor()
    assert.equal(await id('shop-action').count(),0)
    if(desktop){
     await id('section-forYou').focus();await shot('focus')
     await p.keyboard.press('Enter');await selected('section-forYou')
     await tap('section-crew')
    }
    if(large){await tap('shop-outfit');await id('monthly').waitFor()}
    else {await tap('shop-crew');await id('crew-content').waitFor()}
   }
  }
  assert.equal(await p.evaluate(()=>localStorage.getItem('witlands.insights.local')),null)
  if(locale==='en'){
   // Reach the returning-player shelf with real progress, then change hero.
   for(let i=2;i<=5;i++){
    await p.goto(base+'?game=scale&seed='+i)
    await tap('drop');await id('retry').waitFor()
    await p.waitForFunction(([key,n])=>JSON.parse(localStorage.getItem(key))?.save.rounds===n,[journeyKey,i])
   }
   await p.goto(base);await open()
   await selected('product-divine-knight');assert.equal((await list())[1],'capital-moon')
   await tap('shop-back');await id('chest').waitFor()
   await tap('chest');await button('Open chest');await button('Wear it');await id('chest').waitFor()
   await button('Shop')
   assert.equal((await player(p)).skin,1);assert.equal((await list())[1],'capital-sun')
   await tap('shop-back');await button('Mage');await tap('choose-hero')
   await button('Shop');await selected('product-divine-mage');await shot('personal')
   await tap('product-capital-moon');await tap('shop-save')
   await tap('shop-back');await button('Shop');await selected('product-capital-moon')
   await tap('shop-back');await button('Settings');await tap('toggle-analytics')
   await button('Shop');await tap('shop-compare');await tap('shop-back')
   await id('toggle-analytics').waitFor()
   const records=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.insights.local')))
   for(const name of ['shop_opened','offer_viewed','cosmetic_previewed']){
    const event=records.find(v=>v.name===name)
    assert.equal(event?.product,'capital-moon')
    assert.deepEqual(Object.keys(event).sort(),['at','name','product'])
   }
   await tap('toggle-analytics')
   await p.waitForFunction(()=>!localStorage.getItem('witlands.insights.local'))
   assert.ok((await player(p)).wishlist.includes('capital-moon'))
   console.log('5 rounds, chest, palette and hero suggestions, saved priority, Settings return, opt-in and delete')
  }
  assert.deepEqual(errors,[])
  console.log(browser.browserType().name(),locale,width,day,featured[0],'6 sections, saved, 3 island previews, no grant')
  return featured[0]
 }catch(error){
  console.error(locale,width,errors,(await p.locator('body').innerText()).slice(0,225))
  await shot('failure')
  throw error
 }finally{await p.context().close()}
}

for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  const values=await Promise.all([
   run(browser,'sr',320,568,true,'2026-12-27'),run(browser,'en',390,844,false,'2026-12-28'),
   run(browser,'bs',360,740,true,'2027-01-03'),run(browser,'hr',1280,900,false,'2027-01-04')
  ])
  assert.notEqual(values[0],values[1]);assert.equal(values[1],values[2]);assert.notEqual(values[2],values[3])
  console.log(engine.name(),'weekly spotlight changes Monday UTC')
 }finally{await browser.close()}
}
