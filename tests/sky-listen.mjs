// Compare two fresh daylight guests. Measure the live graph without binding a media player.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'

const [port,reference,...extra]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Numeric loopback port required')
const before=reference==='--before',theme=before?'cloudbreak':'skypost'
assert(!extra.length&&(before||reference==='--strict'||/^\d{1,5}-\d{13}$/.test(reference)),'Pass --before, --strict or a baseline folder name')
const base='http://127.0.0.1:'+port+'/',root='.cache/quality/nabke/sky-listen/'
const prior=reference.startsWith('--')?null:JSON.parse(await readFile(root+reference+'/summary.json','utf8'))
if(prior)assert.equal(prior.theme,'cloudbreak')
const dir=root+port+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const out=(name,data)=>writeFile(dir+'/'+name+'.json',JSON.stringify(data,null,2))
const round=n=>Math.round(n*1000)/1000
const block=512

function observe({theme,block}){
  const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
  const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  const play=HTMLMediaElement.prototype.play
  const assets=new WeakMap(),dest=new WeakMap(),owners=new WeakMap(),players=new Map()
  const voices=[],events=[],metrics=[],pcm=[],issues=[]
  let ac,buses,first,armed=false,step='title'
  const tick=()=>ac?.currentTime??0
  const log=(kind,data={})=>events.push({kind,step,time:performance.now(),at:tick(),...data})
  const file=url=>url.split('/').at(-1).split('.')[0]
  // Three parallel taps measure the complete stereo mix, music and short effects.
  // Only the full mix is written to disk. A silent a-rate triangle verifies PCM
  // continuity even when Chromium repeats a render callback timestamp.
  async function meter(context){
    ac=context
    buses=Array.from({length:3},()=>ac.createGain())
    const code=`registerProcessor('cloud',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
      n=0;count=0;step=1;seq=0
      process(inputs,_,{clock}){
        if(!this.begun){if(clock.length!==128||Math.round(clock[127])!==127)return true;this.begun=true}
        if(!this.n){this.m=Array(6).fill(0);this.bad=false;this.block=new Int16Array(${2*block})}
        const m=this.m
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.count)this.bad=true
          this.count+=this.step
          if(this.count===131072||this.count===0)this.step*=-1
          for(let c=0;c<2;c++){
            const x=inputs[0][c]?.[i]??0,s=inputs[1][c]?.[i]??0,e=inputs[2][c]?.[i]??0
            m[0]+=x*x;m[1]+=s*s;m[2]+=e*e;m[3]+=(x-s-e)**2
            m[4]=Math.max(m[4],Math.abs(x));m[5]+=(x-e)**2
            this.block[this.n]=Math.round(32767*Math.max(-1,Math.min(1,x)))
            this.n++
          }
        }
        if(this.n===${2*block}){
          const {block,m,bad}=this
          this.port.postMessage({seq:this.seq++,m,bad,block},[block.buffer])
          this.n=0
        }
        return true
      }
    })`
    const src=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(src)}finally{URL.revokeObjectURL(src)}
    const rate=ac.sampleRate
    first=(Math.ceil(tick()*rate/128)+5)*128
    const sink=new AudioWorkletNode(ac,'cloud',{numberOfInputs:3,numberOfOutputs:0,channelCount:2,
      channelCountMode:'explicit'})
    const clock=sink.parameters.get('clock')
    clock.setValueAtTime(0,first/rate)
    for(let i=1;i<=360;i++)clock.linearRampToValueAtTime(i%2?131072:0,(first+i*131072)/rate)
    sink.port.onmessage=({data:{seq,m,bad,block}})=>{
      if(bad||seq!==metrics.length)issues.push('missing samples '+seq)
      metrics.push(m)
      pcm.push(block)
    }
    buses.forEach((bus,i)=>wire.call(bus,sink,0,i))
    armed=true
  }
  function prime(context){
    if(!ac)meter(context).catch(e=>issues.push(e.message))
    if(ac!==context)issues.push('second context')
  }
  Response.prototype.arrayBuffer=async function(...args){
    const b=await bytes.apply(this,args)
    assets.set(b,this.url)
    return b
  }
  AudioContext.prototype.decodeAudioData=async function(b,...args){
    prime(this)
    const decoded=await decode.call(this,b,...args)
    assets.set(decoded,assets.get(b))
    return decoded
  }

  function watch(el){
    if(players.has(el))return players.get(el)
    const v={name:file(el.src),id:players.size,bindings:0,outputs:0,samples:[]}
    players.set(el,v)
    for(const k of ['loadedmetadata','playing','waiting','stalled','seeking','seeked','error','ended','pause','emptied']){
      el.addEventListener(k,()=>{
        if(k==='loadedmetadata')v.duration=el.duration
        log(k,{name:v.name,id:v.id,pos:el.currentTime})
      })
    }
    return v
  }
  HTMLMediaElement.prototype.play=function(...args){
    if(!this.src.includes('/music/'))issues.push('unmetered media')
    const v=watch(this)
    log('play',{id:v.id,name:v.name})
    const r=play.apply(this,args)
    r.catch(e=>log(e.name,{id:v.id,name:v.name}))
    return r
  }
  // Observe media sources at connect. Never create or rebind a player.
  AudioNode.prototype.connect=function(node,...args){
    const r=wire.call(this,node,...args)
    dest.set(this,node)
    if(this instanceof MediaElementAudioSourceNode){
      const v=watch(this.mediaElement)
      v.bindings++
      owners.set(node,v)
      if(node instanceof GainNode)v.gain=node.gain
    }
    if(node===this.context.destination){
      prime(this.context)
      wire.call(this,buses[0])
      const v=owners.get(this)
      if(v){v.outputs++;wire.call(this,buses[1]);log('route',{name:v.name,id:v.id})}
    }
    return r
  }
  window.playhead=()=>{
    for(const [el,v] of players)if(v.name===theme&&el.src&&!el.paused)return el.currentTime
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    const url=assets.get(this.buffer)||''
    const path=[]
    for(let n=dest.get(this);n&&n!==ac.destination;n=dest.get(n))path.push(n)
    const kind=this.loop?'bed':/\/(places|fields)\//.test(url)?'field':'effect'
    if(!url)issues.push('unidentified buffer')
    if(kind==='effect')wire.call(path.at(-1),buses[2])
    const v={name:file(url),kind,step,pos:window.playhead(),at:Math.max(tick(),args[0]||0),duration:this.buffer.duration/this.playbackRate.value,
      gain:path.find(n=>n instanceof GainNode)?.gain.value}
    voices.push(v)
    this.addEventListener('ended',()=>v.end=tick(),{once:true})
    return start.apply(this,args)
  }
  setInterval(()=>{
    for(const [el,v] of players)if(el.src&&!el.paused){
      const g=v.gain?.value
      v.samples.push([tick(),el.currentTime,g??null,el.readyState])
    }
  },100)
  window.label=k=>{step=k;log('mark')}
  for(const kind of ['pointerdown','click','keydown'])addEventListener(kind,e=>{
    if(e.isTrusted)log(kind,{pos:window.playhead(),target:e.target.closest('[data-testid]')?.dataset.testid})
  },true)
  const by=id=>document.querySelector('[data-testid="'+id+'"]')
  // Signal without page.evaluate granting transient activation on a fresh guest.
  requestAnimationFrame(function check(){
    if(issues.length||armed&&!document.getElementById('first-light')&&by('drop')?.getAttribute('aria-disabled')!=='true'&&by('drop')){
      log('intro-ready')
      console.debug('sky-ready')
    }else requestAnimationFrame(check)
  })
  window.readMix=()=>({
    issues,first,rate:ac.sampleRate,voices,events,metrics,
    players:[...players.values()].map(({gain,...v})=>v)
  })
  window.frames=(i,n)=>pcm.slice(i,n).map(b=>btoa(String.fromCharCode(...new Uint8Array(b.buffer))))
}
async function tour(browser){
  const zone=12-new Date().getUTCHours()
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'en-US',
    timezoneId:'Etc/GMT'+(zone>0?'-':'+')+Math.abs(zone),serviceWorkers:'block'})
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p)
  const faults=[],ops=[]
  await ctx.routeWebSocket('**/*',s=>{faults.push('socket');s.close()})
  await cdp.send('Fetch.enable')
  cdp.on('Fetch.requestPaused',async({requestId,request:{url,method,postData}})=>{
    let ok=method==='GET'&&(url.startsWith(base)||url.startsWith('blob:'+base))
    if(method==='POST'&&url===base+'_play'){
      const {op}=JSON.parse(postData||'{}')
      ok=['hello','sync','look.set','daily.status'].includes(op)
      if(ok&&!ops.includes(op))ops.push(op)
    }
    if(!ok)faults.push('blocked route')
    try{
      if(ok)await cdp.send('Fetch.continueRequest',{requestId})
      else await cdp.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})
    }catch(e){if(!p.isClosed())faults.push(e.name)}
  })
  p.on('pageerror',e=>faults.push(e.name))
  p.setDefaultTimeout(10000)
  await p.addInitScript(observe,{theme,block})
  const id=k=>p.getByTestId(k),see=k=>id(k).waitFor(),wait=ms=>p.waitForTimeout(ms)
  const active=(k,yes=true)=>id(k).and(p.locator('[aria-pressed='+yes+']')).waitFor()
  const saved=()=>p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
    return {rounds:s.rounds,world:s.world,started:s.started,xp:s.xp,score:s.settings.score,calm:s.settings.calm,
      effects:s.settings.sound,ambience:s.settings.music}
  })
  const camera=[],targets=[]
  let last='intro'
  const board=()=>id('war-board').boundingBox()
  const ready=()=>p.locator('[data-testid="attack"]:not([aria-disabled=true])').waitFor()
  async function press(step,key,t){
    last=step
    const el=typeof key==='string'?id(key):key
    await el.waitFor()
    if(t==null){
      await p.evaluate(k=>window.label(k),step)
      await el.tap()
      return
    }
    targets.push({step,key,t})
    const pt=await el.evaluate(el=>{
      const b=el.getBoundingClientRect(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2)
      if(!el.contains(document.elementFromPoint(x,y)))throw Error('covered '+el.dataset.testid)
      return [x,y]
    })
    await when(step,t)
    await p.touchscreen.tap(...pt)
  }
  // Read the running media clock. No seeking, simulated clocks or forced takes.
  async function when(step,t){
    const remaining=await p.evaluate(t=>t-window.playhead(),t)
    if(remaining>.2)await wait(1000*(remaining-.15))
    await p.waitForFunction(([t,k])=>{
      if(!(window.playhead()>=t-.012))return false
      window.label(k)
      return true
    },[t,step],{polling:4})
  }
  async function cycle(step,t,next){
    await press(step,next?'plotNext':'plotPrevious',t)
    await active(next?'plot-8':'plot-7')
  }
  async function scores(step,t,on){
    await press(step,'map-scores',t)
    await active('map-scores',on)
  }
  async function guide(step,t,back){
    await press(step,'resource-gold',t)
    await see('resource-guide')
    assert.match(await id('resource-guide').innerText(),/gold/i)
    await press(step+'Close','resource-close',back)
    await id('resource-guide').waitFor({state:'detached'})
  }
  async function move(step,t,action){
    last=step
    const a=await board()
    if(action==='drag'){
      const dx=a.x+a.width/2<195?150:-150
      const touch=(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[{x:195+dx*i/8,y:406,id:1}]})
      await when(step,t)
      await touch('touchStart',0)
      for(let i=1;i<=8;i++)await touch('touchMove',i)
      await touch('touchEnd')
    }else await press(step,'overview',t)
    await wait(400)
    const b=await board()
    camera.push({step,dx:round(b.x-a.x),scale:round(b.width/a.width)})
    assert(action==='drag'?Math.abs(b.x-a.x)>30:action==='out'?b.width<a.width:b.width>a.width,step)
  }
  async function dive(step,t){
    await active('plot-7')
    await press(step,'attack',t)
    await p.locator('[data-testid="drop"]:not([aria-disabled=true])').waitFor()
    await wait(1400)
    await press(step+'Back',p.getByRole('button',{name:'Back',exact:true}))
    await ready()
    await p.waitForFunction(()=>window.playhead()>0)
  }
  async function island(title,n){
    await see('sky-'+title+'-noon')
    await ready()
    await active('plot-7')
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.world===n,n)
  }
  try{
    const readyIntro=p.waitForEvent('console',{predicate:m=>m.text()==='sky-ready'})
    await p.goto(base,{waitUntil:'commit'})
    await readyIntro
    await p.touchscreen.tap(120,68)
    await wait(900)
    await press('nudge','size-plus')
    await wait(650)
    await press('lock','drop')
    await see('scale-stamp')
    await island('petalreach',1)
    await wait(3200)
    const arrival=await saved()
    assert(arrival.started&&arrival.rounds===1&&arrival.score&&arrival.effects&&arrival.ambience&&!arrival.calm)
    await press('cloud','previous-realm')
    await island('cloudbreak',0)
    await p.waitForFunction(()=>window.playhead()>0)
    console.log('Cloudbreak',theme)
    // The two scores have different rhythms. Match elapsed position on both.
    await cycle('first',2.752,true)
    await cycle('second',5.76,false)
    await scores('scores',8.832,true)
    await scores('hide',9.984,false)
    await guide('gold',11.584,13.76)
    await press('war','war-map',15.744)
    await see('war-board')
    await move('pan',17.856,'drag')
    await move('far',19.776,'out')
    await move('near',22.912,'in')
    await move('panAgain',24.128,'drag')
    await press('island','islands',26.24)
    await ready()
    await cycle('third',27.072,true)
    await cycle('fourth',28.992,false)
    await dive('dive',30.144)
    console.log('resumed',theme,camera)
    if(!before){
      // Busy second and third phrases, plus a much quieter response at 86 s.
      await guide('reopen',47.744,49.088)
      await cycle('middle',53.632,true)
      await cycle('middleBack',55.936,false)
      await press('play','tab-Play',61.76)
      await active('tab-Play')
      await press('map','tab-Map',65.984)
      await ready()
      await press('war2','war-map',69.248)
      await see('war-board')
      await move('far2',71.872,'out')
      await move('near2',74.496,'in')
      await press('island2','islands',77.248)
      await ready()
      await cycle('peak',81.984,true)
      await cycle('quiet',86.016,false)
      await scores('lateScores',91.584,true)
      await scores('lateHide',93.632,false)
      await cycle('late',100.288,true)
      await cycle('lateBack',102.016,false)
      await dive('dive2',106.176)
    }
    await press('home','next-realm',before?32.896:117.312)
    await island('petalreach',1)
    await wait(2200)
    const finish=await saved()
    assert.deepEqual(finish,arrival)
    const trace={arrival,finish,ops,camera,targets,faults,...await p.evaluate(()=>window.readMix())}
    await out('trace',trace)
    const chunks=[]
    for(let i=0;i<trace.metrics.length;i+=384){
      const blocks=await p.evaluate(([a,b])=>window.frames(a,b),[i,Math.min(i+384,trace.metrics.length)])
      for(const x of blocks)chunks.push(Buffer.from(x,'base64'))
    }
    assert.equal(chunks.length,trace.metrics.length)
    await wave(Buffer.concat(chunks),trace.rate)
    return trace
  }catch(e){
    console.log('At',last,ops,faults)
    const snap=await p.evaluate(()=>window.readMix?.()).catch(()=>null)
    if(snap)await out('incomplete',{ops,camera,targets,faults,...snap})
    throw e
  }finally{await ctx.close()}
}

async function wave(bytes,rate){
  const h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(36+bytes.length,4);h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22)
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*4,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34)
  h.write('data',36);h.writeUInt32LE(bytes.length,40)
  await writeFile(dir+'/mix.wav',Buffer.concat([h,bytes]))
}
async function check(r){
  const {metrics,rate,events,players,voices,camera,targets}=r
  const zero=r.first/rate,width=block/rate,sec=round(metrics.length*width)
  const at=t=>round(t-zero),db=x=>x>0?round(10*Math.log10(x)):null
  function levels(a,b){
    const m=metrics.slice(Math.max(0,Math.round(a/width)),Math.round(b/width))
    assert(m.length>0)
    const rms=i=>db(m.reduce((s,p)=>s+p[i],0)/(2*block*m.length))
    return {mix:rms(0),music:rms(1),effects:rms(2),ambient:rms(3),background:rms(5)}
  }
  const streams=players.map(v=>{
    const timeline=events.filter(e=>e.id===v.id)
    const playing=timeline.find(e=>e.kind==='playing')
    assert(playing,'No playback for '+v.name+' player '+v.id)
    const playingAt=at(playing.at)
    const stop=timeline.find(e=>['ended','emptied'].includes(e.kind))
    const to=stop?at(stop.at):sec
    const samples=v.samples.filter(s=>s[0]>=playing.at)
    let lag=0
    for(let i=1;i<samples.length;i++){
      const [a,x]=samples[i-1],[b,y]=samples[i]
      lag=Math.max(lag,(b-a)-(y-x))
    }
    // A resume can report waiting between seeking and seeked in the same quantum.
    let seeking=false,stalls=0
    for(const e of timeline){
      if(e.kind==='seeking')seeking=true
      if(e.kind==='seeked')seeking=false
      if(e.kind==='error'||(e.time>playing.time&&!seeking&&['waiting','stalled'].includes(e.kind)))stalls++
    }
    return {name:v.name,play:at(timeline[0].at),playingAt,to,reason:stop?.kind,from:round(playing.pos),
      last:round(samples.at(-1)?.[1]),gain:round(Math.max(0,...samples.map(s=>s[2]))),stalls,lag:round(lag),
      ...levels(playingAt,to)}
  })
  // A partial visit should resume at the prior playhead. Use the last
  // position before the element was emptied, sampled every 100 ms.
  for(const [i,s] of streams.entries()){
    const prev=streams.slice(0,i).findLast(v=>v.name===s.name)
    if(prev?.reason==='emptied')s.resumeDelta=round(s.from-prev.last)
  }
  const overlaps=[]
  for(const [i,a] of streams.entries())for(const b of streams.slice(i+1)){
    if(b.playingAt<a.to)overlaps.push({from:a.name,to:b.name,at:b.playingAt,ms:Math.round(1000*(a.to-b.playingAt))})
  }
  const fields=voices.filter(v=>v.kind==='field').map(v=>({name:v.name,at:at(v.at)}))
  const actions=targets.map(({step,key,t})=>{
    const tap=events.find(e=>e.kind==='pointerdown'&&e.step===step)
    assert(tap&&tap.target===key,'missed '+step)
    const v=voices.filter(v=>v.kind==='effect'&&v.step===step)
    assert.equal(v.length,1,step+' short sound count')
    const {name,pos,at:start}=v[0]
    const a=start-zero,attack=levels(a,a+.064)
    // A quiet tail can lower RMS even when the click itself still reads.
    // Compare the background in the same window as the strongest short onset.
    let hit
    for(let i=0;i<5;i++){
      const d=levels(a+i*width,a+(i+2)*width)
      if(d.effects!==null&&(!hit||d.effects>hit.effects))hit=d
    }
    assert(hit&&attack.effects!==null&&attack.music!==null,step+' needs both buses')
    const match=prior?.actions.find(q=>q.step===step)
    if(match&&step!=='home')assert(match.t===t&&match.key===key,step+' reference mismatch')
    const delta=match&&step!=='home'?Math.round(1000*(pos-match.pos)):undefined
    // The dive is a swell. Also report where it crests after launch.
    let swell
    if(key==='attack'){
      for(let i=0;i*width+.064<=.4;i++){
        const d=levels(a+i*width,a+i*width+.064)
        if(d.effects!==null&&(!swell||d.effects>swell.effects))swell={ms:Math.round(1000*i*width),...d}
      }
    }
    return {step,key,t,name,at:at(start),pos:round(pos),delta,attack,swell,
      margin:round(attack.effects-attack.background),hitMargin:round(hit.effects-hit.background)}
  })
  const first=streams.find(v=>v.name===theme)
  const entry=voices.find(v=>v.step==='cloud'&&v.kind==='effect')
  assert(entry&&events.some(e=>e.step==='cloud'&&e.kind==='pointerdown'&&e.target==='previous-realm'))
  const from=entry.at-zero
  const arrival={cue:entry.name,at:at(entry.at),untilMusicMs:Math.round((first.playingAt-from)*1000),
    ...levels(from,from+.064)}
  const same=levels(first.playingAt,first.playingAt+30)
  const measure=(...range)=>{
    const ff=spawnSync('ffmpeg',['-nostdin','-hide_banner','-nostats',...range,'-i',dir+'/mix.wav',
      '-af','ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8',windowsHide:true})
    assert.equal(ff.status,0)
    const parse=pat=>Number(ff.stderr.match(pat)?.[1])
    const lufs=parse(/I:\s+([-\d.]+) LUFS/),dbtp=parse(/Peak:\s+([-\d.]+) dBFS/)
    assert(Number.isFinite(lufs)&&dbtp<0)
    return {lufs,dbtp}
  }
  const full=measure(),opening={...same,...measure('-ss',String(first.playingAt),'-t','30')}
  const report={theme,reference,sec,rate,frames:metrics.length*block,full,arrival,opening,streams,overlaps,camera,fields,actions}
  await out('summary',report)
  console.log(dir,theme,sec,full,opening)
  console.table(actions.map(({step,at,pos,delta,name,margin,hitMargin})=>({step,at,pos,delta,name,margin,hitMargin})))
  assert.deepEqual([r.faults,r.issues],[[],[]])
  assert.deepEqual(streams.map(v=>v.name),['gate','highwater',theme,theme,...(before?[]:[theme]),'highwater'])
  assert(players.every(p=>p.bindings===1&&p.outputs===1))
  assert(streams.every(s=>s.stalls===0&&s.lag<.25&&s.music!==null))
  assert(overlaps.every(o=>o.from!==o.to))
  assert(streams.every(s=>s.resumeDelta==null||Math.abs(s.resumeDelta)<.3))
  assert(fields.some(v=>v.name.startsWith('cloudbreak-')),'missing Cloudbreak field layer')
  assert(actions.every(v=>Math.abs(v.pos-v.t)<.1),'revisit timing')
  if(prior){
    const matched=actions.filter(v=>v.delta!=null)
    assert.equal(matched.length,prior.actions.length-1)
    console.log('Matched actions',matched.length,'max offset in ms',Math.max(...matched.map(v=>Math.abs(v.delta))))
  }
  for(const v of actions.filter(v=>v.key==='attack')){
    const quiet=levels(v.at+.4,v.at+1.2)
    assert(quiet.music===null&&quiet.ambient!==null)
  }
}
const browser=await chromium.launch({args:['--autoplay-policy=user-gesture-required']})
try{
  const take=await tour(browser)
  await check(take)
}finally{await browser.close()}
