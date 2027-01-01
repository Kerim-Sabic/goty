// Actual Music switch on a fresh Chromium guest. No replacement context, player or clock.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {probe} from './playback-probe.mjs'

const [port='8695',mode='--strict',...other]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535&&['--before','--strict'].includes(mode)&&!other.length,
  'Use a numeric loopback port and --before or --strict')
const base='http://127.0.0.1:'+port+'/',folder='.cache/quality/nabke/music-switch/'+port+'-'+Date.now()
const before=mode==='--before'
// off3 interrupts the rise, the others land at full gain.
const holds=[1217,1597,1337,310,1189,1523,1033,1453]
const cuts=holds.map((_,i)=>'off'+i)
const isolated=cuts.slice(2,-1).concat('quickOff','lastOff','blur','hide')
const restored=holds.map((_,i)=>'on'+i).concat('quickOn','focus','show')

// Mix, music, dry player, other audio. All taps terminate at a zero-output worklet.
function meter(){
  const events=[],blocks=[],gaps=[],players=new Map(),owners=new WeakMap(),params=new WeakMap()
  const wire=AudioNode.prototype.connect,bind=AudioContext.prototype.createMediaElementSource
  let ac,buses,origin,step='boot'
  const log=(kind,id,more)=>events.push({step,kind,id,t:ac?.currentTime??0,ms:performance.now(),...more})
  const watch=el=>{
    if(players.has(el))return players.get(el)
    const id=players.size+1
    players.set(el,id)
    for(const kind of ['playing','error','ended','emptied'])el.addEventListener(kind,()=>log(kind,id))
    return id
  }
  async function open(ctx){
    ac=ctx
    buses=Array.from({length:4},()=>ac.createGain())
    // A silent a-rate counter distinguishes dropped frames from repeated worklet timestamps.
    const code=`registerProcessor('tape',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',maxValue:16777215,minValue:0,defaultValue:0}]}
      n=0
      process(inputs,_,{clock}){
        if(!this.data&&(clock.length!==128||clock[0]===0))return true
        if(!this.n){
          this.frame=Math.round(clock[0])
          this.data=new Float32Array(8192)
          this.bad=false
        }
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.frame+this.n/8)this.bad=true
          for(const pair of inputs){
            this.data[this.n++]=pair[0]?.[i]??0
            this.data[this.n++]=pair[1]?.[i]??0
          }
        }
        if(this.n===this.data.length){
          this.port.postMessage({frame:this.frame,data:this.data,bad:this.bad},[this.data.buffer])
          this.n=0
        }
        return true
      }
    })`
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
    const node=new AudioWorkletNode(ac,'tape',{numberOfInputs:4,numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'})
    const clock=node.parameters.get('clock'),at=ac.currentTime
    clock.setValueAtTime(at*ac.sampleRate,at)
    clock.linearRampToValueAtTime((at+100)*ac.sampleRate,at+100)
    node.port.onmessage=({data:{frame,bad,data}})=>{
      origin??=frame
      if(bad||frame!==origin+blocks.length*1024)gaps.push(frame)
      blocks.push(data)
    }
    buses.forEach((b,i)=>wire.call(b,node,0,i))
  }
  for(const kind of ['play','pause']){
    const method=HTMLMediaElement.prototype[kind]
    HTMLMediaElement.prototype[kind]=function(...args){
      if(players.has(this)||this.src.includes('/music/'))log(kind,watch(this),{position:this.currentTime})
      return method.apply(this,args)
    }
  }
  AudioContext.prototype.createMediaElementSource=function(el){
    const src=bind.call(this,el)
    if(el.src.includes('/music/')){
      const id=watch(el)
      log('bind',id)
      owners.set(src,id)
    }
    return src
  }
  AudioNode.prototype.connect=function(dest,...args){
    const result=wire.call(this,dest,...args),id=owners.get(this)
    if(!ac&&(id||dest===this.context.destination))open(this.context).catch(e=>window.meterFault=e.message)
    if(id&&dest instanceof GainNode){
      owners.set(dest,id)
      params.set(dest.gain,id)
      wire.call(this,buses[2])
    }
    if(dest===this.context.destination){
      if(ac!==this.context)window.meterFault='Multiple contexts'
      else{
        wire.call(this,buses[0])
        wire.call(this,buses[id?1:3])
        if(id)log('output',id)
      }
    }
    return result
  }
  for(const kind of ['setValueAtTime','linearRampToValueAtTime','cancelAndHoldAtTime']){
    const op=AudioParam.prototype[kind]
    if(!op)continue
    AudioParam.prototype[kind]=function(...args){
      const id=params.get(this)
      if(id)log(kind,id,{value:args.length===2?args[0]:undefined,time:args.at(-1)})
      return op.apply(this,args)
    }
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    const result=start.apply(this,args)
    log('buffer',undefined,{name:window.played.at(-1)?.name})
    return result
  }
  for(const kind of ['pointerup','blur','focus','online'])addEventListener(kind,e=>{
    if(kind==='pointerup'||e.target===window)log(kind,undefined,{trusted:e.isTrusted})
  },true)
  document.addEventListener('visibilitychange',()=>log(document.hidden?'hidden':'visible'))
  window.tape={
    ready:()=>blocks.length>4&&ac.state==='running',
    step:name=>{step=name;log('step')},
    active:()=>[...players.keys()].filter(p=>!p.ended&&!p.paused&&!p.error).length,
    failed:()=>events.some(e=>e.kind==='error'&&e.step==='failOn'),
    trace:()=>({events,rate:ac.sampleRate,origin,blocks:blocks.length,gaps,fault:window.meterFault}),
    read:(i,k)=>blocks.slice(i,k).map(b=>btoa(String.fromCharCode(...new Uint8Array(b.buffer))))
  }
}

async function capture(){
  const browser=await chromium.launch({channel:'chromium',args:['--autoplay-policy=user-gesture-required']})
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'en-US',serviceWorkers:'block'})
    let step='boot',deny=false,blocked=0
    const requests=[],errors=[]
    await ctx.route('**/*',route=>{
      const req=route.request(),url=req.url()
      if(req.method()!=='GET'||!(url.startsWith(base)||url.startsWith('blob:'+base))){
        blocked++
        return route.abort()
      }
      if(url.includes('/music/')){
        requests.push({step,deny})
        if(deny)return route.abort()
      }
      return route.continue()
    })
    await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
    const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page)
    page.setDefaultTimeout(6500)
    page.on('pageerror',e=>errors.push(e.name))
    await page.addInitScript({content:'('+probe.toString()+')();('+meter.toString()+')()'})
    const id=name=>page.getByTestId(name),wait=ms=>page.waitForTimeout(ms)
    const stage=name=>{step=name;return page.evaluate(n=>tape.step(n),name)}
    const live=n=>page.waitForFunction(n=>tape.active()===n,n,{polling:20})
    const state=(k,v)=>page.waitForFunction(([k,v])=>
      document.querySelector('[data-testid="toggle-'+k+'"]')?.getAttribute('aria-checked')===String(v)&&
      JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings[k]===v,[k,v])
    async function change(name,k,v){
      await state(k,!v)
      await stage(name)
      await id('toggle-'+k).tap()
      await state(k,v)
      if(k==='score'&&name!=='quickOff'&&name!=='failOn')await live(+v)
    }
    async function background(enabled){
      const prefix=enabled?'':'muted-'
      await stage(prefix+'blur')
      const tab=await ctx.newPage()
      await tab.bringToFront()
      await page.waitForFunction(()=>!document.hasFocus(),undefined,{polling:25})
      await live(0)
      await wait(380)
      await stage(prefix+'focus')
      await page.bringToFront()
      await page.waitForFunction(()=>document.hasFocus())
      await live(+enabled)
      await tab.close()
      await wait(enabled?1050:350)
      for(const show of [false,true]){
        await stage(prefix+(show?'show':'hide'))
        await page.evaluate(v=>{
          Object.defineProperty(document,'visibilityState',{configurable:true,value:v?'visible':'hidden'})
          Object.defineProperty(document,'hidden',{configurable:true,value:!v})
          document.dispatchEvent(new Event('visibilitychange'))
        },show)
        await live(show&&enabled?1:0)
        await wait(show&&enabled?1060:375)
      }
    }
    await page.goto(base)
    await page.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    await page.waitForFunction(()=>window.tape.ready())
    await stage('lock')
    await id('drop').tap()
    await id('plotNext').waitFor()
    await wait(470)
    await stage('gear')
    await page.getByRole('button',{name:'Settings',exact:true}).tap()
    await id('toggle-score').waitFor()
    await live(1)
    await wait(350)
    await change('effectsOff','sound',false)
    for(const [i,hold] of holds.entries()){
      if(i===2)await change('ambientOff','music',false)
      if(i===holds.length-1)await change('effectsOn','sound',true)
      await wait(hold)
      await change(cuts[i],'score',false)
      await wait(325)
      await change('on'+i,'score',true)
    }
    await wait(510)
    await change('effectsOffAgain','sound',false)
    await wait(800)
    await change('quickOff','score',false)
    await change('quickOn','score',true)
    await wait(1100)
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false})
    await background(true)
    await change('lastOff','score',false)
    await wait(310)
    await background(false)
    // Arm the real recovery listener on a missing stream, then withdraw the request.
    deny=true
    await change('failOn','score',true)
    await page.waitForFunction(()=>tape.failed())
    await wait(120)
    await change('disarm','score',false)
    deny=false
    await stage('retry')
    await page.evaluate(()=>dispatchEvent(new Event('online')))
    await page.touchscreen.tap(161,74)
    await page.keyboard.press('ArrowLeft')
    await wait(1220)
    await live(0)
    await state('score',false)
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.rounds),1)
    const tr=await page.evaluate(()=>tape.trace())
    Object.assign(tr,{port,mode,requests,errors,blocked})
    await writeFile(folder+'/trace.json',JSON.stringify(tr,null,1))
    const parts=[]
    for(let i=0;i<tr.blocks;i+=96){
      const chunks=await page.evaluate(([a,b])=>tape.read(a,b),[i,Math.min(i+96,tr.blocks)])
      for(const s of chunks)parts.push(Buffer.from(s,'base64'))
    }
    const buf=Buffer.concat(parts)
    assert.equal(buf.length,tr.blocks*1024*32)
    await writeFile(folder+'/channels.f32',buf)
    return {tr,pcm:new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)}
  }finally{await browser.close()}
}

function wav(samples,rate){
  const bytes=Buffer.alloc(44+samples.length*2)
  bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8)
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22)
  bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*4,28);bytes.writeUInt16LE(4,32)
  bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40)
  for(let i=0;i<samples.length;i++)bytes.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(samples[i]*32768))),44+i*2)
  return bytes
}

function analyze({events,rate,origin,blocks,gaps,errors,fault,requests},pcm){
  const failures=[],rows=[],n=blocks*1024,duration=.003*rate
  const check=(ok,msg)=>{if(!ok)failures.push(msg)}
  const frame=t=>Math.round(t*rate)-origin
  const at=(s,k)=>events.filter(x=>x.step===s&&x.kind===k)
  const one=(s,k)=>{
    const all=at(s,k)
    assert.equal(all.length,1,s+' expected one '+k)
    return all[0]
  }
  const peak=(i,j,k)=>{
    let p=0
    for(let y=i;y<j;y++)p=Math.max(p,Math.abs(pcm[y*8+k]),Math.abs(pcm[y*8+k+1]))
    return p
  }
  const db=x=>x===0?null:+(20*Math.log10(x)).toFixed(1)
  const mix=new Float32Array(n*2)
  let residual=0
  for(let i=0;i<n;i++)for(let c=0;c<2;c++){
    const k=i*8+c
    mix[i*2+c]=pcm[k]
    residual=Math.max(residual,Math.abs(pcm[k]-pcm[k+2]-pcm[k+6]))
  }
  check(!fault&&!errors.length&&!gaps.length&&residual<1e-6&&pcm.every(Number.isFinite),'recording or routing fault')
  const start=events.indexOf(one('off0','step'))
  const path=events.slice(start)
  const resume=path.filter(x=>x.kind==='play'&&!['failOn','disarm'].includes(x.step))
  check(resume.map(x=>x.step).join()===restored.join(),'unrequested or missing music start')
  const cues=path.filter(x=>x.kind==='buffer')
  check(cues.map(x=>x.step).join()==='off7,on7'&&cues.every(x=>/^key-toggle-/.test(x.name)),'missing or extra effects')
  const lost=one('failOn','error'),disarm=one('disarm','pause'),up=one('disarm','pointerup')
  check(requests.some(r=>r.step==='failOn'&&r.deny)&&disarm.id===lost.id&&up.trusted,'missing recovery exercise')
  check(events.slice(events.indexOf(up)+1).every(x=>!['play','playing','output','bind'].includes(x.kind))&&
    !requests.some(r=>r.step==='retry')&&n-frame(disarm.t)>=rate,'late player or retry after disarm')
  check(one('retry','pointerup').trusted&&at('retry','online').length===1,'retry inputs')
  for(const prefix of ['','muted-']){
    for(const k of ['blur','focus'])check(at(prefix+k,k).some(x=>x.trusted),prefix+k+' missing browser event')
    one(prefix+'hide','hidden')
    one(prefix+'show','visible')
  }
  const rapidMs=+(one('quickOn','pointerup').ms-one('quickOff','pointerup').ms).toFixed(1)
  check(rapidMs>0&&rapidMs<250,'rapid off-on timing')
  const steps=[...cuts,'quickOff','blur','hide','lastOff']
  const ids=[one('off0','pause').id,...resume.map(x=>x.id)]
  assert.equal(new Set(ids).size,steps.length,'independent players')
  for(const [i,step] of steps.entries()){
    const id=ids[i],owned=events.filter(x=>x.id===id)
    const pick=k=>owned.filter(x=>x.kind===k)
    const pause=pick('pause')[0],out=pick('output')[0]
    assert(pause&&out&&pick('bind').length===1&&pick('pause').length===1&&pick('output').length===1,step+' voice ownership')
    const now=frame(pause.t),next=resume[i]?frame(resume[i].t):n
    const deliberate=!['blur','hide'].includes(step)
    const slopes=pick('linearRampToValueAtTime').filter(x=>x.value===0)
    const ramp=slopes[0]
    const trigger=deliberate?one(step,'pointerup'):one(step,step==='blur'?'blur':'hidden')
    // Reconstruct the previous plan independently. Cancelling a future endpoint
    // can erase the last block of a rise before an otherwise correct release.
    const points=owned.filter(x=>x.time!==undefined)
    const prior=points.filter(x=>events.indexOf(x)<events.indexOf(trigger))
    const curve=prior.slice(prior.findLastIndex(x=>x.kind==='setValueAtTime'))
    const planned=t=>{
      let p=curve[0]
      for(const q of curve.slice(1)){
        if(t<q.time)return p.value+(q.value-p.value)*(t-p.time)/(q.time-p.time)
        p=q
      }
      return p.value
    }
    const from=points.at(-2)
    check((!deliberate||trigger.trusted)&&out.t<trigger.t&&trigger.ms<=pause.ms&&now<=next,step+' order')
    check(deliberate?before||slopes.length===1:!slopes.length,step+' release routing')
    // Derive hard-stop boundaries from rendered audio. A command issued while a
    // quantum is rendering can miss its first sample. Log the offset explicitly.
    let a=now
    if(!ramp){
      for(let j=now;j<Math.min(now+512,next);j++)if(peak(j,j+1,2)>0)a=j+1
      check(a-now<=128,step+' delayed hard stop')
      if(!deliberate)check(a-frame(trigger.t)<=128,step+' delayed background mute')
    }else a=frame(from.time)
    const end=ramp?Math.ceil(ramp.time*rate-1e-5)-origin:a
    const lead=ramp?frame(from.time)-frame(from.t):0
    const tail=end-a
    check(a>rate*.1&&end<next&&next<=n&&peak(a-Math.round(rate*.035),a,2)>1e-5,step+' no audible input or missing frames')
    check(peak(end,next,2)===0,step+' music leaked after stop')
    if(isolated.includes(step))check(peak(a-128,next,6)===0&&peak(end,next,0)===0,step+' non-music leakage')
    if(i<2||step==='off7')check(peak(a-128,a+Math.round(.07*rate),6)>1e-5,step+' missing room or contact')
    const level=planned((a+origin)/rate)
    if(step==='off3')check(level>0&&level<curve.at(-1).value,step+' missed the rising gain')
    let error=0,preError=0,firstChange=null,maxStep=0
    for(let j=a-128;j<=end;j++)for(let c=0;c<2;c++){
      const k=j*8+c
      if(ramp||j===a)maxStep=Math.max(maxStep,Math.abs(pcm[k+2]-pcm[k-6]))
      if(!ramp)continue
      if(j<a){
        const initial=pcm[k+4]*planned((j+origin)/rate)
        preError=Math.max(preError,Math.abs(pcm[k+2]-initial),Math.abs(pcm[k]-pcm[k+6]-initial))
        continue
      }
      const full=pcm[k+4]*level
      const target=full*Math.max(0,1-(j-a)/duration)
      error=Math.max(error,Math.abs(pcm[k+2]-target),Math.abs(pcm[k]-pcm[k+6]-target))
      if(firstChange===null&&Math.abs(pcm[k+2]-full)>1e-7)firstChange=j-a
    }
    if(ramp){
      check(level>0&&Math.abs((ramp.time-from.time)-.003)<1e-7&&lead>=-128&&lead<=128&&now>=end,
        step+' incorrect scheduling or early disposal')
      check(preError<=1e-6,step+' interrupted gain before release')
      check(peak(end-8,end,4)>1e-6&&peak(end-8,end,2)>0,step+' truncated before end')
      check(error<=1e-6,step+' rendered slope differs from 3 ms')
    }
    rows.push({step,id,frame:a,seconds:+(a/rate).toFixed(6),lead,tail,firstChange,disposeOffset:now-end,
      eventToSilence:end-frame(trigger.t),
      level,preError,error,hardStepDb:db(peak(a-1,a,2)),maxStepDb:db(maxStep),silenceFrames:next-end})
  }
  return {report:{port,mode,rate,frames:n,residual,rapidMs,rows,failures},mix}
}

await mkdir(folder,{recursive:true})
console.log(folder)
const {tr,pcm}=await capture()
const {report,mix}=analyze(tr,pcm)
await writeFile(folder+'/summary.json',JSON.stringify(report,null,2))
await writeFile(folder+'/mix.wav',wav(mix,tr.rate))
console.table(report.rows,['step','seconds','lead','tail','firstChange','disposeOffset','preError','error'])
console.log({rate:tr.rate,frames:report.frames,gaps:tr.gaps.length,rapidMs:report.rapidMs,failures:report.failures})
assert.deepEqual(report.failures,[])
