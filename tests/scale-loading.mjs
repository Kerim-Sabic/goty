// Local, private challenge. Playwright routing deliberately disables HTTP caching.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {dealScale,replayScale} from '../packages/game-core/scaleRevision.ts'
import {chain} from '../packages/game-core/scale.ts'

const baseline=process.argv.includes('--baseline')
const port=Number(process.env.SCALE_PORT??(baseline?8389:8391))
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535)
const origin='http://127.0.0.1:'+port
const dir='.cache/quality/mesa/scale-loading/'+port+'/'
const storage='witlands.journey.2'
async function exercise(browser,scaleRev,action){
 const sr=browser.browserType()===webkit
 const t={id:'scale',seed:24013,difficulty:'easy',locale:sr?'sr':'en',mode:'endless',scaleRev}
 const round=dealScale(t)
 const name=[browser.browserType().name(),scaleRev??'legacy',action].join('-')
 const ctx=await browser.newContext({locale:t.locale,viewport:sr?{width:320,height:568}:{width:390,height:844},
  hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(8000)
 const id=n=>p.getByTestId(n),tap=n=>id(n).tap()
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,storage)
 const guess=async()=>Number(await id('ruler').getAttribute('aria-valuenow'))
 const shot=async label=>p.screenshot({path:dir+name+'-'+label+'.png'})
 const ready=side=>p.waitForFunction(side=>{
  const i=document.querySelector('[data-testid="scale-'+side+'"] img')
  return i?.complete&&i.naturalWidth>0
 },side)
 const calls=[],errors=[]
 let abort=action!=='normal'&&action!=='held',drops=0,reloads=0
 const hold=Promise.withResolvers()
 const side=action==='online'?'reference':'target'
 const asset='/scale/'+chain[side==='reference'?round.reference:round.piece].id+'.'
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(u.origin!==origin){errors.push('external');return r.abort()}
  if(u.pathname.startsWith('/_'))calls.push(req.postDataJSON()?.op??u.pathname)
  if(u.pathname.includes(asset)&&u.pathname.endsWith('.webp')){
   if(action==='held')await hold.promise
   if(abort){drops++;return r.abort('failed')}
   reloads++
  }
  return r.continue()
 })
 try{
  await p.goto(origin+'/?game=scale&seed='+t.seed+'&mode=endless&difficulty=easy&locale='+t.locale+(scaleRev?'&scaleRev='+scaleRev:''),{waitUntil:'domcontentloaded'})
  await p.waitForFunction(k=>!!localStorage.getItem(k),storage)
  const old=await save()
  if(action==='held'){
   await id('drop').waitFor()
   assert.equal(await id('drop').getAttribute('aria-disabled'),'true')
   await p.keyboard.press('ArrowRight')
   await p.waitForFunction(start=>Number(document.querySelector('[data-testid=ruler]')?.getAttribute('aria-valuenow'))>start,round.start,{timeout:1700})
   const moved=await guess()
   assert.ok(moved>round.start,'first keyboard nudge during the request')
   await p.keyboard.press('Enter')
   assert.equal(await id('scale-stamp').count(),0)
   assert.equal((await save()).rounds,old.rounds)
   hold.resolve()
   await p.waitForFunction(()=>document.querySelector('[data-testid=drop]:not([aria-disabled=true])'))
   assert.equal(await guess(),moved)
   await p.keyboard.press('ArrowLeft')
   await p.waitForFunction(start=>Number(document.querySelector('[data-testid=ruler]')?.getAttribute('aria-valuenow'))===start,round.start,{timeout:1700})
  }
  if(abort){
   if(baseline)await ready('reference')
   else await id('scale-art-problem').waitFor()
   assert.ok(drops>0)
   if(baseline){
    await id('ruler').waitFor()
    assert.equal(await guess(),round.start)
    assert.equal(await id('scale-'+side).evaluate(el=>!!el.querySelector('img')?.naturalWidth),false)
    await shot('missing')
   }else{
    const same=async()=>{
     const s=await save()
     for(const key of ['rounds','xp','scouts','history','owned','daily'])assert.deepEqual(s[key],old[key],key)
     for(const key of ['results','scale-stamp'])assert.equal(await id(key).count(),0)
    }
    for(const key of ['scale-art-retry','scale-art-leave']){
     const b=await id(key).boundingBox(),v=p.viewportSize()
     assert.ok(b&&b.height>=43.5&&b.x>=-.5&&b.y>=-.5&&b.x+b.width<=v.width+.5&&b.y+b.height<=v.height+.5,key+JSON.stringify(b))
    }
    await shot('problem')
    await p.keyboard.press('Enter')
    if(await id('drop').isVisible()){
     const b=await id('drop').boundingBox()
     await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
    }
    await same()
    if(action==='leave'){
     await tap('scale-art-leave')
     await id('launch').waitFor()
     await same()
     console.log(name,'exit without reward')
     return
    }
    if(action==='online'){
     await ctx.setOffline(true)
     abort=false
     await ctx.setOffline(false)
    }else{
     abort=false
     await tap('scale-art-retry')
    }
   }
  }
  if(!baseline){
   await Promise.all([ready('target'),ready('reference')])
   await id('scale-art-problem').waitFor({state:'hidden'})
   await p.waitForFunction(()=>document.querySelector('[data-testid=drop]:not([aria-disabled=true])'))
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
   assert.ok(reloads>0)
   assert.equal(await guess(),round.start)
   assert.equal(await id('size-fine').count(),scaleRev?1:0)
   await shot('loaded')
   const b=await id('ruler').boundingBox()
   await p.mouse.move(b.x+b.width*.55,b.y+b.height/2)
   await p.mouse.down()
   await p.mouse.move(b.x+b.width*.35,b.y+b.height/2,{steps:8})
   await p.mouse.up()
   await p.waitForFunction(n=>Number(document.querySelector('[data-testid=ruler]').getAttribute('aria-valuenow'))!==n,round.start)
  }
  const chosen=await guess()
  assert.ok(Number.isFinite(chosen)&&chosen>0)
  await tap('drop')
  await id('results').waitFor()
  await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds>n,[storage,old.rounds])
  const after=await save(),e=after.history[0]
  assert.equal(after.rounds,old.rounds+1)
  assert.equal(after.scouts,old.scouts+1)
  assert.equal(after.history.length,old.history.length+1)
  assert.deepEqual(after.owned,old.owned)
  assert.equal(e.seed,t.seed)
  const scored=replayScale(t,{guess:chosen},e.ms)
  assert.ok(scored.ok)
  assert.equal(e.score,scored.score)
  assert.equal(after.xp-old.xp,10+Math.ceil(e.score*.6))
  console.log(name,{drops,reloads,chosen,score:e.score})
 }catch(e){await shot('error');console.error(name,{drops,reloads,calls,errors});throw e}
 finally{
  hold.resolve()
  await ctx.close()
  assert.deepEqual(errors,[])
  assert.ok(!calls.some(s=>/round|purchase|checkout/.test(s)))
 }
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const revision of [undefined,'sight-1'])for(const action of baseline?['blind']:process.argv.includes('--normal-only')?['normal']:process.argv.includes('--held-only')?['held']:['normal','manual','online','leave','held'])
   await exercise(browser,revision,action)
 }finally{await browser.close()}
}
