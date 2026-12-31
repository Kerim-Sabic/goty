// First run py -3.12 -B tools/sound-audit.py. No live services or device audio required.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit,firefox} from 'playwright'

const dir=resolve('.cache/quality/sound-desk')
const path=dir+'/sound-desk.html'
const html=readFileSync(path)
const rows=JSON.parse(readFileSync(dir+'/measurements.json','utf8'))
const manifest=JSON.parse(readFileSync('audio/manifest.json','utf8'))
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.equal(rows.length,138)
assert.equal(new Set(rows.map(r=>r.pcmSha256)).size,138)
assert.equal(new Set(rows.map(r=>r.cue)).size,46)
assert.equal(rows.filter(r=>r.loop).length,39)
assert.equal(rows.reduce((sum,r)=>sum+r.bytes,0),manifest.total_bytes)
for(const r of rows){
 const data=readFileSync('assets/audio/'+r.file)
 assert.equal(r.sha256,sha(data),r.file)
 assert.ok(r.channels===1&&r.rate===48000&&r.clipped===0&&r.truePeak<=-1&&r.rms>-65,r.file)
 const source=manifest.entries.find(e=>e.id===r.cue).selected[r.take]
 assert.equal(source.file,r.file)
 assert.equal(source.bytes,data.length)
 assert.equal(source.metrics.samples,r.samples)
 if(r.loop)assert.ok(r.seamJump<.08&&r.sampleError===0&&r.gapMs<10,r.file)
 else assert.ok(r.attackMs<25,r.file)
 if(r.cue==='cloud-clears')assert.ok(r.spread<1&&r.flags.length===0,r.file)
 if(r.file==='land-scale-1.mp3')assert.ok(r.k50-r.kRms<10,'double chirp dominates the meadow')
}
console.log('PASS 138 independent hashes, manifest, rail samples, 4× peaks, attacks, lengths, cloud and joins')
const url='http://127.0.0.1:8349/'
const host=createServer((req,res)=>{
 res.writeHead(req.url==='/'?200:404,{'content-type':'text/html; charset=utf-8'})
 res.end(req.url==='/'?html:undefined)
})
await new Promise((ok,no)=>host.once('error',no).listen(8349,'127.0.0.1',ok))
async function check(engine){
 const name=engine.name()
 const browser=await engine.launch()
 try{
  const errors=[]
  const page=await browser.newPage({viewport:{width:1220,height:880},acceptDownloads:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(![url,pathToFileURL(path).href].includes(r.url())&&!r.url().startsWith('blob:'))errors.push(r.url())})
  // Capture the scheduled buffers and still exercise actual Web Audio, with output muted.
  await page.addInitScript(()=>{
   window.log=[]
   if(typeof AudioContext==='undefined')return
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
    window.log.push({rate:this.playbackRate.value,at:args[0],offset:args[1],loop:this.loop,length:this.buffer.length})
    return start.apply(this,args)
   }
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(...args){
    if(args[0]===this.context.destination){
     const mute=this.context.createGain()
     mute.gain.value=0
     connect.call(mute,args[0])
     args[0]=mute
    }
    return connect.apply(this,args)
   }
  })
  const shot=kind=>page.screenshot({path:dir+'/'+name+'-'+kind+'.png',fullPage:true})
  const scheduled=async n=>page.waitForFunction(n=>window.log.length>=n,n,{timeout:5000})
  const stop=async()=>{
   await page.click('#stop')
   assert.equal(await page.textContent('#status'),'Ready')
   assert.equal(await page.evaluate(()=>nodes.size),0)
  }
  await page.goto(url)
  assert.equal(await page.locator('#list button').count(),46)
  assert.equal(await page.textContent('#count'),'0 / 138 reviewed')
  await shot('desktop')
  if(!await page.evaluate(()=>typeof AudioContext!=='undefined')){
   assert.equal(name,'webkit','Web Audio required on Chromium and Firefox')
   assert.equal(await page.isVisible('#fallback'),true)
   await page.setViewportSize({width:320,height:568})
   await page.selectOption('#jump','rope-circle')
   await page.click('#takes button:nth-child(3)')
   await shot('phone')
   const pending=page.waitForEvent('download',{timeout:5000})
   await page.click('#download')
   const file=await pending
   assert.equal(file.suggestedFilename(),'rope-circle-2.wav')
   assert.equal(sha(readFileSync(await file.path())),rows.find(r=>r.file===file.suggestedFilename()).sha256)
   assert.deepEqual(errors,[])
   console.log(name,'NO WEB AUDIO · PASS explicit fallback, 320px selection and original WAV download')
   return
  }
  await page.click('#trio')
  await scheduled(3)
  const logs=await page.evaluate(()=>window.log)
  for(let i=1;i<3;i++)assert.ok(Math.abs(logs[i].at-logs[i-1].at-logs[i-1].length/48000-.21)<.001)
  await page.waitForFunction(()=>!nodes.size)
  await page.click('#repeat')
  await scheduled(9)
  const taps=await page.evaluate(()=>window.log.slice(3))
  assert.equal(taps.length,6)
  for(let i=1;i<6;i++)assert.ok(Math.abs(taps[i].at-taps[i-1].at-.15)<.001)
  await stop()
  await page.click('#loop')
  await scheduled(10)
  assert.equal(await page.evaluate(()=>window.log.at(-1).loop),true)
  await page.keyboard.press('Escape')
  await page.keyboard.press('2')
  await scheduled(11)
  await stop()
  await page.fill('#note','Small wooden tap · 2')
  await page.selectOption('#review','keep')
  await page.reload()
  await page.click('#takes button:nth-child(2)')
  await scheduled(1)
  assert.equal(await page.inputValue('#note'),'Small wooden tap · 2')
  assert.equal(await page.textContent('#count'),'1 / 138 reviewed')
  await stop()
  const pending=page.waitForEvent('download',{timeout:5000})
  await page.click('#export')
  const file=await pending
  const exported=JSON.parse(readFileSync(await file.path(),'utf8'))
  assert.equal(exported.length,138)
  assert.equal(exported[1].note,'Small wooden tap · 2')
  assert.equal(exported[1].review,'keep')
  assert.equal(exported[1].sha256,rows[1].sha256)
  assert.ok(exported.every(r=>!r.audio))
  await page.setViewportSize({width:320,height:568})
  await page.selectOption('#filter','loop')
  assert.equal(await page.locator('#jump option').count(),13)
  await page.selectOption('#jump','siege-drums')
  await page.selectOption('#speed','1.15')
  await page.click('#seam')
  await scheduled(2)
  const seam=await page.evaluate(()=>window.log.at(-1))
  assert.ok(seam.loop&&Math.abs(seam.rate-1.15)<.001&&Math.abs(seam.offset-seam.length/48000+.8)<.001)
  await stop()
  await page.evaluate(()=>window.scrollTo(0,0))
  await shot('phone')
  await page.fill('#search','missing')
  assert.equal(await page.isVisible('#empty'),true)
  await page.fill('#search','')
  await page.selectOption('#filter','all')
  assert.ok(await page.evaluate(()=>groups.every(g=>{choose(g);return document.documentElement.scrollWidth<=innerWidth})))
  await page.goto(pathToFileURL(path).href)
  await page.click('#play')
  await scheduled(1)
  await stop()
  const results=await page.evaluate(async()=>{
   const all=[]
   for(const r of rows){
    const buf=await decode(r)
    const data=buf.getChannelData(0)
    let peak=0,head=0,tail=0
    for(const s of data)peak=Math.max(peak,Math.abs(s))
    while(head<data.length&&Math.abs(data[head])<peak*.01)head++
    while(tail<data.length&&Math.abs(data[data.length-1-tail])<peak*.01)tail++
    all.push({file:r.file,peak,rate:buf.sampleRate,frames:buf.length,delta:buf.length-r.samples,
     headMs:head/48,tailMs:tail/48,loop:r.loop,join:r.loop?(head+tail)/48:null})
   }
   return all
  })
  writeFileSync(dir+'/'+name+'-decode.json',JSON.stringify(results,null,2))
  assert.equal(results.length,138)
  assert.ok(results.every(r=>r.peak>.0001&&r.rate===48000))
  const gaps=results.filter(r=>r.join>10)
  console.log(name,'138 decodes, max loop gap ms',Math.max(...results.map(r=>r.join)),'duration mismatches',results.filter(r=>r.delta).length,'gaps over 10 ms',gaps.length)
  assert.deepEqual(gaps,[])
  assert.ok(results.every(r=>r.delta===0))
  assert.deepEqual(errors,[])
  console.log('PASS',name,'offline, 3 takes, 6 taps, join, speed, stop, keyboard, persistence, export, 320px')
 }finally{await browser.close()}
}
try{for(const engine of [chromium,webkit,firefox])await check(engine)}
finally{host.close()}
