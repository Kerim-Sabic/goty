// Real browser input in short windows. No injected score or time.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { touchdown, touchdownPlace, unproject, greatCircleKm, touchdownPoints } from '../packages/game-core/touchdown.ts'

const base=process.env.GAME_URL || 'http://127.0.0.1:8530/'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const out='.cache/quality/amrudin/globe-wide/'+new URL(base).port
await mkdir(out,{recursive:true})
const rows=[]
async function check(browser,locale,width,height) {
  const engine=browser.browserType().name(),name=[engine,locale,width,height].join('-')
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,
    reducedMotion:height===234?'reduce':'no-preference',serviceWorkers:'block'})
  const p=await context.newPage(), id=k=>p.getByTestId(k)
  const report={name,width,height,issues:[],errors:[]}
  rows.push(report)
  const shot=part=>p.screenshot({path:out+'/'+name+'-'+part+'.png'})
  const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  const read=async keys=>p.evaluate(keys=>{
    const play=document.querySelector('[data-testid=playfield]')
    return {scroll:play.scrollHeight-play.clientHeight,offset:play.scrollTop,boxes:keys.map(k=>{
      const n=document.querySelector('[data-testid="'+k+'"]')
      if(!n)throw Error('missing '+k)
      const {x,y,width:w,height:h}=n.getBoundingClientRect()
      return {k,x,y,w,h,inside:x>=-1&&y>=-1&&x+w<=innerWidth+1&&y+h<=innerHeight+1,
        clipped:n.scrollWidth-n.clientWidth>1||n.scrollHeight-n.clientHeight>1,
        hit:n.contains(document.elementFromPoint(x+w/2,y+h/2))}
    })}
  },keys)
  const check=(ok,why)=>{if(!ok)report.issues.push(why)}
  const layout=(view)=>{
    check(view.scroll===0&&view.offset===0,'scroll')
    for(const b of view.boxes){
      check(b.inside,b.k+' outside screen')
      check(!b.clipped||b.k==='globe',b.k+' clipped')
      if(['touchdown-action','touchdown-back','zoom-in','zoom-out','globe'].includes(b.k)){
        check(b.w>=44&&b.h>=44,b.k+' small')
        if(b.k!=='zoom-out')check(b.hit,b.k+' unreachable')
      }
    }
  }
  p.setDefaultTimeout(11000)
  p.on('pageerror',e=>report.errors.push(e.name))
  await context.routeWebSocket('**/*',s=>s.close())
  await context.route('**/*',r=>new URL(r.request().url()).origin+'/'===base&&r.request().method()==='GET'?r.continue():r.abort())
  try {
    const seed=locale==='en'?25:3,difficulty=locale==='en'?'easy':'medium'
    const round=touchdown.generate(seed,difficulty,locale),city=touchdownPlace(round)
    await p.goto(base+'?game=touchdown&mode=endless&difficulty='+difficulty+'&seed='+seed+'&locale='+locale+'&large=1',{waitUntil:'domcontentloaded'})
    const action=id('touchdown-action')
    await id('coordinates').waitFor()
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await p.waitForFunction(()=>{
      const art=Array.from(document.querySelectorAll('[data-testid=touchdown] img'))
      return art.some(img=>img.src.includes('/pin.'))&&art.some(img=>img.src.includes('/parachute.'))&&
        art.every(img=>img.complete&&img.naturalWidth)
    })
    await frame()
    assert.equal(await id('touchdown-city').innerText(),city.names[locale])
    const keys=['globe','touchdown-city','touchdown-back','zoom-out','coordinates','zoom-in','touchdown-action']
    const aim=report.aim=await read(keys)
    layout(aim)
    await shot('aim')
    if(before)return
    const b=aim.boxes[0]
    assert.ok(b.w<=width-230&&b.h===height)
    const center={x:Math.round(b.x+b.w/2),y:Math.round(b.y+b.h/2)}
    const point={x:center.x+26,y:center.y+20}
    const radius=Math.min(.453*b.w,.455*b.h,280)
    const expected=unproject(round.start,(point.x-b.x-b.w/2)/radius,(point.y-b.y-b.h/2)/radius)
    const coords=()=>id('coordinates').innerText()
    const initial=await coords()
    await p.touchscreen.tap(point.x,point.y)
    await frame()
    const target=await coords()
    check(initial!==target,'missed globe')
    await id('zoom-in').tap()
    check(await id('zoom-out').isEnabled(),'no zoom')
    await id('zoom-out').tap()
    // Three-digit longitude and two-digit latitude take more space.
    if(height===234){
      for (const key of ['ArrowUp','ArrowLeft'])for(let i=0;i<7;i++)await p.keyboard.press(key)
      await frame()
      layout(report.wideCoords=await read(['coordinates']))
      for (const key of ['ArrowRight','ArrowDown'])for(let i=0;i<7;i++)await p.keyboard.press(key)
      await frame()
      check(await coords()===target,'aim after arrow round trip')
    }
    if(height===320) {
      await p.mouse.move(center.x-20,center.y)
      await p.mouse.down()
      await p.setViewportSize({width:320,height:568})
      await p.waitForFunction(()=>document.querySelector('[data-testid=globe]').clientHeight>330)
      await p.mouse.up()
      await frame()
      check(await coords()===target,'rotation changed aim')
      await p.setViewportSize({width,height})
      await p.waitForFunction(h=>document.querySelector('[data-testid=globe]').clientHeight===h,height)
      await frame()
      check(await coords()===target,'return changed aim')
      layout(report.back=await read(keys))
    }
    await action.tap()
    await id('steering').waitFor()
    await shot('steer')
    await id('distance').filter({hasText:/\d/}).waitFor()
    await p.waitForFunction(()=>document.querySelector('[data-testid=touchdown-action]')?.getAttribute('aria-disabled')!=='true')
    await frame()
    layout(report.landed=await read(['touchdown-city','touchdown-back','touchdown-action','distance','touchdown-score']))
    const km=greatCircleKm(expected,city)
    report.km=parseInt(await id('distance').innerText())
    report.points=parseInt(await id('touchdown-score').innerText())
    check(report.km===Math.round(km)&&report.points===touchdownPoints(km),'projection mismatch, expected '+Math.round(km))
    await shot('land')
  } catch(error) {
    report.error=error.message.split('\n')[0].slice(0,160)
  } finally {
    await context.close()
    await writeFile(out+'/'+name+'.json',JSON.stringify(report,null,2))
    console.log(name,report.aim?.scroll,report.km,report.error||report.issues)
  }
}
for(const engine of [chromium,webkit]) {
  if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
  const b=await engine.launch()
  try {
    for(const locale of ['sr','en','bs','hr']) {
      for(const h of [234,320])await check(b,locale,568,h)
    }
    if(!before)for(const [w,h] of [[550,234],[550,258],[844,390],[990,529]])await check(b,'sr',w,h)
  } finally {await b.close()}
}
assert.ok(rows.length>0)
assert.equal(rows.filter(r=>r.error||r.errors.length||!before&&r.issues.length).length,0)
