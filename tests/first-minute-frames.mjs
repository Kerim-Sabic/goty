// node tests/first-minute-frames.mjs 8728 [chromium|webkit]
// Two real minutes per engine. Timing is diagnostic. Wrong input, a broken route,
// unexpected network traffic or a missing visit is a failure.
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {Agent, createServer, request} from 'node:http'
import {chromium, webkit} from 'playwright'

const [port='8728', engine='both', ...extra]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port) && +port>=1024 && +port<=65535, 'Expected a loopback port')
assert(!extra.length && ['both','chromium','webkit'].includes(engine), 'Choose chromium, webkit or both')
const origin='http://127.0.0.1:'+port
const viewport={width:390,height:844}
const minute=60_000
const laps=4
const route=['Play','Hero','Map']
const marker='<meta name="witlands-local" content="in-memory">'
const out='.cache/quality/nabke/first-minute/'+port+'-'+Date.now()+'-'+process.pid

// As in return-play.mjs, keep the real browser cache. Only the HTML loses
// tools/host's multiplayer opt-in. No asset routing, redirects or API traffic.
function allowed(url,method){
  return method==='GET' && url.origin===origin && !url.username && !url.password &&
    (url.pathname==='/' || /^\/(?!_(?!expo\/)).+\.(?:js|wasm|css|webp|png|ico|svg|mp3|wav|ttf|woff2|json)$/i.test(url.pathname))
}
function filter(state){
  const server=createServer((req,res)=>{
    let url
    try{url=new URL(req.url)}catch{}
    const deny=()=>res.writeHead(403).end()
    if(!url || url.origin!==origin || req.headers.host!==url.host){
      state.denied.other++
      return deny()
    }
    // Prove loopback goes through the filter before opening any game HTML.
    if(!state.net && req.method==='GET' && url.pathname==='/__frame_filter__'){
      res.writeHead(200,{'Cache-Control':'no-store','Content-Type':'text/plain'}).end('guest filter')
      return
    }
    if(!state.net)return deny()
    if(!allowed(url,req.method)){
      state.denied[url.pathname==='/_play'?'play':'nonStatic']++
      return deny()
    }
    const net=state.net
    const html=url.pathname==='/'
    const headers={}
    for(const key of ['accept','accept-language','accept-encoding','cache-control','if-none-match',
      'if-modified-since','range','if-range','pragma','user-agent']){
      if(req.headers[key]!=null)headers[key]=req.headers[key]
    }
    if(html)headers['accept-encoding']='identity'
    net.gets++
    const upstream=request(url,{headers,agent:state.agent},reply=>{
      const {statusCode:status}=reply
      const headers={...reply.headers}
      delete headers['set-cookie']
      reply.on('error',()=>res.destroy())
      if(![200,206,304].includes(status)){
        state.errors.push('static HTTP '+status+' '+url.pathname.split('/').at(-1))
        reply.resume()
        return deny()
      }
      if(html){
        let body=''
        reply.setEncoding('utf8')
        reply.on('data',chunk=>{body+=chunk})
        reply.on('end',()=>{
          if(status!==200 || body.split(marker).length!==2){
            state.errors.push('Expected exactly one local multiplayer marker')
            return deny()
          }
          net.guestDocuments++
          delete headers['content-length']
          res.writeHead(200,headers).end(body.replace(marker,''))
        })
        return
      }
      const type=url.pathname.split('.').at(-1)
      const asset=net.static[type]??={requests:0,bytes:0,revalidated304:0}
      asset.requests++
      if(status===304)asset.revalidated304++
      reply.on('data',chunk=>{asset.bytes+=chunk.length})
      res.writeHead(status,headers)
      reply.pipe(res)
    })
    upstream.on('error',e=>{
      if(!res.destroyed)state.errors.push('upstream '+e.code)
      res.destroy()
    })
    res.on('close',()=>{if(!res.writableFinished)upstream.destroy()})
    upstream.end()
  })
  for(const kind of ['connect','upgrade'])server.on(kind,(_,socket)=>{
    state.denied[kind]++
    socket.destroy()
  })
  return server
}

// Two clocks: actual callback delivery and the browser's supplied animation
// timestamp. No per-frame geometry, screenshots, animation hooks or CDP trips.
function observe(warm){
  const frames=[], touches=[], tasks=[], marks={}
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const enabled=k=>by(k) && by(k).getAttribute('aria-disabled')!=='true'
  const selected=k=>by('tab-'+k)?.getAttribute('aria-pressed')==='true'
  const art=k=>{
    const img=by(k)?.querySelector('img')
    return img?.complete && img.naturalWidth>0
  }
  const score=()=>Number(by('score-7')?.textContent.match(/\d+/)?.[0])
  const mapReady=()=>selected('Map') && by('map') && enabled('attack') &&
    document.querySelectorAll('[data-testid^="plot-"]').length===14 && score()===62
  let hidden=document.hidden, pending=warm?'Map':'Pip', active, done=false
  document.addEventListener('visibilitychange',()=>{hidden ||= document.hidden})
  performance.setResourceTimingBufferSize(3000)
  const longTasks=window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')
  const collect=entries=>{for(const t of entries)tasks.push([t.startTime,t.duration])}
  let observer
  if(longTasks){
    observer=new PerformanceObserver(list=>collect(list.getEntries()))
    observer.observe({type:'longtask',buffered:true})
  }
  window.addEventListener('pointerdown',event=>{
    const down=performance.now()
    const id=event.composedPath().map(e=>e.dataset?.testid)
      .find(k=>/^(size-plus|drop|tab-(Play|Hero|Map))$/.test(k))
    pending=id?.replace(/^tab-/,'')
    active={id,down,touch:event.isTrusted && event.pointerType==='touch'}
    touches.push(active)
  },true)
  window.addEventListener('pointerup',e=>{
    if(active && e.isTrusted)active.up=performance.now()
  },true)

  function check(t){
    if(!marks.ready){
      if(document.getElementById('first-light')){
        marks.splash??=t
        return
      }
      if(warm){
        if(by('map'))marks.map??=t
        if(!mapReady())return
      }else{
        if(by('ruler'))marks.controls??=t
        if(!enabled('drop') || !art('scale-reference') || !art('scale-target') ||
           by('ruler')?.getAttribute('aria-valuenow')!=='22')return
      }
      marks.ready=t
    }else{
      switch(pending){
        case 'size-plus':
          if(by('ruler')?.getAttribute('aria-valuenow')!=='23')return
          break
        case 'drop':
          if(by('scale-stamp'))marks.reveal??=t
          if(by('map'))marks.map??=t
          if(!mapReady() || !by('map-canal'))return
          marks.grove=t
          break
        case 'Play':
          if(!selected('Play') || !by('play-title')?.textContent || !by('launch'))return
          break
        case 'Hero':
          if(!selected('Hero') || !by('hero-pose'))return
          break
        case 'Map':
          if(!mapReady())return
          break
        default:return
      }
      active.ready=t
      active=null
    }
    pending=null
  }
  function tick(timestamp){
    if(done)return
    const t=performance.now()
    frames.push([t,timestamp])
    if(pending)check(t)
    requestAnimationFrame(tick)
  }
  window.minuteProbe={
    touches,marks,
    get last(){return frames.at(-1)?.[0]},
    read(){
      done=true
      if(observer){collect(observer.takeRecords()); observer.disconnect()}
      const nav=performance.getEntriesByType('navigation')[0]??{}
      const paint=Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]))
      const save=JSON.parse(localStorage.getItem('witlands.journey.2'))?.save
      return {frames,marks,touches,hidden,longTasks:longTasks?tasks:null,paint,
        navigation:{responseStart:nav.responseStart,responseEnd:nav.responseEnd,
          domContentLoaded:nav.domContentLoadedEventEnd,load:nav.loadEventEnd},
        resources:performance.getEntriesByType('resource').length,
        script:[...document.scripts].find(el=>el.src)?.src.split('/').at(-1),
        guest:!document.querySelector('meta[name="witlands-local"]'),
        insightsOff:localStorage.getItem('witlands.insights.opt-in')!=='yes' &&
          !JSON.parse(localStorage.getItem('witlands.insights.local')||'[]').length,
        rounds:save?.rounds,started:save?.started,mapReady:mapReady(),groveScore:score(),
        viewport:[innerWidth,innerHeight,devicePixelRatio],reduced:matchMedia('(prefers-reduced-motion: reduce)').matches}
    }
  }
  requestAnimationFrame(tick)
}

const ms=n=>Math.round(n*100)/100
function distribution(values){
  if(!values.length)return {n:0,p50:null,p95:null,p99:null,max:null,over25:0,over50:0,over100:0}
  const v=values.toSorted((a,b)=>a-b)
  const p=k=>ms(v[Math.ceil(v.length*k/100)-1])
  return {n:v.length,p50:p(50),p95:p(95),p99:p(99),max:p(100),
    over25:v.filter(x=>x>25).length,over50:v.filter(x=>x>50).length,over100:v.filter(x=>x>100).length}
}
function analyse({frames,touches,marks}){
  // Include the entire interval straddling a press, even if the preceding
  // callback arrived before it. Aggregate windows are unions, never sums.
  const windows=touches.map(t=>({id:t.id,start:t.down,end:t.ready+(t.id==='drop'?1250:1000)}))
  const gaps=frames.slice(1).map(([end,tick],i)=>{
    const [at,prior]=frames[i]
    const phase=windows.findIndex(w=>end>w.start && at<w.end)
    return {at,end,gap:end-at,raf:tick-prior,phase}
  })
  const stats=g=>distribution(g.map(x=>x.gap))
  const startup=gaps.filter(g=>g.end<=marks.ready)
  const active=gaps.filter(g=>g.phase>=0)
  const first=gaps.filter(g=>g.at<minute)
  const tail=series=>series.toSorted((a,b)=>b.gap-a.gap).slice(0,6).map(g=>({
    at:ms(g.at),ms:ms(g.gap),rafMs:ms(g.raf),
    phase:windows[g.phase]?.id??(g.end<=marks.ready?'startup':'dwell')}))
  const stages={}
  for(const w of windows){
    if(stages[w.id])continue
    const taps=touches.filter(t=>t.id===w.id)
    stages[w.id]={
      frames:stats(active.filter(g=>windows[g.phase].id===w.id)),
      downToDOM:distribution(taps.map(t=>t.ready-t.down))
    }
  }
  return {firstCallback:ms(frames[0][0]),firstMinute:stats(first),startup:stats(startup),
    interactive:stats(active),dwell:stats(gaps.filter(g=>g.phase<0 && g.end>marks.ready)),
    rafTimestamp:{firstMinute:distribution(first.map(g=>g.raf)),interactive:distribution(active.map(g=>g.raf))},
    worst:tail(gaps),worstInteractive:tail(active),stages,
    windows:windows.map((w,i)=>({...w,frames:stats(active.filter(g=>g.phase===i))})),
    end:ms(frames.at(-1)[0]),routeWithinMinute:windows.at(-1).end<=minute}
}

async function visit(context,state,report,warm){
  const p=await context.newPage()
  const net=state.net={gets:0,guestDocuments:0,static:{}}
  const row={visit:warm?'warm':'cold',net}
  report.visits.push(row)
  p.on('pageerror',e=>state.errors.push(e.name))
  p.on('request',r=>{
    const url=new URL(r.url())
    if(!['blob:','data:'].includes(url.protocol) && !allowed(url,r.method()))state.errors.push('non-static page request')
  })
  await p.addInitScript(observe,warm)
  const read=()=>p.evaluate(()=>window.minuteProbe.read())
  const at=target=>p.evaluate(ms=>new Promise(resolve=>setTimeout(resolve,Math.max(0,ms-performance.now()))),target)
  const expected=[]
  async function tap(id){
    row.step=id
    expected.push(id)
    await p.getByTestId(id).tap()
    await p.waitForFunction(n=>window.minuteProbe.touches[n-1]?.ready,expected.length)
    const event=await p.evaluate(()=>window.minuteProbe.touches.at(-1))
    assert(event.touch && event.id===id && event.down<=event.up && event.up<=event.ready,'Missed real touch '+id)
    return event.ready
  }
  try{
    row.step='first actionable screen'
    await p.goto(origin+'/',{waitUntil:'commit'})
    await p.waitForFunction(()=>window.minuteProbe?.marks.ready)
    let ready=await p.evaluate(()=>window.minuteProbe.marks.ready)
    if(!warm){
      await at(ready+700)
      ready=await tap('size-plus')
      await at(ready+1300)
      ready=await tap('drop')
    }
    // Include the natural capture and settle. First mounts and repeat mounts
    // run on the same schedule. Slow machines can finish beyond the minute.
    let target=Math.max(8000,ready+2000)
    for(let lap=0;lap<laps;lap++)for(const name of route){
      await at(target)
      ready=await tap('tab-'+name)
      target=Math.max(target+4000,ready+1500)
    }
    row.step='last Map'
    const end=Math.max(minute,ready+1250)
    await at(end)
    await p.waitForFunction(t=>window.minuteProbe.last>=t,end)
    const trace=row.trace=await read()
    assert.equal(net.guestDocuments,1,'Unfiltered navigation')
    assert(trace.guest && trace.insightsOff && !trace.hidden && !trace.reduced,'Guest, visibility or motion changed')
    assert.deepEqual(trace.viewport,[viewport.width,viewport.height,1])
    assert(trace.started && trace.rounds===1 && trace.mapReady && trace.groveScore===62,'Grove save changed')
    assert(trace.script && trace.script===report.visits[0].trace.script,'Bundle changed')
    assert.deepEqual(trace.touches.map(t=>t.id),expected)
    if(!warm)assert(trace.marks.reveal>=trace.touches[1].down && trace.marks.grove>=trace.marks.reveal,'Missing reveal or capture')
    assert(trace.frames.length>1 && trace.frames.every(([now,t],i)=>Number.isFinite(t) &&
      Number.isFinite(now) && (!i || now>=trace.frames[i-1][0])),'Missing frame samples')
    const result=row.ms=analyse(trace)
    assert(result.end>=minute && result.windows.every(w=>w.frames.n),'Incomplete measurement')
    row.step='complete'
    console.log(report.engine,row.visit,'ready',ms(trace.marks.ready),'ms')
    console.table({firstMinute:result.firstMinute,startup:result.startup,interactive:result.interactive,
      ...Object.fromEntries(Object.entries(result.stages).map(([k,v])=>[k,v.frames]))})
  }catch(error){
    if(!row.trace)row.trace=await read().catch(()=>null)
    throw error
  }finally{
    await p.close()
  }
}

async function run(driver){
  const report={engine:driver.name(),origin,viewport,visits:[],errors:[],
    denied:{play:0,nonStatic:0,other:0,connect:0,upgrade:0},
    backend:'Disabled for guests. Only static GETs pass the loopback filter. Local multiplayer marker removed.',
    method:'60 s from navigation per document, fresh context then new page with its saved Grove and browser cache. Four Play/Hero/Map laps. No cache flush or routing.',
    observer:'Headless mobile emulation, DPR 1. Proxy, Playwright taps, rAF timestamps, pending DOM checks and long-task observer where supported add overhead. Callback gaps cannot measure GPU or physical display presentation.',
    units:'Milliseconds, nearest rank. Raw frames are [callback performance.now, rAF timestamp]. First callback delay is separate. Startup ends at first usable DOM. Interaction includes the interval spanning touch down through DOM response plus 1 s (1.25 s after Grove). First minute includes the final straddling gap. Other groups include any overrun.'}
  const state={errors:report.errors,denied:report.denied,agent:new Agent({keepAlive:true})}
  const proxy=filter(state)
  let browser
  try{
    await new Promise((resolve,reject)=>proxy.once('error',reject).listen(0,'127.0.0.1',resolve))
    browser=await driver.launch({proxy:{server:'http://127.0.0.1:'+proxy.address().port,bypass:'<-loopback>'}})
    report.version=browser.version()
    const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1,
      locale:'en-US',serviceWorkers:'block'})
    const probe=await context.newPage()
    const response=await probe.goto(origin+'/__frame_filter__')
    assert((await response.text())==='guest filter','Browser bypassed the loopback proxy')
    await probe.close()
    for(const warm of [false,true])await visit(context,state,report,warm)
    await context.close()
    assert.equal(state.denied.play+state.denied.nonStatic,0,'Attempted backend or non-static request')
    assert.deepEqual(report.errors,[])
    report.complete=true
  }catch(e){
    report.failure=e.message.split('\n')[0].replace(/https?:\S+/g,'[url]').slice(0,200)
    console.error(report.engine,report.visits.at(-1)?.step,report.failure)
    process.exitCode=1
  }finally{
    await browser?.close()
    proxy.close()
    proxy.closeAllConnections()
    state.agent.destroy()
    await writeFile(out+'/'+report.engine+'.json',JSON.stringify(report)+'\n',{flag:'wx'})
  }
}

await mkdir(out,{recursive:true})
console.log(out,'— guest backend disabled, rAF callback intervals in ms, one JSON report per engine')
for(const driver of [chromium,webkit])if(engine==='both' || driver.name()===engine)await run(driver)
