// Loopback guest challenges. Tap the running game's existing Web Audio graph.
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {top, topTurns} from '../packages/game-core/top.ts'
import {generate} from '../packages/game-core/perfect.ts'
import {probe} from './playback-probe.mjs'

const args=process.argv.slice(2)
const strict=args.includes('--strict')
const [port='8542',filter='']=args.filter(arg=>arg!=='--strict')
assert(['','top','perfect','top-fast','top-paced','perfect-fast','perfect-paced'].includes(filter))
assert.match(port,/^[1-9]\d{0,4}$/)
assert.ok(+port<=65535)
const origin='http://127.0.0.1:'+port+'/'
const out='.cache/quality/nabke/craft-mix/'+port+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)

function monitor(){
  const wire=AudioNode.prototype.connect
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop
  const play=HTMLMediaElement.prototype.play
  const linked=new Set(),media=new Set(),records=[],times=[],live=new WeakMap()
  const chunks=[],discontinuities=[]
  let ctx,bus,zero,expected,missing=0,length=0,armed=false
  const now=()=>ctx?.currentTime
  const mark=id=>times.push({id,at:now()})
  window.label=mark
  addEventListener('pointerdown',e=>{
    const id=e.target.closest('[data-testid], [aria-label="Back"]')
    mark('tap.'+(id?.dataset.testid||id?.getAttribute('aria-label')||'?'))
  },true)
  function attach(el){
    if(!ctx||linked.has(el))return
    linked.add(el)
    const src=ctx.createMediaElementSource(el)
    wire.call(src,ctx.destination)
    wire.call(src,bus)
  }
  HTMLMediaElement.prototype.play=function(...args){
    media.add(this);attach(this)
    return play.apply(this,args)
  }
  async function open(ac){
    ctx=ac
    bus=ac.createGain()
    for(const el of media)attach(el)
    const js=`
    class Stereo extends AudioWorkletProcessor{
      n=0
      seq=0
      process([x]){
        if(!this.n){
          this.block=new Float32Array(4096)
          this.frame=currentFrame
        }
        for(let i=0;i<128;i++){
          this.block[this.n++]=x[0]?.[i]||0
          this.block[this.n++]=x[1]?.[i]||0
        }
        if(this.n===4096){
          this.port.postMessage({seq:this.seq++,frame:this.frame,block:this.block},[this.block.buffer])
          this.n=0
        }
        return true
      }
    }
    registerProcessor('stereo',Stereo)`
    const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
    const meter=new AudioWorkletNode(ac,'stereo',{channelCount:2,channelCountMode:'explicit'})
    meter.port.onmessage=({data:{seq,frame,block}})=>{
      if(!armed)return
      zero??=frame
      expected??=seq
      if(seq!==expected||block.length!==4096)missing++
      expected=seq+1
      // Chromium occasionally labels a quantum one callback early and
      // corrects itself at the next block. Preserve raw PCM and report it.
      const offset=frame-zero-length/2
      if(offset)discontinuities.push({at:(frame-zero)/ac.sampleRate,frames:offset})
      length+=block.length;chunks.push(block)
    }
    wire.call(bus,meter)
    wire.call(meter,ac.destination) // worklet output is silent
    window.arm=()=>{armed=true}
    window.recording=()=>chunks.length>0
  }
  AudioNode.prototype.connect=function(dest,...args){
    const result=wire.call(this,dest,...args)
    if(dest===this.context.destination){
      if(!ctx)open(this.context).catch(e=>window.captureError=String(e))
      if(this.context===ctx)wire.call(this,bus)
      else window.captureError='multiple audio contexts'
    }
    return result
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    const at=now()
    const result=start.apply(this,args)
    const info=window.played.at(-1)
    const rec={name:info.name,rate:info.rate,gain:info.level,loop:this.loop,at,
      duration:this.buffer.duration/this.playbackRate.value}
    records.push(rec)
    live.set(this,rec)
    this.addEventListener('ended',()=>rec.ended=now())
    return result
  }
  AudioBufferSourceNode.prototype.stop=function(t){
    const r=live.get(this)
    if(r){r.stopRequest=now();r.stop=t||now()}
    return stop.apply(this,arguments)
  }
  window.take=()=>{
    if(window.captureError)throw Error(window.captureError)
    const pcm=new Float32Array(length)
    chunks.forEach((c,i)=>pcm.set(c,i*4096))
    const bytes=new Uint8Array(pcm.buffer)
    let data=''
    for(let i=0;i<bytes.length;i+=30000)data+=btoa(String.fromCharCode(...bytes.subarray(i,i+30000)))
    return {data,discontinuities,rate:ctx.sampleRate,zero:zero/ctx.sampleRate,missing,records,times,
      music:[...media].map(el=>({active:!el.paused,t:el.currentTime,gain:el.volume}))}
  }
}

function wave(samples,rate){
  const b=Buffer.alloc(44+samples.length*2)
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16)
  b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*4,28)
  b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40)
  for(let i=0;i<samples.length;i++)b.writeInt16LE(Math.round(32767*Math.max(-1,Math.min(1,samples[i]))),44+2*i)
  return b
}
const round=x=>Math.round(1000*x)/1000
const db=x=>round(20*Math.log10(Math.max(x,1e-9)))
async function save(p,name){
  const {data,discontinuities,rate,zero,missing,records,times,music}=await p.evaluate(()=>window.take())
  const bytes=Buffer.from(data,'base64')
  const pcm=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4)
  const length=round(pcm.length/2/rate)
  const t=x=>round(x-zero)
  for(const e of times)e.at=t(e.at)
  for(const r of records){
    for(const k of ['at','ended','stop','stopRequest'])if(r[k]!=null)r[k]=t(r[k])
    r.until=round(Math.min(r.stop??Infinity,r.loop?Infinity:r.at+r.duration,length))
    r.duration=round(r.duration)
    r.gain=round(r.gain);r.rate=round(r.rate)
  }
  const peakFlow=(lo,hi)=>{
    const a=Math.max(0,Math.round(rate*lo)*2),end=Math.min(pcm.length,Math.round(rate*hi)*2)
    const size=Math.round(rate*.05)*2
    let peak=0,power=0,hot=0,at=0,win=0
    for(let i=a;i<end;i++){
      peak=Math.max(peak,Math.abs(pcm[i]))
      const square=pcm[i]*pcm[i]
      power+=square;win+=square
      if(i>=a+size)win-=pcm[i-size]*pcm[i-size]
      if(win>hot){hot=win;at=round((i+1-size)/rate/2)}
    }
    return {peak:db(peak),rms:db(Math.sqrt(power/Math.max(1,end-a))),max50:db(Math.sqrt(hot/size)),hotAt:at}
  }
  const sections=times.filter(e=>!e.id.startsWith('tap.'))
  const spans=sections.map(({id,at},i)=>{
    const end=sections[i+1]?.at??length
    const voices=records.filter(r=>!r.loop&&r.until>at&&r.at<end)
    const active=[at,...voices.map(r=>Math.max(at,r.at))].map(time=>{
      const playing=voices.filter(r=>r.at<=time&&r.until>time)
      return {time,count:playing.length,names:playing.map(r=>r.name)}
    }).sort((a,b)=>b.count-a.count)[0]
    return {id,at,end,...peakFlow(at,end),active}
  })
  const summary={rate,length,missing,discontinuities,music,overall:peakFlow(0,length),spans,times,records}
  await writeFile(out+'/'+name+'.wav',wave(pcm,rate))
  await writeFile(out+'/'+name+'.json',JSON.stringify(summary,null,2))
  console.log(name,length+'s',summary.overall,spans.map(s=>[s.id,s.at,s.active.count,s.max50]))
  assert.equal(missing,0,'worklet lost a PCM block')
  assert.ok(discontinuities.every((d,i,a)=>Math.abs(d.frames)<=128&&d.at<length-.05&&
    (!i||d.at-a[i-1].at>.06)),JSON.stringify(discontinuities))
  assert.ok(records.length&&records.every(r=>r.name&&r.name!=='?'))
  assert.ok(summary.overall.peak<0&&summary.overall.peak>-60)
  return summary
}

async function session(browser,game,fast){
  const name=game+'-'+(fast?'fast':'paced')
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    locale:'en-US',serviceWorkers:'block',deviceScaleFactor:1})
  const errors=[]
  await ctx.route('**/*',r=>{
    if(!r.request().url().startsWith(origin)){errors.push('external request blocked');return r.abort()}
    return r.continue()
  })
  await ctx.routeWebSocket('**/*',s=>{errors.push('unexpected websocket');s.close()})
  const p=await ctx.newPage()
  p.setDefaultTimeout(6500)
  p.on('pageerror',err=>errors.push(err.message))
  // One script orders both wrappers without changing the native context.
  const init='('+probe.toString()+')();('+monitor.toString()+')()'
  await p.addInitScript({content:init})
  const mark=n=>p.evaluate(id=>window.label(id),n)
  const id=n=>p.getByTestId(n)
  const tap=async n=>id(n).tap()
  const wait=ms=>p.waitForTimeout(ms)
  const point=async(n,x,y=.5)=>{
    const b=await id(n).boundingBox()
    await p.touchscreen.tap(b.x+x*b.width,b.y+y*b.height)
  }
  const seed=game==='top'?25:127
  try{
    await p.goto(origin+'?game='+game+'&mode=endless&seed='+seed+'&locale=en&difficulty=medium')
    await id(game==='top'?'top-left':'angle-inc').waitFor()
    await p.touchscreen.tap(193,38)
    await p.waitForFunction(()=>window.captureError||!!window.arm)
    await wait(320)
    await p.evaluate(()=>window.arm())
    await p.waitForFunction(()=>window.captureError||window.recording?.())
    assert.equal(await p.evaluate(()=>window.captureError),undefined)
    await wait(620)
    if(game==='top'){
      const turns=topTurns(top.generate(seed,'medium','en','endless'))
      await mark('correct')
      for(let i=0;i<=6;i++){
        if(i===6)await mark('miss')
        await tap(turns[i].winner^(i===6)?'top-right':'top-left')
        await id('top-next').waitFor()
        assert.equal(Number(await id('top-score').innerText()),Math.min(i+1,6)*10)
        if(!fast)await wait(530)
        await tap('top-next')
        await id('top-next').waitFor({state:'hidden'})
        if(!fast&&i<6)await wait(530)
      }
    }else{
      const [angle,color]=generate(seed,'medium','en','endless').tests
      const cta=()=>tap('perfect-cta')
      const advance=async()=>{
        await id('perfect-craft-score').waitFor()
        if(!fast)await wait(740)
        await cta()
        await id('perfect-craft-score').waitFor({state:'hidden'})
        if(!fast)await wait(420)
      }
      await mark('angle')
      const a=(angle.playerBaseDeg+angle.targetDeg-8)*Math.PI/180
      await point('angle-pad',.5+.35*Math.cos(a),.5-.35*Math.sin(a))
      for(let i=0;i<8;i++){
        await wait(fast?63:255)
        await tap('angle-inc')
      }
      const v=Number(await id('angle-pad').getAttribute('aria-valuenow'))
      assert.ok(Math.abs(v-angle.targetDeg)<3,'adjusted angle '+v)
      if(!fast)await wait(380)
      await mark('angle-lock')
      await cta();await advance()
      await id('color-target').waitFor()
      await mark('color')
      await cta()
      await id('slider-hue').waitFor()
      const {h,s,l}=color.target
      for(const [slider,x] of [['hue',(h-3)/360],['sat',s/100],['light',(l-10)/82]]){
        await wait(fast?85:435)
        await point('slider-'+slider,x)
      }
      for(let i=0;i<3;i++){
        await wait(fast?63:240)
        await tap('slider-hue-plus')
      }
      if(!fast)await wait(400)
      await mark('color-lock');await cta();await advance()
      await id('stopwatch-touch').waitFor()
      await mark('start-watch')
      await cta()
      await wait(6950)
      await mark('stop-watch')
      await cta()
      await advance()
    }
    await id('results').waitFor()
    await mark('results')
    await id('retry').waitFor()
    await wait(1200)
    await mark('again')
    await tap('retry')
    const back=game==='top'?id('top-back'):id('perfect').getByRole('button',{name:'Back',exact:true})
    await back.waitFor()
    await wait(480)
    await mark('replay')
    if(game==='top')await tap('top-left')
    else if(await id('angle-inc').isVisible()){
      await tap('angle-inc');await tap('perfect-cta')
    }else if(await id('stopwatch-touch').isVisible()||await id('color-target').isVisible())await tap('perfect-cta')
    else{
      const tile=p.locator('[data-testid=circle-pad],[data-testid=slice-pad]').first()
      const b=await tile.boundingBox()
      await p.mouse.move(b.x+.05*b.width,b.y+.5*b.height)
      await p.mouse.down()
      await p.mouse.move(b.x+.95*b.width,b.y+.5*b.height,{steps:7})
      await p.mouse.up()
    }
    if(!fast)await wait(900)
    await mark('exit')
    await back.tap()
    await back.waitFor({state:'hidden'})
    await id('tab-Play').waitFor()
    await mark('out')
    await wait(1940)
    const summary=await save(p,name)
    const cues=label=>summary.records.filter(r=>r.name.startsWith(label+'-'))
    const exitTime=summary.times.find(e=>e.id==='out').at
    const gameBed=cues('land-'+game)
    assert.ok(gameBed.length>=2&&gameBed.every(r=>r.stopRequest!=null&&r.until<=exitTime+.24))
    const againTime=summary.times.find(e=>e.id==='again').at
    const count=label=>cues(label).filter(r=>r.at<againTime).length
    if(game==='top'){
      assert.equal(count('good-hit'),6)
      assert.equal(count('miss'),1)
    }else{
      assert.ok(count('great-hit')>=2)
      assert.ok(count('dial-turn')>=2)
    }
    if(strict){
      const first=summary.records.filter(r=>!r.loop&&r.at<againTime)
      const verdicts=first.filter(r=>/^(great-hit|good-hit|miss)-/.test(r.name))
      const retired=summary.records.filter(r=>/^(great-hit|good-hit|miss|dial-locks)-/.test(r.name))
      assert.equal(count('score-lands'),1,'one counter landing per result')
      assert.ok(retired.every(r=>r.until<=exitTime+.05),'round feedback leaked into menu')
      assert.ok(verdicts.every((r,i)=>!i||verdicts[i-1].until<=r.at+.05),'overlapping verdicts')
      assert.ok(summary.overall.peak<0,'clipped output')
      if(game==='top'){
        assert.ok(!first.some(r=>r.name.startsWith('button-')&&verdicts.some(v=>r.at>=v.at&&r.at<v.at+.16)),'Next masked a pick')
      }else{
        const watch=generate(seed,'medium','en','endless').tests[2]
        assert.equal(watch.kind,'stopwatch')
        assert.equal(count('dial-turn'),Math.ceil(watch.hideAfterMs/1000)-1,'ticks while hidden')
        const watchStart=summary.times.find(e=>e.id==='start-watch').at
        const ticks=first.filter(r=>r.name.startsWith('dial-turn-'))
        assert.ok(ticks.every(r=>r.at<watchStart+watch.hideAfterMs/1000),'hidden watch tick')
        assert.equal(verdicts.length,3,'one verdict per test')
        const span=summary.spans.find(s=>s.id==='angle')
        const nudges=first.filter(r=>r.name.startsWith('button-')&&r.at>=span.at&&r.at<span.end)
        assert.ok(nudges.length&&nudges.every(r=>r.gain<.25),'loud nudges')
      }
    }
    assert.ok(!summary.records.some(r=>!r.loop&&r.at>exitTime+.25),'late new feedback')
    console.log('exiting',name,'past menu',summary.records.filter(r=>!r.loop&&r.until>exitTime)
      .map(r=>[r.name,Math.round((r.until-exitTime)*1000)]),'ms, single-quantum offsets',summary.discontinuities.length)
    assert.ok(summary.music.some(x=>x.active&&x.t>0))
    assert.deepEqual(errors,[])
  }catch(e){
    console.error(name,errors,(await p.locator('body').innerText()).slice(0,400),await p.evaluate(()=>window.captureError))
    throw e
  }finally{await ctx.close()}
}

const browser=await chromium.launch({channel:'chromium'})
try{
  for(const game of ['top','perfect'])for(const fast of [true,false]){
    if(filter&&!(game+'-'+(fast?'fast':'paced')).includes(filter))continue
    try{await session(browser,game,fast)}catch(e){console.error(e);process.exitCode=1}
  }
}finally{await browser.close()}
