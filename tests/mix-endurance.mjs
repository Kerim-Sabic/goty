// Real release assets and browser audio only. Keep requests on the selected local origin.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer,request} from 'node:http'
import assert from 'node:assert/strict'
import {probe} from './playback-probe.mjs'

const [port='8381',engine='chromium',only='all']=process.argv.slice(2)
assert.match(port,/^[1-9]\d{0,4}$/)
assert.ok(+port<=65535 && ['chromium','webkit'].includes(engine))
const origin='http://127.0.0.1:'+port+'/'
const out='.cache/quality/amrudin/endurance/'+port+'-'+engine+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const worlds=['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']
const failed=[]
const browser=engine==='webkit'?await webkit.launch():await chromium.launch({channel:'chromium'})

// Windows WebKit sends media through the system backend, outside page.route.
// Forward loopback-only GETs, preserving ranges and the original media bytes.
async function relay(handle){
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
    const send=()=>{
      if(res.destroyed)return
      const headers=req.headers.range?{Range:req.headers.range}:{}
      const upstream=request({hostname:'127.0.0.1',port,path:req.url,method:req.method,headers},reply=>{
        res.writeHead(reply.statusCode,reply.headers)
        reply.pipe(res)
      })
      upstream.on('error',()=>res.destroy())
      res.once('close',()=>upstream.destroy())
      upstream.end()
    }
    if(req.url.includes('.mp3')&&await handle({
      request:()=>({url:()=>req.url}),continue:send,abort:()=>res.writeHead(503).end()
    },req.url))return
    send()
  })
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
  return {url:'http://127.0.0.1:'+server.address().port+'/',close(){server.close();server.closeAllConnections()}}
}

// Follow start, end and graph release. Keep only weak references to the game's players.
function observe(worlds){
  if(!localStorage.getItem('witlands.journey.2'))
    localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,attempts:1,best:60,sound:true,haptics:false}))
  const events=window.historyMix=[]
  const log=(event,data={})=>events.push({event,at:Math.round(performance.now()),...data})
  const short=s=>(s||'').split('/').pop().split('.')[0]
  const group=(name,loop)=>loop?'bed':worlds.includes(name)?'score':
    worlds.some(w=>name.startsWith(w+'-'))?'field':'fx'
  const ids=new WeakMap(),refs=[],nodes=new Map()
  const media=HTMLMediaElement.prototype
  const play=media.play
  media.play=function(...args){
    if(!ids.has(this)){
      const id=refs.length
      ids.set(this,id)
      refs.push(new WeakRef(this))
      for(const event of ['playing','pause','ended','error','emptied','stalled']){
        this.addEventListener(event,()=>log(event,{id,name:short(this.src),loop:this.loop,error:this.error?.code}))
      }
    }
    log('play',{id:ids.get(this),name:short(this.src),loop:this.loop})
    return play.apply(this,args)
  }
  let serial=0
  if(window.AudioContext){
    const src=AudioBufferSourceNode.prototype
    const start=src.start,disconnect=src.disconnect
    const records=new WeakMap()
    src.start=function(...args){
      const r=start.apply(this,args)
      const id=++serial, name=window.played.at(-1).name
      const item={id,name,group:group(name,this.loop),at:performance.now(),duration:this.buffer.duration/this.playbackRate.value}
      records.set(this,item)
      nodes.set(id,item)
      log('start',{...item})
      this.addEventListener('ended',()=>{log('ended',{id,name});nodes.delete(id)},{once:true})
      return r
    }
    src.disconnect=function(...args){
      const rec=records.get(this)
      if(rec)log('disconnect',{id:rec.id,name:rec.name})
      return disconnect.apply(this,args)
    }
  }
  for(const name of ['online','offline','blur','focus','visibilitychange'])
    window.addEventListener(name,()=>log(name,{state:document.visibilityState,focus:document.hasFocus()}))
  window.readMix=()=>{
    const live=[],allocated=[]
    for(const [id,ref] of refs.entries()){
      const a=ref.deref()
      if(!a?.getAttribute('src'))continue
      const name=short(a.src)
      const m={id,name,group:group(name,a.loop),volume:a.volume,time:a.currentTime,error:a.error?.code,paused:a.paused}
      allocated.push(m)
      if(!a.paused&&!a.ended&&!a.muted&&!a.error&&a.volume>0&&a.readyState>=2)live.push(m)
    }
    for(const n of nodes.values())live.push({...n,age:(performance.now()-n.at)/1000})
    return {live,allocated,vis:document.visibilityState,focus:document.hasFocus()}
  }
}

async function scenario(name,exercise){
  if(only!=='all'&&only!==name)return
  const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'en',hasTouch:true,serviceWorkers:'block'})
  const p=await ctx.newPage(),errors=[],requests=[],checks=[],shots=[]
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.message))
  let route
  const relayNeeded=engine==='webkit'&&['recovery','late','field'].includes(name)
  const proxy=relayNeeded?await relay(async(r,file)=>{
    requests.push(file)
    return !!route&&route(r,file)
  }):null
  const local=proxy?.url??origin
  await ctx.route('**/*',async r=>{
    const u=r.request().url()
    if(!u.startsWith(local)&&!u.startsWith('blob:'+local))return r.abort()
    if(!proxy&&u.includes('.mp3')){
      const file=u.slice(origin.length)
      requests.push(file)
      if(route&&await route(r,file))return
    }
    return r.continue()
  })
  await p.addInitScript(probe,{record:name==='record'})
  await p.addInitScript(observe,worlds)
  const check=(pass,label)=>{
    checks.push({label,pass:!!pass})
    if(!pass){failed.push(name+': '+label);console.log('FAIL',name,label)}
  }
  const id=k=>p.getByTestId(k)
  const tap=k=>id(k).tap()
  const settings=()=>p.getByRole('button',{name:'Settings',exact:true}).first().tap()
  const back=()=>p.getByRole('button',{name:'Back',exact:true}).first().tap()
  const toggle=async key=>{
    const el=id('toggle-'+key)
    const old=await el.getAttribute('aria-checked')
    await el.tap()
    await p.waitForFunction(([k,v])=>document.querySelector('[data-testid="toggle-'+k+'"]')?.getAttribute('aria-checked')!==v,[key,old])
  }
  const start=async()=>{
    await p.goto(local,{waitUntil:'domcontentloaded'})
    await id('map').waitFor()
  }
  const sample=async label=>{
    const snap=await p.evaluate(()=>({...window.readMix(),at:performance.now(),count:played.length}))
    shots.push({label,...snap})
    return snap.live
  }
  const settled=async (label,groups,ms=500)=>{
    await p.waitForTimeout(ms)
    const live=await sample(label)
    const actual=live.map(n=>n.group).sort().join(',')
    check(actual===groups,label+' expected ['+groups+'] got ['+actual+']')
    return live
  }
  const counts=async()=>{
    if(engine!=='chromium')return
    const c=await ctx.newCDPSession(p)
    const result={}
    for(const target of ['window','document']){
      const {result:{objectId}}=await c.send('Runtime.evaluate',{expression:target,objectGroup:'inspect'})
      const {listeners}=await c.send('DOMDebugger.getEventListeners',{objectId,depth:0})
      for(const {type,handler} of listeners)if(['pointerdown','keydown','online','visibilitychange','focus','blur'].includes(type)){
        // Playwright attaches its own hit tester lazily on the first touch.
        if(handler?.description?.includes('_hitTargetInterceptor'))continue
        const key=target+'.'+type
        result[key]=(result[key]??0)+1
      }
      await c.send('Runtime.releaseObject',{objectId})
    }
    await c.detach()
    return result
  }
  try{
    await exercise({p,ctx,start,id,tap,settings,toggle,back,sample,check,settled,counts,shots,intercept:fn=>{route=fn}})
    check(!errors.length,'no page errors '+errors.join(','))
  }catch(e){
    check(false,e.message.slice(0,300))
    await p.screenshot({path:out+'/'+name+'.png',timeout:2500}).catch(()=>{})
  }finally{
    const data=await p.evaluate(()=>({events:historyMix,played,final:readMix()})).catch(()=>({}))
    await writeFile(out+'/'+name+'.json',JSON.stringify({errors,requests,checks,shots,...data},null,2))
    console.log(name,checks.filter(c=>c.pass).length+'/'+checks.length,'checks,',data.played?.length,'starts')
    await ctx.close()
    proxy?.close()
  }
}

try{
  await scenario('tour',async({p,start,tap,sample,check,counts,settled,shots})=>{
    await start()
    await tap('tab-Hero')
    await tap('tab-Map')
    await settled('initial','bed,score',960)
    const first=await counts()
    shots.push({listeners:first})
    const seen=new Set()
    for(let n=0;n<6;n++){
      await tap('next-realm')
      const [score]=(await settled('realm '+n,'bed,score',1050)).filter(a=>a.group==='score')
      if(!score)continue
      seen.add(score.name)
      await p.waitForFunction(w=>readMix().live.some(m=>m.group==='field'&&m.name.startsWith(w+'-')),score.name,{timeout:12300})
      const active=await sample(score.name+' field')
      check(active.filter(m=>m.group==='field').length===1,score.name+' one field')
      check(active.some(a=>a.name===score.name&&a.time>score.time+1),score.name+' score advances')
      await tap('tab-Hero')
      await settled('off map '+n,'bed,score',390)
      await tap('tab-Map')
    }
    check(seen.size===6,'six distinct scores')
    for(let n=0;n<12;n++)await tap('previous-realm')
    await settled('fast realm switches','bed,score',950)
    for(let n=0;n<3;n++)for(const t of ['Hero','Play','Crew','Map'])await tap('tab-'+t)
    await settled('navigation','bed,score',690)
    const last=await counts()
    shots.push({listeners:last})
    if(first)check(JSON.stringify(Object.entries(first).sort())===JSON.stringify(Object.entries(last).sort()),'listener counts stable')
    const {played,historyMix,allocated}=await p.evaluate(()=>({played,historyMix,allocated:readMix().allocated}))
    check(allocated.filter(m=>m.group==='score').length===1,'no retained retired score sources')
    const beds=played.filter(e=>/^(sky|night)-/.test(e.name))
    const mediaStarts=historyMix.filter(e=>e.event==='playing'&&e.loop)
    // WebKit can pause on rewind. Only allow recovery of the SAME player
    // at an actual 30 s boundary. Changing tabs must not restart it.
    const oneLoop=beds.length===1 || (beds.length>1&&mediaStarts.length===beds.length&&mediaStarts.every((e,i)=>
      !i || (e.id===mediaStarts[0].id && e.at-mediaStarts[i-1].at>=29500 && e.at-mediaStarts[i-1].at<31500)))
    check(oneLoop,'one shared bed with no premature restarts')
    const ended=historyMix.filter(e=>e.event==='ended'&&e.name)
    const unreleased=historyMix.filter(e=>e.event==='start'&&e.group!=='bed'&&
      (!ended.some(x=>x.id===e.id&&x.name===e.name)||!historyMix.some(x=>x.event==='disconnect'&&x.id===e.id)))
    if(historyMix.some(e=>e.event==='start'))check(!unreleased.length,'short sources ended and disconnected')
    else check(allocated.filter(a=>a.group==='fx').length<=36,'media effects within pool size')
    await tap('tab-Play')
    await tap('launch')
    await settled('puzzle','bed',1000)
  })
  await scenario('switches',async({p,start,tap,settings,toggle,back,settled,check,sample})=>{
    await start()
    await settings()
    await settled('all channels','bed,score',1000)
    await toggle('sound')
    await settled('effects muted','bed,score')
    const mark=await p.evaluate(()=>played.length)
    await toggle('music')
    await settled('only score','score')
    await toggle('score')
    await settled('all muted','')
    await toggle('music')
    await settled('only ambience','bed')
    await toggle('music')
    await settled('all off again','')
    check(await p.evaluate(n=>played.slice(n).every(a=>/^(sky|night)-/.test(a.name)),mark),'no effects while muted')
    await toggle('sound')
    await back()
    await tap('tab-Hero')
    await tap('tab-Map')
    await settled('only effects after tails','')
    check(await p.evaluate(n=>played.slice(n).some(a=>/^nav-/.test(a.name)),mark),'navigation triggered effects alone')
    await settings()
    await toggle('music')
    await toggle('score')
    await settled('resumed','bed,score',1000)
    await toggle('sound')
    await toggle('music')
    await toggle('score')
    await p.reload()
    await p.getByTestId('map').waitFor()
    await tap('tab-Hero')
    await tap('tab-Map')
    await settled('muted after reload','',860)
    check(await p.evaluate(()=>!played.length),'no starts after mute and reload')
  })

  await scenario('visibility',async({p,start,tap,settled,check})=>{
    await start()
    await tap('tab-Hero')
    const initial=await settled('foreground','bed,score',1200)
    let t=initial.find(a=>a.group==='score')?.time
    // Simulate the two document flags consumed by RN Web AppState. Clocks,
    // playback, timers and the actual visibilitychange listener remain real.
    const visible=shown=>p.evaluate(shown=>{
      Object.defineProperty(document,'visibilityState',{configurable:true,value:shown?'visible':'hidden'})
      Object.defineProperty(document,'hidden',{configurable:true,value:!shown})
      document.dispatchEvent(new Event('visibilitychange'))
    },shown)
    for(let n=0;n<3;n++){
      await visible(false)
      await visible(false)
      await settled('hidden '+n,'',360)
      await visible(true)
      await visible(true)
      const current=await settled('resumed '+n,'bed,score',900)
      const pos=current.find(a=>a.group==='score')?.time
      check(pos>t+.1,'music advanced from saved position '+n)
      t=pos
    }
    check(await p.evaluate(()=>played.filter(a=>/^(sky|night)-/.test(a.name)).length===4),'one loop per resume')
  })

  if(engine==='chromium')await scenario('blur',async({ctx,p,start,tap,sample,settled,check})=>{
    await start()
    await tap('tab-Hero')
    await settled('focused','bed,score',1100)
    const c=await ctx.newCDPSession(p)
    await c.send('Emulation.setFocusEmulationEnabled',{enabled:false})
    const other=await ctx.newPage()
    await other.bringToFront()
    await p.waitForFunction(()=>!document.hasFocus())
    const live=await sample('blur')
    await p.waitForTimeout(730)
    const later=await sample('still blurred')
    const delta=later.find(a=>a.group==='score')?.time-live.find(a=>a.group==='score')?.time
    check(!later.length,'no audio after real window blur, score advanced '+(delta||0).toFixed(2)+'s')
    await p.bringToFront()
    await p.waitForFunction(()=>document.hasFocus())
    await settled('focused again','bed,score',960)
  })

  await scenario('recovery',async({p,ctx,start,tap,intercept,settled,check,counts})=>{
    const bad=[]
    intercept(async(r,u)=>{
      if(!/\/(music\/|audio\/(sky|night)-)/.test(u))return false
      bad.push(u)
      await r.abort('internetdisconnected')
      return true
    })
    await start()
    await p.waitForTimeout(730)
    check(bad.some(s=>s.includes('/music/'))&&bad.some(s=>s.includes('/audio/')),'both startup requests interrupted')
    await ctx.setOffline(true)
    intercept(null)
    await ctx.setOffline(false)
    await tap('tab-Hero')
    await tap('tab-Map')
    const current=await settled('network restored','bed,score',1750)
    check(current.some(m=>m.group==='score'&&m.time>.1),'score progressing after network recovery')
    const after=await counts()
    if(after)check(!after['window.pointerdown']&&!after['window.keydown'],'retry listeners removed')
    await tap('next-realm')
    await settled('next realm after failure','bed,score',1100)
  })
  await scenario('late',async({p,start,settings,toggle,intercept,settled,check})=>{
    // Delay the real responses until after all three channels are muted.
    const held=[]
    intercept(async(r,u)=>{
      if(!/\/(music\/|audio\/(sky|night)-|contact\/nav-hero-)/.test(u))return false
      held.push(r)
      return true
    })
    await start()
    await p.getByTestId('tab-Hero').tap()
    await settings()
    await toggle('sound')
    await toggle('score')
    await toggle('music')
    const paths=held.map(r=>r.request().url())
    for(const group of ['music','audio','contact'])check(paths.some(u=>u.includes('/'+group+'/')),'deferred '+group)
    intercept(null)
    const n=await p.evaluate(()=>played.length)
    await Promise.all(held.map(r=>r.continue()))
    await settled('late muted responses','',870)
    check(await p.evaluate(n=>played.length===n,n),'no stale playback after mute')
    await toggle('music')
    await toggle('score')
    await settled('resume after late responses','bed,score',1100)
  })

  await scenario('field',async({p,start,tap,intercept,settled,check})=>{
    const held=[]
    const arrived=Promise.withResolvers()
    intercept(async(r,u)=>{
      if(!u.includes('/fields/'))return false
      held.push(r)
      arrived.resolve()
      return true
    })
    await start()
    await tap('next-realm')
    const watchdog=setTimeout(()=>arrived.reject(Error('No field request')),15000)
    try{await arrived.promise}finally{clearTimeout(watchdog)}
    await tap('tab-Play')
    check(held.length>=1,'held a pending field response')
    intercept(null)
    await Promise.all(held.map(r=>r.continue()))
    // Remain off the map through the pending-load watchdog and a first-event interval.
    await settled('left before field loaded','bed,score',10400)
    check(await p.evaluate(worlds=>!played.some(a=>worlds.some(w=>a.name.startsWith(w+'-'))),worlds),
      'no field playback after exit')
    await tap('tab-Map')
    await p.waitForFunction(()=>readMix().live.some(m=>m.group==='field'),null,{timeout:12200})
    check(true,'field resumes on return')
  })

  // Capture separately so the primary checks keep native media routing.
  if(engine==='chromium')await scenario('record',async({p,start,tap,settings,toggle,check})=>{
    await start()
    await tap('next-realm')
    await p.waitForFunction(()=>readMix().live.some(m=>m.group==='field'),null,{timeout:12800})
    await p.waitForTimeout(1550)
    await tap('tab-Hero')
    await tap('tab-Play')
    await tap('tab-Map')
    await settings()
    await toggle('sound')
    await toggle('score')
    await toggle('music')
    await p.waitForTimeout(1350)
    const {b64}=await p.evaluate(()=>window.stopMix())
    const bytes=Buffer.from(b64,'base64')
    check(bytes.length>5000,'recorded destination stream')
    await writeFile(out+'/tour.webm',bytes)
  })
  await scenario('wrap',async({p,start,tap,check,sample,counts,shots})=>{
    await start()
    await tap('tab-Hero')
    await tap('tab-Map')
    await p.waitForFunction(()=>readMix().live.some(a=>a.group==='bed'))
    const first=await counts()
    shots.push({listeners:first})
    const now=await sample('initial loop')
    const bed=now.find(a=>a.group==='bed')
    await p.waitForTimeout(32400)
    const a=(await sample('after loop boundary')).filter(x=>x.group==='bed')
    await p.waitForTimeout(930)
    const b=(await sample('moving')).filter(x=>x.group==='bed')
    check(a.length===1&&b.length===1&&a[0].id===bed.id&&b[0].id===bed.id,'one continuing bed across its boundary')
    check((b[0]?.time??b[0]?.age)>(a[0]?.time??a[0]?.age)+.4,'loop clock advancing')
    const last=await counts()
    shots.push({listeners:last})
    if(first)check(JSON.stringify(Object.entries(first).sort())===JSON.stringify(Object.entries(last).sort()),'idle listener counts stable')
  })
 }finally{await browser.close()}
assert.equal(failed.length,0,failed.join('\n'))
