// Live guest challenges. Observe the app's output and the pencil gain separately.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {line,solveLine} from '../packages/game-core/line.ts'
import {probe} from './playback-probe.mjs'

const [port,mode,filter,...other]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Pass a numeric loopback port')
assert(['--before','--strict'].includes(mode)&&!other.length)
const cases=['line-result','perfect-result','perfect-fast','line-fast','perfect-paced','line-paced',
  'perfect-drag','line-drag','perfect-advance',
  'line-restore','perfect-pending','line-pending']
assert(!filter||cases.includes(filter))
const base='http://127.0.0.1:'+port+'/'
const root='.cache/quality/nabke/stroke-exit/'+port+mode.slice(1)+'-'+Date.now()
const block=512
const round=n=>Math.round(n*1000)/1000
const db=n=>n>0?round(10*Math.log10(n)):null

// Observe the existing context. Never bind a media element or route sound to a second destination.
function monitor(block){
  const routes=new WeakMap(),starts=new WeakMap(),pending=new WeakSet()
  const events=[],chunks=[],issues=[]
  let ac,buses,origin,view=''
  const note=(kind,data={})=>events.push({kind,at:ac?.currentTime,ms:performance.now(),...data})
  window.mark=k=>note(k)
  window.trace=()=>({events,issues,origin,rate:ac?.sampleRate,blocks:chunks.length})
  window.pcm=(i,n)=>chunks.slice(i,n).map(x=>btoa(String.fromCharCode(...new Uint8Array(x.buffer))))
  function check(){
    const has=k=>document.querySelector('[data-testid="'+k+'"]')
    const next=has('results')?'results':has('perfect-craft-score')?'reveal':has('angle-pad')?'angle':
      has('circle-pad')?'circle':has('line-board')?'grid':has('tab-Play')?'menu':''
    if(next&&view!==next){view=next;note(next)}
  }
  new MutationObserver(check).observe(document,{childList:true,subtree:true})
  addEventListener('pointerdown',e=>{
    if(e.isTrusted)note('press',{id:e.target.closest('[data-testid],[aria-label="Back"]')?.getAttribute('data-testid')||'Back'})
  },true)
  const fetch=window.fetch,bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  window.fetch=function(input,...args){
    if(String(input?.url??input).includes('/line-draws-'))note('requested')
    return fetch.call(this,input,...args)
  }
  Response.prototype.arrayBuffer=async function(...args){
    const value=await bytes.apply(this,args)
    if(this.url.includes('/line-draws-'))pending.add(value)
    return value
  }
  AudioContext.prototype.decodeAudioData=async function(b,...args){
    const pencil=pending.has(b)
    const pcm=await decode.call(this,b,...args)
    if(pencil)note('decoded')
    return pcm
  }
  const wire=AudioNode.prototype.connect
  async function attach(ctx){
    ac=ctx
    buses=[ac.createGain(),ac.createGain()]
    // A 1-sample ramp on the render clock detects skipped or duplicated quanta.
    const js=`registerProcessor('stroke',class extends AudioWorkletProcessor {
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
      count=0; sign=1; seq=0; n=0; bad=0
      process([mix,pen],_,{clock}){
        if(!this.armed){
          if(clock.length!==128||Math.round(clock[127])!==127)return true
          this.armed=true
        }
        if(!this.n)this.pcm=new Int16Array(${4*block})
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.count)this.bad++
          this.count+=this.sign
          if(this.count===131072||!this.count)this.sign*=-1
          for(const bus of [mix,pen])for(let c=0;c<2;c++){
            const x=bus[c]?.[i]??0
            if(!Number.isFinite(x)||Math.abs(x)>=1)this.bad++
            this.pcm[this.n++]=Math.round(x*32767)
          }
        }
        if(this.n===this.pcm.length){
          this.port.postMessage({i:this.seq++,bad:this.bad,pcm:this.pcm},[this.pcm.buffer])
          this.n=0
        }
        return true
      }
    })`
    const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
    const sink=new AudioWorkletNode(ac,'stroke',{numberOfInputs:2,numberOfOutputs:0,
      channelCount:2,channelCountMode:'explicit'})
    sink.port.onmessage=({data:{i,bad,pcm}})=>{
      if((i!==chunks.length||bad)&&!issues.length)issues.push('audio continuity or overload at '+i)
      chunks.push(pcm)
    }
    buses.forEach((bus,k)=>wire.call(bus,sink,0,k))
    const clock=sink.parameters.get('clock')
    origin=(Math.ceil(ac.currentTime*ac.sampleRate/128)+8)*128
    clock.setValueAtTime(0,origin/ac.sampleRate)
    for(let i=1;i<=20;i++)clock.linearRampToValueAtTime(i%2?131072:0,(origin+131072*i)/ac.sampleRate)
  }
  AudioNode.prototype.connect=function(dest,...args){
    const r=wire.call(this,dest,...args)
    routes.set(this,dest)
    if(dest===this.context.destination){
      if(!ac)attach(this.context).catch(e=>issues.push(e.message))
      if(this.context!==ac)issues.push('second context')
      else wire.call(this,buses[0])
    }
    return r
  }
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop
  AudioBufferSourceNode.prototype.start=function(...args){
    const r=start.apply(this,args)
    const {name,rate,level}=window.played.at(-1)
    const pen=name.startsWith('line-draws-')
    if(pen){
      let node=this
      while(routes.has(node)&&routes.get(node)!==ac.destination)node=routes.get(node)
      if(routes.get(node)!==ac.destination)issues.push('lost pencil path')
      else wire.call(node,buses[1])
    }
    note('start',{name,rate,level})
    if(pen){
      starts.set(this,name)
      this.addEventListener('ended',()=>note('ended',{name}))
    }
    return r
  }
  AudioBufferSourceNode.prototype.stop=function(...args){
    if(starts.has(this))note('stop',{name:starts.get(this),until:args[0]??ac.currentTime})
    return stop.apply(this,args)
  }
}

function wave(pcm,rate){
  const h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16)
  h.writeUInt16LE(1,20);h.writeUInt16LE(2,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*4,28)
  h.writeUInt16LE(4,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40)
  return Buffer.concat([h,pcm])
}

async function capture(p,path){
  const trace=await p.evaluate(()=>window.trace())
  const {rate,origin,blocks,events}=trace
  const pages=[]
  for(let i=0;i<blocks;i+=240){
    const parts=await p.evaluate(i=>window.pcm(i,i+240),i)
    for(const b of parts.slice(0,blocks-i))pages.push(Buffer.from(b,'base64'))
  }
  const data=Buffer.concat(pages)
  const mix=Buffer.alloc(data.length/2),pen=Buffer.alloc(data.length/2)
  assert.equal(data.length,blocks*block*8)
  for(let i=0;i<data.length;i+=8){
    mix.writeInt32LE(data.readInt32LE(i),i/2)
    pen.writeInt32LE(data.readInt32LE(i+4),i/2)
  }
  for(const e of events)for(const k of ['at','until'])if(e[k]!=null)e[k]=Math.round(e[k]*rate)-origin
  await Promise.all([writeFile(path+'/trace.json',JSON.stringify(trace,null,2)),
    writeFile(path+'/mix.wav',wave(mix,rate)),writeFile(path+'/pencil.wav',wave(pen,rate))])
  return {trace,mix,pen}
}

async function play(browser,name,path){
  const [game,action]=name.split('-'),perfect=game==='perfect'
  const pending=action==='pending',result=action==='result'
  const seed=perfect?(result?37:31):25
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    locale:'en-US',serviceWorkers:'block'})
  const errors=[]
  const p=await ctx.newPage()
  p.setDefaultTimeout(5500)
  p.on('pageerror',e=>errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>{errors.push('websocket');s.close()})
  await ctx.route('**/*',async r=>{
    const url=r.request().url()
    if(!url.startsWith(base)){errors.push('blocked route');return r.abort()}
    if(pending&&url.includes('/line-draws-')){
      // A cold asset may arrive after Back but before the 240 ms discard deadline.
      await p.waitForFunction(()=>document.querySelector('[data-testid=tab-Play]')!=null,
        undefined,{polling:4,timeout:750}).catch(()=>errors.push('late exit'))
      await p.evaluate(()=>window.mark('released'))
    }
    return r.continue()
  })
  await p.addInitScript({content:'('+probe.toString()+')();('+monitor.toString()+')('+block+')'})
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
  const mark=k=>p.evaluate(k=>window.mark(k),k)
  const center=async el=>{
    const b=await el.boundingBox()
    return [b.x+b.width*.5,b.y+b.height*.5]
  }
  const wait=ms=>p.waitForTimeout(ms)
  const back=perfect?id('perfect').getByRole('button',{name:'Back',exact:true}):id('line-exit')
  const history=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')||'null')?.save?.rounds??0)
  try{
    await p.goto(base+'?game='+game+'&mode=endless&difficulty='+(perfect?'medium':'easy')+'&locale=en&seed='+seed)
    await back.waitFor()
    await id(perfect?(result?'angle-pad':'circle-pad'):'line-board').waitFor()
    await p.touchscreen.tap(193,38)
    await p.waitForFunction(()=>window.trace().blocks>28)
    await mark('intro')
    const rounds=await history()
    const out=await center(back)
    if(perfect){
      const advance=async()=>{
        await tap('perfect-cta')
        await id('perfect-craft-score').waitFor()
        await tap('perfect-cta')
      }
      if(result){
        await tap('angle-inc');await advance()
        await id('color-target').waitFor();await tap('perfect-cta')
        await tap('slider-hue-plus');await advance()
        await id('circle-pad').waitFor()
      }
      await wait(240)
      const b=await id('circle-pad').boundingBox()
      const y=b.y+.5*b.height
      await p.mouse.move(b.x+.05*b.width,y)
      await mark('draw')
      await p.mouse.down()
      if(action==='drag'){
        for(let i=1;i<=16;i++){
          await wait(63)
          await p.mouse.move(b.x+(.05+.9*i/16)*b.width,y)
        }
      }else await p.mouse.move(b.x+.95*b.width,y,{steps:pending?3:12})
      await p.mouse.up()
      if(!pending){
        await id('perfect-craft-score').waitFor()
        assert(Number(await id('perfect-craft-score').innerText())<60,'expected a miss')
      }
    }else{
      const round=line.generate(seed,'easy','en','endless'),cells=solveLine(round)
      const move=async i=>{
        const d=cells[i]-cells[i-1]
        await p.keyboard.press('Arrow'+({1:'Right','-1':'Left',[round.cols]:'Down',[-round.cols]:'Up'})[d])
      }
      await wait(250)
      const b=await id('line-board').locator('canvas').first().boundingBox()
      const xy=i=>[b.x+(cells[i]%round.cols+.5)*b.width/round.cols,
        b.y+(Math.floor(cells[i]/round.cols)+.5)*b.height/round.cols]
      await mark('draw')
      if(action==='fast'||action==='paced'){
        // Keep the finger down only until the pencil starts. A cold tap followed by
        // Back can legitimately cancel the load instead, tested in line-pending.
        const cdp=await ctx.newCDPSession(p)
        const [x,y]=xy(1)
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
        await p.waitForFunction(()=>window.trace().events.some(e=>e.kind==='start'&&
          e.name.startsWith('line-draws-')),undefined,{polling:4,timeout:550})
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      }else if(action==='drag'){
        await p.mouse.move(...xy(0))
        await p.mouse.down()
        for(let i=1;i<=5;i++){await wait(164);await p.mouse.move(...xy(i),{steps:3})}
        await p.mouse.up()
      }else await p.touchscreen.tap(...xy(1))
      if(result||action==='restore'){
        const n=result?cells.length:5
        for(let i=2;i<n;i++){await wait(84);await move(i)}
        if(action==='restore'){
          await tap('line-clear');await wait(360)
          await mark('restore');await tap('line-undo')
        }
      }
    }
    if(action==='paced'){await mark('lift');await wait(1150)}
    if(action==='advance'){
      await tap('perfect-cta')
      await id('angle-pad').waitFor()
      await wait(1150)
    }else if(result){
      if(perfect)await tap('perfect-cta')
      await id('results').waitFor()
      await wait(1100)
      assert(Number(await id('result-score').first().innerText())>0,'fixture must earn a nonzero score')
      await tap('retry');await back.waitFor()
      await mark('replay')
      await wait(130)
    }
    await mark('quit')
    await p.touchscreen.tap(...(result?await center(back):out))
    await id('tab-Play').waitFor()
    await back.waitFor({state:'hidden'})
    if(action==='fast'){
      await tap('tab-Hero')
      await id('tab-Hero').and(p.locator('[aria-pressed=true]')).waitFor()
      await mark('hero')
    }
    await wait(1250)
    const save=await capture(p,path)
    assert.equal(await history(),rounds+Number(result),'unexpected progress')
    assert.deepEqual(errors,[])
    return save
  }finally{await ctx.close()}
}

function analyze(name,{trace,mix,pen}){
  const {rate,events,issues,blocks}=trace
  assert.deepEqual(issues,[])
  const [game,action]=name.split('-')
  const pending=action==='pending',result=action==='result'
  const select=(kind,t=0)=>events.find(e=>e.kind===kind&&e.at>=t)
  const draw=select('draw'),quit=select('quit')
  const menu=select('menu',quit.at)
  const edge=action==='advance'?select('angle',draw.at):result?select('results',draw.at):menu
  const starts=events.filter(e=>e.kind==='start')
  const strokes=starts.filter(e=>e.name.startsWith('line-draws-'))
  const landings=starts.filter(e=>e.name.startsWith('score-lands-'))
  const verdict=starts.findLast(e=>/^(miss|great-hit|good-hit)-/.test(e.name)&&e.at<=edge.at)
  const retry=events.find(e=>e.kind==='press'&&e.id==='retry'&&e.at>=edge.at)
  const leave=starts.filter(e=>e.at>=quit.at&&e.at<=menu.at+.25*rate&&/^(key-|back-|button-)/.test(e.name))
  assert.ok(select('intro')&&draw.at<edge.at&&menu.at>quit.at)
  assert.ok(blocks*block>menu.at+rate,'incomplete post-exit recording')
  assert.ok(starts.some(e=>e.name.startsWith('land-'+game+'-')),'missing game intro')
  assert.ok(starts.some(e=>e.at>=quit.at&&e.name.startsWith('sky-')),'missing menu bed')
  assert.ok(leave.length,'missing Back response')
  if(action==='fast')assert(select('hero',menu.at))
  if(game==='perfect'&&!pending)assert(verdict?.name.startsWith('miss-'),'missing pencil verdict')
  if(action==='restore'){
    const at=select('restore').at
    assert(strokes.some(e=>e.at>=at)||select('decoded',at),'restore never requested a stroke')
  }
  if(result){
    assert(retry&&select('replay',retry.at),'missing replay')
    assert(landings.length,'missing landing')
    if(game==='line'){
      assert(verdict?.name.startsWith('great-hit-'),'missing solve chime')
      assert.equal(starts.filter(e=>e.name.startsWith('great-hit-')).length,1,'solve chime count')
    }
  }
  const request=select('requested',draw.at),ready=select('decoded',edge.at)
  if(pending){
    const released=select('released',edge.at)
    assert(request&&request.ms<edge.ms,'no in-flight stroke on exit')
    assert(released&&released.ms>=edge.ms&&ready?.ms>=released.ms,'held asset must decode after the menu')
    assert(ready.ms-request.ms<235,'decode reached the generic timeout')
  }
  function level(low,high){
    let sum=0,rest=0,last=null,peak=0
    const start=Math.max(0,Math.round(low)),end=Math.min(blocks*block,Math.round(high))
    assert(end>start)
    for(let i=start;i<end;i++)for(let c=0;c<2;c++){
      const off=4*i+2*c,a=pen.readInt16LE(off)/32767,b=mix.readInt16LE(off)/32767
      sum+=a*a;rest+=(b-a)**2
      if(a)last=i
      peak=Math.max(peak,Math.abs(a))
    }
    return {pencil:db(sum/(2*(end-start))),rest:db(rest/(2*(end-start))),peak:db(peak*peak),
      lastMs:last==null?null:round(1000*(last-edge.at)/rate)}
  }
  const before=level(draw.at,edge.at)
  const tail=level(edge.at+.06*rate,blocks*block)
  const late=strokes.filter(e=>e.at>=edge.at)
  const row={name,to:edge.kind,edge:round(edge.at/rate),menu:round(menu.at/rate),cue:strokes.at(-1)?.name,
    verdict:verdict?.name,back:leave[0].name,starts:strokes.length,late:late.length,
    before,tail,afterDismiss:level(edge.at+.22*rate,edge.at+.52*rate),
    lastMs:level(edge.at,blocks*block).lastMs,
    landings:landings.map(e=>round(e.at/rate)),
    onResults:result?landings.filter(e=>e.at>=edge.at&&e.at<retry.at).length:0,
    decodeAfterMenuMs:pending?round(ready.ms-edge.ms):undefined}
  if(!pending)assert(strokes.length&&before.peak!=null,'silent drawing')
  if(action==='drag')assert(strokes.length>=2&&edge.at-draw.at>.8*rate,'short drag')
  if(action==='fast'){
    assert((edge.at-draw.at)/rate<.6,'slow exit')
    assert(strokes.some(e=>e.at>=draw.at&&e.at<quit.at),'expected live drawing before exit')
  }
  if(action==='paced'){
    assert((edge.at-draw.at)/rate>1.1,'short control')
    row.afterLift=level(select('lift').at+.2*rate,quit.at)
  }
  return row
}

const browser=await chromium.launch({args:['--autoplay-policy=user-gesture-required']})
const reports=[]
console.log(root)
try{
  for(const name of cases){
    if(filter&&name!==filter)continue
    const path=root+'/'+name
    await mkdir(path,{recursive:true})
    try{
      const row=analyze(name,await play(browser,name,path))
      reports.push(row)
      console.log(name,row.cue??'pending',row.to,row.edge,'last ms after',row.lastMs,'late starts',row.late,'landings',row.landings)
    }catch(e){
      console.error(name,e.message.slice(0,270),e.stack.split('\n').find(s=>s.includes('stroke-exit.mjs:'))?.split('stroke-exit.mjs:')[1])
      process.exitCode=1
    }
  }
}finally{await browser.close()}
await writeFile(root+'/summary.json',JSON.stringify(reports,null,2))
assert.equal(reports.length,filter?1:cases.length,'incomplete cases')
for(const row of reports){
  const leak=row.tail.peak!==null||row.late>0
  if(mode==='--strict'){
    assert(!leak,row.name+' drawing crossed '+row.to)
    if(row.name.endsWith('-pending'))assert.equal(row.starts,0,row.name+' activated a cancelled stroke')
    if(row.afterLift)assert.equal(row.afterLift.peak,null,row.name+' drawing continued after lift')
    if(row.to==='results'){
      assert.equal(row.landings.length,1,row.name+' should land once')
      assert.equal(row.onResults,1,row.name+' should land on Results')
    }
  }
  else if(row.name.endsWith('-fast'))assert(leak,row.name+' did not reproduce')
  else if(row.name.endsWith('-pending'))assert(row.late>0,row.name+' did not start after Back')
  if(row.name.endsWith('-paced')||row.name==='line-result')assert(!leak,row.name+' control failed')
}
