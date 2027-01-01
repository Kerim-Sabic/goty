// Private Touchdown challenge. Browser input only, no score requests or clock overrides.
import { chromium, webkit } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { touchdown, touchdownPlace, project, unproject, wrap, DEG, greatCircleKm } from '../packages/game-core/touchdown.ts'

const base = process.env.GAME_URL ?? 'http://127.0.0.1:8517/'
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base) || new URL(base).href !== base) throw Error('Numeric HTTP loopback only')
const before = process.argv.includes('--before')
if (before === process.argv.includes('--strict')) throw Error('Choose --before or --strict')
const out = '.cache/quality/mesa/touchdown-touch/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const reports = []
async function exercise(browser,locale) {
  const sr = locale === 'sr', type = browser.browserType(), tag = type.name()+'-'+locale
  const viewport = sr ? {width:320,height:568} : {width:390,height:844}
  const ctx = await browser.newContext({isMobile:true,hasTouch:true,viewport,locale:sr?'sr-RS':'en-US',serviceWorkers:'block'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',route=>{
    const r = route.request()
    return r.method()==='GET' && new URL(r.url()).origin+'/'===base ? route.continue() : route.abort()
  })
  const p = await ctx.newPage(), cdp = type===chromium ? await ctx.newCDPSession(p) : null
  p.setDefaultTimeout(12000)
  const round = touchdown.generate(25,'easy',locale,'endless'), city = touchdownPlace(round)
  const report = {tag,drag:cdp?'touch':'mouse',cases:{},issues:[]}
  reports.push(report)
  const check = (ok,label)=>{ if(!ok) report.issues.push(label) }
  const id = k=>p.getByTestId(k), action = 'touchdown-action'
  const shot = k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png'})
  const frame = ()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  const url = base+'?game=touchdown&mode=endless&seed=25&locale='+locale+'&difficulty=easy'+(sr?'&large=1':'')
  await p.addInitScript(()=>{
    window.contacts = []
    for (const name of ['touchmove','pointerdown','pointermove','pointerup','pointercancel','click','keydown','resize']) {
      window.addEventListener(name,e=>{
        if (!e.isTrusted || (name==='pointermove'&&!e.buttons)) return
        window.contacts.push({name,t:Math.round(performance.now()),kind:e.pointerType,primary:e.isPrimary,
          key:e.key,x:e.clientX,y:e.clientY,target:e.target.closest?.('[data-testid]')?.dataset.testid})
      },{capture:true,passive:true})
    }
  })
  let current, geom
  const trace = async()=>{
    if (!current) return
    current.events = await p.evaluate(()=>window.contacts)
    const up = current.events.find(e=>e.name==='pointerup'&&e.target==='globe')
    const next = current.events.find(e=>e.name==='pointerdown'&&e.t>=up?.t)
    if (next) current.afterPan = {target:next.target,ms:next.t-up.t}
  }
  async function open(name) {
    await trace()
    current = report.cases[name] = {readings:[]}
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await id(action).filter({hasText:sr?'Скочи':'Drop'}).waitFor()
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await frame()
    const g = await id('globe').boundingBox()
    const title = g.height<450 ? 107 : viewport.height<750 ? 122 : 151
    geom = {x:g.x+g.width/2,y:g.y+(g.height+title)/2,r:Math.min(g.width*.453,(g.height-title)*.455,280)}
    await expectCoords('start',round.start)
  }
  const coords = async()=> (await id('coordinates').innerText()).replace(/\s+/g,' ')
  function format(m) {
    const n = v=>Math.abs(v).toFixed(1).replace('.',sr?',':'.')
    const d = sr?'СЈИЗ':'NSEW'
    return n(m.lat)+'° '+d[m.lat<0?1:0]+' '+n(m.lon)+'° '+d[m.lon<0?3:2]
  }
  async function expectCoords(label,m) {
    await frame()
    const actual = await coords(), expected = format(m)
    current.readings.push({label,actual,expected})
    check(actual===expected,label)
    return actual===expected
  }
  const pt = (dx=0,dy=0,id=1)=>({x:Math.round(geom.x+dx),y:Math.round(geom.y+dy),id})
  const spot = (m,a,z=1)=>unproject(m,(a.x-geom.x)/(geom.r*z),(a.y-geom.y)/(geom.r*z))
  const tap = a=>p.touchscreen.tap(a.x,a.y)
  async function center(k) {
    const b = await id(k).boundingBox()
    return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}
  }
  const send = (type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  async function down(a) {
    if (cdp) await send('touchStart',a)
    else { await p.mouse.move(a.x,a.y); await p.mouse.down() }
  }
  const move = a=>cdp?send('touchMove',a):p.mouse.move(a.x,a.y)
  const up = ()=>cdp?send('touchEnd'):p.mouse.up()
  async function pan() {
    await down(pt())
    for (let i=1;i<=4;i++) await move(pt(-10*i,4*i))
    await up()
    const m = round.start, gain = 1/(DEG*geom.r)
    return {lat:m.lat+16*gain,lon:wrap(m.lon+40*gain/Math.cos(m.lat*DEG))}
  }
  try {
    await open('rim')
    report.geometry = geom
    check((await id('touchdown-city').innerText()).toLowerCase()===city.names[locale].toLowerCase(),'city')
    report.controls = await p.evaluate(()=>['zoom-in','zoom-out','touchdown-action','touchdown-back','globe'].map(k=>{
      const el = document.querySelector('[data-testid="'+k+'"]')
      const {x,y,width,height} = el.getBoundingClientRect()
      return {k,x,y,width,height,tab:el.tabIndex,role:el.getAttribute('role'),
        visible:x>=0&&y>=0&&x+width<=innerWidth&&y+height<=innerHeight}
    }))
    check(report.controls.every(c=>c.visible&&c.width>=44&&c.height>=44),'bounds')
    await shot('start')
    await tap(pt(geom.r+5))
    await expectCoords('outside rim',round.start)
    const edge = pt(-geom.r+5)
    await tap(edge)
    await expectCoords('inside rim',spot(round.start,edge))
    await shot('edge')

    if (cdp) {
      await open('cancel')
      const a = pt(-40,-15), b = pt(40,-15,2)
      await send('touchStart',a)
      await send('touchCancel')
      await expectCoords('cancel',round.start)
      await send('touchStart',a)
      await send('touchStart',a,b)
      await send('touchCancel')
      await expectCoords('cancel pair',round.start)
      await tap(b)
      await expectCoords('after cancel',spot(round.start,b))

      await open('two')
      await send('touchStart',a)
      await send('touchStart',a,b)
      await send('touchEnd',b)
      await up()
      await expectCoords('second thumb without drag',round.start)
      await shot('two')
    }
    await open('resize')
    await down(pt(-32,28))
    const height = viewport.height+(sr?132:-132)
    await p.setViewportSize({...viewport,height})
    await p.waitForFunction(h=>document.querySelector('[data-testid=touchdown]').clientHeight===h,height)
    await frame()
    await up()
    await expectCoords('resize while held',round.start)
    await shot('resize')
    await p.setViewportSize(viewport)
    await p.waitForFunction(h=>document.querySelector('[data-testid=touchdown]').clientHeight===h,viewport.height)
    await frame()

    await open('pan')
    const m = await pan(), next = pt(35,19)
    await tap(next)
    await expectCoords('first tap after pan',spot(m,next))
    await shot('pan')

    if(cdp) {
      await open('pinch')
      const a = pt(-35), b = pt(35,0,2)
      await send('touchStart',a)
      await send('touchStart',a,b)
      for(const d of [45,55,65,75]) await send('touchMove',a,pt(d,0,2))
      await frame()
      current.beforeCancel = await coords()
      const zoomed = async()=>await id('zoom-out').getAttribute('aria-disabled')!=='true'
      check(await zoomed(),'pinch zoom detected')
      await shot('pinch')
      await send('touchCancel')
      await expectCoords('moving pinch cancelled',round.start)
      current.zoomRetained = await zoomed()
      await tap(pt())
      await expectCoords('pinch recovery',round.start)
    }

    await open('zoom')
    const plus = await center('zoom-in'), minus = await center('zoom-out')
    const rotated = await pan()
    await tap(plus)
    await expectCoords('pan ending',rotated)
    const zoomInOK = await id('zoom-out').getAttribute('aria-disabled')!=='true'
    check(zoomInOK,'first zoom after pan')
    const key = key=>p.keyboard.press(key)
    async function verifyZoom(from,label) {
      await key('ArrowRight')
      const actual = await coords()
      const z = [1,1.6,2.56].find(z=>actual===format({...from,lon:from.lon+6/z}))
      current[label] = {actual,z}
      await key('ArrowLeft')
      await expectCoords('return to '+label,from)
      return z
    }
    check(await verifyZoom(rotated,'firstZoom')===1.6,'first zoom sensitivity')
    if(!zoomInOK) {
      await tap(plus)
      check(await verifyZoom(rotated,'retryZoom')===1.6,'retry zoom sensitivity')
    }
    const close = pt(-36,-12)
    await tap(close)
    await expectCoords('first target after zoom',spot(rotated,close,1.6))
    for(let i=0;i<3;i++) await tap(plus)
    await frame()
    check(await id('zoom-in').getAttribute('aria-disabled')==='true','max zoom')
    await shot('zoom')
    await tap(minus)
    await frame()
    check(await id('zoom-in').getAttribute('aria-disabled')!=='true','zoom out')

    await open('keyboard')
    await key('=')
    await key('ArrowRight')
    await key('Shift+ArrowUp')
    const coarse = {lat:round.start.lat+1/1.6,lon:round.start.lon+6/1.6}
    await expectCoords('keys at zoom',coarse)
    await key('-')
    await key('ArrowDown')
    await key('Shift+ArrowLeft')
    const landing = {lat:coarse.lat-6,lon:coarse.lon-1}
    await expectCoords('keys after zoom out',landing)
    current.tabs = []
    for (let i=0;i<7;i++) {
      await key('Tab')
      const focus = await p.evaluate(()=>document.activeElement.dataset.testid||'-')
      current.tabs.push(focus)
      if(focus===action) break
    }
    check(current.tabs.includes(action),'keyboard Drop focus')
    if(current.tabs.includes(action)) {
      await key('Enter')
      await verdict(landing)
    }

    await open('drop')
    const drop = await center(action)
    const spun = await pan()
    await tap(drop)
    const dropped = await id('steering').waitFor({timeout:650}).then(()=>true,()=>false)
    check(dropped,'first Drop after pan')
    if(!dropped && await id(action).isVisible()) {
      await shot('miss')
      await tap(drop)
    }
    await verdict(spun)

    for(const [name,dx,dy] of [['fine',12,8],['target',24,16]]) {
      await steer(name,dx,dy)
    }

    async function steer(name,dx,dy) {
      await open(name)
      // Aim just off Rio so the distance, pin/flag separation and score are all testable.
      const start = await pan()
      await expectCoords('pan',start)
      const v = project(start,city)
      const target = pt(v.x*geom.r+4,v.y*geom.r-3)
      const aim = spot(start,target)
      await tap(target)
      await expectCoords('Rio tap',aim)
      await tap(await center('zoom-in'))
      const z = await verifyZoom(aim,'steerZoom')
      check(z===1.6,'steer zoom '+name)
      if(!z) return
      await tap(await center(action))
      if(await id('steering').isVisible() || await id('steering').waitFor({timeout:600}).then(()=>true,()=>false)) {
        await down(pt())
        await move(pt(dx/2,dy/2))
        await move(pt(dx,dy))
        await up()
        const gain = .62/(DEG*geom.r*z)
        const steered = {lat:aim.lat+dy*gain,lon:wrap(aim.lon-dx*gain/Math.cos(aim.lat*DEG))}
        const moved = await expectCoords(name+' steering',steered)
        const still = current.readings.at(-1).actual===format(aim)
        current.steering = {dx,dy,moved,still,intendedKm:Math.round(greatCircleKm(steered,city))}
        await verdict(still?aim:steered)
        await shot(name)
      } else check(false,'zoom then Drop')
    }

    async function verdict(moves) {
      const ready = await id('distance').filter({hasText:/\d/}).waitFor({timeout:4000}).then(()=>true,()=>false)
      if(!ready) {check(false,'no reveal '+Object.keys(report.cases).at(-1));return}
      const km = parseInt(await id('distance').innerText())
      const points = parseInt(await id('touchdown-score').innerText())
      const expectedKm = Math.round(greatCircleKm(moves,city))
      const expectedPoints = touchdown.score({round,moves,elapsedMs:Math.round(await p.evaluate(()=>performance.now()-window.contacts.find(e=>e.name==='pointerdown'||e.name==='keydown').t))})
      current.result = {km,points,expectedKm,expectedPoints}
      check(km===expectedKm&&points===expectedPoints,'landing '+Object.keys(report.cases).at(-1))
      await key('ArrowRight')
      await tap(pt(45))
      await frame()
      check(parseInt(await id('distance').innerText())===km,'landed lock')
    }
  } catch(e) {
    report.error = e.message.split('\n')[0]
    await shot('stalled').catch(()=>{})
  } finally {
    await trace().catch(()=>{})
    await ctx.close()
    await writeFile(out+'/'+tag+'.json',JSON.stringify(report,null,2))
    console.log(tag,report.error??'',JSON.stringify(report.issues))
  }
}
for (const type of [chromium,webkit]) {
  const browser = await type.launch()
  try { for (const l of ['sr','en']) await exercise(browser,l) }
  finally { await browser.close() }
}
if (reports.some(r=>r.error||(!before&&r.issues.length))) process.exitCode = 1
