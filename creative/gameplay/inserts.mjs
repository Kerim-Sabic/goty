// B01 10–12. Record one real English guest per command. Frame intervals are half open.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,existsSync,readdirSync,statSync,readFileSync,writeFileSync} from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import {deflateSync,inflateSync} from 'node:zlib'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

import {line,solveLine,isPathComplete} from '../../packages/game-core/line.ts'
import {lockpick,lockpickView} from '../../packages/game-core/lockpick.ts'

const [, ,game,name,mode='--pilot']=process.argv
const shots={
 scale:{cut:624,end:724,seed:0,marks:[624,632,638,643,650,656,657,664,671,684,701]},
 line:{cut:672,end:840,seed:4,marks:[672,679,686,694,701,705,708,719,743,784,812]},
 lockpick:{cut:720,end:792,seed:26,marks:[720,726,727,730,735,736,742,750,757,767]}
}
assert(Object.hasOwn(shots,game)&&/^[a-z0-9][a-z0-9-]{0,40}$/.test(name??'')&&
 ['--pilot','--fit','--sound','--take','--finish'].includes(mode),
 'node --no-warnings creative/gameplay/inserts.mjs scale|line|lockpick fresh-name [--pilot|--fit|--sound|--take|--finish]')
const live=mode==='--sound'
const root='.cache/quality/nabke/inserts',dir=root+'/'+game+'-'+name,base='http://127.0.0.1:8700/'
const fps=24,{cut,end,seed,marks:select}=shots[game],first=cut-24,out=cut+48,n=end-first
const VW=mode==='--pilot'?360:432,VH=VW*16/9,scale=mode==='--take'?5:1,W=VW*scale,H=VH*scale
const stills=new Set([first,...select,out+23,end-1])
const path=f=>dir+'/'+f, stamp=f=>'f'+String(f).padStart(3,'0')
const bytes=d=>!existsSync(d)?0:readdirSync(d,{withFileTypes:true}).reduce((s,e)=>
 s+(e.isDirectory()?bytes(d+'/'+e.name):statSync(d+'/'+e.name).size),0)
const room=()=>1_950_000_000-bytes(root)
const save=(f,b)=>writeFileSync(path(f),b,{flag:'wx'})
const json=(f,o)=>save(f,JSON.stringify(o,null,2)+'\n')
const read=f=>JSON.parse(readFileSync(path(f),'utf8'))
const hash=b=>createHash('sha256').update(b).digest('hex')

const ms=f=>Math.round((f-first)*1000/fps)
const word='light'
const board=game==='line'?line.generate(seed,'easy','en','endless'):null
const route=board?solveLine(board):null
const ticket='?locale=en'+(seed?'&game='+game+'&mode=endless&difficulty=easy&seed='+seed:'')

function headroom(){
 const command='$m=Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory; [long]$m.AvailableBytes; [long]($m.CommitLimit-$m.CommittedBytes)'
 const r=spawnSync('powershell.exe',['-NoProfile','-Command',command],{encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 const [ram,commit]=r.stdout.trim().split(/\s+/).map(Number)
 return {freeRamGiB:Math.floor(ram/2**30*100)/100,freeCommitGiB:Math.floor(commit/2**30*100)/100}
}

// Mirror the actual mono voice on both sides of its gain. Chromium still owns
// resampling, fades, cancellation and output. No media element is rebound.
function listen(){
 const takes=[],errors=[],inputs=[],output=new WeakMap(),clips=new WeakMap()
 const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
 const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
 let ac,sink,taps,witnessed=0,clockSkew=0
 for(const event of ['pointerdown','pointermove','pointerup','pointercancel','click']){
  addEventListener(event,e=>{
   if(!e.isTrusted)return
   const k=e.target.closest?.('[data-testid]')?.dataset.testid
   inputs.push({event,k,audio:ac?Math.round(ac.currentTime*ac.sampleRate):null,x:e.clientX,y:e.clientY,at:performance.now()})
  },true)
 }
 async function connect(ctx){
  ac=ctx
  const module=`registerProcessor('pairs',class extends AudioWorkletProcessor{
   static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
   constructor(o){super();this.frame=o.processorOptions.origin;this.tick=0;this.step=1}
   process(inputs,_,{clock}){
    if(!this.ready){
     if(clock.length!==128||Math.round(clock[127])!==127)return true
     this.ready=true
    }
    for(let s=0;s<128;s++){
     if(Math.round(clock[s])!==this.tick&&!this.broken){
      this.broken=true
      this.port.postMessage({error:'missing clock sample at '+(this.frame+s)})
     }
     this.tick+=this.step
     if(this.tick===0||this.tick===131072)this.step*=-1
    }
    for(let j=0;j<inputs.length;j+=2){
     const dry=inputs[j][0]
     const [l,r]=inputs[j+1]
     if(!l||!r||(!l.some(x=>x!==0)&&!r.some(x=>x!==0)))continue
     this.port.postMessage({j:j/2,frame:this.frame,skew:currentFrame-this.frame,dry,l,r})
    }
    this.frame+=128
    return true
   }
  })`
  const u=URL.createObjectURL(new Blob([module],{type:'text/javascript'}))
  try{await ac.audioWorklet.addModule(u)}finally{URL.revokeObjectURL(u)}
  // A silent AudioParam counts every sample independently of Chromium's
  // occasionally repeated currentFrame timestamps, as in realm-listen.
  const rate=ac.sampleRate,origin=(Math.ceil(ac.currentTime*rate/128)+8)*128
  sink=new AudioWorkletNode(ac,'pairs',{numberOfInputs:64,numberOfOutputs:0,
    processorOptions:{origin},channelCount:2,channelCountMode:'explicit'})
  const clock=sink.parameters.get('clock')
  clock.setValueAtTime(0,origin/rate)
  for(let i=1;i<=256;i++)clock.linearRampToValueAtTime(i%2?131072:0,(origin+i*131072)/rate)
  // Keep the processor input topology fixed while adjacent voices retire.
  taps=Array.from({length:64},(_,j)=>{
   const tap=ac.createGain()
   wire.call(tap,sink,0,j)
   return tap
  })
  sink.port.onmessage=({data:{j,frame,skew,dry,l,r,error}})=>{
   if(error){errors.push(error);return}
   witnessed++
   if(skew)clockSkew++
   if(!dry||!takes[j])errors.push('gain witness lost '+j+' at '+frame)
   else if(takes[j].blocks.has(frame))errors.push('repeated render '+j+' at '+frame)
   else takes[j].blocks.set(frame,[dry,l,r])
  }
 }
 Response.prototype.arrayBuffer=async function(...a){
  const b=await bytes.apply(this,a)
  clips.set(b,this.url.split('/').pop().split('.')[0])
  return b
 }
 AudioContext.prototype.decodeAudioData=async function(b,...args){
  if(!ac)connect(this).catch(e=>errors.push(e.message))
  const pcm=await decode.call(this,b,...args)
  clips.set(pcm,clips.get(b))
  return pcm
 }
 AudioNode.prototype.connect=function(dest,...args){
  const r=wire.call(this,dest,...args)
  output.set(this,dest)
  return r
 }
 AudioBufferSourceNode.prototype.start=function(...args){
  const name=clips.get(this.buffer)
  if(!name||!window.keepContacts||this.loop)return start.apply(this,args)
  const gain=output.get(this),j=takes.length
  // Spatial field accents run through filters. Keep those and all beds outside the contact stem.
  if(output.get(gain)!==ac?.destination){
   if(!/^(petalreach|sky|night)-/.test(name))errors.push('unrecognized route '+name)
   return start.apply(this,args)
  }
  if(!taps||this.context!==ac||this.buffer.numberOfChannels!==1||args.length||j>=32){
   errors.push('unverified voice '+name)
   return start.apply(this,args)
  }
  wire.call(this,taps[j*2])
  wire.call(gain,taps[j*2+1])
  const t={name,family:name.replace(/-\d+$/,''),sr:ac.sampleRate,level:gain.gain.value,
   rate:this.playbackRate.value,at:performance.now(),clock:Math.round(ac.currentTime*ac.sampleRate)}
  takes.push({t,blocks:new Map()})
  this.addEventListener('ended',()=>{t.ended=true},{once:true})
  return start.apply(this,args)
 }
 window.contacts=()=>{
  const marks=takes.map(take=>{
   const {t,blocks}=take,keys=[...blocks.keys()].sort((a,b)=>a-b)
   if(!keys.length||!t.ended)errors.push('incomplete '+t.name)
   t.renderFrame=keys[0]
   t.samples=keys.at(-1)+128-keys[0]
   take.pcm=new Float32Array(t.samples*2)
   let peak=0,worst=0,compared=0
   for(const [frame,[dry,l,r]] of blocks)for(let i=0;i<128;i++){
    const n=frame-t.renderFrame+i
    take.pcm[2*n]=l[i];take.pcm[2*n+1]=r[i]
    peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
    // The final voice can be released by another cue. Test the attack gain
    // against the same rendered audio, then retain the actual release.
    if(n>=1&&n<960&&dry[i]){
     worst=Math.max(worst,Math.abs(l[i]-dry[i]*t.level),Math.abs(r[i]-dry[i]*t.level))
     compared++
    }
   }
   if(!peak||!compared||worst>1e-6)errors.push(t.name+' attack gain '+worst+' at '+compared)
   return {...t,compared,worst}
  })
  return {marks,inputs,status:{errors,count:takes.length,witnessed,clockSkew}}
 }
 window.audioSample=()=>Math.round(ac.currentTime*ac.sampleRate)
 window.mirrorReady=()=>!!taps
 window.voicesDone=()=>takes.length&&takes.every(v=>v.t.ended&&v.blocks.size)
 window.channelPair=i=>{
  const b=new Uint8Array(takes[i].pcm.buffer)
  let s=''
  for(let j=0;j<b.length;j+=24000)s+=btoa(String.fromCharCode(...b.subarray(j,j+24000)))
  return s
 }
}


// CSS bounds are framing witnesses only. The camera never edits the page.
function sample(){
 const id=k=>document.querySelector('[data-testid="'+k+'"]')
 const text=k=>id(k)?.innerText?.replace(/\s+/g,' ').trim()||undefined
 const label=k=>id(k)?.getAttribute('aria-label')??undefined
 const grid=id('line-board'),turn=id('lockpick')
 return {at:performance.now(),ring:!!document.querySelector(':focus-visible'),notice:!!id('network-notice'),
   cm:text('guess'),tally:text('scale-stamp'),locked:label('scale-stamp'),landed:!!id('tab-Map'),
   fill:text('line-progress'),next:label('line-board'),hint:grid?text('line-hint'):undefined,
   results:!!id('results'),verdict:text('result-verdict'),tries:text('lockpick-tries'),
   status:text('lockpick-status'),dials:turn?[0,1,2,3,4].map(i=>label('dial-0-'+i)):undefined}
}

function boxes(){
 const nodes=[...document.querySelectorAll('[data-testid],canvas')].filter(e=>
  /^(scale-reference|scale-target|guess|ruler|drop|line-board|line-progress|dial-0-\d|lockpick-status|key-[qmt]|lockpick-try)$/.test(e.dataset.testid)
  ||e.matches('[data-testid=line-board] canvas'))
 return Object.fromEntries(nodes.map(e=>{
  const {x,y,width,height}=e.getBoundingClientRect()
  return [e.dataset.testid||'canvas',{x,y,width,height}]
 }))
}

function delta(previous,current){
 const a=new Uint32Array(previous.buffer,previous.byteOffset,previous.byteLength/4)
 const b=new Uint32Array(current.buffer,current.byteOffset,current.byteLength/4)
 for(let i=0;i<a.length;i++)a[i]^=b[i]
 return previous
}

async function take(){
 assert(!existsSync(dir),'Choose a fresh take name')
 const before=headroom()
 console.log(game,mode,VW+'x'+VH,'DPR',scale,before)
 if(scale>1){
  assert(before.freeRamGiB>10&&before.freeCommitGiB>8,'Insufficient memory for a native take')
  assert(room()>470_000_000,'Insufficient scratch budget')
 }
 mkdirSync(dir+'/pixels',{recursive:true})
 mkdirSync(dir+'/selects')
 const b=await chromium.launch({args:['--disable-background-networking','--disable-background-timer-throttling',
   '--force-color-profile=srgb','--num-raster-threads=1','--renderer-process-limit=1']})
 try{
  const page=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:VW,height:VH},locale:'en-US',
   timezoneId:'UTC',deviceScaleFactor:scale,serviceWorkers:'block'})
  const c=await page.context().newCDPSession(page), id=k=>page.getByTestId(k)
  const errors=[],history=[],cuts=[],observations={},blocked={service:0,external:0,write:0}
  page.on('pageerror',e=>errors.push(e.message.slice(0,120)))
  await page.routeWebSocket('**/*',s=>s.close())
  await page.route('**/*',r=>{
   const q=r.request()
   if(!q.url().startsWith(base)){blocked.external++;return r.abort()}
   if(q.url().includes('_play')){blocked.service++;return r.abort()}
   if(q.method()!=='GET'){blocked.write++;return r.abort()}
   return r.continue()
  })
  await page.addInitScript(listen)
  await page.clock.install({time:new Date('2027-01-01T12:00:00Z')})
  await page.goto(base+ticket,{waitUntil:'domcontentloaded'})
  await id(({scale:'drop',line:'line-board',lockpick:'key-t'})[game]).waitFor({timeout:15000})
  await page.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()))
  })
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+850)))
  const bundle=await page.evaluate(()=>[...document.scripts].map(t=>t.src.split('/').pop()).find(s=>s.startsWith('index-')))
  assert.equal(bundle,'index-03e74fa4c871c880c16d45fcf9d13c99.js','wrong local export')
  const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1}]})
  const down=async k=>{
   const {x,y,width,height}=await id(k).boundingBox()
   await touch('Start',x+width/2,y+height/2)
  }
  const up=()=>touch('End')
  const words=()=>page.evaluate(()=>document.body.innerText.replace(/\s+/g,' '))
  const step=dt=>page.clock.runFor(dt)
  if(await id('network-notice').isVisible()){await down('network-notice');await up();await step(200)}
  // A real touch on the static title unlocks the browser audio context.
  await touch('Start',VW*.47,23);await step(65);await up();await step(230)
  await page.waitForFunction(()=>window.mirrorReady(),undefined,{polling:40,timeout:5000})
  observations.initial=await words()
  const geometry=await page.evaluate(boxes)
  observations.before=geometry
  const point=i=>{
   const v=route[i],b=geometry.canvas
   return [b.x+(v%board.cols+.5)*b.width/board.cols,b.y+(Math.floor(v/board.cols)+.5)*b.height/board.rows]
  }
  const drag=async(a,z,f0,f1,f)=>{
   const t=(f-f0)/(f1-f0),u=t*t*(3-2*t)
   await touch('Move',...a.map((p,i)=>p+(z[i]-p)*u))
  }
  // The ordinary replay links only choose a board. Enter every previous
  // square and letter through the same touch surface as the featured action.
  if(board){
   assert(isPathComplete(board,route))
   assert.deepEqual(route.slice(9,15),[15,20,21,22,23,24])
   await touch('Start',...point(0))
   for(let i=1;i<=9;i++){await step(175);await touch('Move',...point(i))}
   await step(95);await up();await step(650)
   observations.played=route.slice(0,10)
   assert.equal(await id('line-progress').innerText(),'10 / 25')
  }
  if(game==='lockpick'){
   const v=lockpickView(lockpick.generate(seed,'easy','en','endless'),[[...word]])
   assert(v&&!v.solved&&!v.over)
   assert.deepEqual(v.locks[0].marks,['none','lock','rattle','none','lock'])
   for(const letter of word.slice(0,4)){await down('key-'+letter);await step(70);await up();await step(180)}
   await step(520)
  }
  const {epoch,audioZero}=await page.evaluate(()=>{
   window.keepContacts=true
   return {epoch:performance.now(),audioZero:window.audioSample()}
  })
  const start=performance.now()
  let previous=Buffer.alloc(W*H*4)
  for(let f=first;f<end;f++){
   // A second pass paces the exact gesture with the live render clock.
   // No screenshot stalls between pencil down and the real game release.
   if(live){
    const delay=start+ms(f)-performance.now()
    if(delay>0)await new Promise(r=>setTimeout(r,delay))
   }
   if(f!==first)await step(ms(f)-ms(f-1))
   if(game==='scale'){
    const r=geometry.ruler
    const pos=cm=>[r.x+14+(r.width-28)*(cm-14)/30,r.y+r.height/2]
    if(f===632)await touch('Start',...pos(22))
    if(f>632&&f<650)await drag(pos(22),pos(30),632,649,f)
    if(f===650)await up()
    if(f===654){assert.equal(await id('guess').innerText(),'30 cm');await down('drop')}
    if(f===657)await up()
    if(f>=682&&f<=685&&await id('network-notice').isVisible()){await down('network-notice');await up()}
   }
   if(board){
    const sections=[[679,9,[685,690,696,702,707]],[747,14,Array.from({length:10},(_,i)=>751+4*i)]]
    for(const [start,index,arrivals] of sections){
     if(f===start)await touch('Start',...point(index))
     const j=arrivals.findIndex(at=>f<=at)
     if(f>start&&j>=0)await drag(point(index+j),point(index+j+1),arrivals[j-1]??start,arrivals[j],f)
     if(f===arrivals.at(-1)+1)await up()
    }
   }
   if(game==='lockpick'){
    if(f===727)await down('key-t')
    if(f===730||f===736)await up()
    if(f===733)await down('lockpick-try')
   }
   const png=live?null:await page.screenshot({type:'png',scale:'device',caret:'initial'})
   const s=await page.evaluate(sample)
   s.at-=epoch
   history.push({f,...s})
   if(f===cut)observations.in=await words()
   if(f===out-1){observations.cut=await words();observations.after=await page.evaluate(boxes)}
   if(live)continue
   if(stills.has(f))save('selects/'+stamp(f)+'.png',png)
   const {width,height,data:rgba}=PNG.sync.read(png)
   assert(width===W&&height===H&&rgba.length===4*W*H)
   const digest=hash(rgba)
   cuts.push(digest)
   if(digest!==cuts.at(-2))save('pixels/'+stamp(f)+'.bin',deflateSync(delta(previous,rgba),{level:2}))
   previous=rgba
   if((f-first)%24===0||f===end-1){
    console.log(stamp(f),s.cm??s.fill??s.tries??s.verdict??'map',Math.round(bytes(dir)/1e6)+' MB')
    assert(room()>240_000_000)
    if(scale>1){
     const now=headroom()
     assert(now.freeRamGiB>4&&now.freeCommitGiB>3,'Stop for memory pressure')
    }
   }
  }
  observations.final=await words()
  observations.progress=await page.evaluate(()=>{
   const save=JSON.parse(localStorage.getItem('witlands.journey.2')||'null')?.save
   return {rounds:save?.rounds,line:save?.stats?.line?.best,scale:save?.stats?.scale?.best}
  })
  await page.waitForFunction(()=>window.voicesDone(),undefined,{polling:35,timeout:5000})
  const {inputs,marks,status}=await page.evaluate(()=>window.contacts())
  for(const x of [...inputs,...marks]){x.at-=epoch;x.frame=+(first+x.at*fps/1000).toFixed(4)}
  json('capture.json',{bundle,base,ticket,game,seed,live,audioZero,W,H,scale,VW,VH,fps,first,end,cut,out,headroom:before,
   blocked,errors,observations,inputs,marks,status,history,cuts})
  console.log('Voices',marks.map(x=>x.name+'@'+x.frame).join(' '),status)
  const pieces=[]
  for(const [i,v] of marks.entries()){
   const pcm=Buffer.from(await page.evaluate(i=>window.channelPair(i),i),'base64')
   assert.equal(pcm.length,v.samples*8)
   pieces.push(pcm)
  }
  save('post-gain.f32',Buffer.concat(pieces))
 }finally{await b.close()}
}

function validate(d){
 const {history:h,inputs,marks,status,observations:o}=d
 const at=f=>h[f-first]
 const events=(k,event)=>inputs.filter(e=>e.k===k&&e.event===event&&e.at>=0).map(e=>Math.round(e.frame))
 const count=k=>marks.filter(t=>t.family===k).length
 assert.equal(d.base,base)
 assert.equal(d.ticket,ticket)
 assert.equal(d.game,game)
 assert.equal(d.seed,seed)
 assert.equal(d.fps,24)
 assert.equal(d.W,d.VW*d.scale)
 assert.equal(d.H,d.VH*d.scale)
 assert.equal(h.length,n)
 assert.equal(d.cuts.length,d.live?0:n)
 assert(!d.blocked.external&&!d.blocked.write)
 assert.deepEqual(d.errors,[])
 assert.deepEqual(status.errors,[])
 assert.equal(status.count,marks.length)
 assert(h.every((v,i)=>v.f===first+i&&Math.abs(v.at-ms(v.f))<.01))
 assert(h.every(v=>v.f>=out+24||!v.ring&&!v.notice),'check the handles for UI interruptions')
 assert(!inputs.some(e=>e.event==='pointercancel'))
 assert(marks.every(t=>t.ended&&t.sr===48000&&t.compared>0&&t.worst<1e-6))
 if(game==='scale'){
  assert.match(o.in,/Football 22 cm Pip 22 cm/)
  assert.deepEqual(events('ruler','pointerdown'),[632])
  assert.deepEqual(events('ruler','pointerup'),[650])
  assert.deepEqual(events('drop','click'),[657])
  assert.equal(at(624).cm,'22 cm')
  assert.equal(at(650).cm,'30 cm')
  assert.equal(at(656).locked,undefined)
  assert.equal(at(657).locked,'100 / 100')
  assert.match(o.cut,/You chose 30 cm/)
  assert.match(o.final,/Grove captured · 100/)
  assert.equal(o.progress.scale,100)
  assert(count('stretching')&&count('key-primary')===1&&count('object-lands')===1)
 }else if(game==='line'){
  assert.deepEqual(events('line-board','pointerdown'),[679,747])
  assert.deepEqual(events('line-board','pointerup'),[708,788])
  assert.equal(at(cut).fill,'10 / 25')
  assert(h.filter(v=>v.f>=708&&v.f<747).every(v=>v.fill==='15 / 25'&&v.hint==='Next #5'))
  assert.deepEqual([...new Set(h.filter(v=>v.fill).map(v=>parseInt(v.fill)))],Array.from({length:16},(_,i)=>i+10))
  assert(h.find(v=>v.fill==='25 / 25')?.f>=out+24)
  assert(at(end-1).results&&/One Line/.test(o.final))
  assert.equal(o.progress.rounds,1)
  assert(count('line-draws')>=1&&count('good-hit')>=2&&count('great-hit')===1&&count('score-lands')===1)
 }else{
  assert.deepEqual(events('key-t','pointerdown'),[727])
  assert.deepEqual(events('lockpick-try','click'),[736])
  assert.deepEqual(at(cut).dials.map(s=>s.split(': ')[1]),['L','I','G','H','empty'])
  assert.equal(at(735).dials[4],'Dial 5: T')
  assert.equal(at(735).tries,'Try 1/6')
  assert.equal(at(out-1).tries,'Try 2/6')
  assert.deepEqual(at(out-1).dials.map(s=>s.split(', ')[1]),['not in the lock','locked','rattles','not in the lock','locked'])
  assert.match(o.final,/Still loose · G/)
  assert.equal(o.progress.rounds,0)
  assert(count('dial-locks')===2&&count('dial-rattles')===1&&!count('vault-opens'))
 }
}

function wav(signal){
 const n=signal.length*3,b=Buffer.alloc(n+44)
 b.write('RIFF');b.writeUInt32LE(n+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16)
 b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(288000,28)
 b.writeUInt16LE(6,32);b.writeUInt16LE(24,34);b.write('data',36);b.writeUInt32LE(n,40)
 for(let i=0;i<signal.length;i++){
  assert(Number.isFinite(signal[i])&&Math.abs(signal[i])<.99999)
  b.writeIntLE(Math.round(signal[i]*8388608),44+i*3,3)
 }
 return b
}


function csv(file,rows){
 const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"'
 save(file,[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).map(cell).join(','))].join('\n')+'\n')
}

function sound(d){
 const buf=readFileSync(path('post-gain.f32'))
 const pcm=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
 const tracks=new Map(),sum=new Float64Array(n*4000)
 const anchor=d.inputs.find(e=>e.event==='pointerdown'&&e.at>=0)
 const sync=anchor.audio-Math.round(anchor.at*48)
 let offset=0
 const cues=d.marks.map(v=>{
  const lag=v.renderFrame-v.clock
  assert(lag>=0&&lag<=512,'render lag '+lag)
  const local=d.live?v.renderFrame-sync:Math.round(48*v.at)+lag
  assert(local>=0&&local+v.samples<=n*2000,'contact exceeds handle '+v.name)
  if(!tracks.has(v.family))tracks.set(v.family,new Float64Array(sum.length))
  const track=tracks.get(v.family)
  let peak=0,p=0
  for(let i=local*2;i<(local+v.samples)*2;i++){
   const x=pcm[offset++]
   if(Math.abs(x)>peak){peak=Math.abs(x);p=Math.floor(i/2)}
   sum[i]+=x;track[i]+=x
  }
  assert(peak>0)
  return {name:v.name,stem:v.family,requested_b01:v.frame,rendered_b01:first+local/2000,
   first_sample:local,end_sample_exclusive:local+v.samples,peak_b01:first+p/2000,
   peak_dbfs:(20*Math.log10(peak)).toFixed(3),gain:v.level,rate:v.rate,quantum_lag:lag,
   attack_error:v.worst,attack_samples:v.compared}
 })
 assert.equal(offset,pcm.length)
 const events=d.inputs.map(t=>({b01:t.frame,target:t.k,action:t.event,x:t.x,y:t.y,
  render_clock_sample:t.audio,sync_frame:d.live?first+(t.audio-sync)/2000:''}))
 const rows=d.history.map((s,i)=>({
  b01:s.f,source_index:i,cut_index:s.f>=cut&&s.f<out?s.f-cut:'',ms:s.at,
  inputs:events.filter(x=>Math.round(x.b01)===s.f).map(x=>x.target+' '+x.action).join(' | '),
  voices:cues.filter(x=>Math.round(x.rendered_b01)===s.f).map(x=>x.name).join(' | '),
  cm:s.cm,tally:s.tally,fill:s.fill,hint:s.hint,tries:s.tries,dials:s.dials?.join(' | '),
  status:s.status,verdict:s.verdict,rgba_sha256:d.cuts[i]
 }))
 csv('frames.csv',rows)
 csv('inputs.csv',events)
 csv('contacts.csv',cues)
 mkdirSync(path('stems'))
 for(const [family,pair] of tracks)save('stems/'+family+'.wav',wav(pair))
 save('contacts.wav',wav(sum))
 save('shot.wav',wav(sum.subarray((cut-first)*4000,(out-first)*4000)))
 const farthest=Math.max(...cues.filter(x=>x.requested_b01>=cut&&x.requested_b01<out).map(x=>Math.abs(x.rendered_b01-x.requested_b01)))
 console.log(d.live?'Live audio':'Frame audio',tracks.size,'stems',cues.length,'contacts. Max in-cut dispatch to PCM offset',farthest.toFixed(3),'frames')
}

const opts=['-nostdin','-hide_banner','-loglevel','error','-n','-threads','1','-filter_threads','1','-filter_complex_threads','1']
const lossless=['-c:v','libx264rgb','-crf','0','-preset','veryfast','-tune','zerolatency',
 '-g','48','-sc_threshold','0','-threads','1','-pix_fmt','rgb24','-colorspace','0','-color_trc','iec61966-2-1',
 '-color_primaries','bt709','-color_range','pc','-video_track_timescale','24000']
function tool(args,cmd='ffmpeg'){
 const r=spawnSync(cmd,cmd==='ffmpeg'?[...opts,...args]:args,{encoding:'utf8',maxBuffer:2e6})
 if(r.error)throw r.error
 assert.equal(r.status,0,r.stderr)
 return r.stdout
}
function verify(file,width,height,n,reference){
 const {streams}=JSON.parse(tool(['-v','error','-show_entries',
  'stream=codec_type,codec_name,pix_fmt,width,height,sample_rate,channels,avg_frame_rate,nb_frames,start_time,duration',
  '-of','json',path(file)],'ffprobe'))
 const video=streams.find(s=>s.codec_type==='video')
 assert(video.width===width&&video.height===height)
 assert.equal(video.avg_frame_rate,'24/1')
 assert.equal(+video.nb_frames,n)
 assert(+video.start_time===0&&Math.abs(+video.duration-n/fps)<.0001)
 if(reference){
  const hashes=tool(['-i',path(file),'-map','0:v','-threads','1','-pix_fmt','rgba','-f','framehash','-hash','sha256','-'])
   .split(/\r?\n/).filter(s=>s.startsWith('0,')).map(s=>s.split(',').pop().trim())
  assert.equal(hashes.length,n)
  for(let i=0;i<n;i++)assert.equal(hashes[i],reference[i],file+' decoded RGB mismatch at '+i)
 }
 console.log(file,width+'x'+height,n,reference?'verified pixel-for-pixel':'review',Math.round(statSync(path(file)).size/1e6)+' MB')
 return streams
}

function sourceFrame(f,current){
 const file=path('pixels/'+stamp(f)+'.bin')
 return existsSync(file)?delta(current,inflateSync(readFileSync(file))):current
}
async function master(d){
 const file=path('source.mov')
 if(existsSync(file))return
 const ff=spawn('ffmpeg',[...opts,'-f','rawvideo','-video_size',d.W+'x'+d.H,'-pix_fmt','rgba','-framerate','24',
  '-i','pipe:0','-i',path('contacts.wav'),'-map','0:v','-map','1:a','-c:a','copy',...lossless,'-fs',String(room()-10_000_000),file],
  {stdio:['pipe','ignore','inherit']})
 const exited=once(ff,'close')
 let pixels=Buffer.alloc(d.W*d.H*4)
 try{
  for(let f=first;f<end;f++){
   pixels=sourceFrame(f,pixels)
   if(f%24===0)assert(room()>80_000_000,'spool cap')
   // Wait for each pipe write before reusing the buffer.
   await new Promise((ok,fail)=>ff.stdin.write(pixels,err=>err?fail(err):ok()))
  }
 }finally{ff.stdin.end()}
 const [code]=await exited
 assert.equal(code,0)
}

function checkSound(file,expected){
 const digest=tool(['-v','error','-i',path(file),'-map','0:a','-c:a','pcm_s24le','-f','hash','-hash','sha256','-']).trim()
 assert.equal(digest,'SHA256='+hash(readFileSync(path(expected)).subarray(44)))
}

async function finish(){
 const d=read('capture.json')
 validate(d)
 if(!existsSync(path('shot.wav')))sound(d)
 const check={game,seed,ticket,bundle:d.bundle,capture:[first,end],cut:[cut,out],fps,viewport:[d.VW,d.VH],
  dimensions:[d.W,d.H],channels:2,sampleRate:48000,bits:24,live:d.live,count:d.marks.length,
  largestAttackError:Math.max(...d.marks.map(t=>t.worst)),end:d.observations.final,progress:d.observations.progress}
 if(!d.live){
  await master(d)
  check.streams=verify('source.mov',d.W,d.H,n,d.cuts)
  checkSound('source.mov','contacts.wav')
 }
 if(!existsSync(path('verified.json')))json('verified.json',check)
 console.log(check.progress,'scratch MB',Math.ceil(bytes(root)/1e6))
 assert(room()>0)
}
if(mode!=='--finish')await take()
await finish()
