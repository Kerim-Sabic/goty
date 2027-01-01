// Observe real music streams and the game's own gain, without creating a player or context.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {probe} from './playback-probe.mjs'
const [port='8590',engine='chromium',mode='verify',flag]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535)
assert(['chromium','webkit'].includes(engine)&&['before','verify','fallback'].includes(mode))
assert(!flag||flag==='--record'&&engine==='chromium'&&mode==='verify')
const origin='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/score-envelope/'+port+'-'+engine+'-'+mode+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)

function listen(instrument,fallback,capture){
  const {get,set}=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'volume')
  const play=HTMLMediaElement.prototype.play
  const streams=new Map(),gains=new Map(),events=[],spans=[],inputs=new Set(),decodes=[]
  let stage='opening',ac,ready,arm,bus
  const clock=()=>ac?.currentTime??0
  const add=(kind,info={})=>events.push({stage,kind,time:clock(),wall:performance.now(),...info})
  const state=()=>Array.from(streams,([a,{name,index,node}])=>({name,index,pos:a.currentTime,gain:node?.gain.value??a.volume,
    paused:a.paused,src:!!a.src,playing:!a.paused&&!a.ended&&!a.error&&a.readyState>=2,bound:!!node}))

  function load(edge){
    if(!arm||edge!==arm.edge)return
    const ms=arm.ms
    arm=null
    setTimeout(()=>{
      add('busy-start',{state:state()})
      const now=performance.now()
      while(performance.now()-now<ms){}
      add('busy-end',{state:state()})
    },16)
  }
  window.stage=(s,edge,ms)=>{
    stage=s
    if(edge)arm={edge,ms}
    add('stage')
  }
  window.measure=()=>({events,spans,state:state(),contexts:inputs.size,decodes,rate:ac?.sampleRate,ac:ac?.state})
  window.musicState=state
  window.switchClock=enabled=>enabled?ac.resume():ac.suspend()

  Object.defineProperty(HTMLMediaElement.prototype,'volume',{configurable:true,get,set(value){
    const old=this.volume
    set.call(this,value)
    const info=streams.get(this)
    if(info){
      add('volume',{index:info.index,value})
      if(!info.node&&old>value)load('lower')
    }
  }})
  HTMLMediaElement.prototype.play=function(...args){
    if(this.src.includes('/level-up-'))this.addEventListener('playing',()=>load('accent'),{once:true})
    if(this.src.includes('/music/')){
      if(!streams.has(this)){
        const name=this.src.split('/').pop().split('.')[0],index=streams.size
        streams.set(this,{name,index})
        for(const event of ['playing','pause','ended','error','emptied','seeking','waiting']){
          this.addEventListener(event,()=>{
            add(event,{index,pos:this.currentTime})
            if(event==='playing')load('enter')
          })
        }
      }
      const {name,index}=streams.get(this)
      add('play',{name,index})
    }
    return play.apply(this,args)
  }

  if(!window.AudioContext)return
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    const value=start.apply(this,args)
    if(window.played.at(-1)?.name.startsWith('level-up-'))load('accent')
    return value
  }
  const wire=AudioNode.prototype.connect,off=AudioNode.prototype.disconnect
  const create=AudioContext.prototype.createMediaElementSource
  const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData,music=new WeakSet()
  Response.prototype.arrayBuffer=async function(...args){
    const b=await bytes.apply(this,args)
    if(this.url.includes('/music/'))music.add(b)
    return b
  }
  AudioContext.prototype.decodeAudioData=function(b,...args){
    if(music.has(b))decodes.push('music')
    return decode.call(this,b,...args)
  }
  // Observe ratios on a silent parallel branch. No PCM is retained. Each point
  // represents one render quantum, measured even when the main thread is busy.
  async function prepare(ctx){
    if(!instrument)return
    const code="registerProcessor('score-probe',class extends AudioWorkletProcessor{"+
      "process(inputs){let a=inputs[0][0],b=inputs[1][0];if(a&&b){let x=0,y=0;for(let i=0;i<a.length;i++){x+=a[i]*a[i];y+=b[i]*b[i]}"+
      "if(x>1e-11)this.port.postMessage([currentFrame/sampleRate,Math.sqrt(y/x),Math.sqrt(y/a.length)])}return true}})"
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ctx.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
  }
  const nodes=new WeakMap()
  // Optional listening copy of the mix the game already routes. Never create
  // a second MediaElementAudioSourceNode or attach the direct player here.
  function record(ctx){
    bus=ctx.createMediaStreamDestination()
    const rec=new MediaRecorder(bus.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
    const parts=[]
    rec.ondataavailable=e=>parts.push(e.data)
    rec.start()
    window.finishMix=async()=>{
      const done=new Promise(resolve=>{rec.onstop=resolve})
      rec.stop()
      await done
      const bytes=new Uint8Array(await new Blob(parts).arrayBuffer())
      let raw=''
      for(let i=0;i<bytes.length;i+=24576)raw+=String.fromCharCode(...bytes.subarray(i,i+24576))
      return btoa(raw)
    }
  }
  function clockFor(ctx){
    inputs.add(ctx)
    if(!ac){ac=ctx;if(capture)record(ctx);ready=prepare(ac).catch(e=>add('probe-error',{message:e.name}))}
  }
  AudioContext.prototype.createMediaElementSource=function(el){
    const node=create.call(this,el)
    const info=streams.get(el)
    if(info){clockFor(this);nodes.set(node,info);add('route',{index:info.index})}
    return node
  }
  if(fallback)Object.defineProperty(AudioContext.prototype,'createMediaElementSource',{value:undefined})
  AudioNode.prototype.connect=function(dest,...args){
    const result=wire.call(this,dest,...args)
    if(dest===this.context.destination){
      clockFor(this.context)
      if(bus&&ac===this.context)wire.call(this,bus)
    }
    const info=nodes.get(this)
    if(info&&dest instanceof GainNode){
      const {index}=info
      info.node=dest
      gains.set(dest.gain,index)
      if(instrument)void ready?.then(()=>{
        if(info.retired)return
        const meter=new AudioWorkletNode(ac,'score-probe',{numberOfInputs:2,numberOfOutputs:0})
        meter.port.onmessage=e=>spans.push([index,...e.data])
        wire.call(this,meter,0,0);wire.call(dest,meter,0,1)
      })
    }
    return result
  }
  AudioNode.prototype.disconnect=function(...args){
    const info=nodes.get(this)
    if(info){info.retired=true;add('disconnect',{index:info.index})}
    return off.apply(this,args)
  }
  for(const op of ['setValueAtTime','linearRampToValueAtTime','cancelScheduledValues']){
    const fn=AudioParam.prototype[op]
    AudioParam.prototype[op]=function(value,time,...args){
      const result=fn.call(this,value,time,...args)
      if(gains.has(this)){
        add(op,{index:gains.get(this),value,at:time})
        if(op==='linearRampToValueAtTime'&&value<this.value)load('lower')
      }
      return result
    }
  }
}

function verify({events,spans,contexts,decodes,fail,requests,snaps,fx}){
  const before=mode==='before'
  const routed=mode==='verify'&&contexts>0
  if(engine==='chromium')assert.equal(contexts,1,'expected the shared effects clock')
  assert.deepEqual(fail,[])
  assert.deepEqual(decodes,[],'score should stay streamed')
  assert(contexts<=1&&(!events.some(e=>e.kind==='probe-error')))
  assert(fx.length===1,'expected one level-up effect')
  const active=name=>{
    assert.equal(snaps[name].length,1,name+' active music count')
    const [voice]=snaps[name]
    assert.equal(voice.bound,routed,name+' route')
    assert(voice.pos>0&&[.225,.39].some(v=>Math.abs(v-voice.gain)<.001),name+' level')
    return voice
  }
  const intro=active('intro'),map=active('map'),realm=active('realm'),again=active('returned')
  assert.equal(intro.name,'gate')
  assert.equal(snaps.adjusted.length,0)
  assert.notEqual(map.name,realm.name)
  assert.equal(active('released').index,realm.index)
  assert.equal(again.name,realm.name)
  assert(again.pos>realm.pos)
  if(before)assert.notEqual(again.index,realm.index,'expected baseline to reload Meridian')
  else assert.equal(again.index,realm.index,'reversal should reuse the outgoing element')
  if(snaps.paused){
    assert.equal(snaps.paused.length,0)
    const resumed=active('resumed')
    assert.equal(resumed.index,realm.index)
    assert(resumed.pos>again.pos)
  }
  const routes=events.filter(e=>e.kind==='route')
  assert.equal(routes.length,new Set(routes.map(e=>e.index)).size,'source bound twice')
  if(routed)assert(routes.length>=3)
  if(engine==='chromium')assert(requests.length>=3&&requests.length<=7,'unexpected request count')
  const loads=[]
  for(const [stage,voice] of [['exit',intro],['enter',realm],['duck',realm]]){
    const rows=events.filter(e=>e.stage===stage)
    const start=rows.find(e=>e.kind==='busy-start'),end=rows.find(e=>e.kind==='busy-end')
    assert(start&&end,stage+' task missing')
    const ms=Math.round(end.wall-start.wall)
    const startGain=start.state.find(m=>m.index===voice.index).gain
    const endGain=end.state.find(m=>m.index===voice.index).gain
    const row={stage,ms,startGain,endGain}
    if(routed){
      if(engine==='chromium'){
        const points=spans.filter(([i,t])=>i===voice.index&&t>=start.time&&t<end.time)
        const ratios=points.map(p=>p[2])
        assert(ratios.length>30&&points.some(p=>p[3]>0),stage+' insufficient rendered signal')
        const low=Math.min(...ratios),last=ratios.at(-1)
        if(stage==='exit')assert(low<.0001&&last<.0001&&endGain===0)
        if(stage==='enter')assert(last>ratios[0]+.10&&last<.3)
        if(stage==='duck')assert(Math.abs(low-realm.gain*.59)<.001&&last>low+.04)
        Object.assign(row,{blocks:ratios.length,first:ratios[0],low,last})
      }
    }else{
      assert.equal(startGain,endGain,'direct player should rely on JS')
      const after=rows.find(e=>e.wall>=end.wall&&e.kind==='volume'&&e.index===voice.index)
      assert(after,stage+' missing direct callback')
      row.after=after.value
      if(before){
        if(stage==='exit')assert(after.value>0)
        if(stage==='enter')assert(after.value<.14)
      }else{
        if(stage==='exit')assert.equal(after.value,0)
        if(stage==='enter')assert(after.value>=.14)
        if(stage==='duck')assert(after.value>realm.gain*.59+.04)
      }
    }
    loads.push(row)
  }
  return {loads,contexts,routes:routes.length,requested:requests.length,reused:again.index===realm.index}
}

async function tour(browser){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'en-US',serviceWorkers:'block'})
  const p=await ctx.newPage(),fail=[],requests=[],snaps={}
  p.setDefaultTimeout(8500)
  await ctx.route('**/*',r=>{
    const u=r.request().url()
    if(!u.startsWith(origin)&&!u.startsWith('blob:'+origin)){fail.push('off-origin');return r.abort()}
    if(u.includes('/music/'))requests.push(u.split('/').pop().split('.')[0])
    return r.continue()
  })
  await ctx.routeWebSocket('**/*',s=>{fail.push('socket');s.close()})
  p.on('pageerror',e=>fail.push(e.name))
  await p.addInitScript({content:'('+probe.toString()+')();('+listen.toString()+')('+(mode==='verify'&&engine==='chromium')+','+(mode==='fallback')+','+!!flag+')'})
  const id=n=>p.getByTestId(n),tap=n=>id(n).tap(),button=name=>p.getByRole('button',{name,exact:true}).first()
  const stage=(...args)=>p.evaluate(a=>window.stage(...a),args)
  const snap=async (name,ms=0)=>{
    if(ms)await p.waitForTimeout(ms)
    const now=await p.evaluate(()=>musicState())
    snaps[name]=now.filter(v=>v.playing)
    console.log(name,snaps[name].map(s=>[s.name,s.index,s.gain.toFixed(3),s.pos.toFixed(2)]))
    return snaps[name]
  }
  const waitBusy=s=>p.waitForFunction(s=>measure().events.some(e=>e.stage===s&&e.kind==='busy-end'),s)
  let data
  try{
    await p.goto(origin,{waitUntil:'domcontentloaded'})
    await id('drop').waitFor()
    await p.touchscreen.tap(188,80)
    await snap('intro',480)
    await stage('exit','lower',260)
    await tap('size-plus')
    await snap('adjusted',530)
    await stage('map')
    await tap('drop')
    await id('plotNext').waitFor()
    await snap('map',1100)
    await stage('enter','enter',300)
    await tap('next-realm')
    await waitBusy('enter')
    await snap('realm',1070)
    await tap('tab-Hero')
    await button('Mage').tap()
    await stage('duck','accent',530)
    await tap('choose-hero')
    await waitBusy('duck')
    await snap('released',640)
    await stage('reverse')
    await tap('tab-Map')
    await id('next-realm').waitFor()
    const points=await Promise.all(['next-realm','previous-realm'].map(n=>id(n).boundingBox()))
    for(const b of points)await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
    const [back]=await snap('returned',1100)
    if(back?.bound){
      await stage('suspend')
      await p.evaluate(()=>switchClock(false))
      await p.waitForFunction(()=>musicState().every(v=>v.paused))
      await snap('paused',180)
      await stage('recover')
      await p.evaluate(()=>switchClock(true))
      await p.waitForFunction(()=>musicState().some(v=>v.playing))
      await snap('resumed',1020)
    }
    if(flag){
      const audio=Buffer.from(await p.evaluate(()=>finishMix()),'base64')
      assert(audio.length>5000)
      await writeFile(dir+'/mix.webm',audio)
    }
  }finally{
    data=await p.evaluate(()=>({...measure(),fx:played.filter(v=>v.name.startsWith('level-up'))}))
    await writeFile(dir+'/trace.json',JSON.stringify({...data,requests,snaps,fail}))
    console.log('events',data.events.length,'requests',requests,'errors',fail)
    await ctx.close()
  }
  const result=verify({...data,requests,snaps,fail})
  await writeFile(dir+'/summary.json',JSON.stringify(result,null,2))
  console.table(result.loads)
  console.log('PASS',engine,mode,'contexts',result.contexts,'routes',result.routes,'reused',result.reused)
}

const browser=await (engine==='webkit'?webkit:chromium).launch()
try{await tour(browser)}finally{await browser.close()}
