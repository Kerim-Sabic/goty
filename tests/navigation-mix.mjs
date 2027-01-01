// Fresh local guest, actual Chromium output. Leave the game's gain, clock and voices alone.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'
import {probe} from './playback-probe.mjs'

const args=process.argv.slice(2),strict=args.includes('--strict')
const [port='8577',extra]=args.filter(s=>s!=='--strict')
const legacy=port==='8577'
assert(!extra&&/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Use a numeric loopback port')
const base='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/nav-sound/'+port+'-'+Date.now()
const viewport={width:390,height:844}
const tabs=['Play','Crew','Hero','Map']
const round=x=>Math.round(x*1000)/1000

// All three paths are captured after game gains, before the device mixer.
function monitor(legacy){
  const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
  const stop=AudioBufferSourceNode.prototype.stop,play=HTMLMediaElement.prototype.play
  const ends=new WeakMap(),live=new WeakMap(),media=new Map()
  const blocks=[],anchors=[],voices=[],events=[],music=[],gaps=[],clockSkews=[]
  let ac,mix,short,score,zero,seq=0,step,previous
  const tick=()=>ac?.currentTime??0
  const mark=(kind,detail)=>events.push({kind,detail,step,at:tick()})
  window.step=id=>{step=id}
  for(const k of ['pointerdown','pointerup','pointercancel','click']){
    addEventListener(k,e=>{
      const key=e.target.closest('[role=button],[role=switch]')
      mark(k,key?.dataset.testid||key?.getAttribute('aria-label')||'-')
    },true)
  }
  const state=()=>{
    const get=k=>document.querySelector('[data-testid="'+k+'"]')
    const choice=s=>document.querySelector('[data-testid^="'+s+'-"][aria-pressed=true]')?.dataset.testid
    return get('resource-guide')?'guide':get('toggle-sound')?'sound-'+get('toggle-sound').getAttribute('aria-checked'):
      get('scale-stamp')?'reveal':get('scale')?'scale':[choice('tab'),choice('pick'),choice('mode')].filter(Boolean).join('/')
  }
  new MutationObserver(()=>{
    const s=state()
    if(s&&s!==previous){previous=s;mark('state',s)}
  }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','aria-checked']})
  // The legacy build streams directly through HTML media. On the newer
  // build the app must own the only binding and the complete gain curve.
  const bind=AudioContext.prototype.createMediaElementSource
  const owners=new WeakMap(),params=new WeakMap()
  function observe(el){
    if(media.has(el))return media.get(el)
    const name=el.src.split('/').pop().split('.')[0]
    const info={name,attempts:0,bindings:0,gains:0,outputs:0,automation:[]}
    media.set(el,info)
    for(const k of ['playing','pause','ended','waiting','emptied','volumechange'])
      el.addEventListener(k,()=>music.push({name,event:k,at:tick(),volume:el.volume,position:el.currentTime}))
    return info
  }
  function legacyTap(el,info){
    if(!legacy||!ac||info.bindings)return
    const player=bind.call(ac,el)
    info.bindings++
    wire.call(player,ac.destination)
    wire.call(player,mix);wire.call(player,score)
    info.outputs++
  }
  HTMLMediaElement.prototype.play=function(...args){
    if(this.src.includes('/music/'))legacyTap(this,observe(this))
    return play.apply(this,args)
  }
  AudioContext.prototype.createMediaElementSource=function(el){
    if(!el.src.includes('/music/'))return bind.call(this,el)
    const info=observe(el)
    info.attempts++
    const node=bind.call(this,el)
    info.bindings++
    owners.set(node,info)
    return node
  }
  for(const op of ['setValueAtTime','linearRampToValueAtTime','cancelScheduledValues']){
    const method=AudioParam.prototype[op]
    AudioParam.prototype[op]=function(...args){
      const result=method.apply(this,args)
      const info=params.get(this)
      if(info)info.automation.push({op,at:tick(),value:args.length>1?args[0]:null,scheduled:args.at(-1)})
      return result
    }
  }
  async function open(context){
    ac=context
    mix=ac.createGain();short=ac.createGain();score=ac.createGain()
    if(legacy)for(const [el,info] of media)legacyTap(el,info)
    // Chromium can repeat a worklet timestamp for one quantum while the
    // renderer advances. Give the processor an independent, silent a-rate
    // sample counter. It never connects to the speakers or recorded signal.
    const source=`registerProcessor('nav',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:16777215}]}
      n=0
      seq=0
      process(inputs,_,{clock}){
        if(!this.n&&!this.seq&&(clock.length!==128||clock[0]===0))return true
        const sample=Math.round(clock[0])
        if(!this.n){this.frame=sample;this.data=new Float32Array(12288)}
        if(currentFrame!==sample)(this.skews??=[]).push([sample,currentFrame])
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.frame+this.n/6)this.broken=true
          for(const pair of inputs){
            this.data[this.n++]=pair[0]?.[i]??0
            this.data[this.n++]=pair[1]?.[i]??0
          }
        }
        if(this.n===this.data.length){
          this.port.postMessage({frame:this.frame,seq:this.seq++,skews:this.skews,broken:this.broken,data:this.data},[this.data.buffer])
          this.n=0;this.skews=undefined;this.broken=false
        }
        return true
      }
    })`
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
    const meter=new AudioWorkletNode(ac,'nav',{numberOfInputs:3,numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'})
    const clock=meter.parameters.get('clock'),at=ac.currentTime
    clock.setValueAtTime(at*ac.sampleRate,at)
    clock.linearRampToValueAtTime((at+90)*ac.sampleRate,at+90)
    meter.port.onmessage=({data:{frame,seq:k,data,broken,skews}})=>{
      zero??=frame
      if(skews)clockSkews.push(...skews)
      if(frame!==zero+2048*seq||k!==seq||broken)gaps.push({seq,k,broken,offset:frame-zero-2048*seq})
      blocks.push(data)
      anchors.push([tick(),performance.timeOrigin+performance.now()])
      seq++
    }
    wire.call(mix,meter,0,0);wire.call(short,meter,0,1);wire.call(score,meter,0,2)
    window.ready=()=>seq>3&&ac.state==='running'
  }
  AudioNode.prototype.connect=function(dest,...args){
    const result=wire.call(this,dest,...args)
    if(this instanceof AudioBufferSourceNode||this instanceof GainNode)ends.set(this,dest)
    const info=owners.get(this)
    if(info&&dest instanceof GainNode){
      owners.set(dest,info)
      params.set(dest.gain,info)
      info.gains++
    }
    if(dest===this.context.destination){
      if(!ac)open(this.context).catch(e=>window.fault=e.message)
      if(this.context!==ac)window.fault='second audio context'
      else{
        wire.call(this,mix)
        if(info&&this instanceof GainNode){wire.call(this,score);info.outputs++}
      }
    }
    return result
  }
  // Classify the field before start so the isolated effects tap includes the attack.
  const fields=new WeakSet(),data=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  Response.prototype.arrayBuffer=async function(...args){
    const b=await data.apply(this,args)
    if(this.url.includes('/fields/')||this.url.includes('/places/'))fields.add(b)
    return b
  }
  AudioContext.prototype.decodeAudioData=async function(b,...args){
    const pcm=await decode.call(this,b,...args)
    if(fields.has(b))fields.add(pcm)
    return pcm
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    if(!this.loop&&!fields.has(this.buffer)){
      let output=this
      while(ends.has(output)&&ends.get(output)!==ac.destination)output=ends.get(output)
      wire.call(output,short)
    }
    const at=tick()
    const result=start.apply(this,args)
    const {name,rate,level}=window.played.at(-1)
    const field=fields.has(this.buffer)
    const kind=this.loop?'bed':field?'field':'effect'
    const v={name,kind,step,at:Math.max(at,args[0]||0),rate,gain:level,duration:this.buffer.duration/rate}
    voices.push(v);live.set(this,v)
    this.addEventListener('ended',()=>v.ended=tick(),{once:true})
    return result
  }
  AudioBufferSourceNode.prototype.stop=function(...args){
    const result=stop.apply(this,args),v=live.get(this)
    if(v){v.stopRequest=tick();v.stop=args[0]||tick()}
    return result
  }
  window.take=()=>{
    if(window.fault||!window.ready?.())throw Error(window.fault||'no meter')
    return {rate:ac.sampleRate,zero:zero/ac.sampleRate,gaps,clockSkews,anchors,voices,events,music,streams:[...media.values()],
      bytes:blocks.map(b=>btoa(String.fromCharCode(...new Uint8Array(b.buffer))))}
  }
}

async function tour(browser){
  const context=await browser.newContext({viewport,hasTouch:true,isMobile:true,locale:'en-US',serviceWorkers:'block'})
  const failed=[],frames=[]
  const p=await context.newPage(),cdp=await context.newCDPSession(p)
  await context.route('**/*',r=>{
    if(r.request().url().startsWith(base)||r.request().url().startsWith('blob:'+base))return r.continue()
    failed.push('off-origin');return r.abort()
  })
  await context.routeWebSocket('**/*',s=>{failed.push('websocket');s.close()})
  p.on('pageerror',e=>failed.push(e.name))
  p.setDefaultTimeout(9500)
  await p.addInitScript({content:'('+probe.toString()+')();('+monitor.toString()+')('+legacy+')'})
  const id=k=>p.getByTestId(k),button=name=>p.getByRole('button',{name,exact:true})
  const wait=ms=>p.waitForTimeout(ms)
  const active=k=>id(k).and(p.locator('[aria-pressed=true]')).waitFor()
  const tab=name=>active('tab-'+name)
  const stage=s=>p.evaluate(x=>window.step(x),s)
  const steps=[]
  async function press(name,target,ms=0,cancel=false){
    if(ms)await wait(ms)
    const key=typeof target==='string'?id(target):target
    const pt=await key.evaluate(el=>{
      const r=el.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
      if(!el.contains(document.elementFromPoint(x,y)))throw Error('covered button '+el.dataset.testid)
      return {x,y}
    })
    steps.push(name)
    await stage(name)
    if(!cancel)return p.touchscreen.tap(pt.x,pt.y)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]})
    await wait(155)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
    await wait(260)
  }
  async function lap(name,ms,repeat=false){
    for(const t of tabs){
      await press(name+'.'+t,'tab-'+t,ms)
      await tab(t)
      if(repeat){await press('reselect.'+t,'tab-'+t);await tab(t)}
    }
  }
  async function guide(name,ms){
    await press(name+'.gold','resource-gold',ms)
    await id('resource-guide').waitFor()
    assert.match(await id('resource-guide').innerText(),/gold/i)
    await press(name+'.close','resource-close',ms)
    await id('resource-guide').waitFor({state:'detached'})
  }
  async function effects(on){
    const group=on?'restore':'mute'
    await press(group+'.open',button('Settings'),450)
    await id('toggle-sound').waitFor()
    assert.equal(await id('toggle-sound').getAttribute('aria-checked'),String(!on))
    await press(group+'.toggle','toggle-sound',450)
    await p.waitForFunction(value=>document.querySelector('[data-testid=toggle-sound]')?.getAttribute('aria-checked')===String(value)
      &&JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings.sound===value,on)
    await press(group+'.return','back-map',400)
    await tab('Map')
  }
  cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
    frames.push({ms:metadata.timestamp*1000,jpg:Buffer.from(data,'base64')})
  })
  try{
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:91,maxWidth:viewport.width,maxHeight:viewport.height})
    await p.goto(base)
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    await p.waitForFunction(()=>window.fault||window.ready?.())
    assert.equal(await p.evaluate(()=>window.fault),undefined)
    await press('intro.nudge','size-plus',650)
    await press('intro.lock','drop',510)
    await id('scale-stamp').waitFor()
    await id('plotNext').waitFor()
    await tab('Map')
    const saved=()=>p.evaluate(()=>{
      const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
      return [s.rounds,s.settings.sound,s.settings.music,s.settings.score]
    })
    assert.deepEqual(await saved(),[1,true,true,true])
    const dock=await id('navigation').boundingBox()
    await wait(850)
    await lap('normal',800)
    await wait(760)
    await lap('quick1',55)
    await lap('quick2',55)
    await press('cancel.tab','tab-Play',650,true)
    await tab('Map')
    await press('cancel.gold','resource-gold',250,true)
    assert.equal(await id('resource-guide').count(),0)
    await lap('switch',350,true)
    await guide('guide',650)
    await guide('quickGuide',130)
    await effects(false)
    await lap('silent',210)
    await guide('silent',325)
    await effects(true)
    await press('arcade.Play','tab-Play',550)
    await tab('Play')
    for(const key of ['pick-top','pick-scale','mode-daily','mode-endless']){
      await press('arcade.'+key,key,360)
      await active(key)
    }
    await press('cancel.launch','launch',420,true)
    await tab('Play')
    await press('arcade.launch','launch',590)
    await id('scale').waitFor()
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    await press('arcade.back',button('Back'),880)
    await tab('Play')
    await press('finish.Map','tab-Map',580)
    await tab('Map')
    await id('plotNext').waitFor()
    await wait(1250)
    assert.deepEqual(await saved(),[1,true,true,true])
    await cdp.send('Page.stopScreencast')
    assert.deepEqual(failed,[])
    return {frames,steps,dock,...await p.evaluate(()=>window.take())}
  }catch(e){
    console.error('Last press',steps.at(-1),failed)
    await p.screenshot({path:dir+'/failure.png'})
    throw e
  }finally{await context.close()}
}

function levels(data,rate,a=0,b=data.length/(2*rate)){
  const from=Math.max(0,Math.round(a*rate)*2),to=Math.min(data.length,Math.round(b*rate)*2)
  const width=Math.round(.05*rate)*2
  let sum=0,peak=0,hot=0,win=0,at=null
  const db=x=>x===0?null:round(20*Math.log10(x))
  for(let i=from;i<to;i++){
    const sq=data[i]**2
    sum+=sq;win+=sq;peak=Math.max(peak,Math.abs(data[i]))
    if(i-from>=width)win-=data[i-width]**2
    if(i-from>=width-1&&win>hot){hot=win;at=round((i+1-width)/2/rate)}
  }
  return {peak:db(peak),rms:db(Math.sqrt(sum/Math.max(1,to-from))),max50:db(Math.sqrt(hot/width)),at}
}

async function wave(name,s,rate){
  const header=Buffer.alloc(44)
  header.write('RIFF');header.writeUInt32LE(36+s.byteLength,4);header.write('WAVEfmt ',8)
  header.writeUInt32LE(16,16);header.writeUInt16LE(3,20);header.writeUInt16LE(2,22)
  header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*8,28)
  header.writeUInt16LE(8,32);header.writeUInt16LE(32,34)
  header.write('data',36);header.writeUInt32LE(s.byteLength,40)
  const file=dir+'/'+name+'.wav'
  await writeFile(file,Buffer.concat([header,Buffer.from(s.buffer)]))
  const result=ff(['-hide_banner','-nostats','-i',file,'-af','ebur128=peak=true:framelog=verbose','-f','null','-'])
  const integrated=Number(result.match(/I:\s+([-\d.]+) LUFS/)?.[1])
  const truePeak=Number(result.match(/Peak:\s+([-\d.]+) dBFS/)?.[1])
  assert(Number.isFinite(integrated)&&Number.isFinite(truePeak),'FFmpeg loudness summary')
  return {integrated,truePeak,...levels(s,rate)}
}
function ff(args,input,raw=false){
  const r=spawnSync('ffmpeg',['-nostdin','-n',...args],{input,windowsHide:true,encoding:raw?'buffer':'utf8',maxBuffer:32*1024*1024})
  assert.equal(r.status,0,r.error?.message||r.stderr?.slice(-600).toString())
  return raw?r.stdout:r.stderr
}

function verifyClip(file,channel,rate,start,end){
  const path=file+'.mp4'
  const decode=(args)=>ff(['-v','error','-threads','2','-i',path,...args,'pipe:1'],undefined,true)
  const wav=decode(['-vn','-f','f32le'])
  const audio=new Float32Array(wav.buffer,wav.byteOffset,wav.byteLength/4)
  const from=2*Math.round(start*rate),count=2*Math.round((end-start)*rate)
  assert(audio.length>=count&&audio.length-count<2048,path+' audio length')
  let xx=0,yy=0,xy=0
  for(let i=0;i<count;i++){
    const x=channel[from+i],y=audio[i]
    xx+=x*x;yy+=y*y;xy+=x*y
  }
  const correlation=round(xy/Math.sqrt(xx*yy)),gainDb=round(10*Math.log10(yy/xx))
  assert(correlation>.95&&Math.abs(gainDb)<.5,path+' level or sync changed')
  return {correlation,gainDb}
}

// CDP frame metadata is wall time. Repeated paired samples locate the
// AudioContext timeline on that clock. Reject drift rather than stretching audio.
function video(frames,anchors,zero,length,ranges,rate,mix,effects){
  const shifts=anchors.map(([t,ms])=>ms-(t-zero)*1000).sort((a,b)=>a-b)
  const epoch=shifts[Math.floor(shifts.length/2)],fps=60
  const errors=shifts.map(x=>Math.abs(x-epoch)).sort((a,b)=>a-b)
  const p95=round(errors[Math.floor(.95*errors.length)])
  frames.sort((a,b)=>a.ms-b.ms)
  const times=frames.map(f=>round((f.ms-epoch)/1000))
  assert.ok(p95<20&&times[0]<=.1&&times.at(-1)>length-.25,'screen/audio clock mismatch')
  const mjpeg=[]
  let i=0
  for(let f=0;f<Math.ceil(length*fps);f++){
    while(i+1<times.length&&times[i+1]<=f/fps)i++
    mjpeg.push(frames[i].jpg)
  }
  ff(['-v','error','-f','mjpeg','-framerate',String(fps),'-i','pipe:0','-i',dir+'/mix.wav',
    '-pix_fmt','yuv420p','-c:v','libx264','-threads','2','-preset','veryfast','-crf','16',
    '-c:a','aac','-b:a','224k','-movflags','+faststart',dir+'/play.mp4'],Buffer.concat(mjpeg))
  // Reuse each encoded picture sequence. Both soundtracks come from exactly
  // the same render quanta, at unity gain, with no separate normalization.
  const clips={}
  for(const [name,key] of [['normal','normal'],['rapid','quick']]){
    const range=ranges[key]
    const from=Math.floor((range.start-.16)*fps),to=Math.floor((range.end-.06)*fps)
    const start=String(from/fps),duration=String((to-from)/fps)
    const file=dir+'/'+name
    ff(['-v','error','-f','mjpeg','-framerate',String(fps),'-i','pipe:0',
      '-ss',start,'-t',duration,'-i',dir+'/mix.wav','-map','0:v','-map','1:a',
      '-pix_fmt','yuv420p','-c:v','libx264','-threads','2','-preset','veryfast','-crf','16',
      '-c:a','aac','-b:a','224k','-movflags','+faststart',file+'-mix.mp4'],Buffer.concat(mjpeg.slice(from,to)))
    ff(['-v','error','-i',file+'-mix.mp4','-ss',start,'-t',duration,'-i',dir+'/effects.wav',
      '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart',file+'-effects.mp4'])
    clips[name]={from,to,seconds:round(+duration),
      mix:verifyClip(file+'-mix',mix,rate,from/fps,to/fps),
      effects:verifyClip(file+'-effects',effects,rate,from/fps,to/fps)}
  }
  return {fps,clips,frames:mjpeg.length,p95ClockMs:p95,maxClockMs:round(errors.at(-1)),times}
}

// Locate the original gold rule or the moving mint beacon in the actual
// encoded frames. An interrupted trip may never reach the old destination.
// Leave the reading empty then, even if the touch did change the page.
function highlight(dock,cues,{fps,frames}){
  const {width}=viewport,y=2*Math.floor(dock.y/2)
  const pixels=ff(['-v','error','-threads','2','-i',dir+'/play.mp4','-an','-vf',
    'crop='+width+':6:0:'+y,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'],undefined,true)
  assert.equal(pixels.length,frames*width*6*3,'missing decoded video frames')
  const lit=(frame,seat)=>{
    const center=Math.floor(dock.x+(seat+.5)*dock.width/4)
    let n=0
    for(let row=0;row<6;row++)for(let x=center-15;x<=center+15;x++){
      const i=3*((frame*6+row)*width+x)
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
      const gold=r>185&&g>140&&b<160
      const mint=g>170&&b>148&&g-r>47&&g>=b
      if(gold||mint)n++
    }
    return n>=50
  }
  const seats=['Map','Play','Crew','Hero']
  const transitions=cues.filter(e=>e.target.startsWith('tab-')&&e.next)
  for(const [j,e] of transitions.entries()){
    const i=seats.findIndex(t=>e.target==='tab-'+t)
    assert(i>=0&&e.next.split('/')[0]===e.target,e.step+' destination')
    const begin=Math.ceil(e.at*fps)
    if(lit(begin-1,i))continue
    for(let f=begin;f<Math.min(e.at+.3,transitions[j+1]?.at??Infinity)*fps;f++){
      if(lit(f,i)&&seats.every((_,s)=>s===i||!lit(f,s))){
        e.highlightMs=Math.round((f/fps-e.at)*1000)
        break
      }
    }
  }
  const changes=transitions.filter(e=>!e.step.startsWith('silent.'))
  const lag=changes.filter(e=>e.highlightMs!=null&&e.cues.length).map(e=>e.highlightMs-e.cues[0][1])
  return {changes:changes.length,withCue:changes.filter(e=>e.cues.length).length,
    highlighted:transitions.filter(e=>e.highlightMs!=null).length,total:transitions.length,
    highlightAfterCueMs:lag.length?[Math.min(...lag),Math.max(...lag)]:null}
}

function checkActions(cues,short){
  const issues=[]
  const byStep=step=>cues.find(e=>e.step===step)
  const family=name=>name.replace(/-\d+$/,'')
  for(const step of ['cancel.gold','cancel.launch']){
    const attempt=byStep(step)
    if(attempt.cues.length||attempt.peak!==null)issues.push(step+' sounded')
  }
  const families=keys=>new Set(keys.flatMap(key=>{
    const pick=byStep('arcade.'+key)
    const kinds=pick.cues.map(([name])=>family(name))
    if(!pick.next?.split('/').includes(key)||!kinds.length||kinds.includes('button')||pick.peak===null)
      issues.push(key+' needs its own audible cue on selection')
    return kinds
  }))
  const games=families(['pick-top','pick-scale']),modes=families(['mode-daily','mode-endless'])
  if([...games].some(name=>modes.has(name)))issues.push('game and mode changes share a sound family')
  for(const e of cues.filter(e=>e.step.startsWith('reselect.'))){
    if(e.cues.length)issues.push('extra cue on '+e.step)
  }
  const launch=byStep('arcade.launch')
  if(launch.cues.some(([name])=>family(name).startsWith('key-')))issues.push('extra tactile cue and camera-dive')
  const dives=short.filter(v=>family(v.name)==='camera-dive')
  if(launch.cues.filter(([name])=>family(name)==='camera-dive').length!==1)issues.push('expected one Launch dive')
  for(const v of short)if(family(v.name)==='button'&&dives.some(d=>v.at<d.until&&d.at<v.until))
    issues.push('button and camera-dive overlap at '+v.at+' s')
  return issues
}

async function save({frames,steps,dock,bytes,rate,zero,gaps,clockSkews,anchors,voices,events,music,streams}){
  const length=bytes.length*2048/rate
  const [mix,effects,score]=Array.from({length:3},()=>new Float32Array(bytes.length*4096))
  for(const [i,str] of bytes.entries()){
    const b=Buffer.from(str,'base64')
    assert.equal(b.length,49152)
    const s=new Float32Array(b.buffer,b.byteOffset,12288)
    for(let j=0;j<4096;j+=2){
      const t=i*4096+j
      mix[t]=s[3*j];mix[t+1]=s[3*j+1]
      effects[t]=s[3*j+2];effects[t+1]=s[3*j+3]
      score[t]=s[3*j+4];score[t+1]=s[3*j+5]
    }
  }
  // Web Audio starts and input observations share an audio clock. Keep the
  // sample boundary. Rounding 11.298666… to 11.299 would charge 16 samples
  // of the next Play attack to the preceding cancelled contact at 48 kHz.
  const atSample=t=>Math.round((t-zero)*rate)/rate
  for(const event of [...voices,...events,...music]){
    for(const k of ['at','stopRequest','stop','ended'])if(event[k]!=null)event[k]=atSample(event[k])
  }
  for(const info of streams)for(const point of info.automation){
    point.at=round(point.at-zero)
    point.scheduled=round(point.scheduled-zero)
  }
  for(const v of voices){
    v.until=Math.min(length,v.stop??Infinity,v.kind==='bed'?Infinity:v.at+v.duration)
    v.duration=round(v.duration)
  }
  const short=voices.filter(x=>x.kind==='effect')
  const downs=events.filter(e=>e.kind==='pointerdown')
  assert.deepEqual(downs.map(e=>e.step),steps)
  const cues=downs.map(({step,detail,at},i)=>{
    const end=downs[i+1]?.at??length
    const action=events.filter(e=>e.step===step)
    const click=action.find(e=>e.kind==='click'),state=action.find(e=>e.kind==='state')
    const cancelled=step.startsWith('cancel.')
    assert.equal(action.some(e=>e.kind==='pointercancel'),cancelled,step)
    assert.equal(!!click,!cancelled,step)
    if(cancelled||step.startsWith('reselect.'))assert(!state,step)
    const started=short.filter(v=>v.at>=at&&v.at<end)
    const ms=t=>t==null?null:Math.round((t-at)*1000)
    return {step,target:detail,at,clickMs:ms(click?.at),next:state?.detail,stateMs:ms(state?.at),
      cues:started.map(v=>[v.name,ms(v.at),ms(v.until)]),peak:levels(effects,rate,at,end).peak}
  })
  const ranges={}
  for(const [key,first,last] of [
    ['normal','normal.Play','quick1.Play'],['quick','quick1.Play','cancel.tab'],
    ['interrupt','cancel.tab','switch.Play'],['reselect','switch.Play','guide.gold'],
    ['guide','guide.gold','mute.open'],['muted','mute.return','restore.toggle'],
    ['picker','arcade.pick-top','cancel.launch'],['launch','arcade.launch','arcade.back']
  ]){
    const start=cues.find(e=>e.step===first).at,end=cues.find(e=>e.step===last).at
    const hits=short.filter(v=>v.at<end&&v.until>start)
    const maxVoices=Math.max(0,...hits.map(v=>hits.filter(a=>a.at<=v.at&&a.until>v.at).length))
    ranges[key]={start,end,maxVoices,mix:levels(mix,rate,start,end),effects:levels(effects,rate,start,end),score:levels(score,rate,start,end)}
  }
  const families={}
  for(const {name} of short){
    const key=name.replace(/-\d+$/,'')
    families[key]=(families[key]??0)+1
  }
  const report={port,strict,route:legacy?'legacy':'game',streams,families,rate,pcmFrames:bytes.length*2048,length:round(length),gaps,clockSkews,mix:await wave('mix',mix,rate),
    effects:await wave('effects',effects,rate),score:levels(score,rate),
    ranges,cues,voices,events,music,issues:checkActions(cues,short),screen:video(frames,anchors,zero,length,ranges,rate,mix,effects)}
  report.tabs=highlight(dock,cues,report.screen)
  await writeFile(dir+'/trace.json',JSON.stringify(report,null,2))
  const table=['seconds\taction\tclick_ms\tstate_ms\thighlight_ms\tnew_state\teffects_peak_dbfs\tcue:start_ms:end_ms',
    ...cues.map(e=>[round(e.at),e.step,e.clickMs,e.stateMs,e.highlightMs,e.next,e.peak,e.cues.map(v=>v.join(':')).join(' ')].join('\t'))]
  await writeFile(dir+'/cues.tsv',table.join('\n')+'\n')
  console.log(table.join('\n'))
  console.log(report.tabs,families)
  console.log(report.length+'s',report.mix,report.effects,'score',report.score.peak,'clock p95 ms',report.screen.p95ClockMs,'gaps',gaps.length,'worklet clock differences',clockSkews.length)
  assert.equal(gaps.length,0,'missing PCM frames '+JSON.stringify(gaps.slice(0,2)))
  assert.ok(streams.length>=2&&streams.some(s=>s.name==='gate')&&streams.some(s=>s.name!=='gate'))
  for(const s of streams){
    assert.equal(s.bindings,1,s.name+' binding')
    assert.equal(s.outputs,1,s.name+' score output')
    if(!legacy){
      assert.equal(s.attempts,1,s.name+' binding attempts')
      assert.equal(s.gains,1,s.name+' game gain')
      assert.ok(s.automation.some(p=>p.op==='linearRampToValueAtTime'&&p.value>0),s.name+' real gain automation')
    }
  }
  for(const name of ['normal','quick'])assert.notEqual(ranges[name].score.peak,null,name+' music')
  assert.ok(voices.every(v=>v.name&&v.name!=='?')&&voices.some(v=>v.kind==='bed'))
  assert.ok(report.score.peak!==null&&report.effects.peak!==null&&report.mix.peak<0)
  assert.ok(ranges.muted.effects.peak===null&&ranges.muted.maxVoices===0&&ranges.muted.mix.peak!==null,'effects suppression')
  assert.ok(cues.filter(c=>c.step.startsWith('reselect.')||c.step==='cancel.tab').every(c=>!c.cues.length),'tab without transition')
  if(report.issues.length)console.log('Action issues',report.issues)
  if(strict){
    assert.deepEqual(report.issues,[],'strict action checks')
    for(const c of cues.filter(c=>c.step.startsWith('normal.')))
      assert.ok(c.highlightMs!=null,'no visible beacon for '+c.step)
  }
  assert.equal(report.tabs.total,22)
  assert.equal(report.tabs.withCue,18,'expected one or more cues per enabled tab change')
  assert.ok(ranges.normal.maxVoices&&ranges.launch.maxVoices,'no feedback')
}

await mkdir(dir,{recursive:true});console.log(dir)
const browser=await chromium.launch({channel:'chromium'})
let run
try{run=await tour(browser)}finally{await browser.close()}
await save(run)
