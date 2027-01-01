// Daylight guests on a numeric loopback host. Never seek the theme or bind a second player.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'

const realms=['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']
const args=process.argv.slice(2)
const [port,realm,theme,reference,...extra]=args.filter(x=>!x.startsWith('--'))
const section=args.filter(x=>/^--section=\d+(\.\d+)?$/.test(x))
const flags=args.filter(x=>x.startsWith('--')&&!section.includes(x))
const offset=section.length?Number(section[0].slice(10))-55:0
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Numeric loopback port required')
assert(!extra.length&&realms.includes(realm)&&/^[a-z][a-z0-9-]+$/.test(theme??''),'Pass realm and music basename')
assert(flags.length===0||flags.length===1&&['--desktop','--mobile'].includes(flags[0]))
const short=theme===realm,world=realms.indexOf(realm),root='.cache/quality/nabke/realm-listen/'
assert(!section.length||!short&&section.length===1&&offset>=-25&&offset<=150,'Set the long section start between 30 and 205 seconds')
assert(!reference||!short&&/^\d{1,5}-\d{13}$/.test(reference),'Use only the printed baseline folder name')
const base='http://127.0.0.1:'+port+'/',run=root+port+'-'+Date.now()
const round=x=>Math.round(x*1000)/1000
const save=(path,data)=>writeFile(path+'.json',JSON.stringify(data,null,2))
const block=512

// One silent worklet. Tap the same output nodes heard by the player, after all gains.
// Save only the stereo mix and block powers for the control, background and mono checks.
function monitor({theme,block}){
  const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
  const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  const paths=new WeakMap(),outputs=new WeakMap(),music=new WeakSet(),players=new Map()
  const events=[],metrics=[],pcm=[],issues=[]
  let ac,taps,origin,ready=false,step='intro'
  const file=url=>url.split('/').at(-1).split('.')[0]
  const position=()=>{
    for(const [el,name] of players)if(name===theme&&!el.paused)return el.currentTime
  }
  const log=(kind,props)=>events.push({kind,step,time:ac.currentTime,pos:position(),...props})
  async function setup(context){
    ac=context
    taps=[ac.createGain(),ac.createGain(),ac.createGain()]
    const code=`registerProcessor('realms',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
      i=0;sample=0;sign=1;seq=0
      process(inputs,_,{clock}){
        if(!this.began){if(clock.length!==128||Math.round(clock[127])!==127)return true;this.began=true}
        if(!this.i){this.data=new Int16Array(${2*block});this.m=Array(8).fill(0)}
        const m=this.m
        for(let k=0;k<128;k++){
          if(Math.round(clock[k])!==this.sample)m[7]++
          this.sample+=this.sign
          if(this.sample===0||this.sample===131072)this.sign*=-1
          let mono=0,control=0
          for(let c=0;c<2;c++){
            const x=inputs[0][c]?.[k]??0,f=inputs[1][c]?.[k]??0,s=inputs[2][c]?.[k]??0
            m[0]+=x*x;m[1]+=f*f;m[2]+=(x-f)**2;m[3]+=s*s
            mono+=x/2;control+=f/2
            m[6]=Math.max(m[6],Math.abs(x))
            this.data[this.i++]=Math.round(32767*Math.max(-1,Math.min(1,x)))
          }
          m[4]+=control*control;m[5]+=(mono-control)**2
        }
        if(this.i===this.data.length){
          this.port.postMessage([this.seq++,m,this.data],[this.data.buffer])
          this.i=0
        }
        return true
      }
    })`
    const src=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(src)}finally{URL.revokeObjectURL(src)}
    const sink=new AudioWorkletNode(ac,'realms',{numberOfInputs:3,numberOfOutputs:0,
      channelCount:2,channelCountMode:'explicit'})
    // Check continuity independently of occasional repeated callback timestamps.
    const clock=sink.parameters.get('clock'),rate=ac.sampleRate
    origin=(Math.ceil(ac.currentTime*rate/128)+6)*128
    clock.setValueAtTime(0,origin/rate)
    for(let i=1;i<=120;i++)clock.linearRampToValueAtTime(i%2?131072:0,(origin+i*131072)/rate)
    sink.port.onmessage=({data:[n,m,data]})=>{
      if(n!==pcm.length||m[7])issues.push('gap '+n)
      metrics.push(m)
      pcm.push(data)
    }
    taps.forEach((bus,i)=>wire.call(bus,sink,0,i))
    ready=true
  }
  function prime(ctx){
    if(!ac)setup(ctx).catch(e=>issues.push(e.message))
    if(ctx!==ac)issues.push('additional context')
  }
  Response.prototype.arrayBuffer=async function(...args){
    const b=await bytes.apply(this,args)
    paths.set(b,this.url)
    return b
  }
  AudioContext.prototype.decodeAudioData=async function(b,...args){
    prime(this)
    const result=await decode.call(this,b,...args)
    paths.set(result,paths.get(b))
    return result
  }
  const play=HTMLMediaElement.prototype.play,pause=HTMLMediaElement.prototype.pause
  HTMLMediaElement.prototype.pause=function(){
    if(players.has(this))log('release',{name:players.get(this),head:this.currentTime})
    return pause.call(this)
  }
  HTMLMediaElement.prototype.play=function(...args){
    if(!players.has(this)){
      if(!this.src.includes('/music/'))issues.push('direct sound')
      const name=file(this.src),id=players.size
      players.set(this,name)
      for(const kind of ['playing','emptied','ended','error','stalled','pause']){
        this.addEventListener(kind,()=>log(kind,{name,id,head:this.currentTime}))
      }
    }
    return play.apply(this,args)
  }
  AudioNode.prototype.connect=function(node,...args){
    const result=wire.call(this,node,...args)
    outputs.set(this,node)
    if(this instanceof MediaElementAudioSourceNode)music.add(node)
    if(node===this.context.destination){
      prime(this.context)
      wire.call(this,taps[0])
      if(music.has(this))wire.call(this,taps[2])
    }
    return result
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    const url=paths.get(this.buffer)||''
    if(!url)issues.push('unknown buffer')
    const kind=this.loop?'bed':/\/(places|fields)\//.test(url)?'field':'effect'
    if(kind==='effect'){
      let node=this
      while(outputs.has(node)&&outputs.get(node)!==ac.destination)node=outputs.get(node)
      wire.call(node,taps[1])
    }
    log(kind,{name:file(url),time:Math.max(args[0]||0,ac.currentTime)})
    return start.apply(this,args)
  }
  addEventListener('pointerdown',e=>{
    if(ac&&e.isTrusted)log('press',{key:e.target.closest('[data-testid]')?.dataset.testid,type:e.pointerType})
  },true)
  window.head=position
  window.mark=k=>{step=k}
  window.read=()=>({events,metrics,issues,origin,players:players.size,rate:ac.sampleRate})
  window.chunk=(i,n)=>pcm.slice(i,n).map(x=>btoa(String.fromCharCode(...new Uint8Array(x.buffer))))
  requestAnimationFrame(function check(){
    const drop=document.querySelector('[data-testid=drop]')
    if(issues.length||ready&&!document.getElementById('first-light')&&drop&&drop.getAttribute('aria-disabled')!=='true')
      console.debug('meter-ready')
    else requestAnimationFrame(check)
  })
}

async function visit(browser,profile,dir){
  const mobile=profile==='mobile',zone=12-new Date().getUTCHours()
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800}
  const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,locale:'en-US',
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
  await p.addInitScript(monitor,{theme,block})
  const id=k=>p.getByTestId(k),wait=ms=>p.waitForTimeout(ms)
  const active=(k,v=true)=>id(k).and(p.locator('[aria-pressed='+v+']')).waitFor()
  const place=(x,y)=>mobile?p.touchscreen.tap(x,y):p.mouse.click(x,y)
  const targets=[]
  let last='boot'
  async function hit(step,key,t){
    last=step
    const el=key==='Back'?p.getByRole('button',{name:key,exact:true}):id(key)
    await el.waitFor()
    if(t==null){
      await p.evaluate(s=>window.mark(s),step)
      await (mobile?el.tap():el.click())
      return
    }
    if(t>=55)t=round(t+offset)
    targets.push({step,key,t})
    // Wait for the real playhead and verify the touch point before using it.
    const remaining=await p.evaluate(t=>t-window.head(),t)
    if(remaining>.3)await wait(1000*(remaining-.2))
    const [x,y]=await el.evaluate(e=>{
      const r=e.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
      if(!e.contains(document.elementFromPoint(x,y)))throw Error('occluded '+e.dataset.testid)
      return [x,y]
    })
    if(!mobile)await p.mouse.move(x,y)
    await p.waitForFunction(([t,k])=>{
      if(!(window.head()>=t-.012))return false
      window.mark(k)
      return true
    },[t,step],{polling:5})
    await place(x,y)
  }
  const saved=()=>p.evaluate(()=>{
    const {save:s}=JSON.parse(localStorage.getItem('witlands.journey.2'))
    return {world:s.world,rounds:s.rounds,xp:s.xp,sound:s.settings.sound,score:s.settings.score,
      ambience:s.settings.music,calm:s.settings.calm}
  })
  async function island(i){
    await id('sky-'+realms[i]+'-noon').waitFor()
    await p.locator('[data-testid=attack]:not([aria-disabled=true])').waitFor()
    await active('plot-7')
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.world===n,i)
  }
  async function plots(k,a,b){
    await hit(k+'Next','plotNext',a);await active('plot-8')
    await hit(k+'Previous','plotPrevious',b);await active('plot-7')
  }
  async function scores(k,a,b){
    await hit(k+'Show','map-scores',a);await active('map-scores')
    await hit(k+'Hide','map-scores',b);await active('map-scores',false)
  }
  async function guide(k,a,b){
    await hit(k+'Gold','resource-gold',a)
    assert.match(await id('resource-guide').innerText(),/gold/i)
    await hit(k+'Close','resource-close',b)
    await id('resource-guide').waitFor({state:'detached'})
  }
  async function camera(k,a,b,c,d){
    const width=async()=>Math.round((await id('war-board').boundingBox()).width)
    await hit(k+'War','war-map',a)
    await id('war-board').waitFor()
    await wait(380)
    const full=await width()
    await hit(k+'Out','overview',b);await wait(400)
    assert(await width()<full)
    await hit(k+'In','overview',c);await wait(400)
    assert.equal(await width(),full)
    await hit(k+'Home','islands',d)
    await island(world)
  }
  async function puzzle(k,t){
    await hit(k+'Dive','attack',t)
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    const value=()=>id('ruler').getAttribute('aria-valuenow')
    const initial=await value()
    assert(initial!=null)
    await wait(700);await hit(k+'Plus','size-plus')
    await wait(300);assert.notEqual(await value(),initial)
    await hit(k+'Minus','size-minus')
    await wait(340);assert.equal(await value(),initial)
    await hit(k+'Back','Back')
    await island(world)
    await p.waitForFunction(t=>window.head()>=t-.1,t>=55?t+offset:t)
  }
  const next='next-realm',prev='previous-realm'
  try{
    const ready=p.waitForEvent('console',{predicate:m=>m.text()==='meter-ready'})
    await p.goto(base,{waitUntil:'commit'})
    await ready
    await place(viewport.width/2,65)
    await wait(780);await hit('nudge','size-plus')
    await wait(620);await hit('lock','drop')
    await id('scale-stamp').waitFor()
    await island(1)
    const first=await saved()
    assert(first.rounds===1&&first.score&&first.sound&&first.ambience&&!first.calm)
    const dist=(world+5)%6,direction=dist<=3?1:-1
    for(let i=1;i<=Math.min(dist,6-dist);i++){
      await wait(i===1?2500:600)
      await hit('realm'+i,direction>0?next:prev)
      await island((1+direction*i+6)%6)
    }
    await p.waitForFunction(()=>window.head()>0)
    console.log(profile,realm,theme)
    await plots('opening',1.984,2.496)
    await scores('opening',4.032,5.504)
    await plots('reply',6.016,7.04)
    await guide('opening',8,9.984)
    await camera('opening',12.032,13.76,15.616,16.768)
    await plots('map',17.984,19.392)
    await hit('play','tab-Play',20.864);await active('tab-Play')
    await hit('card','pick-perfect',22.016);await active('pick-perfect')
    await hit('home','tab-Map',24.896);await island(world)
    await puzzle('first',26.88)
    if(!short){
      // The lift, the switch back and the dance use the same local music clock.
      await hit('away',prev,55.872)
      await island((world+5)%6)
      await wait(1250);await hit('return',next);await island(world)
      await p.waitForFunction(t=>window.head()>t,55+offset)
      await camera('lift',57.984,59.904,61.952,63.104)
      await plots('dance',65.536,66.56)
      await scores('dance',68.032,69.76)
      await hit('dancePlay','tab-Play',71.04);await active('tab-Play')
      await hit('danceCard','pick-perfect',73.792);await active('pick-perfect')
      await hit('danceHome','tab-Map',76.544);await island(world)
      await guide('dance',78.144,80.512)
      await plots('late',81.984,83.2)
      await scores('late',85.056,86.144)
      await plots('last',88.064,89.984)
      await puzzle('last',94.656)
    }
    await wait(short?1350:3150)
    const finish=await saved()
    assert.deepEqual(finish,{...first,world})
    const trace={profile,realm,theme,targets,first,finish,faults,ops,...await p.evaluate(()=>window.read())}
    await save(dir+'/trace',trace)
    const chunks=[]
    for(let i=0;i<trace.metrics.length;i+=384){
      const n=Math.min(i+384,trace.metrics.length)
      const data=await p.evaluate(([i,n])=>window.chunk(i,n),[i,n])
      for(const b of data)chunks.push(Buffer.from(b,'base64'))
    }
    const pcm=Buffer.concat(chunks)
    assert.equal(pcm.length,trace.metrics.length*block*4)
    await wave(dir+'/mix.wav',pcm,trace.rate)
    return trace
  }catch(e){
    console.log(profile,last,ops,faults)
    await save(dir+'/incomplete',await p.evaluate(()=>window.read?.()||{}).catch(()=>({})))
    throw e
  }finally{await ctx.close()}
}

async function wave(file,bytes,rate,channels=2){
  const h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(36+bytes.length,4);h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(channels,22)
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*channels*2,28);h.writeUInt16LE(2*channels,32);h.writeUInt16LE(16,34)
  h.write('data',36);h.writeUInt32LE(bytes.length,40)
  await writeFile(file,Buffer.concat([h,bytes]))
}

async function check(r,dir,ref){
  const {profile,rate,origin,metrics,events,targets}=r
  assert.deepEqual([...r.issues,...r.faults],[])
  const at=e=>round(e.time-origin/rate),width=block/rate
  const db=x=>x>0?round(10*Math.log10(x)):null
  const frames=metrics.length*block
  const pcm=await readFile(dir+'/mix.wav')
  assert.equal(pcm.length,44+4*frames)
  function windowAt(t,seconds=.064){
    const i=Math.max(0,Math.round(t/width)),n=Math.round(seconds/width)
    const rows=metrics.slice(i,i+n)
    assert.equal(rows.length,n)
    const rms=k=>db(rows.reduce((v,b)=>v+b[k],0)/(n*block*(k<4?2:1)))
    const margin=(a,b)=>a==null||b==null?null:round(a-b)
    return {mix:rms(0),effect:rms(1),bed:rms(2),music:rms(3),
      stereo:margin(rms(1),rms(2)),mono:margin(rms(4),rms(5))}
  }
  const releases=events.filter(e=>e.kind==='release'&&e.name===theme)
  const starts=events.filter(e=>e.kind==='playing'&&e.name===theme)
    .filter((e,i,a)=>a.findIndex(x=>x.id===e.id)===i)
  const visits=starts.map((e,i)=>({at:at(e),from:round(e.head),
    last:releases[i]&&round(releases[i].head),resumeMs:i?Math.round(1000*(e.head-releases[i-1].head)):null}))
  function control(step,key){
    const presses=events.filter(e=>e.kind==='press'&&e.step===step)
    assert.equal(presses.length,1,step+' press')
    const [press]=presses
    assert.equal(press.type,profile==='mobile'?'touch':'mouse',step+' input')
    if(key)assert.equal(press.key,key,step)
    const cues=events.filter(e=>e.kind==='effect'&&e.step===step)
    assert.equal(cues.length,1,step+' control sound')
    return cues[0]
  }
  const rows=targets.map(({step,key,t})=>{
    const cue=control(step,key),attack=windowAt(cue.time-origin/rate),prior=ref?.rows.find(x=>x.step===step)
    if(prior)assert(prior.key===key&&prior.t===t,'reference mismatch')
    return {step,key,t,at:at(cue),pos:round(cue.pos),cue:cue.name,deltaMs:prior&&Math.round(1000*(cue.pos-prior.pos)),...attack}
  })
  const puzzle=rows.filter(v=>v.key==='attack').map(v=>{
    const clicks=['Plus','Minus'].map(end=>{
      const key=v.step.replace('Dive',end)
      const e=control(key,'size-'+end.toLowerCase())
      return {at:at(e),cue:e.name,...windowAt(e.time-origin/rate)}
    })
    const back=control(v.step.replace('Dive','Back'))
    return {at:v.at,clicks,back:{at:at(back),cue:back.name}}
  })
  const switches=events.filter(e=>e.kind==='effect'&&/^(realm\d+|away|return)$/.test(e.step))
    .map(e=>({step:e.step,at:at(e),cue:e.name,...windowAt(e.time-origin/rate)}))
  if(!short)control('return','next-realm')
  const first=visits[0].at
  const level=spawnSync('ffmpeg',['-hide_banner','-nostdin','-nostats','-ss',String(first),'-t','25','-i',dir+'/mix.wav',
    '-af','ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8',windowsHide:true})
  assert.equal(level.status,0)
  const lufs=Number(level.stderr.match(/I:\s+([-\d.]+) LUFS/)?.[1])
  const dbtp=Number(level.stderr.match(/Peak:\s+([-\d.]+) dBFS/)?.[1])
  const peak=db(Math.max(...metrics.map(m=>m[6]))**2)
  // Give the listener a short, level-preserving (L+R)/2 comparison around the dance.
  const monoAt=round(rows.find(v=>v.step===(short?'openingNext':'danceNext')).at-.65)
  const mono=Buffer.alloc(6*rate*2)
  for(let i=0;i<mono.length/2;i++){
    const off=44+4*(Math.round(monoAt*rate)+i)
    mono.writeInt16LE(Math.round((pcm.readInt16LE(off)+pcm.readInt16LE(off+2))/2),2*i)
  }
  await wave(dir+'/mono.wav',mono,rate,1)
  const offsets=rows.filter(v=>v.deltaMs!=null).map(v=>Math.abs(v.deltaMs))
  const fields=events.filter(e=>e.kind==='field').map(e=>({cue:e.name,at:at(e)}))
  const result={profile,realm,theme,reference,rate,frames,seconds:round(frames/rate),peak,monoAt,
    opening:{lufs,dbtp},matched:offsets.length,maxMs:offsets.length?Math.max(...offsets):null,
    visits,switches,fields,rows,puzzle}
  await save(dir+'/summary',result)
  console.log(dir,'seconds',result.seconds,'opening LUFS',lufs,'peak dBTP',dbtp,'pairs',result.matched,'max ms',result.maxMs)
  console.table(rows.map(({step,at,pos,cue,stereo,mono})=>({step,at,pos,cue,stereo,mono})))
  assert(peak<0&&Number.isFinite(lufs)&&dbtp<0)
  assert(rows.every(v=>v.stereo!=null&&v.mono!=null&&v.music!=null&&Math.abs(v.t-v.pos)<.12),'incomplete or late interaction')
  assert.equal(rows.length,short?18:39)
  if(ref)assert.equal(offsets.length,18)
  assert.equal(visits.length,short?2:4)
  assert.equal(releases.length,visits.length-1)
  assert.deepEqual(starts.slice(1).map(e=>e.step),short?['firstBack']:['firstBack','return','lastBack'])
  assert(visits.every(v=>Math.abs(v.resumeMs??0)<150),'theme lost its position')
  assert(!events.some(e=>e.kind==='error'||e.kind==='stalled'))
  assert(fields.some(v=>v.cue.startsWith(realm+'-')))
  assert(puzzle.every(q=>q.clicks.every(v=>v.music===null&&v.effect!==null)))
}

const browser=await chromium.launch({args:['--autoplay-policy=user-gesture-required']})
try{
  console.log(run)
  for(const profile of flags.length?[flags[0].slice(2)]:['desktop','mobile']){
    const dir=run+'/'+profile
    const ref=reference&&JSON.parse(await readFile(root+reference+'/'+profile+'/summary.json','utf8'))
    if(ref)assert(ref.profile===profile&&ref.realm===realm&&ref.theme===realm)
    await mkdir(dir,{recursive:true})
    const trace=await visit(browser,profile,dir)
    await check(trace,dir,ref)
  }
}finally{await browser.close()}
