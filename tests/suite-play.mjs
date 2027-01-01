// Chromium guest. Keep the game in charge of every player, graph, clock and gain.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'

const [port,mode,...extra]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Numeric loopback port required')
assert(!extra.length&&[undefined,'--before','--long','--cards'].includes(mode))
const long=mode==='--long',before=mode==='--before',cards=mode==='--cards'
const base='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/suites/'+port+(long?'-long':'')+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const out=(name,object)=>writeFile(dir+'/'+name+'.json',JSON.stringify(object,null,2))
const round=n=>Math.round(n*1000)/1000

function observe(record){
  const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
  const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  const play=HTMLMediaElement.prototype.play
  const assets=new WeakMap(),dest=new WeakMap(),owners=new WeakMap(),players=new Map()
  const voices=[],events=[],metrics=[],pcm=[],issues=[]
  let ac,buses,first,armed=false,step='title',last
  const tick=()=>ac?.currentTime??0
  const log=(kind,data={})=>events.push({kind,step,time:performance.now(),at:tick(),...data})
  const file=url=>url.split('/').at(-1).split('.')[0]
  // Three parallel taps measure the complete stereo mix, music and short effects.
  // Only the full mix is written to disk. A silent a-rate triangle verifies PCM
  // continuity even when Chromium repeats a render callback timestamp.
  async function meter(context){
    ac=context
    buses=Array.from({length:3},()=>ac.createGain())
    const code=`registerProcessor('suite',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
      constructor(o){super();this.save=o.processorOptions.record}
      n=0;count=0;step=1;seq=0
      process(inputs,_,{clock}){
        if(!this.begun){if(clock.length!==128||Math.round(clock[127])!==127)return true;this.begun=true}
        if(!this.n){this.m=Array(6).fill(0);this.bad=false;if(this.save)this.block=new Int16Array(2048)}
        const m=this.m
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.count)this.bad=true
          this.count+=this.step
          if(this.count===131072||this.count===0)this.step*=-1
          for(let c=0;c<2;c++){
            const x=inputs[0][c]?.[i]??0,s=inputs[1][c]?.[i]??0,e=inputs[2][c]?.[i]??0
            m[0]+=x*x;m[1]+=s*s;m[2]+=e*e;m[3]+=(x-s-e)**2
            m[4]=Math.max(m[4],Math.abs(x));m[5]=Math.max(m[5],Math.abs(s))
            if(this.save)this.block[this.n]=Math.round(32767*Math.max(-1,Math.min(1,x)))
            this.n++
          }
        }
        if(this.n===2048){
          const {block,m,bad}=this
          this.port.postMessage({seq:this.seq++,m,bad,block},block?[block.buffer]:[])
          this.n=0
        }
        return true
      }
    })`
    const src=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(src)}finally{URL.revokeObjectURL(src)}
    const rate=ac.sampleRate
    first=(Math.ceil(tick()*rate/128)+5)*128
    const sink=new AudioWorkletNode(ac,'suite',{numberOfInputs:3,numberOfOutputs:0,channelCount:2,
      channelCountMode:'explicit',processorOptions:{record}})
    const clock=sink.parameters.get('clock')
    clock.setValueAtTime(0,first/rate)
    for(let i=1;i<=360;i++)clock.linearRampToValueAtTime(i%2?131072:0,(first+i*131072)/rate)
    sink.port.onmessage=({data:{seq,m,bad,block}})=>{
      if(bad||seq!==metrics.length)issues.push('missing samples '+seq)
      metrics.push(m)
      if(record)pcm.push(block)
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
  window.bell=()=>{
    for(const [el,v] of players)if(v.name==='pocketbell'&&el.src&&!el.paused)return el.currentTime
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    const url=assets.get(this.buffer)||''
    const path=[]
    for(let n=dest.get(this);n&&n!==ac.destination;n=dest.get(n))path.push(n)
    const kind=this.loop?'bed':/\/(places|fields)\//.test(url)?'field':'effect'
    if(kind==='effect')wire.call(path.at(-1),buses[2])
    const v={name:file(url),kind,step,bell:window.bell(),at:Math.max(tick(),args[0]||0),duration:this.buffer.duration/this.playbackRate.value,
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
    if(e.isTrusted)log(kind,{target:e.target.closest('[data-testid]')?.dataset.testid})
  },true)
  const by=id=>document.querySelector('[data-testid="'+id+'"]')
  const pages=['scale-stamp','scale','results','rooms','duels','events-screen','toggle-score','arcade','map']
  new MutationObserver(()=>{
    const page=pages.find(by)
    if(page&&page!==last){last=page;log('page',{page})}
  }).observe(document,{subtree:true,childList:true})
  // Signal without page.evaluate granting transient activation on a fresh guest.
  requestAnimationFrame(function check(){
    if(issues.length||armed&&!document.getElementById('first-light')&&by('drop')?.getAttribute('aria-disabled')!=='true'&&by('drop')){
      log('intro-ready')
      console.debug('suite-ready')
    }else requestAnimationFrame(check)
  })
  window.streams=events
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
  const faults=[],ops=[],requests=[],res=new Map()
  await ctx.routeWebSocket('**/*',s=>{faults.push('socket');s.close()})
  // Keep Chromium's media cache. Only the local guest, read-only social views
  // and one local Endless round may reach the host.
  function allowed({url,method,postData}){
    if(method==='GET')return url.startsWith(base)||url.startsWith('blob:'+base)
    if(method!=='POST')return false
    const {op,game,mode}=JSON.parse(postData||'{}')
    if(url===base+'_rooms'&&op==='recent'||url===base+'_play'&&(
      ['hello','sync','look.set','daily.status','round.finish'].includes(op)||
      op==='round.start'&&game==='scale'&&mode==='endless')){
      if(!ops.includes(op)||op.startsWith('round.'))ops.push(op)
      return true
    }
    return false
  }
  cdp.on('Fetch.requestPaused',async({requestId,request})=>{
    try{
      if(allowed(request))await cdp.send('Fetch.continueRequest',{requestId})
      else{faults.push('blocked route');await cdp.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})}
    }catch(e){if(!p.isClosed())faults.push(e.name)}
  })
  cdp.on('Network.responseReceived',({requestId,response:r})=>{
    if(!r.url.includes('/music/'))return
    const x={name:r.url.split('/').at(-1).split('.')[0],cache:r.fromDiskCache,status:r.status}
    requests.push(x);res.set(requestId,x)
  })
  cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
    const x=res.get(requestId)
    if(x)x.bytes=encodedDataLength
  })
  await cdp.send('Network.enable')
  await cdp.send('Fetch.enable')
  p.on('pageerror',e=>faults.push(e.name))
  p.setDefaultTimeout(10000)
  await p.addInitScript(observe,!long)
  const id=k=>p.getByTestId(k),see=k=>id(k).waitFor(),wait=ms=>p.waitForTimeout(ms)
  const button=name=>p.getByRole('button',{name,exact:true})
  const active=k=>id(k).and(p.locator('[aria-pressed=true]')).waitFor()
  const saved=()=>p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
    return {rounds:s.rounds,world:s.world,started:s.started,xp:s.xp,score:s.settings.score,calm:s.settings.calm,
      effects:s.settings.sound,ambience:s.settings.music}
  })
  let last
  async function press(step,key,ms){
    last=step
    if(ms)await wait(ms)
    const target=typeof key==='string'?id(key):key
    await target.waitFor()
    await p.evaluate(s=>window.label(s),step)
    await target.tap()
  }
  // Match the first Room visit on 8626. Read the playing element's position,
  // never seek it. Give the trusted touchscreen event one render quantum.
  async function arrow(step,key,ms,position){
    if(before)return press(step,key,ms)
    last=step
    const pt=await id(key).evaluate(el=>{
      const b=el.getBoundingClientRect(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2)
      if(!el.contains(document.elementFromPoint(x,y)))throw Error('covered arrow')
      return [x,y]
    })
    await p.waitForFunction(t=>window.bell()>=t,position-.012,{polling:4})
    await p.evaluate(k=>window.label(k),step)
    await p.touchscreen.tap(...pt)
  }
  const music=async (name,k,n,timeout)=>{
    await p.waitForFunction(([name,k,n])=>window.streams.filter(e=>e.name===name&&e.kind===k).length>=n,
      [name,k,n],{timeout,polling:250})
    console.log(name,k,n)
  }
  async function linger(name,next){
    await music(name,'ended',1,120000)
    const attempt=await p.waitForFunction(([a,b])=>{
      const end=window.streams.find(e=>e.kind==='ended'&&e.name===a)
      return window.streams.find(e=>e.name===b&&e.time>end.time&&['playing','NotAllowedError'].includes(e.kind))
    },[name,next],{timeout:56000,polling:200})
    const {kind,id}=await attempt.jsonValue()
    console.log('After rest',next,kind)
    // Strict Chromium can require fresh activation after 48 s of rest.
    // A trusted Tab must recover the same player through the game's listener.
    if(kind==='NotAllowedError'){
      await wait(500)
      await p.evaluate(k=>window.label(k),'resume.'+name)
      await p.keyboard.press('Tab')
      await p.waitForFunction(id=>window.streams.some(e=>e.kind==='playing'&&e.id===id),id,{timeout:5000})
    }
    await wait(2000)
  }
  async function verifySetting(key,value){
    await press(key+'.'+value,'toggle-'+key,650)
    await p.waitForFunction(([k,v])=>document.querySelector('[data-testid=toggle-'+k+']')?.getAttribute('aria-checked')===String(v)&&
      JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings[k]===v,[key,value])
    await wait(1400)
  }
  try{
    const intro=p.waitForEvent('console',{predicate:m=>m.text()==='suite-ready'})
    await p.goto(base,{waitUntil:'commit'})
    await intro
    await wait(400)
    await p.touchscreen.tap(120,68)
    await music('gate','route',1,3500)
    await press('nudge','size-plus',1420)
    await press('lock','drop',830)
    await see('scale-stamp')
    await see('plotNext')
    await active('tab-Map')
    await music(before?'petalreach':'highwater','route',1,3500)
    const arrival=await saved()
    assert(arrival.started&&arrival.rounds===1&&arrival.world===1&&arrival.score&&arrival.effects&&arrival.ambience&&!arrival.calm)
    if(long){
      await linger('highwater','petalreach')
      await press('play','tab-Play')
      await press('events','play-events',650)
      await see('events-screen')
      await music('pocketbell','route',1,3500)
      await linger('pocketbell','pocketbell')
      await press('leave',button('Back').first())
      await active('tab-Play')
      await press('map','tab-Map',700)
      await see('map')
      await linger('petalreach','highwater')
    }else{
      await press('play','tab-Play',11200)
      await active('tab-Play')
      await press('room','play-room',1740)
      await see('rooms')
      const game=()=>id('room-next').evaluate(el=>el.parentElement.textContent)
      const firstGame=await game()
      await arrow('browse','room-next',4780,4.809)
      await wait(220)
      assert.notEqual(await game(),firstGame)
      await arrow('previous','room-prev',1480,6.558)
      await wait(220)
      assert.equal(await game(),firstGame)
      await press('roomBack','room-back',2800)
      await see('arcade')
      await press('events','play-events',2720)
      await see('events-screen')
      await press('calendar','events-tab-calendar',2630)
      await see('events-calendar-panel')
      await press('eventsBack',button('Back').first(),2350)
      await press('duelMode','mode-duel',1390)
      await active('mode-duel')
      await press('duel','launch',1290)
      await see('duels')
      await press('friends','friends',2400)
      await see('rooms')
      await press('leave','room-back',1650)
      await see('arcade')
      await press('home','tab-Map',1130)
      await see('map')
      await press('arcade','tab-Play',2110)
      await press('scale','pick-scale',840)
      await active('pick-scale')
      await press('endless','mode-endless',760)
      await active('mode-endless')
      await press('dive','launch',1150)
      await see('scale')
      await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
      await press('adjust','size-plus',1600)
      await press('submit','drop',1660)
      await see('results')
      await press('return','result-return',2260)
      await see('map')
      await wait(4150)
    }
    const finish=await saved()
    if(long){
      await press('settings',button('Settings'))
      await verifySetting('calm',true)
      await verifySetting('score',false)
      await press('mutedMap','back-map')
      await press('mutedPlay','tab-Play',1000)
      await press('mutedRoom','play-room',700)
      await see('rooms')
      await press('mutedBack','room-back',1500)
      await press('mutedHome','tab-Map',700)
      await press('settingsAgain',button('Settings'),730)
      await verifySetting('score',true)
      await verifySetting('calm',false)
      await press('normal','back-map')
      await see('map')
      await wait(1400)
      assert.deepEqual(await saved(),finish)
    }
    const trace={arrival,finish,ops,requests,faults,...await p.evaluate(()=>window.readMix())}
    if(!long){
      const chunks=[]
      for(let i=0;i<trace.metrics.length;i+=192){
        const blocks=await p.evaluate(([a,b])=>window.frames(a,b),[i,Math.min(i+192,trace.metrics.length)])
        for(const block of blocks)chunks.push(Buffer.from(block,'base64'))
      }
      assert.equal(chunks.length,trace.metrics.length)
      await wave(Buffer.concat(chunks),trace.rate)
    }
    return trace
  }catch(e){
    console.log('At',last,ops,faults)
    const snap=await p.evaluate(()=>window.readMix?.()).catch(()=>null)
    if(snap)await out('incomplete',{ops,requests,faults,...snap})
    await p.screenshot({path:dir+'/failure.png'}).catch(()=>{})
    throw e
  }finally{await ctx.close()}
}

async function wave(bytes,rate){
  const h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(36+bytes.length,4);h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22)
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*4,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34)
  h.write('data',36);h.writeUInt32LE(bytes.length,40)
  await writeFile(dir+'/paced.wav',Buffer.concat([h,bytes]))
}
async function check(r){
  const {metrics,rate,events,players,voices}=r,zero=r.first/rate,width=1024/rate
  const at=t=>round(t-zero),sec=round(metrics.length*width)
  const db=x=>x>0?round(10*Math.log10(x)):null
  function levels(a,b){
    const part=metrics.slice(Math.max(0,Math.round(a/width)),Math.max(0,Math.round(b/width)))
    const rms=i=>db(part.reduce((s,p)=>s+p[i],0)/(2048*part.length))
    return {mix:rms(0),music:rms(1),effects:rms(2),field:rms(3),peak:db(part.reduce((s,m)=>Math.max(s,m[4]),0)**2)}
  }
  const taps=events.filter(e=>e.kind==='pointerdown').map(e=>({step:e.step,at:at(e.at),target:e.target}))
  const pages=events.filter(e=>e.kind==='page').map(e=>({page:e.page,at:at(e.at)}))
  const effects=voices.filter(v=>v.kind==='effect').map(v=>{
    const a=at(v.at),b=at(Math.min(v.end??Infinity,v.at+v.duration))
    const cue={step:v.step,name:v.name,a,b,...levels(a,b)}
    if(['browse','previous'].includes(v.step)){
      // Keep the initial attack separate from the softer tails. Use the
      // same three 1,024-frame blocks for both control families.
      cue.attack=levels(a,a+3*width)
      const first=metrics.slice(Math.floor(a/width),Math.ceil(b/width))
      const peak=first.reduce((p,q)=>p[2]>q[2]?p:q)
      cue.loudest={effects:db(peak[2]/2048),music:db(peak[1]/2048)}
      if(v.bell!=null)cue.position=round(v.bell)
      else if(!before){
        // Older recordings have only 100 ms samples. Mark interpolated
        // positions explicitly so they are never mistaken for a direct read.
        const rows=players.filter(p=>p.name==='pocketbell').flatMap(p=>p.samples)
        const i=rows.findIndex(([t])=>t>=v.at)
        if(i>0){
          const [t,x]=rows[i-1],[u,y]=rows[i]
          if(u>t&&u-t<.2)cue.estimatedPosition=round(x+(y-x)*(v.at-t)/(u-t))
        }
      }
    }
    return cue
  })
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
    const prior=streams.slice(0,i).findLast(v=>v.name===s.name)
    if(prior?.reason==='emptied')s.resumeDelta=round(s.from-prior.last)
  }
  const overlaps=[]
  for(const [i,a] of streams.entries())for(const b of streams.slice(i+1)){
    if(b.playingAt<a.to)overlaps.push({from:a.name,to:b.name,at:b.playingAt,ms:Math.round(1000*(a.to-b.playingAt))})
  }
  const rests=events.filter(e=>e.kind==='ended').map(e=>{
    const next=events.find(x=>x.time>e.time&&x.kind==='play'&&(e.name==='pocketbell'?x.name===e.name:['highwater','petalreach'].includes(x.name)))
    const after=events.filter(x=>x.id===next?.id&&x.time>e.time)
    const resume=after.find(x=>x.kind==='playing')
    const tab=events.find(x=>x.kind==='keydown'&&x.time>e.time&&x.time<resume?.time)
    return {name:e.name,at:at(e.at),next:next?.name,seconds:next&&round((next.time-e.time)/1000),
      denied:after.some(x=>x.kind==='NotAllowedError'),resumeMs:tab&&round(resume.time-tab.time)}
  })
  const report={sec,rate,frames:metrics.length*1024,issues:r.issues,faults:r.faults,arrival:r.arrival,finish:r.finish,
    levels:levels(0,sec),pages,taps,streams,overlaps,rests,effects,requests:r.requests}
  if(!long){
    const file=dir+'/paced.wav'
    const ff=spawnSync('ffmpeg',['-nostdin','-hide_banner','-nostats','-i',file,'-af','ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8',windowsHide:true})
    assert.equal(ff.status,0)
    const parse=pat=>Number(ff.stderr.match(pat)?.[1])
    report.lufs=parse(/I:\s+([-\d.]+) LUFS/)
    report.dbtp=parse(/Peak:\s+([-\d.]+) dBFS/)
    const a=pages.filter(e=>e.page==='scale').at(-1).at,b=pages.find(e=>e.page==='results').at
    report.puzzle=levels(a+.35,b)
    report.social=pages.filter(e=>['rooms','events-screen','duels'].includes(e.page)).map(({page,at})=>{
      const player=streams.findIndex(s=>s.playingAt<=at+1&&s.to>at+1)
      return {page,at,player,name:streams[player]?.name??null}
    })
  }else{
    const tap=step=>taps.find(e=>e.step===step).at
    report.muted=levels(tap('score.false')+.3,tap('score.true')-.1)
    const gain=(a,b)=>round(Math.max(0,...players.flatMap(v=>v.samples.filter(([t])=>at(t)>a&&at(t)<b).map(s=>s[2]))))
    report.soft=levels(tap('calm.true')+.55,tap('score.false')-.15)
    report.gains={calm:gain(tap('calm.true')+.55,tap('score.false')-.15),
      muted:gain(tap('score.false')+.3,tap('score.true')-.1),normal:gain(tap('calm.false')+1,sec)}
    report.rests.forEach(r=>r.gap=levels(r.at+.3,r.at+47.5))
  }
  await out('summary',report)
  console.log(sec+' seconds',report.frames,'frames',report.levels,report.lufs,report.dbtp)
  console.log(streams.map(s=>s.name+'@'+s.playingAt).join(' → '),report.rests)
  assert.equal(r.issues.length+r.faults.length,0)
  assert(players.every(v=>v.bindings===1&&v.outputs===1),'each player must use a single app-owned gain')
  assert.equal(r.finish.rounds,long?1:2)
  assert(streams[0].name==='gate'&&streams[1].name===(before?'petalreach':'highwater'))
  assert(streams.every(s=>!s.stalls&&s.lag<.25),'unexpected playback wait or slow media clock')
  for(const cue of before?['gate','petalreach']:['gate','highwater','pocketbell']){
    assert(streams.some(s=>s.name===cue&&s.music!==null),'no music samples for '+cue)
  }
  assert(overlaps.every(o=>o.from!==o.to)&&streams.every((v,i)=>i<2||v.playingAt>=streams[i-2].to))
  assert(report.levels.peak<0)
  if(!long){
    assert(Number.isFinite(report.lufs)&&report.dbtp<0)
    assert.deepEqual(report.social.map(s=>s.page),['rooms','events-screen','duels','rooms'])
    assert.deepEqual(report.social.map(s=>s.name),before?[null,'petalreach',null,null]:Array(4).fill('pocketbell'))
    if(!before){
      assert.equal(report.social[2].player,report.social[3].player,'Duel → Room restarted the theme')
      assert.equal(streams.at(-1).name,'highwater')
      assert(streams.every(s=>s.resumeDelta==null||Math.abs(s.resumeDelta)<.3),'lost position on revisit')
    }
    for(const step of ['browse','previous']){
      const arrow=effects.filter(v=>v.step===step)
      assert.equal(arrow.length,1,step)
      assert(arrow[0].attack.effects!==null)
      if(cards)assert.match(arrow[0].name,/^key-card-/)
      if(!before)assert(arrow[0].attack.music!==null&&(arrow[0].position??arrow[0].estimatedPosition)>0)
      console.log(step,arrow[0].name,arrow[0].position??arrow[0].estimatedPosition,arrow[0].attack)
    }
    assert.equal(report.puzzle.music,null)
    assert(report.puzzle.effects!==null&&report.puzzle.field!==null)
    assert.deepEqual(r.ops.filter(k=>k.startsWith('round.')),['round.start','round.finish'])
  }else{
    assert.deepEqual(report.gains,{calm:.225,muted:0,normal:.39})
    assert.deepEqual(rests.map(r=>r.next),['petalreach','pocketbell','highwater'])
    assert(rests.every(r=>r.seconds>=47.95&&r.gap.music===null&&(!r.denied||r.resumeMs>=0)))
    assert(report.soft.music!==null&&report.muted.music===null&&report.muted.effects!==null)
  }
}
const browser=await chromium.launch({args:['--autoplay-policy=user-gesture-required']})
try{
  const result=await tour(browser)
  await out('trace',result)
  await check(result)
}finally{await browser.close()}
