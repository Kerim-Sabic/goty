// Real daylight guest. Keep browser transport, decoder, graph and game clock intact.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const flags=process.argv.slice(2),extended=flags.includes('--extended')
const [port,mode,prior,...extra]=flags.filter(k=>k!=='--extended')
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Numeric loopback port required')
assert(['--before','--strict'].includes(mode)&&!extra.length)
assert(!extended||mode==='--strict','Extended coverage is for the new field mix')
assert(!prior||mode==='--strict'&&/^\d{1,5}-\d{13}$/.test(prior),'Pass only the previous run folder name')
const base='http://127.0.0.1:'+port+'/',root='.cache/quality/nabke/field-scene/'
const dir=root+port+'-'+Date.now()
const worlds=['petalreach','meridian','emberfall','frostveil','sunken-crown','cloudbreak']
const round=x=>Math.round(x*10000)/10000

// Tap the destination, final accent, bed, unprocessed accent and pre-EQ wind separately.
// The worklet stores only the game's final stereo pair. The other buses are meters.
function observe(){
  const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
  const stop=AudioBufferSourceNode.prototype.stop,play=HTMLMediaElement.prototype.play
  const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  const assets=new WeakMap(),dest=new WeakMap(),live=new WeakMap(),players=new Set()
  const voices=[],marks=[],blocks=[],metrics=[],errors=[]
  const now=()=>ac.currentTime
  let ac,buses,zero,capital,wind,armed=false,primed=false
  Response.prototype.arrayBuffer=async function(...args){
    const b=await bytes.apply(this,args)
    assets.set(b,this.url)
    return b
  }
  AudioContext.prototype.decodeAudioData=async function(b,...args){
    const pcm=await decode.call(this,b,...args)
    assets.set(pcm,assets.get(b))
    return pcm
  }
  HTMLMediaElement.prototype.play=function(...args){
    players.add(this)
    if(armed)errors.push('unexpected media playback')
    return play.apply(this,args)
  }
  async function meter(context){
    ac=context
    buses=Array.from({length:5},()=>ac.createGain())
    // A separate, silent triangle ramp counts samples without the float rounding
    // of one long ramp or the occasional repeated Chromium currentFrame value.
    const code=`registerProcessor('land',class extends AudioWorkletProcessor{
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
      constructor(o){super();this.frame=o.processorOptions.first}
      i=0;count=0;step=1
      process(inputs,_,{clock}){
        if(!this.begun){if(clock.length!==128||Math.round(clock[127])!==127)return true;this.begun=true}
        if(!this.i){
          this.pcm=new Int16Array(2048)
          this.m=Array(12).fill(0);this.gap=false
        }
        for(let j=0;j<128;j++){
          if(Math.round(clock[j])!==this.count)this.gap=true
          this.count+=this.step
          if(this.count===131072||this.count===0)this.step*=-1
          for(let k=0;k<5;k++){
            const l=inputs[k][0]?.[j]??0,r=inputs[k][1]?.[j]??0
            const off=k===4?10:2*k;this.m[off]+=l*l;this.m[off+1]+=r*r
            if(k===2)this.m[9]=Math.max(this.m[9],Math.abs(l-r))
            if(k===0){
              this.m[8]=Math.max(this.m[8],Math.abs(l),Math.abs(r))
              this.pcm[this.i++]=Math.round(32767*Math.max(-1,Math.min(1,l)))
              this.pcm[this.i++]=Math.round(32767*Math.max(-1,Math.min(1,r)))
            }
          }
        }
        if(this.i===2048){
          const {pcm,m,gap,frame}=this
          this.port.postMessage({pcm,m,gap,frame},[pcm.buffer])
          this.i=0;this.frame+=1024
        }
        return true
      }
    })`
    const src=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(src)}finally{URL.revokeObjectURL(src)}
    const rate=ac.sampleRate,first=(Math.ceil(now()*rate/128)+48)*128
    const sink=new AudioWorkletNode(ac,'land',{numberOfInputs:5,numberOfOutputs:0,channelCount:2,
      channelCountMode:'explicit',processorOptions:{first}})
    const clock=sink.parameters.get('clock')
    clock.setValueAtTime(0,first/rate)
    for(let i=1;i<=128;i++)clock.linearRampToValueAtTime(i%2?131072:0,(first+i*131072)/rate)
    sink.port.onmessage=({data:{frame,m,pcm,gap}})=>{
      primed=true
      if(!armed)return
      zero??=frame
      if(gap||frame!==zero+1024*blocks.length)errors.push('gap '+frame)
      blocks.push(pcm);metrics.push(m)
    }
    buses.forEach((b,i)=>wire.call(b,sink,0,i))
  }
  AudioNode.prototype.connect=function(n,...args){
    const r=wire.call(this,n,...args)
    dest.set(this,n)
    if(n===this.context.destination){
      if(!ac)meter(this.context).catch(e=>errors.push(e.message))
      if(ac!==this.context)errors.push('extra context')
      else wire.call(this,buses[0])
    }
    return r
  }
  const board=()=>{
    const b=document.querySelector('[data-testid=war-board]')?.getBoundingClientRect()
    return b?[b.x,b.y,b.width].map(Math.round):null
  }
  // The only position references are the owned grove and the player's own
  // public capital. Never inspect target tile coordinates or fog contents.
  const landmark=()=>{
    const onBoard=!!document.querySelector('[data-testid=war-board]')
    const el=document.querySelector('[data-testid="plot-'+(onBoard?capital:7)+'"]')
    if(!el||onBoard&&!el.getAttribute('aria-label')?.includes('Your land'))return null
    const box=el.getBoundingClientRect()
    return Math.round(box.x+box.width*.5)
  }
  AudioBufferSourceNode.prototype.start=function(...args){
    const url=assets.get(this.buffer)||''
    const name=url.split('/').pop().split('.')[0]
    const group=url.match(/\/(fields|places)\//)?.[1]
    const kind=this.loop?'bed':group?'field':'effect'
    const path=[]
    for(let node=dest.get(this);node&&node!==ac.destination;node=dest.get(node))path.push(node)
    if(kind!=='effect'){
      wire.call(path.at(-1),buses[kind==='field'?1:2])
      if(group)wire.call(this,buses[3])
    }
    const level=path.find(n=>n instanceof GainNode)?.gain
    const pan=path.find(n=>n instanceof StereoPannerNode)?.pan
    const filter=path.find(n=>n instanceof BiquadFilterNode)
    if(kind==='bed'){
      wind=filter?.type==='peaking'?filter:undefined
      wire.call(wind?path.at(-2):path.at(-1),buses[4])
    }
    const v={name,kind,group,at:now(),duration:this.buffer.duration/this.playbackRate.value,
      channels:this.buffer.numberOfChannels,path:path.map(n=>n.constructor.name),level:level?.value,filter:filter?.type,trace:[]}
    const r=start.apply(this,args)
    live.set(this,v);voices.push(v)
    this.addEventListener('ended',()=>v.ended=now(),{once:true})
    if(group){
      const sample=()=>{
        if(v.ended==null&&now()-v.at<v.duration+.2){
          v.trace.push({at:now(),level:level?.value,pan:pan?.value,hz:filter?.frequency.value,board:board(),x:landmark()})
          requestAnimationFrame(sample)
        }
      }
      sample()
    }
    return r
  }
  AudioBufferSourceNode.prototype.stop=function(...args){
    const v=live.get(this)
    if(v){v.cancel=now();v.stop=args[0]||v.cancel}
    return stop.apply(this,args)
  }
  window.ready=()=>primed&&ac.state==='running'&&[...players].every(p=>p.paused)
  window.arm=id=>{capital=id;armed=true}
  window.mark=(id,world)=>{
    const at=now(),shade=wind&&{hz:wind.frequency.value,gain:wind.gain.value,q:wind.Q.value}
    marks.push({id,at,world,board:board(),x:landmark(),shade})
    return at
  }
  window.accent=after=>{
    const v=voices.find(a=>a.kind==='field'&&a.at>after)
    return v&&{at:v.at,name:v.name,duration:v.duration,group:v.group}
  }
  window.collect=()=>{
    armed=false
    return {rate:ac.sampleRate,zero:zero/ac.sampleRate,voices,marks,metrics,errors}
  }
  window.audioChunk=i=>blocks.slice(i,i+512).map(a=>btoa(String.fromCharCode(...new Uint8Array(a.buffer)))).join(',')
}

// Local noon through Chromium's timezone setting. Keep the real wall clock and RNG.
async function journey(browser){
  const zone=12-new Date().getUTCHours()
  const ctx=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},locale:'en-US',
    timezoneId:'Etc/GMT'+(zone>0?'-':'+')+Math.abs(zone),serviceWorkers:'block'})
  const issues=[],ops=[],stills=[]
  await ctx.routeWebSocket('**/*',s=>{issues.push('socket');s.close()})
  await ctx.route('**/*',r=>{
    const req=r.request()
    if(req.method()==='GET'&&(req.url().startsWith(base)||req.url().startsWith('blob:'+base)))return r.continue()
    if(req.url()===base+'_play'&&req.method()==='POST'){
      const {op}=req.postDataJSON()
      if(['hello','daily.status','sync','look.set'].includes(op)){ops.push(op);return r.continue()}
    }
    issues.push('blocked request')
    return r.abort()
  })
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p)
  p.on('pageerror',e=>issues.push(e.name))
  p.setDefaultTimeout(10000)
  await p.addInitScript(observe)
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
  const ready=k=>p.locator('[data-testid='+k+']:not([aria-disabled=true])').waitFor()
  const button=name=>p.getByRole('button',{name,exact:true}).tap()
  const wait=ms=>p.waitForTimeout(ms)
  const saved=()=>p.evaluate(()=>{
    const {save:s}=JSON.parse(localStorage.getItem('witlands.journey.2'))
    return {rounds:s.rounds,xp:s.xp,bridge:!!s.bridge,world:s.world,score:s.settings.score,
      effects:s.settings.sound,ambience:s.settings.music,calm:s.settings.calm}
  })
  let world=worlds[0],stage
  const placeTakes=new Set()
  const mark=name=>p.evaluate(([k,w])=>window.mark(k,w),[name,world])
  async function shot(name){
    stills.push(name)
    await mark(name+'.jpg')
    await p.screenshot({path:dir+'/'+name+'.jpg',type:'jpeg',quality:82})
  }
  async function toggle(k,on){
    const key='toggle-'+k
    await id(key).waitFor()
    assert.equal(await id(key).getAttribute('aria-checked'),String(!on))
    await tap(key)
    await id(key).and(p.locator('[aria-checked='+on+']')).waitFor()
  }
  async function visit(name,action='next-realm'){
    stage=name
    const after=await mark(name+'.tap')
    if(action==='Back')await button(action)
    else await tap(action)
    if(action==='next-realm')world=worlds[(worlds.indexOf(world)+1)%worlds.length]
    await id('sky-'+world+'-noon').waitFor()
    await id('realm-title').waitFor()
    await ready('attack')
    await mark(name)
    return after
  }
  async function cue(label,after){
    stage=label
    const v=await (await p.waitForFunction(t=>window.accent(t),after,{timeout:31000})).jsonValue()
    console.log(label,world,v.name,round(v.at-after))
    await mark(label+'.detected')
    if(v.group==='places'&&/^(island|return|restored|extra)/.test(label))placeTakes.add(v.name)
    return v
  }
  // Use only the visible board transform, never tile labels or game state.
  async function pan(reverse){
    const b=await id('war-board').boundingBox()
    const dx=(b.x+b.width/2<195?150:-150)*(reverse?-1:1)
    const touch=(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[{x:195+dx*i/8,y:406,id:1}]})
    await touch('touchStart',0)
    for(let i=1;i<=8;i++)await touch('touchMove',i)
    await touch('touchEnd')
  }
  async function hold(name,action){
    const v=await cue(name,await visit(name,action))
    await wait(240)
    await shot(name)
    await wait(Math.max(0,v.duration*1000+100))
  }
  try{
    await p.goto(base,{waitUntil:'domcontentloaded'})
    await ready('drop')
    await tap('size-plus');await tap('drop')
    await id('plotNext').waitFor()
    await button('Settings')
    await toggle('score',false);await toggle('sound',false)
    await p.waitForFunction(()=>window.ready?.())
    await wait(450)
    const guest=await saved()
    assert(guest.rounds===1&&guest.world===1&&!guest.score&&!guest.effects&&guest.ambience&&!guest.calm)
    await p.evaluate(()=>{
      const {solo}=JSON.parse(localStorage.getItem('witlands.journey.2'))
      const crew=solo.crews[solo.players.traveller.crew]
      if(!crew.visible.includes(crew.capital))throw Error('own capital is not visible')
      window.arm(crew.capital)
    })
    await wait(120)
    await shot('settings')
    for(let i=0;i<6;i++)await hold('island'+i,i?'next-realm':'back-map')
    await mark('rapid')
    // The last visit includes the move into the campaign on the same realm.
    // Keep its whole dwell short of the 1.2 s earliest arrival.
    for(let i=0;i<6;i++){await visit('fast'+i);await wait(i===5?200:540)}
    await mark('rapidEnd')
    await tap('war-map');await id('war-board').waitFor()
    await wait(420)
    for(const [i,op] of ['pan','far','near','pan','far','steady'].entries()){
      const name='board'+i
      const arrival=await visit(name)
      await wait(210)
      await shot(name+'-before')
      const v=await cue(name,arrival)
      await wait(270)
      await mark(name+'.'+op)
      if(op==='pan')await pan(i===3)
      else if(op!=='steady')await tap('overview')
      await wait(370)
      await shot(name)
      await wait(Math.max(400,v.duration*1000-400))
    }
    await tap('islands')
    await id('plotNext').waitFor()
    await cue('interrupt',await visit('interrupt'))
    await wait(470)
    await mark('puzzle.tap')
    await tap('attack')
    await ready('drop')
    await mark('puzzle')
    await wait(450)
    await shot('puzzle')
    await wait(600)
    const a=await cue('return',await visit('return','Back'))
    await wait(310)
    await shot('return')
    // Measure an uninterrupted second event before interrupting it with Settings.
    await cue('linger',a.at)
    await wait(420)
    await mark('leave')
    await button('Settings')
    await mark('mute.tap')
    await toggle('music',false)
    await mark('muted')
    await wait(245) // Include the switch's 140 ms travel in the visual evidence.
    await shot('mute')
    await visit('quiet','back-map')
    await visit('silent')
    await wait(7300)
    await mark('silentEnd')
    await button('Settings')
    await toggle('calm',true)
    await toggle('music',true)
    await wait(245)
    await shot('calm')
    await visit('softer','back-map')
    await visit('calm')
    await wait(7300)
    await mark('calmEnd')
    await button('Settings')
    await toggle('calm',false)
    await visit('again','back-map')
    await hold('restored')
    // Optional listening coverage beyond the matched route. No selection
    // override: continue visiting for at most three full natural cycles.
    if(extended){
      for(let i=0;i<18&&placeTakes.size<12;i++)await hold('extra'+i)
      console.log('Distinct full island takes',placeTakes.size)
      await wait(900) // Leave natural wind at the end of the final cut.
    }
    await mark('end')
    await wait(140)
    const data=await p.evaluate(()=>window.collect())
    const final=await saved()
    const parts=[]
    for(let i=0;i<data.metrics.length;i+=512){
      const encoded=await p.evaluate(i=>window.audioChunk(i),i)
      parts.push(...encoded.split(',').map(s=>Buffer.from(s,'base64')))
    }
    return {...data,issues,ops,guest,final,stills,pcm:Buffer.concat(parts)}
  }catch(e){console.error({stage,ops,issues});throw e}
  finally{await ctx.close()}
}

function wav(bytes,rate){
  const h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(36+bytes.length,4);h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22)
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*4,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34)
  h.write('data',36);h.writeUInt32LE(bytes.length,40)
  return Buffer.concat([h,bytes])
}

async function acquire(){
  await mkdir(dir,{recursive:true})
  console.log(dir)
  const browser=await chromium.launch({channel:'chromium'})
  let result
  try{result=await journey(browser)}finally{await browser.close()}
  const {pcm,...data}=result
  assert.equal(pcm.length,data.metrics.length*4096)
  await writeFile(dir+'/full.wav',wav(pcm,data.rate))
  await writeFile(dir+'/trace.json',JSON.stringify(data))
  return result
}

// Work in complete 1,024-frame blocks. Compare each accent with its own input
// so a soft passage, a different random take or the centered bed cannot fake depth.
function summarize({rate,zero,marks,metrics,voices,guest,final,stills,errors,issues,ops}){
  const time=t=>round(t-zero),db=power=>power>0?round(10*Math.log10(power)):null
  const find=k=>marks.find(m=>m.id===k)
  const at=k=>find(k).at
  const range=(from,to)=>{
    const rows=metrics.slice(Math.max(0,Math.ceil((from-zero)*rate/1024)),Math.floor((to-zero)*rate/1024))
    assert(rows.length,'empty measurement window')
    const sum=i=>rows.reduce((s,m)=>s+m[i],0),n=rows.length*2048
    const l=sum(2),r=sum(3),dry=sum(6)+sum(7),pre=rows[0].length>=12?sum(10)+sum(11):0
    return {seconds:round(n/(2*rate)),mix:db((sum(0)+sum(1))/n),bed:db((sum(4)+sum(5))/n),
      windDelta:pre?db((sum(4)+sum(5))/pre):null,accent:db((l+r)/n),level:dry?db((l+r)/dry):null,rl:l?db(r/l):null,
      peak:Math.max(...rows.map(m=>m[8])),bedDifference:Math.max(...rows.map(m=>m[9]))}
  }
  const starts=voices.filter(v=>v.at>=zero)
  const fields=starts.filter(v=>v.kind==='field')
  const clips=[]
  for(const marker of marks.filter(m=>/\.(heard|detected)$/.test(m.id))){
    const id=marker.id.split('.')[0]
    const v=fields.findLast(f=>f.at<=marker.at)
    assert(v,'missing accent for '+id)
    const end=Math.min(v.at+v.duration,v.stop??Infinity)
    const since=id==='linger'?clips.at(-1).at+zero:at(id+'.tap')
    const levels=range(v.at,end)
    const record={id,world:marker.world,at:time(v.at),file:v.group+'/'+v.name,wait:round(v.at-since),
      length:round(end-v.at),release:v.stop?round(v.stop-v.cancel):null,
      shade:marker.shade,windDelta:levels.windDelta,bed:levels.bed,chain:v.path,x:v.trace[0]?.x,cutoff:v.trace[0]?.hz,gain:v.level,pan:v.trace[0]?.pan,db:levels.accent,rl:levels.rl,level:levels.level}
    if(id.startsWith('board')){
      const event=marks.find(m=>m.id.startsWith(id+'.')&&/\.(far|near|pan|steady)$/.test(m.id))
      const done=find(id+'.jpg')
      const channel=(a,b)=>{
        const {rl,level,accent}=range(a,b)
        const tr=v.trace.findLast(c=>c.at<=b)
        return {rl,level,db:accent,pan:tr?.pan,hz:tr?.hz,gain:tr?.level,x:tr?.x}
      }
      record.camera={action:event.id.split('.')[1],at:time(event.at),from:event.board,to:done.board,
        before:channel(v.at+.025,event.at-.015),after:channel(done.at,Math.min(end,done.at+.38))}
    }
    clips.push(record)
  }
  const startsBetween=(a,b)=>fields.filter(v=>v.at>=at(a)&&v.at<at(b)).length
  const perWorld=worlds.map(world=>{
    const list=clips.filter(c=>c.world===world).map(c=>c.file)
    return {world,list,repeat:list.slice(1).filter((x,i)=>x===list[i]).length,
      aba:list.slice(2).filter((x,i)=>x===list[i]&&x!==list[i+1]).length}
  })
  const intervals=fields.slice(1).map((f,i)=>round(f.at-fields[i].at))
  const extra=clips.filter(c=>c.id.startsWith('extra')).length
  const placeCount=new Set(clips.filter(c=>c.file.startsWith('places/')&&!c.camera&&!c.release).map(c=>c.file)).size
  const all=range(at('settings.jpg'),at('end'))
  const shots=stills.map(id=>({id,at:time(at(id+'.jpg'))}))
  const silent=range(at('muted')+.3,at('silentEnd')),calm=range(at('calm'),at('calmEnd'))
  const stages=marks.filter(m=>!m.id.endsWith('.jpg')).map(m=>({...m,at:time(m.at)}))
  const summary={port,rate,extra,placeCount,intervals,seconds:round(metrics.length*1024/rate),guest,final,errors,issues,all,perWorld,clips,shots,stages,
    rapid:startsBetween('rapid','rapidEnd'),silent,calm,puzzle:range(at('puzzle')+.28,at('return.tap')),
    beds:voices.filter(v=>v.kind==='bed'&&(!v.stop||v.stop>zero)).map(v=>({name:v.name,at:time(v.at),stop:v.stop&&time(v.stop)}))}
  const check=(ok,why)=>{if(!ok)issues.push(why)}
  check(ops.includes('hello')&&!errors.length,'guest or recorder')
  check(guest.rounds===final.rounds&&guest.xp===final.xp&&!final.bridge&&!final.score&&final.ambience&&!final.effects&&!final.calm,'final guest')
  check(starts.every(v=>v.name&&v.kind!=='effect'),'non-ambient buffer')
  check(all.peak>0&&all.peak<1&&all.bedDifference===0,'bed balance or clip')
  check(!startsBetween('muted','silentEnd')&&silent.seconds>7&&silent.peak===0,'muted output')
  check(!startsBetween('calm','calmEnd')&&calm.seconds>7&&calm.accent==null&&calm.bed!=null,'Calm')
  check(summary.puzzle.accent==null&&summary.puzzle.bed!=null&&summary.beds.some(v=>v.name.startsWith('land-scale-')),'scene change')
  check(fields.length===clips.length&&clips.length-extra===16&&clips.every(x=>x.db!=null&&x.length>.2)&&new Set(clips.map(c=>c.at)).size===clips.length,'missing field clip')
  check(clips.every(c=>c.file.split('/')[1].startsWith(c.world+'-')),'wrong field realm')
  check(!summary.rapid,'field started while cycling')
  for(const [i,w] of worlds.entries()){
    for(const prefix of ['island','board'])check(clips.find(x=>x.id===prefix+i)?.world===w,w+' '+prefix)
  }
  const moves=clips.filter(c=>c.camera).map(c=>c.camera)
  for(const {action,from,to} of moves){
    if(action==='pan')check(Math.abs(to[0]-from[0])>40,'drag')
    if(action==='near')check(to[2]>from[2]*1.5,'close')
    if(action==='far')check(to[2]<from[2]*.7,'overview')
  }
  for(const id of ['interrupt','linger'])check(clips.find(x=>x.id===id)?.release>0,id+' release')
  if(mode==='--before')check(clips.every(c=>c.rl===0),'expected centered baseline')
  if(mode==='--strict'){
    const standard=clips.slice(0,16)
    const first=standard.slice(0,6)
    check(first.every(c=>c.file.startsWith('places/')),'first island accent')
    check(first.every(c=>c.shade?.gain<0&&c.windDelta!=null&&c.windDelta<0)&&
      new Set(first.map(c=>Math.round(c.shade.hz))).size===6,'missing wind variation')
    check(clips.filter(c=>c.camera).every(c=>!c.file.endsWith('-4')),'undeveloped capital')
    if(extended)check(placeCount===12,'incomplete island pairs')
    check(fields.every(v=>v.path.includes('StereoPannerNode')&&v.filter==='lowpass'),'missing spatial path')
    check(standard.some(c=>Math.abs(c.rl)>.2),'no stereo displacement')
    check(intervals.every(s=>s>=3.93),'accent start spacing')
    check(perWorld.every(w=>!w.repeat&&!w.aba),'repeat on revisit')
    const drags=moves.filter(m=>m.action==='pan')
    check(standard.slice(0,6).every(c=>c.x>195&&c.rl>0),'missing grove')
    // Same capital and camera across a realm change. The accent may change,
    // but it should start where the previous one ended, even with no gesture.
    check(moves.length===6&&drags.length===2,'missing camera cases')
    check(moves.every(m=>[m.before,m.after].every(p=>p.x!=null&&p.rl!=null&&
      Math.sign(p.rl)===Math.sign(p.x-195))),'capital bearing')
    for(let i=1;i<moves.length;i++){
      const a=moves[i-1].after,b=moves[i].before
      check(a.x!=null&&b.x!=null&&Math.abs(a.x-b.x)<3&&Math.abs(a.pan-b.pan)<.04&&
        Math.abs(a.hz-b.hz)<.06*a.hz&&Math.abs(a.rl-b.rl)<.25,'focus lost on board'+i)
    }
    check(drags.every(({before:a,after:b})=>a.x!=null&&b.x!=null&&Math.abs(b.x-a.x)>40),'missing capital movement')
    check(drags.every(({before:a,after:b})=>a.rl!=null&&b.rl!=null&&(b.rl-a.rl)*Math.sign(b.x-a.x)>.1),'pan direction')
    for(const way of ['far','near']){
      const sign=way==='near'?1:-1
      check(moves.some(m=>m.action===way&&m.before.level!=null&&m.after.level!=null&&
        (m.after.level-m.before.level)*sign>.25&&(m.after.hz-m.before.hz)*sign>0),'zoom '+way)
    }
  }
  return summary
}

// Match the same actions across builds. No gain normalization. Only the 15 ms
// ends of excerpt cuts are tapered. full.wav is continuous and untapered.
async function reel(current,pcm,pairs=false){
  const rate=current.rate,sets=[{s:current,pcm,link:'',label:port}]
  if(prior&&!pairs){
    const link='../'+prior+'/'
    const s=JSON.parse(await readFile(dir+'/'+link+'summary.json','utf8'))
    const wav=await readFile(dir+'/'+link+'full.wav')
    assert.equal(s.rate,rate)
    assert.equal(wav.readUInt32LE(24),rate)
    assert.equal(s.issues.length,0)
    assert.equal(s.errors.length,0)
    sets.unshift({s,pcm:wav.subarray(44),link,label:s.port})
  }
  const ids=pairs?worlds.flatMap(w=>[3,4].map(take=>current.clips.find(
    c=>!c.release&&!c.camera&&c.file==='places/'+w+'-'+take).id)):
    [...worlds.map((_,i)=>'island'+i),'board0','board1','board2','board3','interrupt','return']
  const cues=[],audio=[],width=Math.round(2.95*rate),fade=Math.round(.015*rate)
  for(const id of ids)for(const set of sets){
    const v=set.s.clips.find(c=>c.id===id)
    const shot=id==='interrupt'?'puzzle':id
    const start=Math.round((v.at-.35)*rate)
    const part=Buffer.from(set.pcm.subarray(start*4,(start+width)*4))
    assert.equal(part.length,4*width)
    for(let i=0;i<fade;i++)for(const j of [i,width-i-1])for(const k of [4*j,4*j+2])
      part.writeInt16LE(Math.round(part.readInt16LE(k)*i/fade),k)
    const at=audio.length*width/rate
    const action=v.camera?.action==='pan'?(v.camera.to[0]>v.camera.from[0]?'Drag right':'Drag left'):
      {board1:'Zoom out',board2:'Zoom in',interrupt:'Leave for puzzle',return:'Return'}[id]??'Island'
    const realm=v.world.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ')
    const label=[set.label,realm,pairs?'Take '+v.file.at(-1):action].join('  ·  ')
    const before=set.s.shots.find(x=>x.id===id+'-before')?.id
    cues.push({at:round(at),label,sourceFrame:start,file:v.file,shot:set.link+shot+'.jpg',source:round(start/rate),
      before:before?set.link+before+'.jpg':undefined,change:before?round(at+v.camera.at-start/rate+.2):undefined})
    audio.push(part)
  }
  const file=pairs?'places.wav':'excerpts.wav'
  await writeFile(dir+'/'+file,wav(Buffer.concat(audio),rate))
  await writeFile(dir+(pairs?'/places.json':'/cues.json'),JSON.stringify(cues,null,2))
  await writeFile(dir+(pairs?'/places.html':'/listen.html'),`<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Realm listening notes</title>
<style>
body{background:#111f30;color:#fff9eb;max-width:940px;margin:3vh auto;padding:0 12px;font:16px system-ui}
main{display:flex;gap:20px;align-items:start}section{flex:1;min-width:0}
img{width:32%;max-height:78vh;object-fit:contain}audio,button{width:100%}
button{padding:10px;background:#1c3346;color:inherit;border:0;text-align:left;margin:2px 0}
button[aria-current=true]{background:#76dfc7;color:#132337}nav{max-height:58vh;overflow:auto}#title{min-height:2.5em}
@media(max-width:650px){main{gap:8px;display:block}img{float:right;width:30%;margin-left:10px}section{width:65%}h2{font-size:20px}body,button{font-size:13px}}
</style>
<h2>${pairs?'Island accent pairs':'Realm ambience'}</h2><p>Each excerpt starts 350 ms before the cue. The still shows the scene or destination. Times in brackets locate the original cue in the corresponding full recording.</p>
<main><img alt="Guest view" id="still"><section><audio controls src="${file}" id="player"></audio><p id="title"></p><nav></nav></section></main>
<script>
const cues=${JSON.stringify(cues).replaceAll('<','\\u003c')}, player=document.querySelector('audio')
let active=-1
const rows=cues.map(c=>{
 const b=document.createElement('button');b.textContent=c.at.toFixed(2)+' s   '+c.label
 b.onclick=()=>{player.currentTime=c.at;player.play()};document.querySelector('nav').append(b);return b
})
function show(){
 const n=Math.max(0,cues.findLastIndex(c=>player.currentTime>=c.at))
 const c=cues[n],img=document.querySelector('img')
 const shot=c.before&&player.currentTime<c.change?c.before:c.shot
 if(img.getAttribute('src')!==shot)img.src=shot
 if(active===n)return
 active=n
 document.querySelector('#title').textContent=c.label+'  ·  '+c.file+'  ['+(c.source+.35).toFixed(2)+' s]'
 rows.forEach((b,i)=>b.setAttribute('aria-current',String(n===i)))
 const nav=document.querySelector('nav'),y=rows[n].offsetTop-rows[0].offsetTop
 if(y<nav.scrollTop||y+rows[n].offsetHeight>nav.scrollTop+nav.clientHeight)nav.scrollTop=y
}
player.ontimeupdate=show;show()
</script>`)
}

async function finish(data){
  const s=summarize(data)
  await writeFile(dir+'/summary.json',JSON.stringify(s,null,2)+'\n')
  console.table(s.clips.map(({id,file,wait,rl,level,camera})=>({id,file,wait,rl,level,after:camera?.after.rl})))
  console.log('Rapid starts',s.rapid,'repeats',s.perWorld.reduce((n,c)=>n+c.repeat,0),'mute peak',s.silent.peak,'gaps',s.errors.length)
  await reel(s,data.pcm)
  if(extended&&s.placeCount===12)await reel(s,data.pcm,true)
  assert.deepEqual(s.issues,[])
}
await finish(await acquire())
