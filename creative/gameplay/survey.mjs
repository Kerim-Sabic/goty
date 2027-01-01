// Run from the game root. B01 uses 24 fps, inclusive in and exclusive out.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,existsSync,readdirSync,statSync,readFileSync,writeFileSync} from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import {deflateSync,inflateSync} from 'node:zlib'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const [, ,name,mode='--take']=process.argv
assert(/^[a-z0-9][a-z0-9-]{0,45}$/.test(name??'')&&['--take','--pilot','--finish'].includes(mode),
 'node creative/gameplay/survey.mjs fresh-name [--pilot|--take|--finish]')
const root='.cache/quality/nabke/bridge-film', dir=root+'/'+name, base='http://127.0.0.1:8700/'
const fps=24, end=406, handle=96, scale=mode==='--pilot'?1:5, W=432*scale,H=768*scale
const path=f=>dir+'/'+f, stamp=f=>'f'+String(f).padStart(3,'0')
const bytes=d=>!existsSync(d)?0:readdirSync(d,{withFileTypes:true}).reduce((s,e)=>
 s+(e.isDirectory()?bytes(d+'/'+e.name):statSync(d+'/'+e.name).size),0)
const room=()=>1_480_000_000-bytes(root)
const save=(f,b)=>writeFileSync(path(f),b,{flag:'wx'})
const json=(f,o)=>save(f,JSON.stringify(o,null,2)+'\n')
const read=f=>JSON.parse(readFileSync(path(f),'utf8'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const ms=f=>Math.round(1000*f/fps)
const stills=[0,29,49,78,96,120,199,224,251,285,288,292,296,299,302,331,362,373,382,405]

// Mirror individual contacts *after* the game's gain and pan. The native output,
// player and clocks remain connected. Music, ambience and other layers never enter.
function listen(){
 const takes=[],errors=[],inputs=[],output=new WeakMap(),clips=new WeakMap()
 const bytes=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
 const wire=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
 const keys=['key-soft','rail-tick','key-primary','bridge-seat','pip-paw','pip-curious']
 const buses=keys.map(()=>new Map())
 let ac,nodes,sink
 for(const event of ['pointerdown','pointerup','pointercancel','click']){
  addEventListener(event,e=>{
   if(!e.isTrusted)return
   const k=e.target.closest?.('[data-testid]')?.dataset.testid
   inputs.push({event,k,x:e.clientX,y:e.clientY,at:performance.now()})
  },true)
 }
 // One continuous mirror. Keep only packets containing sound. This avoids
 // resetting a recorder for every short contact or keeping long silent blocks.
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
  sink=new AudioWorkletNode(ac,'contacts',{numberOfInputs:keys.length,numberOfOutputs:0,
    channelCount:2,channelCountMode:'explicit'})
  sink.port.onmessage=({data:{j,frame,l,r}})=>{
   if(buses[j].has(frame))errors.push('duplicate '+keys[j]+' quantum')
   buses[j].set(frame,[l,r])
  }
  nodes=keys.map((_,j)=>{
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
  const name=clips.get(this.buffer)
  const bus=keys.indexOf(name?.replace(/-\d+$/,''))
  if(bus<0||!window.keepContacts)return start.apply(this,args)
  const gain=output.get(this),pan=output.get(gain),tail=pan===ac.destination?gain:pan
  const src=this.buffer,sr=ac.sampleRate
  if(!nodes||this.context!==ac||output.get(tail)!==ac.destination||src.numberOfChannels!==1||args.length||this.playbackRate.value!==1){
    errors.push('unverified path '+name)
    return start.apply(this,args)
  }
  wire.call(tail,nodes[bus])
  const t={name,sr,level:gain.gain.value,pan:pan.pan?.value??null,rate:this.playbackRate.value,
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
    const a=(t.pan+1)*Math.PI/4
    const gl=t.level*(t.pan==null?1:Math.cos(a)),gr=t.level*(t.pan==null?1:Math.sin(a))
    // Audio rendering can begin on the next quantum. Find the actual start by
    // checking BOTH channels, every sample, against the decoded mono buffer.
    // Only the observed post-gain stereo packets go into the edit.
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
    // Some Chromium renders attenuate only sample zero by sqrt(1/2).
    // Recognize that exact two-channel boundary. Keep the original PCM
    // and report the unadjusted difference. No padding or repair.
    if(first===0&&last===0&&best<1e-4&&
       Math.abs(take.pcm[0]-original[0]*gl*Math.SQRT1_2)<1e-9&&
       Math.abs(take.pcm[1]-original[0]*gr*Math.SQRT1_2)<1e-9)t.firstSampleFactor=Math.SQRT1_2
    if(!sum||(best>1e-6&&!t.firstSampleFactor))errors.push(t.name+' sample mismatch '+best)
    marks.push(t)
  }
  return {marks,inputs,status:{errors,count:takes.length}}
 }
 window.channelPair=i=>{
  const b=new Uint8Array(takes[i].pcm.buffer)
  let s=''
  for(let j=0;j<b.length;j+=24000)s+=btoa(String.fromCharCode(...b.subarray(j,j+24000)))
  return s
 }
}

// Measure the third hinge and the walk directly from the sprite transforms.
function sample(){
 const get=k=>document.querySelector('[data-testid="'+k+'"]'), text=k=>get(k)?.innerText
 const scene=get('crossing-scene'),pip=get('crossing-pip'),land=get('crossing-landing')
 const xy=n=>new DOMMatrixReadOnly(getComputedStyle(n).transform==='none'?undefined:getComputedStyle(n).transform)
 const cell=n=>{
  if(!n)return null
  const m=xy(n.firstElementChild),r=n.getBoundingClientRect()
  return Math.round(-m.e/r.width)+4*Math.round(-m.f/r.height)||0
 }
 const w=scene?.getBoundingClientRect().width
 return {at:performance.now(),cm:text('guess'),reading:text('survey-reading'),reference:text('rail-metres'),
   ready:!!get('survey-garden'),hinge:cell(get('crossing-section-3')),
   gait:pip?Math.round(xy(pip).e*120/(w*.76)):null,walk:cell(pip),
   look:land&&+getComputedStyle(land).opacity?cell(land):null,
   ring:!!document.querySelector(':focus-visible'),notice:!!get('network-notice')}
}

function validate({W,H,scale,history,observations,marks,status,errors,inputs,cuts,blocked}){
 assert.equal(W,432*scale)
 assert.equal(H,768*scale)
 assert([1,5].includes(scale))
 assert.equal(cuts.length,end)
 assert.equal(history.length,end)
 assert.equal(marks.length,status.count)
 assert.equal(blocked.external,0)
 assert.equal(history[0].cm,'22 cm')
 assert.equal(history[29].cm,'30 cm')
 assert.match(observations.map,/Grove captured · 100/)
 assert.match(observations.answer,/Actual 5\.0 m · 100\/100 You 5\.0 m · Exact/)
 assert.deepEqual(status.errors,[])
 assert.deepEqual(errors,[])
 assert.deepEqual(observations.last,{seed:0,guess:5,score:100})
 assert.deepEqual(history.slice(288,300).map(v=>v.hinge),Array.from({length:12},(_,i)=>i))
 assert.deepEqual([...new Set(history.slice(200,284).map(v=>v.reading))],Array.from({length:21},(_,i)=>(3+i/10).toFixed(1)+' m'))
 assert(!inputs.some(e=>e.event==='pointercancel'))
 assert.equal(marks.filter(v=>v.name.startsWith('pip-paw')).length,20)
 for(const k of ['bridge-seat','pip-curious','key-primary','key-soft'])assert.equal(marks.filter(v=>v.name.startsWith(k)).length,1)
 assert(marks.some(v=>v.name.startsWith('rail-tick')))
 for(const k of ['map-canal','survey-ruler','survey-lock']){
  const events=inputs.filter(x=>x.k===k&&x.event.startsWith('pointer'))
  assert.deepEqual(events.map(x=>x.event),['pointerdown','pointerup'])
 }
 assert.equal(history[120].reading,'3.0 m')
 assert(history.slice(250,288).every(x=>x.reading==='5.0 m'))
 assert(history.slice(handle).every(x=>x.reference==='2.0 m'&&!x.ring&&!x.notice))
 assert(history.slice(288).every(x=>x.ready))
 assert(history.every((v,i)=>v.f===i&&Math.abs(v.at-ms(i))<.01))
 assert.equal(history.at(-1).gait,120)
 assert(history.some(x=>x.look))
 assert(marks.every(v=>v.sr===48000&&v.rate===1&&(v.residual<=1e-6||
   (v.firstSampleFactor===Math.SQRT1_2&&v.diff.first===0&&v.diff.last===0&&v.residual<1e-4))))
}

function delta(previous,current){
 const a=new Uint32Array(previous.buffer,previous.byteOffset,previous.byteLength/4)
 const b=new Uint32Array(current.buffer,current.byteOffset,current.byteLength/4)
 for(let i=0;i<a.length;i++)a[i]^=b[i]
 return previous
}

async function take(){
 assert(!existsSync(dir),'Choose a fresh take name to protect the previous recordings')
 mkdirSync(dir+'/pixels',{recursive:true})
 mkdirSync(dir+'/selects')
 const b=await chromium.launch({args:['--disable-background-networking','--disable-background-timer-throttling',
   '--force-color-profile=srgb','--num-raster-threads=2','--renderer-process-limit=1']})
 try{
  const page=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:432,height:768},locale:'en-US',
   timezoneId:'UTC',deviceScaleFactor:scale,serviceWorkers:'block'})
  const c=await page.context().newCDPSession(page), id=k=>page.getByTestId(k)
  const errors=[],history=[],cuts=[],observations={},blocked={service:0,external:0}
  page.on('pageerror',e=>errors.push(e.message.slice(0,120)))
  await page.routeWebSocket('**/*',s=>s.close())
  await page.route('**/*',r=>{
   const q=r.request()
   if(!q.url().startsWith(base)){blocked.external++;return r.abort()}
   if(q.method()!=='GET'||q.url().includes('_play')){blocked.service++;return r.abort()}
   return r.continue()
  })
  await page.addInitScript(listen)
  await page.clock.install({time:new Date('2027-01-01T12:00:00Z')})
  await page.goto(base+'?locale=en',{waitUntil:'domcontentloaded'})
  const decode=()=>page.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()))
  })
  await id('drop').waitFor()
  await decode()
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+750)))
  const bundle=await page.evaluate(()=>[...document.scripts].map(t=>t.src.split('/').pop()).find(s=>s.startsWith('index-')))
  const epoch=await page.evaluate(()=>performance.now())
  const r=await id('ruler').boundingBox()
  const px=v=>r.x+14+(r.width-28)*(v-14)/30
  const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1}]})
  const down=async k=>{
   const {x,y,width,height}=await id(k).boundingBox()
   await touch('Start',x+width/2,y+height/2)
  }
  const up=()=>touch('End')
  const words=()=>page.evaluate(()=>document.body.innerText.replace(/\s+/g,' '))
  const boxes=()=>page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-testid]')]
    .filter(n=>/^(rail-metres|crossing-(scene|reference|posts)|survey-(ruler|reading|lock|answer))$/.test(n.dataset.testid))
    .map(n=>{const {x,y,width,height}=n.getBoundingClientRect();return [n.dataset.testid,[x,y,width,height]]})))
  let t=0,q,previous=Buffer.alloc(W*H*4)
  const go=async n=>{if(n>t)await page.clock.runFor(n-t);t=n}
  const smooth=x=>x*x*(3-2*x)
  const observe=async f=>{
   const s=await page.evaluate(sample)
   s.at-=epoch
   history.push({f,...s})
   if(f>=handle)assert(!s.ring&&!s.notice,'unwanted overlay on '+f)
   if(f>=handle&&f<288)assert.equal(s.reference,'2.0 m')
   if(f>=288)assert(s.ready,'result missing on '+f)
   const png=await page.screenshot({type:'png',scale:'device',caret:'initial'})
   if(stills.includes(f))save('selects/'+stamp(f)+'.png',png)
   const {width,height,data:rgba}=PNG.sync.read(png)
   assert(width===W&&height===H&&rgba.length===4*W*H)
   const digest=hash(rgba)
   cuts.push(digest)
   // Reversible XOR keeps a bounded spool even when a whole screen holds.
   if(digest!==cuts.at(-2))save('pixels/'+stamp(f)+'.bin',deflateSync(delta(previous,rgba),{level:2}))
   previous=rgba
   if(f%24===0||f===end-1){
    console.log(stamp(f),s.cm??s.reading??s.hinge,Math.round(bytes(dir)/1e6)+' MB')
    assert(room()>360_000_000,'insufficient space for encode')
   }
  }
  // One fresh guest. The immutable local host can show an interruption notice
  // when offline. Close it with a real touch before entering the clean shot.
  for(let f=0;f<end;f++){
   if(f===288){await go(ms(f)-22);await up();await id('survey-answer').waitFor();await decode()}
   await go(ms(f))
   if(f===0){observations.start=await words();assert.equal(await id('guess').innerText(),'22 cm')}
   if(f===7)await touch('Start',px(22),r.y+r.height/2)
   if(f>7&&f<=23)await touch('Move',px(22+8*smooth((f-7)/16)),r.y+r.height/2)
   if(f===24)await up()
   if(f===30){assert.equal(await id('guess').innerText(),'30 cm');await down('drop')}
   if(f===33)await up()
   if(f===51){observations.lock=await words();assert.match(observations.lock,/You chose 30 cm/)}
   if(f===69&&await id('network-notice').isVisible()){await down('network-notice');await up()}
   if(f===78){
    await decode()
    observations.map=await words()
    assert.match(observations.map,/Grove captured\s*·\s*100/)
   }
   if(f===86){
    await page.evaluate(()=>{window.keepContacts=true})
    await down('map-canal')
   }
   if(f===89){await up();await id('survey-ruler').waitFor();await decode()}
   if(f===95){
    await page.locator('[data-testid="survey-lock"]:not([aria-disabled=true])').waitFor()
    await decode()
    q=await id('survey-ruler').boundingBox()
    observations.before=await boxes()
    assert.equal(await id('survey-reading').innerText(),'3.0 m')
   }
   if(f>=200&&f<=248){
    const x=q.x+18+(q.width-36)*(20+20*smooth((f-200)/48))/75
    await touch(f===200?'Start':'Move',x,q.y+q.height/2)
   }
   if(f===249)await up()
   if(f===284){assert.equal(await id('survey-reading').innerText(),'5.0 m');await down('survey-lock')}
   if(f===288){
    observations.after=await boxes()
    observations.answer=await words()
    assert.match(observations.answer,/Actual 5\.0 m · 100\/100 You 5\.0 m · Exact/)
   }
   await observe(f)
  }
  observations.last=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save?.bridge?.last)
  const {inputs,marks,status}=await page.evaluate(()=>window.contacts())
  console.log(status)
  for(const x of [...inputs,...marks]){x.at-=epoch;x.frame=+(x.at*fps/1000).toFixed(4)}
  json('capture.json',{bundle,base,W,H,scale,fps,end,handle,blocked,errors,observations,inputs,marks,status,history,cuts})
  const pieces=[]
  for(const [i,v] of marks.entries()){
   const b64=await page.evaluate(i=>window.channelPair(i),i)
   const pcm=Buffer.from(b64,'base64')
   assert.equal(pcm.length,v.length*8)
   pieces.push(pcm)
  }
  save('post-gain.f32',Buffer.concat(pieces))
  validate(read('capture.json'))
  console.log('Verified',observations.last,marks.length,'contacts at',marks[0].sr,'Hz')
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

// Touch dispatch and React can straddle the DOM read. For the edit list use
// the position of the dark index inside the thumb in the actual captured pixels.
function measurePaint(d){
 const [left,top,width]=d.observations.before['survey-ruler'],z=d.scale
 const start=left+18,track=width-36
 let frame=Buffer.alloc(d.W*d.H*4)
 for(const h of d.history.slice(0,288)){
  frame=sourceFrame(h.f,frame)
  if(h.f<handle)continue
  const y=Math.round((top+17)*z)
  let min=Infinity,max=-Infinity
  for(let x=Math.floor(start*z);x<(start+track)*z;x++){
   const i=(d.W*y+x)*4
   if(frame[i]===87&&frame[i+1]===47&&frame[i+2]===15){
    min=Math.min(min,x);max=Math.max(max,x)
   }
  }
  assert(max>=min&&max-min<6*z,'ruler index lost at '+h.f)
  h.paint=(1+7.5*((min+max+1)/(2*z)-start)/track).toFixed(1)
  assert(Math.abs(+h.paint-parseFloat(h.reading))<.101,'ruler lag at '+h.f)
 }
 const labels=d.history.slice(handle,288).map(v=>v.paint).filter((v,i,a)=>a[i-1]!==v)
 assert.deepEqual(labels,Array.from({length:21},(_,i)=>(3+i/10).toFixed(1)))
}

function stems({marks,history,inputs}){
 const buf=readFileSync(path('post-gain.f32'))
 const pcm=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
 const stems={'key-soft':'canal','rail-tick':'ruler','key-primary':'lock','bridge-seat':'seat','pip-paw':'paws','pip-curious':'look'}
 const tracks=new Map(),sum=new Float64Array(end*4000)
 let i=0
 const sheet=['name,stem,start_ms,frame_24,render_lag_samples,first_sample,peak_sample,peak_frame,end_exclusive,gain,pan,rate,peak_dbfs,residual']
 for(const v of marks){
  assert.equal(v.sr,48000)
  const key=stems[v.name.slice(0,-2)]
  assert(key)
  if(!tracks.has(key))tracks.set(key,new Float64Array(sum.length))
  const track=tracks.get(key),lag=v.renderFrame-v.clock,first=Math.round(48*v.at)+lag
  assert(lag>=0&&lag<=512&&first+v.length<=end*2000)
  let peak=0,peakAt=0
  for(let s=2*first;s<2*(first+v.length);s++){
   const x=pcm[i++]
   if(Math.abs(x)>peak){peak=Math.abs(x);peakAt=Math.floor(s/2)}
   sum[s]+=x
   track[s]+=x
  }
  assert(peak>0)
  sheet.push([v.name,key,v.at,v.frame,lag,first,peakAt,peakAt/2000,first+v.length,
    v.level,v.pan,v.rate,(20*Math.log10(peak)).toFixed(3),v.residual].join(','))
 }
 assert.equal(i,pcm.length)
 assert.equal(tracks.size,6)
 const timeline=['frame,ms,painted_estimate_m,prepaint_dom,hinge,gait,walk_sheet,look_sheet,inputs,starts']
 for(const v of history){
  const events=input=>input.filter(e=>Math.round(e.frame)===v.f)
  timeline.push([v.f,v.at,v.paint,v.reading,v.hinge,v.gait,v.walk,v.look,events(inputs).map(e=>e.k+' '+e.event).join(' | '),
    events(marks).map(e=>e.name).join(' | ')].join(','))
 }
 save('frames.csv',timeline.join('\n')+'\n')
 save('contacts.csv',sheet.join('\n')+'\n')
 mkdirSync(path('stems'))
 for(const [key,x] of tracks)save('stems/'+key+'.wav',wav(x))
 save('contacts.wav',wav(sum))
 save('contacts-in096.wav',wav(sum.subarray(handle*4000)))
 console.log('Stereo contact exports',tracks.size,'stems, 48 kHz 24 bit,',sum.length/2,'samples per channel')
}


// Preserve every RGBA pixel through the recorder and verify the decoded RGB.
// Only one encoder or one headless browser runs at a time.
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
  for(let f=0;f<end;f++){
   pixels=sourceFrame(f,pixels)
   if(f%24===0)assert(room()>80_000_000,'spool cap')
   // Wait for each pipe write before reusing the buffer.
   await new Promise((ok,fail)=>ff.stdin.write(pixels,err=>err?fail(err):ok()))
  }
 }finally{ff.stdin.end()}
 const [code]=await exited
 assert.equal(code,0)
}

// Rectangles in device pixels, top-left origin, no scaling. Keep both sights
// and the complete physical reference together in both views of the water.
const windows={
 canal:[56,832,2048,1152],rail:[56,464,2048,1536],reading:[56,2464,2048,1280]
}
function cropReferences(d){
 const result=Object.fromEntries(Object.keys(windows).map(k=>[k,[]]))
 let pixels=Buffer.alloc(d.W*d.H*4)
 for(let f=0;f<end;f++){
  pixels=sourceFrame(f,pixels)
  if(f<handle)continue
  for(const [k,[x,y,w,h]] of Object.entries(windows)){
   const hashes=result[k]
   if(hashes.length&&d.cuts[f]===d.cuts[f-1]){hashes.push(hashes.at(-1));continue}
   const digest=createHash('sha256')
   for(let j=y;j<y+h;j++){
    const at=(j*d.W+x)*4
    digest.update(pixels.subarray(at,at+w*4))
   }
   hashes.push(digest.digest('hex'))
  }
 }
 return result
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
 measurePaint(d)
 if(!existsSync(path('contacts.wav')))stems(d)
 await master(d)
 const streams={}
 streams.source=verify('source.mov',d.W,d.H,end,d.cuts)
 checkSound('source.mov','contacts.wav')
 const n=end-handle
 output('gate.mov',['-ss',String(handle/fps),'-i',path('source.mov'),'-i',path('contacts-in096.wav'),
   '-map','0:v','-map','1:a','-c','copy'],statSync(path('source.mov')).size*.4)
 streams.gate=verify('gate.mov',d.W,d.H,n,d.cuts.slice(handle))
 checkSound('gate.mov','contacts-in096.wav')
 if(d.scale===5){
  const refs=cropReferences(d)
  for(const [k,[x,y,w,h]] of Object.entries(windows)){
   output(k+'.mov',['-i',path('gate.mov'),'-vf','crop='+[w,h,x,y].join(':'),'-an',...lossless],35_000_000)
   streams[k]=verify(k+'.mov',w,h,n,refs[k])
  }
 }
 const w=d.scale===5?1080:d.W,h=d.scale===5?1920:d.H
 output('review.mp4',['-i',path('gate.mov'),'-vf','scale='+w+':'+h+':flags=lanczos:out_color_matrix=bt709',
   '-c:v','libx264','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
   '-threads','2','-crf','14','-preset','veryfast','-c:a','aac','-b:a','256k','-movflags','+faststart'],12_000_000)
 streams.review=verify('review.mp4',w,h,n)
 const first=predicate=>d.history.find(predicate)?.f
 const last=predicate=>d.history.findLast(predicate)?.f
 const sheet={
   clock:'B01, cuts exclusive, 24 fps. Subtract 96 for gate, crops and review. All stems start at B01 f000.',
   screen:[d.W,d.H],in:handle,out:end,
   crops:d.scale===5?windows:{},
   cuts:{
    firstEstimate:first(v=>v.reading),firstFive:first(v=>v.paint==='5.0'),
    hingeIn:first(v=>v.hinge===0),impact:first(v=>v.hinge===8),settled:first(v=>v.hinge===11),
    firstMoved:first(v=>v.gait>0),farBank:first(v=>v.gait===120),lookIn:first(v=>v.look),lookOut:last(v=>v.look)+1
   },
   contactCount:d.marks.length,largestDifference:Math.max(...d.marks.map(t=>t.residual)),
   bundle:d.bundle,save:d.observations.last,streams
 }
 if(!existsSync(path('verified.json')))json('verified.json',sheet)
 console.log(sheet.cuts,'scratch MB',Math.ceil(bytes(root)/1e6))
 assert(room()>0)
}
if(mode!=='--finish')await take()
await finish()
