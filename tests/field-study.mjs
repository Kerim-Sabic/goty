// Measure a real guest's environmental mix. No save, RNG, application clock or server substitutions.
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'
import {nextField,fieldSpacingMs} from '../src/fieldScore.ts'
import {probe} from './playback-probe.mjs'

const [port='8599',...flags]=process.argv.slice(2)
const shortcut=flags.includes('--shortcuts'),strict=flags.includes('--strict')
assert(flags.every(f=>['--shortcuts','--strict'].includes(f))&&(!strict||shortcut))
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Numeric loopback port only')
const url='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/field-review/'+port+'-'+Date.now()
const realms=['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']
const fixed=n=>Math.round(n*10000)/10000

// Separate the scheduler study from the live run. Keep real inter-start intervals,
// resetting the entry delay on each alternating realm visit as fieldLayer does.
function schedule(world,night){
  const run=alternate=>{
    let previous,prior,older,priorDuration,seconds=0,occupied=0,adjacent=0,aba=0
    const count=4096
    for(let seed=0;seed<count;seed++){
      // A start in another realm has its own history and resets the global guard.
      const e=nextField(world,night,false,seed,previous,alternate||!previous)
      if(prior===e.take)adjacent++
      if(older===e.take&&prior!==e.take)aba++
      if(seed){seconds+=Math.max(fieldSpacingMs,e.delayMs)/1000;occupied+=priorDuration/1000}
      priorDuration=e.durationMs
      older=prior;prior=e.take;previous=e
    }
    return {interval:fixed(seconds/(count-1)),adjacent:fixed(adjacent/(count-1)),aba:fixed(aba/(count-2)),duty:fixed(occupied/seconds)}
  }
  const revisit=run(true)
  return {world:realms[world],night,...run(false),arrival:revisit.interval,returnSame:revisit.adjacent}
}

// Fork existing post-gain outputs. Only input zero (what went to the speakers)
// is saved. Independent taps report field and bed energy, including their fades.
function monitor(shortcut){
  const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
  const stop=AudioBufferSourceNode.prototype.stop,play=HTMLMediaElement.prototype.play
  const target=AudioParam.prototype.setTargetAtTime
  const out=new WeakMap(),live=new WeakMap(),params=new WeakMap(),media=new Set()
  const voices=[],marks=[],blocks=[],gaps=[],streams=[]
  let ac,buses,zero
  const t=()=>ac.currentTime
  HTMLMediaElement.prototype.play=function(...args){
    media.add(this)
    if(ac)streams.push(t())
    return play.apply(this,args)
  }
  async function setup(ctx){
    ac=ctx
    buses=[ac.createGain(),ac.createGain(),ac.createGain()]
    // Independent a-rate counter catches gaps without relying on repeated
    // currentFrame timestamps. The recorder is a sink with no output.
    const size=shortcut?128:2048
    const code=`registerProcessor('field-meter',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',minValue:0,maxValue:16777215,defaultValue:0}]}
      n=0
      process(inputs,_,{clock}){
        if(!this.frame&&(clock.length!==128||!clock[0]))return true
        if(!this.n){
          this.frame=Math.round(clock[0])
          this.pcm=new Int16Array(${size*2})
          this.power=[0,0,0];this.diff=[0,0,0];this.peak=0;this.error=false
        }
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.frame+this.n/2)this.error=true
          for(let k=0;k<3;k++){
            const a=inputs[k][0]?.[i]??0,b=inputs[k][1]?.[i]??0
            this.power[k]+=(a*a+b*b)/2
            this.diff[k]=Math.max(this.diff[k],Math.abs(a-b))
            if(!k){
              this.peak=Math.max(this.peak,Math.abs(a),Math.abs(b))
              this.pcm[this.n++]=Math.round(Math.max(-1,Math.min(1,a))*32767)
              this.pcm[this.n++]=Math.round(Math.max(-1,Math.min(1,b))*32767)
            }
          }
        }
        if(this.n===${size*2}){
          const {pcm,power,peak,diff,frame,error}=this
          this.port.postMessage({pcm,power,peak,diff,frame,error},[pcm.buffer])
          this.n=0
        }
        return true
      }
    })`
    const ref=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(ref)}finally{URL.revokeObjectURL(ref)}
    const meter=new AudioWorkletNode(ac,'field-meter',{numberOfInputs:3,numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'})
    const now=t(),clock=meter.parameters.get('clock'),rate=ac.sampleRate
    clock.setValueAtTime(rate*now,now)
    clock.linearRampToValueAtTime(rate*(now+220),now+220)
    meter.port.onmessage=({data:b})=>{
      zero??=b.frame
      if(b.frame!==zero+blocks.length*size||b.error)gaps.push([b.frame,b.error])
      blocks.push(b)
    }
    buses.forEach((bus,i)=>wire.call(bus,meter,0,i))
    window.meterReady=()=>blocks.length>5&&ac.state==='running'&&[...media].every(m=>m.paused)
  }
  AudioNode.prototype.connect=function(dest,...args){
    const r=wire.call(this,dest,...args)
    out.set(this,dest)
    if(dest===this.context.destination){
      if(!ac)setup(this.context).catch(e=>window.fault=e.message)
      if(ac!==this.context)window.fault='extra context'
      else wire.call(this,buses[0])
    }
    return r
  }
  // Classify the actual field responses before their first sample.
  const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData,fields=new WeakSet()
  Response.prototype.arrayBuffer=async function(...args){
    const b=await bytes.apply(this,args)
    if(this.url.includes('/fields/')||this.url.includes('/places/'))fields.add(b)
    return b
  }
  AudioContext.prototype.decodeAudioData=async function(b,...args){
    const pcm=await decode.call(this,b,...args)
    if(fields.has(b))fields.add(pcm)
    return pcm
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    const kind=this.loop?'bed':fields.has(this.buffer)?'field':'effect'
    const chain=[]
    for(let n=out.get(this);n&&n!==ac.destination;n=out.get(n))chain.push(n)
    if(!shortcut&&kind!=='effect')wire.call(chain.at(-1),buses[kind==='field'?1:2])
    const at=t(),r=start.apply(this,args),{name,level,rate}=window.played.at(-1)
    if(shortcut&&name.startsWith('camera-dive-'))wire.call(chain.at(-1),buses[1])
    if(shortcut&&name.startsWith('key-'))wire.call(chain.at(-1),buses[2])
    const v={name,at,kind,channels:this.buffer.numberOfChannels,rate,gain:level,duration:this.buffer.duration/rate,
      path:chain.map(n=>n.constructor.name),ramps:[]}
    for(const n of chain)if(n.gain)params.set(n.gain,v)
    live.set(this,v);voices.push(v)
    this.addEventListener('ended',()=>v.ended=t(),{once:true})
    return r
  }
  AudioParam.prototype.setTargetAtTime=function(value,at,tau){
    params.get(this)?.ramps.push({value,at,tau})
    return target.call(this,value,at,tau)
  }
  AudioBufferSourceNode.prototype.stop=function(...args){
    const v=live.get(this)
    if(v){v.request=t();v.stop=args[0]||v.request}
    return stop.apply(this,args)
  }
  window.mark=(name,detail)=>{marks.push({at:t(),name,detail});return t()}
  window.accent=after=>voices.find(v=>v.kind==='field'&&v.at>after)
  window.dump=()=>({
    rate:ac.sampleRate,zero:zero/ac.sampleRate,gaps,voices,marks,streams,fault:window.fault,
    blocks:blocks.map(({pcm,...b})=>b),audio:blocks.map(({pcm})=>btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))))
  })
}

// Select a daytime locale for this one isolated browser context. Leave time ticking.
async function run(browser){
  const offset=12-new Date().getUTCHours()
  const timezoneId='Etc/GMT'+(offset>0?'-':'+')+Math.abs(offset)
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    serviceWorkers:'block',locale:'en-US',timezoneId})
  const failed=[],ops=[]
  await ctx.routeWebSocket('**/*',s=>{failed.push('socket');s.close()})
  await ctx.route('**/*',r=>{
    const q=r.request()
    if(q.url().startsWith(url)&&q.method()==='GET'||q.url().startsWith('blob:'+url))return r.continue()
    if(q.url()===url+'_play'&&q.method()==='POST'){
      const {op}=q.postDataJSON()
      if(['hello','daily.status','sync','look.set'].includes(op)){ops.push(op);return r.continue()}
    }
    failed.push('unapproved request')
    return r.abort()
  })
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p)
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>failed.push(e.name))
  await p.addInitScript({content:'('+probe.toString()+')();('+monitor.toString()+')('+shortcut+')'})
  const id=k=>p.getByTestId(k),button=name=>p.getByRole('button',{name,exact:true})
  const check=k=>p.locator('[data-testid='+k+']:not([aria-disabled=true])').waitFor()
  const mark=(name,detail)=>p.evaluate(([n,d])=>window.mark(n,d),[name,detail])
  const save=()=>p.evaluate(()=>{
    const {save:s}=JSON.parse(localStorage.getItem('witlands.journey.2'))
    return {rounds:s.rounds,xp:s.xp,bridge:!!s.bridge,music:s.settings.score,ambience:s.settings.music,effects:s.settings.sound}
  })
  const map=async()=>{await id('plotNext').waitFor();await check('attack')}
  const wait=ms=>p.waitForTimeout(ms)
  async function visit(step,first=false){
    const start=await mark(step+'.tap')
    const previous=first?'':await id('realm-title').innerText()
    await id(first?'back-map':'next-realm').tap()
    await p.waitForFunction(prev=>{
      const name=document.querySelector('[data-testid=realm-title]')?.innerText
      return name&&name!==prev
    },previous)
    const world=(await id('realm-title').innerText()).toLowerCase().trim().replace(/\s+/g,'-')
    assert(realms.includes(world),world)
    await mark(step,world)
    await map()
    return {start,world}
  }
  async function accent({start,world},timeout=9000){
    const v=await (await p.waitForFunction(s=>window.accent(s),start,{timeout})).jsonValue()
    console.log('  ',world,v.name,fixed(v.at-start)+'s')
    assert(v.name.startsWith(world+'-'),'wrong realm')
    return v
  }
  async function camera(){
    const step=async(name,action)=>{
      await mark(name+'.tap')
      await id(action).tap()
    }
    await step('campaign','war-map')
    const board=id('war-board')
    await board.waitFor()
    await wait(380)
    const rect=async name=>{
      const {x,y,width}=await board.boundingBox()
      await mark(name,[x,y,width].map(fixed))
      return {x,y,width}
    }
    const start=await rect('near')
    const x=195,y=406,dx=start.x+start.width/2<195?110:-110
    const touch=(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[{x:x+dx*i/10,y,id:1}]})
    await touch('touchStart',0)
    for(let i=1;i<=10;i++)await touch('touchMove',i)
    await touch('touchEnd')
    await wait(80)
    const pan=await rect('pan')
    assert(Math.abs(pan.x-start.x)>35,'pan')
    const active=await accent(focus)
    await wait(160)
    await step('zoom','overview')
    await wait(340)
    const far=await rect('far')
    assert(far.width<pan.width*.7,'zoom')
    await step('home','islands')
    await map()
    const action=await mark('scale.tap')
    assert(action-active.at<active.duration,'field already ended')
    await id('attack').tap()
    await check('drop')
    await mark('scale.ready')
    await wait(760)
    await mark('scale.back')
    await button('Back').tap()
    await map()
    return {start:await mark('scale.return'),world:focus.world}
  }
  async function shortcuts(before){
    await id('back-map').tap()
    await map()
    const runs=[]
    for(const pause of [40,230,350,650]){
      for(const k of ['first-lock','attack']){
        await wait(820)
        const t=await mark(k)
        await id(k).tap()
        await id('lockpick').waitFor()
        await wait(pause)
        const exit=await mark('exit')
        await button('Back').tap()
        await map()
        const home=await mark('map')
        assert.equal(await id('plot-13').getAttribute('aria-pressed'),'true')
        runs.push({pause,k,t,exit,home})
      }
    }
    await wait(740)
    assert.deepEqual(await save(),before)
    assert.deepEqual(failed,[])
    const {voices,blocks,gaps,rate,streams,fault}=await p.evaluate(()=>{const {audio,...data}=window.dump();return data})
    assert(!fault&&ops.includes('hello')&&!streams.some(t=>t>=runs[0].t))
    assert.deepEqual(gaps,[])
    const logs=runs.map(({pause,k,t,exit,home})=>{
      const seq=voices.filter(v=>v.at>=t&&v.at<=home+.05&&v.kind==='effect')
      const a=seq.find(v=>v.name.startsWith('key-soft'))
      const d=seq.find(v=>v.name.startsWith('camera-dive'))
      const b=seq.find(v=>v.name.startsWith('key-dismiss'))
      assert(d&&b)
      const rms=(track,from,to)=>{
        const p=blocks.filter(row=>row.frame>=from*rate&&row.frame+128<=to*rate).map(row=>row.power[track]/128)
        return p.length&&Math.max(...p)>1e-12?fixed(10*Math.log10(p.reduce((x,y)=>x+y,0)/p.length)):null
      }
      const natural=d.at+d.duration,finished=Math.min(natural,d.stop??Infinity)
      const residual=blocks.filter(z=>z.frame>=(b.at+.05)*rate&&z.frame+128<=(b.at+.15)*rate)
      assert(residual.length>10)
      return {pause,k,source:seq.map(s=>s.name).join('/'),advance:a?fixed((d.at-a.at)*1000):null,
        earlyKey:rms(2,t,d.at+.07),earlyDive:rms(1,t,d.at+.07),returnMs:fixed((b.at-d.at)*1000),tailMs:fixed(Math.max(0,finished-b.at)*1000),
        tail:rms(1,b.at,b.at+.09),back:rms(2,b.at,b.at+.09),afterMap:rms(1,home,home+.09),
        naturalMs:fixed(1000*(natural-b.at)),releaseMs:d.stop==null?null:fixed(1000*(d.stop-d.request)),
        stopVsBack:d.stop==null?null:fixed(1000*(d.stop-b.at)),tau:d.ramps.at(-1)?.tau??null,
        after50:Math.max(...residual.map(z=>z.power[1])),rmsAfter50:rms(1,b.at+.05,b.at+.15)}
    })
    console.table(logs.map(({pause,k,source,naturalMs,stopVsBack,tail,back,after50})=>({pause,k,source,naturalMs,stopVsBack,tail,back,after50})))
    await writeFile(dir+'/shortcut.json',JSON.stringify({rate,gaps,before,logs},null,2)+'\n')
    assert.equal(logs.length,8)
    if(strict){
      for(const r of logs){
        assert.match(r.source,/^camera-dive-\d+\/key-dismiss-\d+$/)
        assert(r.earlyDive!=null&&r.back!=null)
        assert.equal(r.after50,0,'dive still audible 50–150 ms after Back')
        if(r.naturalMs>50)assert(r.stopVsBack!=null&&r.stopVsBack<=50&&r.tau>0&&r.tau<.02)
      }
      for(const k of ['first-lock','attack']){
        assert(logs.some(r=>r.k===k&&r.naturalMs>50),'no live interruption '+k)
        assert(logs.some(r=>r.k===k&&r.naturalMs<0),'no completed dive '+k)
      }
      console.log('Both entry paths passed early and late exits with no extra cues or residual dive.')
    }
    return
  }
  let focus
  try{
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await check('drop')
    await id('size-plus').tap()
    await id('drop').tap()
    await map()
    await button('Settings').tap()
    await id('toggle-score').tap()
    await p.waitForFunction(()=>document.querySelector('[data-testid=toggle-score]')?.getAttribute('aria-checked')==='false'&&window.meterReady?.())
    await wait(390)
    const before=await save()
    assert.equal(before.rounds,1)
    assert(!before.bridge&&!before.music&&before.ambience&&before.effects)
    if(shortcut)return await shortcuts(before)
    const unique=new Set()
    for(let i=0;i<6;i++){
      const x=await visit('hold'+i,i===0)
      unique.add(x.world)
      await accent(x)
      await wait(2580)
    }
    assert.equal(unique.size,6)
    console.log('Six distinct fields. Rapid changes, map camera and two local exits next.')
    for(let i=0;i<6;i++){await visit('quick'+i);await wait(670)}
    focus=await visit('focus')
    const returned=await camera()
    await accent(returned,27000)
    await wait(620)
    const next=await visit('switch')
    await accent(next)
    await wait(490)
    await mark('lock.tap')
    await id('first-lock').tap()
    await id('lockpick').waitFor()
    await mark('lock.ready')
    await wait(320)
    await mark('lock.back')
    await button('Back').tap()
    await map()
    await mark('lock.return')
    await wait(2000)
    await mark('end')
    await wait(150)
    assert.deepEqual(await save(),before)
    assert.deepEqual(failed,[])
    assert(ops.includes('hello'))
    return {before,ops,...await p.evaluate(()=>window.dump())}
  }catch(e){
    console.error({failed,ops,status:await p.evaluate(()=>({fault:window.fault,marks:window.dump?.().marks.slice(-4),recent:window.played?.slice(-3)})).catch(()=>null)})
    throw e
  }finally{await ctx.close()}
}

async function report({audio,blocks,marks,voices,zero,rate,gaps,fault,streams,...guest}){
  const at=key=>marks.find(m=>m.name===key).at
  const begin=at('hold0.tap'),rapid=at('quick0.tap'),end=at('end')
  assert(!fault,fault)
  assert.deepEqual(gaps,[])
  assert(!streams.some(t=>t>=begin),'media playback while music off')
  const pcm=Buffer.concat(audio.map(s=>Buffer.from(s,'base64')))
  assert.equal(pcm.length,blocks.length*2048*4)
  assert(zero<=begin&&zero+pcm.length/(4*rate)>=end)
  const frame=t=>Math.round((t-zero)*rate)
  const db=x=>x>0?fixed(10*Math.log10(x)):null
  const segments=[['realms',begin,rapid],['camera',rapid,end]]
  const clips=[]
  for(const [name,a,b] of segments){
    const wav=spawnSync('ffmpeg',['-v','error','-n','-f','s16le','-ar',String(rate),'-ac','2','-i','pipe:0',dir+'/'+name+'.wav'],
      {input:pcm.subarray(frame(a)*4,frame(b)*4)})
    assert.equal(wav.status,0,wav.stderr?.toString())
    const tail=v=>Math.min(v.at+(v.kind==='bed'?Infinity:v.duration),v.stop??Infinity)
    const selected=voices.filter(v=>v.at<b&&tail(v)>a)
    const stats=(start,finish)=>{
      const span=blocks.filter(z=>z.frame/rate>=start&&(z.frame+2048)/rate<=finish)
      assert(span.length)
      const rms=i=>db(span.reduce((sum,z)=>sum+z.power[i],0)/(2048*span.length))
      return {mix:rms(0),field:rms(1),bed:rms(2),peak:db(Math.max(...span.map(z=>z.peak))**2),
        lrMax:[0,1,2].map(i=>Math.max(...span.map(z=>z.diff[i])))}
    }
    const rel=t=>fixed(t-a)
    const clip={name,duration:rel(b),...stats(a,b),
      marks:marks.filter(m=>m.at>=a&&m.at<=b).map(m=>({...m,at:rel(m.at)})),
      voices:selected.map(v=>{
        const entry={...v,at:rel(v.at),gain:fixed(v.gain),duration:fixed(v.duration),
          ramps:v.ramps.map(r=>({...r,at:rel(r.at)}))}
        for(const key of ['request','stop','ended'])if(v[key]!=null)entry[key]=rel(v[key])
        if(v.kind==='field')entry.rms=stats(v.at,Math.min(tail(v),b))
        return entry
      })}
    clips.push(clip)
    console.log(name,clip.duration+'s',clip.voices.filter(v=>v.kind==='field').length,'fields',clip.lrMax,'max |L-R|')
  }
  const study=realms.flatMap((_,i)=>[schedule(i,false),schedule(i,true)])
  await writeFile(dir+'/report.json',JSON.stringify({guest,rate,gaps,study,clips},null,2)+'\n')
  assert.equal(clips[0].voices.filter(v=>v.kind==='field').length,6)
  assert.equal(clips[1].voices.filter(v=>v.kind==='field').length,3)
  for(const family of ['land-scale','land-lockpick','sky','camera-dive'])
    assert(clips[1].voices.some(v=>v.name.startsWith(family+'-')),family)
  assert(clips.every(c=>c.peak!=null&&c.peak<0&&c.bed!=null&&c.field!=null))
  console.log('Verified both recordings with zero gaps and no further rounds.')
}

await mkdir(dir,{recursive:true})
console.log(dir)
const browser=await chromium.launch({channel:'chromium'})
try{
  const data=await run(browser)
  if(!shortcut)await report(data)
}finally{await browser.close()}
