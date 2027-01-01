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
// Recordings keep the real asset names. Only comparisons with fields use the realm:
// Long pieces alternate with the original cue after a natural ending.
// Pocketbell accompanies the social screens and belongs to no realm.
const themes={...Object.fromEntries(worlds.map(w=>[w,w])),highwater:'petalreach',skypost:'cloudbreak',watchmaker:'meridian',kilnsong:'emberfall',lanternice:'frostveil',tidalkeys:'sunken-crown'}
const music=['pocketbell']
const failed=[]
// Field rules: takes 0-2 are /fields/<realm>-N, 3-4 are /places/<realm>-N. Entry after a
// realm change waits 1.2-2.3 s (night 2.4-4 s), a continuing visit 12-23 s (night 20-36 s)
// after each audible start, and any two actual starts are at least 4 s apart, across realms.
// No take repeats either of the two previous audible takes of its realm, across visits.
// A started take must decode within the layer's 3 s load watchdog.
const RULES={gap:4000,entry:{day:1200,night:2400},long:{day:[12000,23000],night:[20000,36000]},load:3000}
const folderFor=take=>take<=2?'fields':'places'
function parseTake(name){
  const m=/^(.+)-(\d+)$/.exec(name||'')
  return m&&{realm:m[1],take:+m[2]}
}
// Night is the bed that was last started before the event.
const nightAt=(events,at)=>/^night-/.test(events.filter(e=>e.event==='play'&&e.loop&&e.at<=at).at(-1)?.name??'')
// An actual field start: a WebAudio source start, or the first 'playing' of a direct player.
function fieldStarts(events){
  const seen=new Set()
  return events.filter(e=>e.group==='field'&&(e.event==='start'||e.event==='playing'&&!seen.has(e.id)&&seen.add(e.id)))
    .map(e=>({...e,folder:e.folder??e.path?.split('/').at(-2)}))
}
function fieldRules(events){
  const starts=fieldStarts(events)
  const bad={path:[],gap:[],memory:[]},memory=new Map()
  for(const [i,s] of starts.entries()){
    const t=parseTake(s.name)
    if(!t||t.take>4||s.folder!==folderFor(t.take))bad.path.push(s.name+' from '+(s.path??'?'))
    if(i&&s.at-starts[i-1].at<RULES.gap)bad.gap.push(starts[i-1].name+' -> '+s.name+' '+Math.round(s.at-starts[i-1].at)+' ms')
    if(!t)continue
    const last=memory.get(t.realm)??[]
    if(last.includes(t.take))bad.memory.push(s.name+' after '+last.join(','))
    memory.set(t.realm,[...last,t.take].slice(-2))
  }
  // Output: source -> lowpass -> gain -> stereo panner -> destination, within the focus model
  // (pan |0.68 tanh x|, cutoff 12400/(1+2.45 d) for d <= 1.65, gain <= sqrt 2 centre trim).
  // A still camera gives every start in one realm the same pan and cutoff.
  bad.output=[];bad.still=[]
  const geometry=new Map()
  for(const s of starts){
    if(s.event==='playing'){
      // Direct players carry amplitude only.
      if(!(s.volume>0&&s.volume<=1)){bad.output.push(s.name+' volume '+s.volume);continue}
      const realm=parseTake(s.name)?.realm,key='volume '+s.volume.toFixed(4)
      if(geometry.has(realm)&&geometry.get(realm)!==key)bad.still.push(realm+' '+geometry.get(realm)+' then '+key)
      geometry.set(realm,key)
      continue
    }
    const types=(s.chain??[]).map(n=>n.type).join('>')
    const f=s.chain?.find(n=>n.filter),g=s.chain?.find(n=>'gain' in n),pan=s.chain?.find(n=>'pan' in n)
    const ok=types==='BiquadFilterNode>GainNode>StereoPannerNode>AudioDestinationNode'&&f.filter==='lowpass'&&
      f.cutoff>=2450&&f.cutoff<=12400&&g.gain>0&&g.gain<=Math.SQRT2+1e-6&&Math.abs(pan.pan)<=.68
    if(!ok){bad.output.push(s.name+' '+JSON.stringify(s.chain));continue}
    const realm=parseTake(s.name)?.realm,key=[pan.pan.toFixed(4),f.cutoff.toFixed(1)].join('/')
    if(geometry.has(realm)&&geometry.get(realm)!==key)bad.still.push(realm+' '+geometry.get(realm)+' then '+key)
    geometry.set(realm,key)
  }
  return {starts,bad,folders:[...new Set(starts.map(s=>s.folder))].sort(),geometry:Object.fromEntries(geometry)}
}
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
function observe({worlds,themes,music}){
  if(!localStorage.getItem('witlands.journey.2'))
    localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,attempts:1,best:60,sound:true,haptics:false}))
  const events=window.historyMix=[]
  const log=(event,data={})=>events.push({event,at:Math.round(performance.now()),...data})
  const short=s=>(s||'').split('/').pop().split('.')[0]
  const group=(name,loop)=>loop?'bed':Object.hasOwn(themes,name)?'score':music.includes(name)?'music':
    worlds.some(w=>name.startsWith(w+'-'))?'field':'fx'
  // The realm a score or field belongs to; none for music and effects.
  const realmOf=name=>Object.hasOwn(themes,name)?themes[name]:worlds.find(w=>name.startsWith(w+'-')&&/^\d+$/.test(name.slice(w.length+1)))
  const ids=new WeakMap(),refs=[],nodes=new Map()
  const media=HTMLMediaElement.prototype
  const play=media.play
  media.play=function(...args){
    if(!ids.has(this)){
      const id=refs.length
      ids.set(this,id)
      refs.push(new WeakRef(this))
      for(const event of ['playing','pause','ended','error','emptied','stalled']){
        this.addEventListener(event,()=>{
          const name=short(this.src)
          // A direct (non WebAudio) field voice starts here; keep its URL and level.
          const more=event==='playing'?{group:group(name,this.loop),realm:realmOf(name),path:this.src&&new URL(this.src).pathname,volume:this.volume}:{}
          log(event,{id,name,loop:this.loop,error:this.error?.code,...more})
        })
      }
    }
    log('play',{id:ids.get(this),name:short(this.src),loop:this.loop})
    return play.apply(this,args)
  }
  let serial=0
  if(window.AudioContext){
    // Remember the actual request URL of every decoded clip, hashed export paths included.
    const urls=new WeakMap()
    const bytes=Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer=async function(...args){
      const b=await bytes.apply(this,args)
      urls.set(b,this.url)
      return b
    }
    const decode=AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData=async function(b,...args){
      const url=urls.get(b)
      const pcm=await decode.call(this,b,...args)
      if(url)urls.set(pcm,url)
      return pcm
    }
    // Follow each voice's actual graph to the destination, with the values it starts at.
    const edges=new WeakMap(),wire=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(dest,...args){
      const r=wire.call(this,dest,...args)
      if(dest instanceof AudioNode&&!edges.has(this))edges.set(this,dest)
      return r
    }
    const graph=node=>{
      const chain=[]
      for(let n=edges.get(node),k=0;n&&k<8;n=edges.get(n),k++){
        const step={type:n.constructor.name}
        if(n instanceof GainNode)step.gain=n.gain.value
        if(n instanceof BiquadFilterNode)Object.assign(step,{filter:n.type,cutoff:n.frequency.value})
        if(window.StereoPannerNode&&n instanceof StereoPannerNode)step.pan=n.pan.value
        chain.push(step)
      }
      return chain
    }
    const src=AudioBufferSourceNode.prototype
    const start=src.start,disconnect=src.disconnect
    const records=new WeakMap()
    src.start=function(...args){
      const r=start.apply(this,args)
      const id=++serial, name=window.played.at(-1).name
      const url=urls.get(this.buffer),path=url&&new URL(url).pathname
      const item={id,name,group:group(name,this.loop),realm:realmOf(name),at:performance.now(),duration:this.buffer.duration/this.playbackRate.value,
        path,folder:path?.split('/').at(-2),chain:graph(this)}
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
      const m={id,name,group:group(name,a.loop),realm:realmOf(name),volume:a.volume,time:a.currentTime,error:a.error?.code,paused:a.paused}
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
  await p.addInitScript(observe,{worlds,themes,music})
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
  // On the map a field may enter from 1.2 s; 'field' lets at most one join the expected set.
  const settled=async (label,groups,ms=500,field)=>{
    await p.waitForTimeout(ms)
    const live=await sample(label)
    const heard=live.filter(n=>!(field&&n.group==='field'))
    const actual=heard.map(n=>n.group).sort().join(',')
    if(field)check(live.length-heard.length<=1,label+' at most one field')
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
  // Change realm and wait for its first audible field take. Checks the entry lower bound
  // from before the tap, which any scheduling after the tap can only lengthen.
  const hop=async label=>{
    await p.waitForFunction(()=>readMix().live.some(m=>m.group==='score'))
    const old=await p.evaluate(()=>readMix().live.find(m=>m.group==='score')?.realm)
    const t0=await p.evaluate(()=>performance.now())
    await tap('next-realm')
    const {realm,theme}=await (await p.waitForFunction(old=>{
      const s=readMix().live.find(m=>m.group==='score')
      return s&&s.realm!==old&&{realm:s.realm,theme:s.name}
    },old,{timeout:9000})).jsonValue()
    const s=await (await p.waitForFunction(([t0,realm])=>historyMix.find(e=>(e.event==='start'||e.event==='playing')&&e.group==='field'&&
      e.at>t0&&e.name.startsWith(realm+'-')&&/^\d+$/.test(e.name.slice(realm.length+1))),[t0,realm],{timeout:12300})).jsonValue()
    const night=nightAt(await p.evaluate(()=>historyMix),s.at)
    const wait=s.at-t0,min=night?RULES.entry.night:RULES.entry.day
    check(wait>=min,label+' '+s.name+' entry '+Math.round(wait)+' ms >= '+min)
    s.folder??=s.path?.split('/').at(-2)
    shots.push({hop:label,realm,theme,name:s.name,path:s.path,folder:s.folder,entryMs:Math.round(wait),night})
    return s
  }
  try{
    await exercise({p,ctx,start,id,tap,settings,toggle,back,sample,check,settled,counts,shots,hop,intercept:fn=>{route=fn}})
    const audit=fieldRules(await p.evaluate(()=>historyMix))
    shots.push({fields:audit.starts.map(s=>({name:s.name,path:s.path,at:Math.round(s.at)})),folders:audit.folders})
    check(!audit.bad.path.length,'field takes 0-2 from /fields/, 3-4 from /places/ '+audit.bad.path.join(','))
    check(!audit.bad.gap.length,'4 s between actual field starts '+audit.bad.gap.join(','))
    check(!audit.bad.memory.length,'no take repeats either of the two previous in its realm '+audit.bad.memory.join(','))
    check(!audit.bad.output.length,'field voices filtered, level-bounded and panned to the destination '+audit.bad.output.slice(0,3).join(' | '))
    check(!audit.bad.still.length,'still camera keeps each realm pan and cutoff '+audit.bad.still.join(','))
    shots.push({geometry:audit.geometry,levels:audit.starts.map(s=>[s.name,s.volume??s.chain?.find(n=>'gain' in n)?.gain])})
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
    const seen=new Map()
    for(let n=0;n<6;n++){
      const t0=await p.evaluate(()=>performance.now())
      await tap('next-realm')
      const [score]=(await settled('realm '+n,'bed,score',1050)).filter(a=>a.group==='score')
      if(!score)continue
      const realm=score.realm
      check(worlds.includes(realm),score.name+' is the score of a realm')
      seen.set(realm,[...(seen.get(realm)??[]),score.name])
      await p.waitForFunction(w=>readMix().live.some(m=>m.group==='field'&&m.realm===w),realm,{timeout:12300})
      const events=await p.evaluate(()=>historyMix)
      const first=fieldStarts(events).find(e=>e.at>t0&&parseTake(e.name)?.realm===realm)
      const min=nightAt(events,first?.at??Infinity)?RULES.entry.night:RULES.entry.day
      check(first&&first.at-t0>=min,realm+' ('+score.name+') field entry '+Math.round((first?.at??t0)-t0)+' ms >= '+min)
      const active=await sample(realm+' field')
      check(active.filter(m=>m.group==='field').length===1,realm+' one field')
      check(active.filter(m=>m.group==='field').every(m=>m.realm===realm),realm+' field matches its score '+score.name)
      // Fields now enter from 1.2 s, so wait for the score's own second rather than the field's.
      const advanced=await p.waitForFunction(([w,t])=>readMix().live.some(a=>a.name===w&&a.time>t+1),[score.name,score.time],{timeout:4000}).then(()=>true,()=>false)
      check(advanced,score.name+' score advances')
      await tap('tab-Hero')
      await settled('off map '+n,'bed,score',390)
      await tap('tab-Map')
    }
    shots.push({themes:Object.fromEntries(seen)})
    check(JSON.stringify([...seen.keys()].sort())===JSON.stringify([...worlds].sort()),'scores of all six realms '+JSON.stringify(Object.fromEntries(seen)))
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
    const current=await settled('network restored','bed,score',1750,'field')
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
      if(!/\/(fields|places)\//.test(u))return false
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

  // Real playback only: hop between realms until takes from both folders have played.
  // An arrival prefers a place take, and per-realm memory excludes the last two audible
  // takes, so once a realm's eligible places are both recent it falls back to /fields/.
  // With take 4 gated that is the second visit to a realm (hop 7), otherwise the third (13).
  await scenario('places',async({p,start,tap,hop,check,shots})=>{
    await start()
    await tap('tab-Hero')
    await tap('tab-Map')
    const seen=new Set()
    let n=0
    for(;n<24&&seen.size<2;n++)seen.add((await hop('hop '+n)).folder)
    shots.push({hops:n,seen:[...seen]})
    check(seen.has('fields')&&seen.has('places'),'takes played from both /fields/ and /places/ in '+n+' hops')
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
    const t0=await p.evaluate(()=>performance.now())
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
    // One uninterrupted 33 s visit: each audible take schedules the next after a long interval.
    const events=await p.evaluate(()=>historyMix)
    const dwell=fieldStarts(events).filter(e=>e.at>t0)
    const night=nightAt(events,dwell[0]?.at??Infinity),[lo,hi]=night?RULES.long.night:RULES.long.day
    const gaps=dwell.slice(1).map((s,i)=>Math.round(s.at-dwell[i].at))
    shots.push({dwell:dwell.map(s=>s.name),gaps,night})
    check(night||gaps.length>=1,'a continuing field interval within the day visit '+dwell.length+' starts')
    check(gaps.every(g=>g>=lo&&g<=hi+RULES.load),'continuing intervals '+gaps.join(',')+' ms within '+lo+'-'+(hi+RULES.load))
    const last=await counts()
    shots.push({listeners:last})
    if(first)check(JSON.stringify(Object.entries(first).sort())===JSON.stringify(Object.entries(last).sort()),'idle listener counts stable')
  })
 }finally{await browser.close()}
assert.equal(failed.length,0,failed.join('\n'))
