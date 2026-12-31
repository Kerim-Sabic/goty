// Browser verification & screenshot capture for Events on port 8293 (Chromium + WebKit).
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import path from 'node:path'
import {chromium,webkit} from 'playwright'

const base=process.env.EVENTS_URL||'http://127.0.0.1:8293'
const origin=new URL(base).origin
const outDir=path.resolve('.cache/gemini-commerce/events-shots')
await mkdir(outDir,{recursive:true})

async function waitReady(page){
 await page.getByTestId('events-screen').waitFor({timeout:25000})
 await page.evaluate(async()=>{
  await document.fonts.ready
  await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
 })
}

async function checkLayout(page,width,label){
 const report=await page.evaluate(maxW=>{
  const overflow=document.documentElement.scrollWidth>maxW+1
  const tinyButtons=[]
  for(const el of document.querySelectorAll('[role="button"],[role="tab"]')){
   const r=el.getBoundingClientRect()
   if(r.width===0||r.height===0)continue
   if(r.height<43.5||r.width<43.5)tinyButtons.push({text:el.textContent?.trim(),w:Math.round(r.width),h:Math.round(r.height)})
  }
  const clipped=[]
  for(const el of document.querySelectorAll('div')){
   if(el.children.length>0)continue
   const txt=el.textContent?.trim()
   if(!txt)continue
   const r=el.getBoundingClientRect()
   if(r.width===0||r.height===0)continue
   if(el.scrollWidth>el.clientWidth+2||r.right>maxW+2||r.left<-2){
    clipped.push({text:txt.slice(0,32),sw:el.scrollWidth,cw:el.clientWidth,left:Math.round(r.left),right:Math.round(r.right)})
   }
  }
  return {overflow,scrollW:document.documentElement.scrollWidth,tinyButtons,clipped}
 },width)
 assert.equal(report.overflow,false,`${label}: horizontal overflow ${report.scrollW} > ${width}`)
 assert.deepEqual(report.tinyButtons,[],`${label}: sub-44px controls ${JSON.stringify(report.tinyButtons)}`)
 assert.deepEqual(report.clipped,[],`${label}: clipped text ${JSON.stringify(report.clipped.slice(0,5))}`)
}

async function openStory(browser,query,viewport,colorScheme='dark'){
 const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.width<600,reducedMotion:'reduce',colorScheme,serviceWorkers:'block'})
 const page=await ctx.newPage()
 const errors=[]
 const external=[]
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>errors.push('pageerror: '+e.message))
 page.on('console',m=>{
  if(m.type()!=='error')return
  const text=m.text()
  // Metro in CI mode disables HMR sockets; ignore only its two loopback dev sockets.
  if(new RegExp(`WebSocket connection to 'ws://(127\\.0\\.0\\.1|localhost):${new URL(origin).port}/(hot|message)'`).test(text))return
  errors.push('console: '+text)
 })
 await page.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==origin){external.push(url.href);return r.abort()}
  if(url.pathname==='/events-story'){
   const html=(await (await page.request.get(origin+'/')).text())
    .replace('<head>','<head><meta name="witlands-local" content="events-story">')
    .replace('/index.ts.bundle','/tests/events-story.tsx.bundle')
   return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
  }
  return r.continue()
 })
 await page.goto(origin+'/events-story?'+query,{waitUntil:'domcontentloaded'})
 await waitReady(page)
 return {ctx,page,errors,external}
}

async function shot(page,name){
 await page.evaluate(async()=>{
  await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
 })
 await page.screenshot({path:path.join(outDir,name+'.png'),fullPage:false})
}

async function runBrowser(driver){
 const name=driver.name()
 const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
 try{
  // 1. Compact 320x568 large text across all 4 locales + all 4 tabs + play/back/spotlight hooks.
  for(const locale of ['en','bs','hr','sr']){
   const {ctx,page,errors,external}=await openStory(browser,`scenario=partial&large=1&reduced=1&locale=${locale}`,{width:320,height:568},'dark')
   try{
    await checkLayout(page,320,`${name}-${locale}-320-now`)
    if(name==='chromium'&&(locale==='en'||locale==='sr'))await shot(page,`${name}-320-large-${locale}-now`)
    if(name==='webkit'&&locale==='en')await shot(page,`webkit-320-large-en-now`)

    // Direct play & shop spotlight hooks
    await page.getByTestId('event-play-w03-o1').tap()
    await page.getByTestId('story-last-play').filter({hasText:'play:scale'}).waitFor()
    await page.getByTestId('event-spot-sp-s1-sun').tap()
    await page.getByTestId('story-last-go').filter({hasText:'go:Shop/capital-sun'}).waitFor()

    for(const tab of ['campaign','season','calendar']){
     await page.getByTestId('events-tab-'+tab).tap()
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
     await checkLayout(page,320,`${name}-${locale}-320-${tab}`)
     if(name==='chromium'&&locale==='sr'&&tab==='campaign')await shot(page,`chromium-320-large-sr-campaign`)
    }

    await page.getByTestId('events-exit').tap()
    await page.getByTestId('story-last-go').filter({hasText:'go:Play'}).waitFor()
    assert.deepEqual(external,[],`${name}-${locale}: unexpected external requests`)
    assert.deepEqual(errors,[],`${name}-${locale}: runtime errors`)
    console.log(name,locale,'320x568 large PASS (4 tabs, play, spotlight, exit)')
   }finally{await ctx.close()}
  }

  // 2. Earned campaign claim + wear + reload persistence + unequip at 390x844 (light mode).
  {
   const {ctx,page,errors,external}=await openStory(browser,'scenario=earned&persist=1&reduced=1&locale=en',{width:390,height:844},'light')
   try{
    await page.evaluate(()=>localStorage.removeItem('witlands.events.story'))
    await page.reload({waitUntil:'domcontentloaded'})
    await waitReady(page)
    await checkLayout(page,390,`${name}-390-now`)
    if(name==='chromium')await shot(page,'chromium-390-now')

    await page.getByTestId('events-tab-campaign').tap()
    await page.getByTestId('event-claim-dist-dragonfall-2026-12-31').waitFor()
    await page.getByTestId('event-preview-dist-dragonfall-2026-12-31').tap()
    await page.getByTestId('events-scroll').evaluate(el=>el.scrollTop=0)
    if(name==='chromium')await shot(page,'chromium-390-campaign-claimable')

    await page.getByTestId('event-claim-dist-dragonfall-2026-12-31').tap()
    await page.getByTestId('event-remove-dist-dragonfall-2026-12-31').waitFor()
    await page.getByTestId('events-notice').waitFor()

    // Reload and confirm earned crest persists equipped.
    await page.reload({waitUntil:'domcontentloaded'})
    await waitReady(page)
    await page.getByTestId('events-tab-campaign').tap()
    await page.getByTestId('event-remove-dist-dragonfall-2026-12-31').waitFor()
    await page.getByTestId('events-scroll').evaluate(el=>el.scrollTop=0)
    if(name==='chromium')await shot(page,'chromium-390-campaign-equipped')

    await page.getByTestId('event-remove-dist-dragonfall-2026-12-31').tap()
    await page.getByTestId('event-equip-dist-dragonfall-2026-12-31').waitFor()

    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log(name,'390x844 earned claim/reload/remove PASS')
   }finally{await ctx.close()}
  }

  // 3. Post-cap mastery (>2,400 XP) & Sovereign Crest claim + Calendar view.
  {
   const {ctx,page,errors,external}=await openStory(browser,'scenario=postcap&reduced=1&locale=en',{width:390,height:844},'dark')
   try{
    await page.getByTestId('events-tab-season').tap()
    await page.getByTestId('event-claim-dist-sovereign-2026-12-17').waitFor()
    await page.getByTestId('events-postcap-panel').scrollIntoViewIfNeeded()
    await checkLayout(page,390,`${name}-390-season-postcap`)
    if(name==='chromium')await shot(page,'chromium-390-season-postcap')
    await page.getByTestId('event-claim-dist-sovereign-2026-12-17').tap()
    await page.getByTestId('event-remove-dist-sovereign-2026-12-17').waitFor()

    await page.getByTestId('events-tab-calendar').tap()
    await page.getByTestId('events-calendar-panel').waitFor()
    // Switching tabs must reset ScrollView back to top so Live events are visible first.
    const topAfterSwitch=await page.getByTestId('events-scroll').evaluate(el=>el.scrollTop)
    assert.equal(topAfterSwitch,0,`${name}: tab switch should reset scrollTop to 0`)
    await checkLayout(page,390,`${name}-390-calendar`)
    if(name==='chromium')await shot(page,'chromium-390-calendar')
    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log(name,'390x844 post-cap sovereign + calendar PASS')
   }finally{await ctx.close()}
  }

  // 4. Calm mode hides countdown labels while keeping UTC dates & playable objectives.
  {
   const {ctx,page,errors,external}=await openStory(browser,'scenario=fresh&calm=1&reduced=1&locale=en',{width:390,height:844},'light')
   try{
    const text=await page.getByTestId('events-screen').innerText()
    assert.equal(/days? left/i.test(text),false,'Calm mode must hide countdowns')
    assert.ok(text.includes('UTC'),'Calm mode must keep honest UTC dates')
    assert.ok(text.toLowerCase().includes('calm mode'))
    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log(name,'Calm mode PASS')
   }finally{await ctx.close()}
  }

  // 5. Beyond schedule horizon shows honest empty state.
  {
   const {ctx,page,errors,external}=await openStory(browser,'scenario=beyond&reduced=1&locale=en',{width:390,height:844},'dark')
   try{
    await page.getByTestId('events-tab-calendar').tap()
    await page.getByTestId('events-beyond-banner').waitFor()
    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log(name,'Beyond-horizon honest notice PASS')
   }finally{await ctx.close()}
  }

  // 6. Desktop 1280x800 wide layout check.
  {
   const {ctx,page,errors,external}=await openStory(browser,'scenario=earned&reduced=1&locale=en',{width:1280,height:800},'dark')
   try{
    await checkLayout(page,1280,`${name}-1280-now`)
    if(name==='chromium')await shot(page,'chromium-1280-desktop-now')
    await page.getByTestId('events-tab-campaign').tap()
    await checkLayout(page,1280,`${name}-1280-campaign`)
    if(name==='chromium')await shot(page,'chromium-1280-desktop-campaign')
    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log(name,'1280x800 desktop PASS')
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
}

await Promise.all([runBrowser(chromium),runBrowser(webkit)])
console.log('ALL EVENTS BROWSER CHECKS PASSED')
