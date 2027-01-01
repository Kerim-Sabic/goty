// Real game and real Skia. Only the two loopback atlas transfers are interrupted.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { touchdown, touchdownPlace, greatCircleKm, touchdownPoints } from '../packages/game-core/touchdown.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8523/'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'),'Choose --before or --strict')
const output='.cache/quality/amrudin/globe-loading/'+new URL(base).port+'-'+(before?'before':'strict')
await mkdir(output,{recursive:true})
const round=touchdown.generate(25,'easy'),km=greatCircleKm(round.start,touchdownPlace(round))
const scenarios=['normal','held','no-relief','no-overview','lost','invalid','leave','stalled','reconnect']
const rows=[]
const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))
function compare(a,b){
  const w=a.width,h=a.height
  assert.equal(w,b.width)
  assert.equal(h,b.height)
  // Fixed portrait frame. Compare the projected Americas, avoiding animated UI.
  let delta=0,n=0
  for(let y=144;y<381;y++)for(let x=32;x<289;x++){
    if(Math.hypot(x-160,y-263)>121||Math.abs(x-160)<42&&y<247)continue
    for(let j=0;j<3;j++){
      const i=4*(y*w+x)+j
      delta+=Math.abs(a.data[i]-b.data[i]);n++
    }
  }
  return Math.round(delta/n*100)/100
}

async function run(browser){
  const engine=browser.browserType().name()
  let reference
  for(const mode of scenarios){
    if(before&&['stalled','reconnect'].includes(mode))continue
    const ctx=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,
      locale:'en-US',deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'})
    const p=await ctx.newPage(),id=k=>p.getByTestId(k),action=id('touchdown-action')
    const file=output+'/'+engine+'-'+mode
    const log={engine,mode,errors:[],calls:[],issues:[]}
    rows.push(log)
    const check=(ok,reason)=>{if(!ok)log.issues.push(reason)}
    const shot=async name=>PNG.sync.read(await p.screenshot({path:file+'-'+name+'.png',timeout:5000}))
    const hold=Promise.withResolvers()
    let broken=true
    p.setDefaultTimeout(8500)
    p.on('pageerror',e=>log.errors.push(e.name))
    await ctx.routeWebSocket('**/*',s=>s.close())
    await ctx.route('**/*',async r=>{
      const u=new URL(r.request().url())
      if(u.origin+'/'!==base||r.request().method()!=='GET')return r.abort()
      const key=u.pathname.match(/\/touchdown\/(overview|earth)\..*webp$/)?.[1]
      if(!key)return r.continue()
      log.calls.push(key)
      if(broken){
        if(mode==='lost'||mode==='reconnect'||mode==='no-relief'&&key==='earth'||mode==='no-overview'&&key==='overview')
          return r.abort('failed')
        if(mode==='invalid')return r.fulfill({status:200,body:'unreadable',contentType:'image/webp'})
        if(mode==='held'&&key==='earth'||mode==='stalled'||mode==='leave')await hold.promise
      }
      return r.continue().catch(()=>{})
    })
    const ready=timeout=>action.filter({hasText:/Drop/i}).waitFor({timeout}).then(()=>true,()=>false)
    const retry=timeout=>action.filter({hasText:/Retry|Try again/i}).waitFor({timeout}).then(()=>true,()=>false)
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save?.history?.length??0)
    try {
      await p.goto(base+'?game=touchdown&mode=endless&seed=25&difficulty=easy&locale=en',{waitUntil:'domcontentloaded'})
      await id('touchdown-city').waitFor()
      const t=await p.evaluate(()=>performance.now())
      const original=await saved()
      if(['lost','reconnect','invalid','stalled','leave'].includes(mode)){
        if(mode==='leave'){
          await id('touchdown-back').tap()
          await id('globe').waitFor({state:'detached'})
          hold.resolve()
          await p.evaluate(frame)
          check(!await id('globe').count(),'reopened after leaving')
          check(await saved()===original,'exit affected history')
        }else{
          log.retry=await retry(mode==='stalled'?13000:before?1200:4000)
          log.waitMs=Math.round(await p.evaluate(()=>performance.now())-t)
          log.label=await action.innerText()
          await shot('blocked')
          check(log.retry,'no retry')
          check(!await id('distance').count()&&original===await saved(),'scored without map')
          check(!await id('zoom-in').count()||!await id('zoom-in').isEnabled(),'zoom active before map')
          if(log.retry){
            broken=false
            if(mode==='reconnect'){
              await ctx.setOffline(true)
              await p.waitForFunction(()=>!navigator.onLine)
              await ctx.setOffline(false)
              await p.waitForFunction(()=>navigator.onLine)
            }else await action.tap()
          }
        }
      }
      if(mode!=='leave'&&log.retry!==false){
        log.ready=await ready(before&&mode!=='normal'?1450:6000)
        log.label=await action.innerText()
        log.ms=Math.round(await p.evaluate(()=>performance.now())-t)
        check(log.ready,'no Drop')
        await p.evaluate(frame)
        const first=await shot('aim')
        if(mode==='normal')reference=first
        if(log.ready){
          log.difference=compare(reference,first)
          check(log.difference<9,'projection changed')
          const start=await id('coordinates').innerText()
          await id('zoom-in').tap()
          await id('zoom-out').tap()
          if(mode==='held'){
            await p.mouse.move(160,263)
            await p.mouse.down()
            await p.mouse.move(133,263,{steps:3})
            await p.evaluate(frame)
            const held=await id('coordinates').innerText()
            check(held!==start,'drag did not start')
            hold.resolve()
            await p.waitForFunction(()=>performance.getEntriesByType('resource').some(x=>x.name.includes('/touchdown/earth.')))
            await p.evaluate(frame)
            check(await id('coordinates').innerText()===held,'loaded texture shifted aim')
            await p.mouse.move(160,263,{steps:3})
            await p.mouse.up()
            await p.evaluate(frame)
            check(await id('coordinates').innerText()===start,'lost drag while loading')
            log.drag={start,held,end:await id('coordinates').innerText()}
          }
          await action.tap()
          await id('distance').filter({hasText:/\d/}).waitFor()
          log.km=parseInt(await id('distance').innerText())
          log.score=parseInt(await id('touchdown-score').innerText())
          check(log.km===Math.round(km)&&log.score===touchdownPoints(km),'incorrect verdict')
          await shot('land')
        }
      }
      check(log.calls.includes('overview')&&log.calls.includes('earth'),'missing requests')
      if(log.retry)check(log.calls.length===4,'retry count')
      check(log.errors.length===0,'uncaught error')
    }catch(e){log.failure=e.message.split('\n')[0].slice(0,130)}
    finally{
      hold.resolve()
      await ctx.unrouteAll({behavior:'ignoreErrors'})
      await ctx.close()
      await writeFile(file+'.json',JSON.stringify(log,null,2))
      console.log(engine,mode,log.label??'',log.calls.length,log.waitMs??log.ms??'',log.difference??'',log.failure??log.issues)
    }
  }
}

for(const engine of [chromium,webkit]){
  if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue
  const b=await engine.launch()
  try{await run(b)}finally{await b.close()}
}
assert.ok(rows.length>0)
if(rows.some(r=>r.failure||r.issues.includes('missing requests')||(!before&&r.issues.length)))process.exitCode=1
