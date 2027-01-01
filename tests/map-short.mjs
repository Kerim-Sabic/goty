import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const base=process.env.GAME_URL??'http://127.0.0.1:8545/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base))
const root=new URL(base)
const mode=process.argv[2]?.slice(2)
assert(['before','strict'].includes(mode))
const languages=process.argv.includes('--languages')
const out='.cache/quality/mesa/map-short/'+root.port+'/'+mode+(languages?'-languages':'')
await mkdir(out,{recursive:true})

// Measure the unscrolled viewport. A score badge is a second hit surface for the same plot.
function measure(){
  const field=document.querySelector('[data-testid=playfield]')
  const visible={}
  for(const el of document.querySelectorAll('[role=button],[data-testid=realm-title],[data-testid^="score-"]')){
    const id=el.dataset.testid||'unnamed'
    const {left:x,top:y,width:w,height:h}=el.getBoundingClientRect()
    const cx=x+w/2,cy=y+h/2
    const hit=document.elementFromPoint(cx,cy)
    const sibling=hit?.closest('[data-testid^="score-"],[data-testid^="plot-"]')?.dataset.testid
    visible[id]={rect:[x,y,w,h].map(Math.round),point:[cx,cy],
      reachable:el.contains(hit)||(/^plot-/.test(id)&&sibling===id.replace('plot','score')),
      fits:x>=-1&&x+w<=innerWidth+1&&y>=-1&&y+h<=innerHeight+1,
      selected:el.getAttribute('aria-pressed')==='true',
      text:el.innerText?.trim().slice(0,45)}
  }
  return {offset:field.scrollTop,range:field.scrollHeight-field.clientHeight,visible}
}

async function run(browser,locale,width,height){
  const sr=locale==='sr',key=[browser.browserType().name(),locale,width,height].join('-')
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
    locale:({sr:'sr-RS',en:'en-US',bs:'bs-BA',hr:'hr-HR'})[locale],serviceWorkers:'block'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(6500)
  const id=k=>p.getByTestId(k)
  const row={key,hello:0,issues:[],views:{}}
  const check=(ok,msg)=>{if(!ok)row.issues.push(msg)}
  const frames=(n=3)=>p.evaluate(count=>new Promise(resolve=>{
    const frame=()=>--count?requestAnimationFrame(frame):resolve()
    requestAnimationFrame(frame)
  }),n)
  const shot=async name=>{
    row.views[name]=await p.evaluate(measure)
    await p.screenshot({path:out+'/'+key+'-'+name+'.png'})
    return row.views[name].visible
  }
  const state=()=>p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
    return {rounds:s.rounds,history:s.history.map(r=>[r.game,r.score]),started:s.started,world:s.world}
  })
  let stage='intro',owner
  try{
    await ctx.routeWebSocket('**/*',s=>s.close())
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url())
      if(u.origin!==root.origin)return route.abort()
      if(req.method()==='GET')return route.continue()
      if(req.method()!=='POST'||u.pathname!=='/_play')return route.abort()
      const {op}=req.postDataJSON()
      if(!['hello','daily.status','sync','look.set','round.start','round.finish'].includes(op))return route.abort()
      if(op!=='hello')return route.continue()
      const res=await route.fetch({maxRedirects:0,maxRetries:0})
      const body=await res.json()
      if(res.ok()&&body.ok&&body.user){
        check(!owner||owner===body.user,'guest changed')
        owner=body.user
        row.hello++
      }
      await route.fulfill({response:res})
    })
    const tap=async k=>{
      const box=(await p.evaluate(measure)).visible[k]
      if(!box?.reachable)throw Error('unreachable '+k)
      await p.touchscreen.tap(...box.point)
      await frames()
    }
    const map=async()=>{
      await id('map').waitFor()
      await id('plotNext').waitFor()
      await p.evaluate(()=>document.fonts.ready.then(()=>true))
      await frames()
    }
    await p.goto(root.href+'?locale='+locale+(sr||languages?'&large=1':''),{waitUntil:'domcontentloaded'})
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    await frames()
    await tap('size-plus')
    await tap('drop')
    await id('scale-stamp').waitFor()
    stage='arrival'
    await map()
    row.first=await state()
    // Opening capture ripple lasts up to 1150 ms. Wait through it on the real clock.
    await p.evaluate(()=>new Promise(resolve=>{
      const start=performance.now()
      function paint(){if(performance.now()-start>=1200)resolve();else requestAnimationFrame(paint)}
      paint()
    }))
    const inspect=async name=>{
      const buttons=await shot(name)
      if(mode==='strict')check(row.views[name].range===0,name+' needs scrolling')
      const keys=Object.keys(buttons)
      const plots=keys.filter(k=>k.startsWith('plot-'))
      check(plots.length===14,name+' plot count')
      const hidden=plots.filter(k=>!buttons[k].reachable&&!buttons[k.replace('plot','score')]?.reachable)
      check(!hidden.length,name+' hidden '+hidden)
      const cropped=keys.filter(k=>k.startsWith('score-')&&!buttons[k].fits)
      check(!cropped.length,name+' cut badges '+cropped)
      for(const k of ['attack','tab-Play','realm-title','previous-realm','next-realm'])
        check(buttons[k],name+' missing '+k)
      const cut=keys.filter(k=>!k.startsWith('plot-')&&!k.startsWith('score-')&&
        (!buttons[k].fits||k!=='realm-title'&&!buttons[k].reachable))
      check(!cut.length,name+' cut controls '+cut)
      return buttons
    }
    const a=await inspect(stage)
    check(row.hello>0&&row.first.started&&row.first.rounds===1&&row.first.history[0][0]==='scale','connected introduction')
    const scroll=async bottom=>{
      await id('playfield').evaluate((e,end)=>{e.scrollTop=end?e.scrollHeight:0},bottom)
      await frames()
    }
    const reach=async k=>{
      await id(k).waitFor()
      await frames()
      const box=(await p.evaluate(measure)).visible[k]
      if(!box?.fits||!box.reachable){
        row.scrolls??=[]
        row.scrolls.push(k)
        if(mode==='strict')check(false,'scroll needed for '+k)
        await id(k).evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}))
        await frames(5)
      }
      await tap(k)
    }
    if(row.views.arrival.range){
      await scroll(true)
      const bottom=await shot('bottom')
      const clipped=Object.keys(bottom).filter(k=>k.startsWith('tab-')&&!bottom[k].fits)
      check(!clipped.length,'max scroll cut '+clipped)
      await scroll(false)
    }
    stage='realm'
    for(const k of ['next-realm','previous-realm']){
      const prev=await id('realm-title').innerText()
      await tap(k)
      await p.waitForFunction(title=>document.querySelector('[data-testid=realm-title]')?.innerText!==title,prev)
      await map()
      if(k==='next-realm')await shot('neighbor')
    }
    check(await id('realm-title').innerText()===a['realm-title'].text,'realm round trip')
    stage='plots'
    const selected=()=>p.locator('[data-testid^=plot-][aria-pressed=true]').getAttribute('data-testid')
    row.picks=[]
    for(const n of [0,1,2,3,4,5,6,8,9,10,11,12,13,7]){
      const v=(await p.evaluate(measure)).visible
      const k=['score-'+n,'plot-'+n].find(k=>v[k]?.reachable)
      if(!k){
        await scroll(true)
        const low=(await p.evaluate(measure)).visible
        const fallback=['score-'+n,'plot-'+n].find(k=>low[k]?.reachable)
        if(fallback){
          await tap(fallback)
          row.picks.push([fallback,await selected()])
          check(row.picks.at(-1)[1]==='plot-'+n,'after scroll miss '+fallback)
        }else check(false,'unreachable plot '+n)
        await scroll(false)
        continue
      }
      if(await selected()==='plot-'+n)continue
      await tap(k)
      row.picks.push([k,await selected()])
      check(row.picks.at(-1)[1]==='plot-'+n,'miss '+k)
      if(mode==='strict'){
        const clipped=await id('attack').evaluate(e=>Array.from(e.querySelectorAll('div'))
          .some(n=>!n.childElementCount&&n.textContent.trim()&&(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)))
        check(!clipped,'truncated action on plot '+n)
        if(clipped)await shot('clip-'+n)
      }
    }
    await reach('plotPrevious')
    check(await selected()==='plot-6','previous')
    await reach('plotNext')
    check(await selected()==='plot-7','next')
    stage='play'
    await reach('attack')
    for(let n=1;n<=6;n++){
      stage='lock-'+n
      await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
      await frames()
      await tap('size-plus')
      await tap('drop')
      await id('scale-stamp').waitFor()
      await id('scale-stamp').waitFor({state:'detached'})
    }
    stage='return'
    await reach('result-return')
    await map()
    row.after=await state()
    check(row.after.rounds===7&&row.after.history.length===7,'chain history')
    await inspect('return')
    stage='tabs'
    await reach('tab-Play')
    await id('arcade').waitFor()
    await reach('tab-Map')
    await map()
    await inspect('revisit')
    if(height===234){
      stage='resize'
      await p.setViewportSize({width:320,height:568})
      await frames(8)
      await map()
      await shot('portrait')
      await p.setViewportSize({width,height})
      await frames(8)
      await map()
      await inspect('resized')
      check(JSON.stringify(await state())===JSON.stringify(row.after),'resize changed history')
    }
  }catch(e){
    row.error=stage+' '+(e.message.startsWith('unreachable')?e.message:e.name)
    await p.screenshot({path:out+'/'+key+'-error.png'}).catch(()=>{})
  }finally{
    await ctx.close()
    await writeFile(out+'/'+key+'.json',JSON.stringify(row,null,2))
    console.log(key,row.error??(row.issues.length+' findings'),row.hello,row.picks?.length,row.after?.rounds)
    if(row.error||mode==='strict'&&row.issues.length)process.exitCode=1
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    for(const [w,h] of languages?[[550,234],[640,280],[704,320]]:[[568,234],[568,320],[844,390]])
      await Promise.all((languages?['hr','bs']:['en','sr']).map(locale=>run(browser,locale,w,h)))
  }finally{await browser.close()}
}
