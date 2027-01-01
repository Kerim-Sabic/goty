// Touchdown landing capture for B01 shot 09. Run from the game root. Adapted from survey.mjs (unchanged).
// 24 fps, first frame inclusive, cut out exclusive. Frame numbers are B01 numbers.
//   cut 576..624: globe at its start view, one drag f581..595, Drop f598, canopy until the cut.
//   capture 552..END: 24 frames of handle before the cut, 24 after it, and the rest of the authentic outcome.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,existsSync,readdirSync,statSync,readFileSync,writeFileSync} from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import {deflateSync,inflateSync} from 'node:zlib'
import {once} from 'node:events'
import {freemem,totalmem} from 'node:os'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const [, ,name,mode='--take',...rest]=process.argv
// The finger's travel in CSS px (right, down) for the one drag. Down moves the view north. Default: toward the north-east, toward
// Hanoi from the daily start (1.0 N 85.9 E), read off the pilot stills. The game decides the distance and the score.
const [DX,DY]=(rest.find(a=>a.startsWith('--drag='))?.slice(7)??'-52,52').split(',').map(Number)
const MODE=rest.find(a=>a.startsWith('--mode='))?.slice(7)??'daily'
assert(['daily','endless'].includes(MODE),'--mode=daily|endless')
assert(Number.isFinite(DX)&&Number.isFinite(DY)&&Math.hypot(DX,DY)>=8&&Math.hypot(DX,DY)<=200,'--drag=dx,dy in CSS px, 8 to 200 long')
assert(/^[a-z0-9][a-z0-9-]{0,45}$/.test(name??'')&&['--take','--pilot','--finish'].includes(mode),
 'node creative/gameplay/landing.mjs fresh-name [--pilot|--take|--finish]')
const root='.cache/quality/claude/landing', dir=root+'/'+name, base='http://127.0.0.1:8700/'
const fps=24, IN=552, CUT_IN=576, CUT_OUT=624, END=672, DRAG=[581,595], DROP=598
const scale=mode==='--pilot'?1:6, VW=360, VH=640, W=VW*scale, H=VH*scale, N=END-IN
const path=f=>dir+'/'+f, stamp=f=>'f'+String(f).padStart(3,'0')
const bytes=d=>!existsSync(d)?0:readdirSync(d,{withFileTypes:true}).reduce((s,e)=>
 s+(e.isDirectory()?bytes(d+'/'+e.name):statSync(d+'/'+e.name).size),0)
const room=()=>1_800_000_000-bytes(root)
const save=(f,b)=>writeFileSync(path(f),b,{flag:'wx'})
const json=(f,o)=>save(f,JSON.stringify(o,null,2)+'\n')
const read=f=>JSON.parse(readFileSync(path(f),'utf8'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const ms=f=>Math.round(1000*(f-IN)/fps)          // the page clock starts at f552
const stills=[552,575,576,580,588,595,597,598,605,615,623,624,625,630,640,647,END-1]

// Wide crop: 16:9 across the full width. Its top is fixed by the tiny layout (height < 655 in Touchdown.tsx):
// title 107, footer 149, globe centre at (canvas height + title) / 2, radius min(.453 w, .455 (canvas - title), 280).
const canvasH=VH-149,titleH=107,centreY=(canvasH+titleH)/2
// The wide window is centred on y = 250 css px, between the canopy and the aim ring, so canopy, ring and the approach all sit inside.
const wideH=Math.round(W*9/16),wideY=Math.round(250*scale-wideH/2)
const windows={wide:[0,wideY,W,wideH]}

// Reserve fixed space for one serial browser and two FFmpeg threads. The
// commit limit can change between samples as Windows adjusts paging space.
function headroom(){
 const free=freemem()/2**30,total=totalmem()/2**30
 const r=spawnSync('powershell',['-NoProfile','-Command',
  '$os=Get-CimInstance Win32_OperatingSystem; [long]$os.FreeVirtualMemory;[long]$os.TotalVirtualMemorySize'],{encoding:'utf8'})
 const [unused,capacity]=r.status===0?r.stdout.trim().split(/\s+/).map(Number):[]
 return {freeGB:+free.toFixed(1),totalGB:+total.toFixed(1),commitFreeGiB:+(unused/2**20).toFixed(2),
  committedPct:+(100*(1-unused/capacity)).toFixed(1)}
}

// Mirror individual contacts after the game's gain (and pan). Buses are allocated per cue family as they
// appear. Loops (beds), music and anything not connected gain -> destination are never captured.
function listen(){
 const takes=[],errors=[],inputs=[],output=new WeakMap(),clips=new WeakMap()
 const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
 const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
 const keys=[],buses=Array.from({length:16},()=>new Map())
 let ac,nodes,sink
 for(const event of ['pointerdown','pointerup','pointercancel','click']){
  addEventListener(event,e=>{
   if(!e.isTrusted)return
   const k=e.target.closest?.('[data-testid]')?.dataset.testid
   inputs.push({event,k,x:e.clientX,y:e.clientY,at:performance.now()})
  },true)
 }
 async function connect(context){
  ac=context
  const module=`registerProcessor('contacts',class extends AudioWorkletProcessor {
   process(inputs){
    for(let j=0;j<inputs.length;j++){
      const [l,r]=inputs[j]
      if(!l||!r)continue
      for(let i=0;i<l.length;i++)if(l[i]||r[i]){
        this.port.postMessage({j,frame:currentFrame,l,r})
        break
      }
    }
    return true
   }
  })`
  const u=URL.createObjectURL(new Blob([module],{type:'text/javascript'}))
  try{await ac.audioWorklet.addModule(u)}finally{URL.revokeObjectURL(u)}
  sink=new AudioWorkletNode(ac,'contacts',{numberOfInputs:16,numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'})
  sink.port.onmessage=({data:{j,frame,l,r}})=>{
   if(buses[j].has(frame))errors.push('duplicate '+j+' quantum')
   buses[j].set(frame,[l,r])
  }
  nodes=buses.map((_,j)=>{
    const tap=ac.createGain()
    wire.call(tap,sink,0,j)
    return tap
  })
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
  const clip=clips.get(this.buffer)
  if(!clip||!window.keepContacts||this.loop)return start.apply(this,args)
  const family=clip.replace(/-\d+$/,'')
  const gain=output.get(this),pan=output.get(gain),tail=pan===ac?.destination?gain:pan
  const src=this.buffer,sr=ac.sampleRate
  if(!nodes||this.context!==ac||output.get(tail)!==ac.destination||src.numberOfChannels!==1||args.length){
    errors.push('unverified path '+clip)
    return start.apply(this,args)
  }
  // One bus per contact, so overlapping cues never mix. Families are only a naming for the stems.
  const bus=takes.length
  if(!keys.includes(family))keys.push(family)
  if(bus>=16){errors.push('too many contacts');return start.apply(this,args)}
  wire.call(tail,nodes[bus])
  const t={name:clip,family,sr,level:gain.gain.value,pan:pan!==ac.destination?pan.pan?.value??null:null,rate:this.playbackRate.value,
   length:src.length,at:performance.now(),clock:Math.round(ac.currentTime*sr)}
  const result=start.apply(this,args)
  takes.push({t,bus,src})
  return result
 }
 window.contacts=()=>{
  const marks=[]
  for(const take of takes){
    const {t,bus,src}=take
    const original=src.getChannelData(0),blocks=buses[bus]
    if(t.rate!==1){
     // The game plays this cue at another rate. The output is the game's own resampled signal; it cannot be
     // compared sample for sample with the source, so it is kept as observed. Only this bus carries it.
     const ks=[...blocks.keys()].sort((x,y)=>x-y)
     if(!ks.length){errors.push(t.name+' silent');continue}
     t.renderFrame=ks[0];t.samples=ks.at(-1)+128-ks[0]
     take.pcm=new Float32Array(t.samples*2)
     for(const k of ks){const [l,r]=blocks.get(k);for(let j=0;j<128;j++){take.pcm[2*(k-ks[0]+j)]=l[j];take.pcm[2*(k-ks[0]+j)+1]=r[j]}}
     // Informational: distance from a linear resample of the source at this rate and gain.
     const g=t.level*(t.pan==null?1:Math.cos((t.pan+1)*Math.PI/4))
     let worst=0,peak=0
     for(let n=0;n<t.samples;n++){
      const p=n*t.rate,i0=Math.floor(p),fr=p-i0
      const v=i0+1<original.length?original[i0]*(1-fr)+original[i0+1]*fr:i0<original.length?original[i0]*(1-fr):0
      worst=Math.max(worst,Math.abs(take.pcm[2*n]-g*v));peak=Math.max(peak,Math.abs(take.pcm[2*n]))
     }
     t.observed=true;t.resampleDiff=worst;t.residual=worst/(peak||1)
     if(!peak)errors.push(t.name+' silent')
     marks.push(t);continue
    }
    t.samples=t.length
    const a=((t.pan??0)+1)*Math.PI/4
    const gl=t.level*(t.pan==null?1:Math.cos(a)),gr=t.level*(t.pan==null?1:Math.sin(a))
    // Audio rendering can begin on a later quantum. Find the actual start by checking BOTH channels,
    // every sample, against the decoded mono buffer.
    let best=Infinity
    for(let first=t.clock;first<=t.clock+512;first+=128){
     const pcm=new Float32Array(t.length*2)
     let residual=0
     for(let i=0;i<t.length;i+=128){
      const block=blocks.get(first+i)
      for(let j=0;j<Math.min(128,t.length-i);j++){
        const n=i+j,x=original[n]
        const l=block?.[0][j]??0,r=block?.[1][j]??0
        pcm[2*n]=l;pcm[2*n+1]=r
        residual=Math.max(residual,Math.abs(l-gl*x),Math.abs(r-gr*x))
      }
     }
     if(residual<best){best=residual;t.renderFrame=first;take.pcm=pcm}
     if(best<1e-7)break
    }
    t.residual=best
    let sum=0,mismatch=0,first=t.length,last=-1
    for(let i=0;i<t.length;i++){
      const l=take.pcm[2*i],r=take.pcm[2*i+1],dl=l-gl*original[i],dr=r-gr*original[i]
      sum+=l*l+r*r
      mismatch+=dl*dl+dr*dr
      if(Math.max(Math.abs(dl),Math.abs(dr))>1e-6){first=Math.min(first,i);last=i}
    }
    if(last>=0)t.diff={first,last,db:10*Math.log10(mismatch/sum)}
    // Some Chromium renders attenuate only sample zero by sqrt(1/2). Keep the original PCM, report it.
    if(first===0&&last===0&&best<1e-4&&
       Math.abs(take.pcm[0]-original[0]*gl*Math.SQRT1_2)<1e-9&&
       Math.abs(take.pcm[1]-original[0]*gr*Math.SQRT1_2)<1e-9)t.firstSampleFactor=Math.SQRT1_2
    if(!sum||(best>1e-6&&!t.firstSampleFactor))errors.push(t.name+' sample mismatch '+best)
    marks.push(t)
  }
  return {marks,inputs,families:keys.slice(),status:{errors,count:takes.length}}
 }
 window.channelPair=i=>{
  const b=new Uint8Array(takes[i].pcm.buffer)
  let s=''
  for(let j=0;j<b.length;j+=24000)s+=btoa(String.fromCharCode(...b.subarray(j,j+24000)))
  return s
 }
}

// What the page shows, read from the DOM before each screenshot.
function sample(){
 const get=k=>document.querySelector('[data-testid="'+k+'"]'),text=k=>get(k)?.innerText??null
 const action=get('touchdown-action')
 return {at:performance.now(),city:text('touchdown-city'),coords:text('coordinates'),air:!!get('steering'),
  distance:text('distance'),score:text('touchdown-score'),action:action?.getAttribute('aria-label')??action?.innerText??null,
  actionOn:action?action.getAttribute('aria-disabled')!=='true':false,practice:!!get('landing-practice'),
  ring:!!document.querySelector(':focus-visible'),notice:!!get('network-notice')}
}

function validate({W:w,H:h,scale:s,history,marks,status,errors,inputs,cuts,blocked,families}){
 assert.equal(w,VW*s);assert.equal(h,VH*s);assert([1,6].includes(s))
 assert.equal(cuts.length,N);assert.equal(history.length,N)
 assert.equal(marks.length,status.count)
 assert.equal(blocked.external,0)
 assert.deepEqual(status.errors,[]);assert.deepEqual(errors,[])
 const at=f=>history[f-IN]
 assert(history.every((v,i)=>v.f===IN+i&&Math.abs(v.at-ms(IN+i))<.01),'clock')
 assert(history.every(v=>!v.ring&&!v.notice),'unwanted overlay')
 // Start: the city is shown, the globe has not moved, and it keeps the same city to the end.
 assert(history[0].city&&history.every(v=>v.city===history[0].city))
 assert(at(CUT_IN).coords&&!at(CUT_IN).air&&at(CUT_IN).distance===null)
 assert.equal(at(DRAG[0]-1).coords,at(CUT_IN).coords)
 // One continuous drag: a single down and up on the globe, and the coordinates move.
 const g=inputs.filter(e=>e.k==='globe')
 assert.deepEqual(g.map(e=>e.event),['pointerdown','pointerup'])
 assert.notEqual(at(DRAG[1]+1).coords,at(DRAG[0]-1).coords)
 assert.equal(at(DRAG[1]+1).coords,at(DROP-2).coords)
 // Drop, then the canopy (steering panel) stays until the landing, which is after the cut.
 assert(at(DROP-1).action&&!at(DROP-1).air)
 assert(history.slice(DROP-IN+1,CUT_OUT-IN).every(v=>v.air),'canopy gone before the cut')
 const landed=history.find(v=>v.f>DROP&&!v.air)?.f
 assert(landed>=CUT_OUT,'landed before the cut '+landed)
 const shown=history.find(v=>/\d/.test(v.distance??'')&&/\d/.test(v.score??''))?.f
 assert(shown&&shown<END-4,'outcome never completed')
 assert(history.at(-1).actionOn&&/Continue/i.test(history.at(-1).action))
 assert(marks.every(v=>v.sr===48000&&(v.observed||v.residual<=1e-6||
   (v.firstSampleFactor===Math.SQRT1_2&&v.diff.first===0&&v.diff.last===0&&v.residual<1e-4))))
 assert(families.includes('parachute'),'the Drop cue was not heard')
}

function delta(previous,current){
 const a=new Uint32Array(previous.buffer,previous.byteOffset,previous.byteLength/4)
 const b=new Uint32Array(current.buffer,current.byteOffset,current.byteLength/4)
 for(let i=0;i<a.length;i++)a[i]^=b[i]
 return previous
}

async function take(){
 assert(!existsSync(dir),'Choose a fresh take name to protect the previous recordings')
 const before=headroom()
 console.log('headroom',JSON.stringify(before))
 if(mode==='--take')assert(before.freeGB>10&&before.commitFreeGiB>=8,'insufficient headroom for a full take '+JSON.stringify(before))
 mkdirSync(dir+'/pixels',{recursive:true})
 mkdirSync(dir+'/selects')
 const b=await chromium.launch({args:['--disable-background-networking','--disable-background-timer-throttling',
   '--force-color-profile=srgb','--num-raster-threads=2','--renderer-process-limit=1']})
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
  await page.goto(base+'?locale=en',{waitUntil:'domcontentloaded'})
  const decode=()=>page.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()))
  })
  const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1}]})
  const tap=async k=>{const {x,y,width,height}=await id(k).boundingBox();await touch('Start',x+width/2,y+height/2);await touch('End')}
  // Real touches, in real time, to reach a Touchdown round as a fresh guest. Nothing is injected.
  await id('drop').waitFor()
  await decode()
  await tap('drop')
  await id('plotNext').waitFor()
  await page.waitForTimeout(400)
  if(await id('network-notice').isVisible())await tap('network-notice')
  for(const n of ['tab-Play','pick-touchdown','mode-'+MODE,'launch']){await id(n).waitFor();await tap(n);await page.waitForTimeout(250)}
  await page.locator('[data-testid=touchdown-action]:not([aria-disabled=true])').waitFor({timeout:60000})
  await page.waitForFunction(()=>[...document.images].some(i=>i.src.includes('/flag.')&&i.naturalWidth)||true)
  await page.waitForTimeout(2500)                                   // globe images, fonts and the mount settle
  await decode()
  const bundle=await page.evaluate(()=>[...document.scripts].map(t=>t.src.split('/').pop()).find(s=>s.startsWith('index-')))
  const gb=await id('globe').boundingBox()
  const cx=gb.x+gb.width/2,cy=gb.y+(gb.height+titleH)/2           // the drawn globe centre (Touchdown.tsx)
  observations.mode=MODE
  observations.drag={dx:DX,dy:DY,from:[cx-DX/2,cy-DY/2],to:[cx+DX/2,cy+DY/2]}
  observations.layout={globe:gb,centre:[cx,cy],radius:Math.min(gb.width*.453,(gb.height-titleH)*.455,280),wide:windows.wide}
  observations.start={city:await id('touchdown-city').innerText(),coords:await id('coordinates').innerText()}
  await page.evaluate(()=>{window.keepContacts=true})
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+750)))
  const epoch=await page.evaluate(()=>performance.now())
  let t=0,previous=Buffer.alloc(W*H*4)
  const go=async n=>{if(n>t)await page.clock.runFor(n-t);t=n}
  const smooth=x=>x*x*(3-2*x)
  const pause=n=>new Promise(r=>setTimeout(r,n))
  const from=[cx-DX/2,cy-DY/2],to=[cx+DX/2,cy+DY/2]
  const action=await id('touchdown-action').boundingBox()
  async function observe(f){
   await pause(60)                                                // let React and the canvas commit the last step
   const s=await page.evaluate(sample)
   s.at-=epoch
   history.push({f,...s})
   const png=await page.screenshot({type:'png',scale:'device',caret:'initial'})
   if(stills.includes(f))save('selects/'+stamp(f)+'.png',png)
   const {width,height,data:rgba}=PNG.sync.read(png)
   assert(width===W&&height===H&&rgba.length===4*W*H)
   const digest=hash(rgba)
   cuts.push(digest)
   if(digest!==cuts.at(-2))save('pixels/'+stamp(f)+'.bin',deflateSync(delta(previous,rgba),{level:2}))
   previous=rgba
   if((f-IN)%24===0||f===END-1){
    console.log(stamp(f),s.coords??s.distance,s.air?'air':'',Math.round(bytes(dir)/1e6)+' MB')
    if(mode==='--take')assert(headroom().commitFreeGiB>=4,'pause for system memory')
    assert(room()>360_000_000,'insufficient space for encode')
   }
  }
  for(let f=IN;f<END;f++){
   await go(ms(f))
   if(f===DRAG[0])await touch('Start',...from)
   if(f>DRAG[0]&&f<DRAG[1]){
    const u=smooth((f-DRAG[0])/(DRAG[1]-1-DRAG[0])>1?1:(f-DRAG[0])/(DRAG[1]-1-DRAG[0]))
    await touch('Move',from[0]+(to[0]-from[0])*u,from[1]+(to[1]-from[1])*u)
   }
   if(f===DRAG[1])await touch('End')
   if(f===DROP-1)await touch('Start',action.x+action.width/2,action.y+action.height/2)
   if(f===DROP)await touch('End')
   await observe(f)
  }
  const {inputs,marks,status,families}=await page.evaluate(()=>window.contacts())
  console.log(status,families)
  for(const x of [...inputs,...marks]){x.at-=epoch;x.frame=IN+ +(x.at*fps/1000).toFixed(4)}
  json('capture.json',{bundle,base,W,H,scale,fps,in:IN,end:END,cut:[CUT_IN,CUT_OUT],drag:DRAG,drop:DROP,headroom:before,blocked,errors,observations,inputs,marks,families,status,history,cuts})
  const pieces=[]
  for(const [i,v] of marks.entries()){
   const pcm=Buffer.from(await page.evaluate(i=>window.channelPair(i),i),'base64')
   assert.equal(pcm.length,v.samples*8)
   pieces.push(pcm)
  }
  save('post-gain.f32',Buffer.concat(pieces))
  validate(read('capture.json'))
  console.log('Verified',observations.start,marks.length,'contacts',families.join(','))
 }finally{await b.close()}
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

// Stems are per cue family, all starting at f552 (the first captured frame); 2,000 samples per frame.
function stems({marks,history,inputs}){
 const buf=readFileSync(path('post-gain.f32'))
 const pcm=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
 const tracks=new Map(),sum=new Float64Array(N*4000)
 let i=0
 const sheet=['name,family,start_ms,frame_b01,render_lag_samples,first_sample,peak_sample,peak_frame_b01,end_exclusive,gain,pan,rate,peak_dbfs,residual']
 for(const v of marks){
  assert.equal(v.sr,48000)
  if(!tracks.has(v.family))tracks.set(v.family,new Float64Array(sum.length))
  const track=tracks.get(v.family),lag=v.renderFrame-v.clock,first=Math.round(48*v.at)+lag
  assert(lag>=0&&lag<=512&&first>=0&&first+v.samples<=N*2000,'contact outside the capture '+v.name+' '+first)
  let peak=0,peakAt=0
  for(let s=2*first;s<2*(first+v.samples);s++){
   const x=pcm[i++]
   if(Math.abs(x)>peak){peak=Math.abs(x);peakAt=Math.floor(s/2)}
   sum[s]+=x
   track[s]+=x
  }
  assert(peak>0)
  sheet.push([v.name,v.family,v.at,v.frame,lag,first,peakAt,IN+peakAt/2000,first+v.samples,
    v.level,v.pan,v.rate,(20*Math.log10(peak)).toFixed(3),v.observed?'observed '+v.resampleDiff.toExponential(2):v.residual].join(','))
 }
 assert.equal(i,pcm.length)
 const timeline=['frame_b01,ms,phase,city,coords,distance,score,inputs,cue_starts']
 for(const v of history){
  const events=list=>list.filter(e=>Math.round(e.frame)===v.f)
  timeline.push([v.f,v.at,v.distance?'landed':v.air?'air':'aim',JSON.stringify(v.city),JSON.stringify(v.coords),JSON.stringify(v.distance),JSON.stringify(v.score),
   events(inputs).map(e=>e.k+' '+e.event).join(' | '),events(marks).map(e=>e.name).join(' | ')].join(','))
 }
 save('frames.csv',timeline.join('\n')+'\n')
 save('contacts.csv',sheet.join('\n')+'\n')
 mkdirSync(path('stems'))
 for(const [key,x] of tracks)save('stems/'+key+'.wav',wav(x))
 save('contacts.wav',wav(sum))
 console.log('Stereo contact exports',tracks.size,'stems, 48 kHz 24 bit,',sum.length/2,'samples per channel')
}

const opts=['-nostdin','-hide_banner','-loglevel','error','-n','-threads','2','-filter_threads','1','-filter_complex_threads','1']
const lossless=['-c:v','libx264rgb','-crf','0','-preset','veryfast','-tune','zerolatency',
 '-g','48','-sc_threshold','0','-threads','2','-pix_fmt','rgb24','-colorspace','0','-color_trc','iec61966-2-1',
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
  const hashes=tool(['-i',path(file),'-map','0:v','-threads','2','-pix_fmt','rgba','-f','framehash','-hash','sha256','-'])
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
  '-i','pipe:0','-i',path('contacts.wav'),'-map','0:v','-map','1:a','-c:a','copy',...lossless,file],
  {stdio:['pipe','ignore','inherit']})
 const exited=once(ff,'close')
 let pixels=Buffer.alloc(d.W*d.H*4)
 try{
  for(let f=IN;f<END;f++){
   pixels=sourceFrame(f,pixels)
   if((f-IN)%24===0)assert(room()>80_000_000,'spool cap')
   await new Promise((ok,fail)=>ff.stdin.write(pixels,err=>err?fail(err):ok()))
  }
 }finally{ff.stdin.end()}
 const [code]=await exited
 assert.equal(code,0)
}
// Exact pixel window of the wide crop, hashed from the stored source pixels.
function cropReferences(d){
 const result=Object.fromEntries(Object.keys(windows).map(k=>[k,[]]))
 let pixels=Buffer.alloc(d.W*d.H*4)
 for(let f=IN;f<END;f++){
  pixels=sourceFrame(f,pixels)
  for(const [k,[x,y,w,h]] of Object.entries(windows)){
   const hashes=result[k]
   if(hashes.length&&d.cuts[f-IN]===d.cuts[f-IN-1]){hashes.push(hashes.at(-1));continue}
   const digest=createHash('sha256')
   for(let j=y;j<y+h;j++){const at=(j*d.W+x)*4;digest.update(pixels.subarray(at,at+w*4))}
   hashes.push(digest.digest('hex'))
  }
 }
 return result
}
// A framing reference for the wide crop: one still with the crop rectangle drawn on a COPY. Never a capture.
function framing(d){
 if(existsSync(path('framing.png')))return
 const png=PNG.sync.read(readFileSync(path('selects/'+stamp(CUT_IN+12)+'.png')))
 const [x,y,w,h]=windows.wide,t=Math.max(2,scale*2)
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
  if(i<x+t||i>=x+w-t||j<y||j<y+t||j>=y+h-t){const o=(j*png.width+i)*4;png.data[o]=255;png.data[o+1]=40;png.data[o+2]=200;png.data[o+3]=255}
 }
 save('framing.png',PNG.sync.write(png))
}
function output(file,args,cap){
 if(existsSync(path(file)))return
 assert(room()>cap,'insufficient disk budget for '+file)
 tool([...args,'-fs',String(room()-5_000_000),path(file)])
}
function checkSound(file,expected){
 const digest=tool(['-v','error','-i',path(file),'-map','0:a','-c:a','pcm_s24le','-f','hash','-hash','sha256','-']).trim()
 assert.equal(digest,'SHA256='+hash(readFileSync(path(expected)).subarray(44)))
}
async function finish(){
 const d=read('capture.json')
 validate(d)
 if(!existsSync(path('contacts.wav')))stems(d)
 await master(d)
 const streams={}
 streams.source=verify('source.mov',d.W,d.H,N,d.cuts)
 checkSound('source.mov','contacts.wav')
 const refs=cropReferences(d)
 for(const [k,[x,y,w,h]] of Object.entries(windows)){
  output(k+'.mov',['-i',path('source.mov'),'-vf','crop='+[w,h,x,y].join(':'),'-an',...lossless],35_000_000)
  streams[k]=verify(k+'.mov',w,h,N,refs[k])
 }
 framing(d)
 const w=d.scale===6?1080:d.W,h=d.scale===6?1920:d.H
 output('review.mp4',['-i',path('source.mov'),'-vf','scale='+w+':'+h+':flags=lanczos:out_color_matrix=bt709',
   '-c:v','libx264','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
   '-threads','2','-crf','14','-preset','veryfast','-c:a','aac','-b:a','256k','-movflags','+faststart'],12_000_000)
 streams.review=verify('review.mp4',w,h,N,null)
 const first=p=>d.history.find(p)?.f
 const sheet={
  clock:'B01, 24 fps, cuts exclusive. source.mov is the whole capture: f'+IN+' to f'+(END-1)+'. Its frame 0 is f'+IN+'. All audio starts at f'+IN+'.',
  screen:[d.W,d.H],viewport:[VW,VH],capture:[IN,END],cut:[CUT_IN,CUT_OUT],handles:[IN,CUT_IN,CUT_OUT,CUT_OUT+24],
  crops:windows,
  events:{dragDown:first(v=>v.f>=DRAG[0]),firstMoved:first(v=>v.coords!==d.history[0].coords),dropPressed:first(v=>v.air),
   landed:first(v=>v.f>DROP&&!v.air),outcomeShown:first(v=>/\d/.test(v.distance??'')&&/\d/.test(v.score??''))},
  start:d.observations.start,result:{distance:d.history.at(-1).distance,score:d.history.at(-1).score},
  contactCount:d.marks.length,families:d.families,largestDifference:Math.max(0,...d.marks.filter(t=>!t.observed).map(t=>t.residual)),observedContacts:d.marks.filter(t=>t.observed).length,
  bundle:d.bundle,headroom:d.headroom,streams}
 if(!existsSync(path('verified.json')))json('verified.json',sheet)
 console.log(sheet.events,sheet.result,'scratch MB',Math.ceil(bytes(root)/1e6))
 assert(room()>0)
}
if(mode!=='--finish')await take()
await finish()
