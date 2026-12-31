// Local release build, real Endless rounds and original effects. No storage edits.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {probe} from './playback-probe.mjs'
import {lasso} from '../packages/game-core/lasso.ts'
import {line,solveLine} from '../packages/game-core/line.ts'
import {mkdir,writeFile} from 'node:fs/promises'

const base=process.env.GAME_URL??'http://127.0.0.1:8517/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Use numeric loopback')
const before=process.argv.includes('--before')
const media=process.argv.includes('--webkit')
if(before===process.argv.includes('--strict'))throw Error('Use --before or --strict')
const out='.cache/quality/amrudin/puzzle-mix/'+new URL(base).port+'/'+(media?'webkit-':'chromium-')+Date.now()
await mkdir(out,{recursive:true})
console.log(out)

// Keep the real output connected. Tap its inputs into a second, outputless
// worklet, before device limiting, compression or integer conversion.
function meter(){
  const connect=AudioNode.prototype.connect
  const play=AudioBufferSourceNode.prototype.start
  const stop=AudioBufferSourceNode.prototype.stop
  const voices=new WeakMap(),chunks=[]
  let input
  AudioBufferSourceNode.prototype.start=function(...args){
    const result=play.apply(this,args)
    const e=window.played.at(-1)
    e.start=this.context.currentTime
    e.duration=this.buffer.duration/this.playbackRate.value
    voices.set(this,e)
    this.addEventListener('ended',()=>{e.ended=this.context.currentTime},{once:true})
    return result
  }
  AudioBufferSourceNode.prototype.stop=function(...args){
    const result=stop.apply(this,args)
    const e=voices.get(this)
    if(e)e.stop=args[0]||this.context.currentTime
    return result
  }
  async function install(ac){
    const script=`registerProcessor('puzzle',class extends AudioWorkletProcessor{
      constructor(){super();this.samples=new Float32Array(4096);this.i=0}
      process([channels]){
        if(channels.length===2){
          for(let t=0;t<channels[0].length;t++){
            this.samples[this.i++]=channels[0][t]
            this.samples[this.i++]=channels[1][t]
            if(this.i===this.samples.length){
              this.port.postMessage(this.samples)
              this.i=0
            }
          }
        }
        return true
      }
    })`
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
    const node=new AudioWorkletNode(ac,'puzzle',{numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'})
    node.port.onmessage=({data})=>chunks.push(data)
    input.connect(node)
    window.audioReport=()=>{
      const bytes=chunks.map(c=>btoa(String.fromCharCode(...new Uint8Array(c.buffer))))
      return {rate:ac.sampleRate,bytes,events:window.played}
    }
  }
  AudioNode.prototype.connect=function(dest,...args){
    const result=connect.call(this,dest,...args)
    if(dest===this.context.destination){
      if(!input){input=this.context.createGain();void install(this.context)}
      connect.call(this,input)
    }
    return result
  }
}

function wav(rate,data){
  const header=Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(36+data.length,4)
  header.write('WAVEfmt ',8)
  header.writeUInt32LE(16,16)
  header.writeUInt16LE(3,20) // IEEE float
  header.writeUInt16LE(2,22)
  header.writeUInt32LE(rate,24)
  header.writeUInt32LE(rate*8,28)
  header.writeUInt16LE(8,32)
  header.writeUInt16LE(32,34)
  header.write('data',36)
  header.writeUInt32LE(data.length,40)
  return Buffer.concat([header,data])
}

async function surround(p,id){
  const b=await id('tile-0').boundingBox(),end=await id('tile-5').boundingBox()
  const x=Math.round(end.x+end.width+1),y=Math.round(end.y+end.height+3),top=Math.round(b.y)-3
  const cdp=await p.context().newCDPSession(p)
  const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]})
  await send('touchStart',2,top)
  let a=2,h=top
  for(const [u,v] of [[x,top+2],[x-2,y],[5,y-2],[2,top+5]]){
    for(let i=1;i<=6;i++)await send('touchMove',Math.round(a+(u-a)*i/6),Math.round(h+(v-h)*i/6))
    a=u;h=v
  }
  await send('touchEnd')
  await cdp.detach()
  await p.waitForFunction(()=>document.querySelectorAll('[data-testid^="tile-"][aria-pressed=true]').length===4)
}

async function check(b,mode){
 const game=mode==='stroke'?'lasso':mode
 const c=await b.newContext({isMobile:true,hasTouch:true,serviceWorkers:'block',viewport:{width:390,height:844}})
 const p=await c.newPage()
 const id=k=>p.getByTestId(k),tap=async k=>{await id(k).tap()}
 p.setDefaultTimeout(12000)
 await c.routeWebSocket('**/*',s=>s.close())
 await c.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const errors=[]
 p.on('pageerror',e=>errors.push(e.name))
 await p.addInitScript({content:'('+probe.toString()+')();'+(media?'':'('+meter.toString()+')()')})
 const seed=game==='lasso'?109:25
 await p.goto(base+'?game='+game+'&mode=endless&difficulty=easy&locale=en&seed='+seed)
 const play=async sec=>p.evaluate(sec=>new Promise(done=>{
  const t=performance.now()
  const tick=()=>performance.now()-t>=sec*1000?done():requestAnimationFrame(tick)
  tick()
 }),sec)
 const shot=label=>p.screenshot({path:out+'/'+mode+'-'+label+'.png'})
 const inputs=[]
 const hit=async k=>{
  inputs.push([k,await p.evaluate(()=>performance.now())])
  await tap(k)
 }
 if(game==='line'){
  const r=line.generate(seed,'easy','en','endless'),path=solveLine(r)
  await id('line-board').waitFor()
  await play(.5)
  await p.touchscreen.tap(11,430)
  for(let i=1;i<path.length;i++){
   const k='Arrow'+({1:'Right','-1':'Left',[r.cols]:'Down',[-r.cols]:'Up'})[path[i]-path[i-1]]
   await p.keyboard.press(k)
   await play(.12)
  }
  await id('results').waitFor()
  await shot('result')
  await play(1.1)
 }else if(game==='lasso'){
  const puzzle=lasso.generate(seed,'easy','en','endless')
  await id('tile-15').waitFor()
  await play(.45)
  if(mode==='stroke'){
    await surround(p,id)
    await play(.16)
  }else for(const i of [0,1,4,6,6,5]){await hit('tile-'+i);await play(.066)}
  await hit('lasso-pull')
  await p.waitForFunction(()=>document.querySelector('[data-testid=tile-0]').getAttribute('aria-hidden')==='true')
  await play(.5)
  await shot('feedback')
  for(const group of puzzle.groups.filter(g=>!g.members.includes(0))){
    for(const i of group.members){await hit('tile-'+i);await play(.065)}
    await hit('lasso-pull')
    await play(.56)
  }
  await id('results').waitFor()
  await shot('result')
  await play(1.1)
 }
 const {rate,bytes,events}=await p.evaluate(media=>media?{events:window.played}:window.audioReport(),media)
 let metrics
 if(!media){
   const data=Buffer.concat(bytes.map(b=>Buffer.from(b,'base64')))
   const db=x=>+(20*Math.log10(x)).toFixed(2)
   let peak=0,sum=0,overs=0
   for(let i=0;i<data.length;i+=4){
     const x=data.readFloatLE(i)
     peak=Math.max(peak,Math.abs(x))
     if(Math.abs(x)>=1)overs++
     sum+=x*x
   }
   metrics={rate,ms:Math.round(data.length*125/rate),peak:db(peak),rms:db(Math.sqrt(sum*4/data.length)),overs}
   await writeFile(out+'/'+mode+'.wav',wav(rate,data))
 }
 await writeFile(out+'/'+mode+'.json',JSON.stringify({metrics,events,inputs},null,2))
 await c.close()
 const get=cue=>events.filter(e=>e.name.startsWith(cue+'-'))
 const knots=get('rope-knot'),sweeps=get('rope-circle'),lines=get('line-draws')
 console.log(mode,metrics??'playback events','knots',knots.length,'sweeps',sweeps.length,'draws',lines.length)
 assert.deepEqual(errors,[])
 if(metrics)assert.ok(metrics.ms>3000&&metrics.rms>-45&&Number.isFinite(metrics.peak),'No usable PCM')
 assert.equal(get('great-hit').length,1)
 assert.ok(get('score-lands').length>0)
 if(game==='line')assert.ok(lines.length>=3)
 else{
   assert.equal(get('rope-tightens').length,4)
   assert.equal(get('good-hit').length,3)
   const count=mode==='stroke'?13:17
   assert.equal(knots.length,before?0:count)
   assert.equal(sweeps.length,before?count:mode==='stroke'?1:0)
 }
 if(before)return
 if(metrics)assert.equal(metrics.overs,0,'Mix reached full scale')
 for(const [i,k] of knots.entries()){
   assert.equal(k.rate,1)
   assert.notEqual(k.name,knots[i-1]?.name)
   assert.ok(Math.abs(k.level-.46*.78)<.001)
 }
 if(media)return
 for(const [group,end] of [[lines,'great-hit'],[sweeps,'rope-tightens']]){
   for(const [i,e] of group.entries()){
     const next=group[i+1]??get(end)[0]
     // If the old sound would still be playing, only a short fade may overlap.
     assert.ok(Math.min(e.start+e.duration,e.stop??Infinity)<=next.start+.05,'Overlapping '+e.name)
     assert.ok(e.ended!==undefined,'Voice did not retire')
   }
 }
}

const browser=await (media?webkit:chromium).launch()
try{
  for(const mode of media?['lasso','line']:['lasso','stroke','line'])await check(browser,mode)
}finally{await browser.close()}
