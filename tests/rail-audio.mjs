// Survey-only assets. Exercise the encoded contacts offline with the actual web decoders.
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {chromium,firefox,webkit} from 'playwright'

const dir = new URL('../assets/contact/',import.meta.url)
const meta = JSON.parse(await readFile(new URL('../audio/rail.json',import.meta.url),'utf8'))
const names = [0,1,2].map(i=>'rail-tick-'+i+'.mp3')
assert.deepEqual((await readdir(dir)).filter(n=>n.startsWith('rail-tick-')).sort(),names)
assert.deepEqual([meta.rate,meta.channels,meta.kbps],[48000,1,96])
assert.deepEqual(meta.takes.map(t=>t.file),names)
assert.equal(new Set(meta.takes.map(t=>t.sha256)).size,3)
assert.ok(meta.sweepLevel>0 && meta.sweepLevel<meta.level && meta.level<=1)
assert.ok(meta.cooldownMs>=100 && meta.cooldownMs<=125)
const files = await Promise.all(meta.takes.map(async t=>{
  const bytes = await readFile(new URL(t.file,dir))
  assert.equal(createHash('sha256').update(bytes).digest('hex'),t.sha256)
  assert.equal(bytes.length,t.bytes)
  assert.ok(t.ms<meta.cooldownMs && t.onsetMs<2 && t.edgeDb<-60 && t.truePeakDb<-4)
  assert.ok(Math.abs(t.k50Db+19.65)<.55)
  return {...t,audio:bytes.toString('base64')}
}))
assert.equal(files.reduce((n,f)=>n+f.bytes,0),meta.bytes)

// Windows WebKit may only expose the HTML media path. Serve these three
// verified byte arrays on ephemeral loopback, including media range probes.
async function mediaCheck(browser){
  const {createServer}=await import('node:http')
  const server=createServer((req,res)=>{
    if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Rail</title>')
    const file=files.find(f=>'/'+f.file===req.url)
    if(!file)return res.writeHead(404).end()
    const data=Buffer.from(file.audio,'base64')
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'')
    const start=Number(range?.[1]||0), end=Math.min(Number(range?.[2]||data.length-1),data.length-1)
    if(end<start)return res.writeHead(416).end()
    const headers={'Accept-Ranges':'bytes','Content-Type':'audio/mpeg','Content-Length':end+1-start}
    if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+data.length
    res.writeHead(range?206:200,headers).end(data.subarray(start,end+1))
  })
  try{
    await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
    const page=await browser.newPage()
    await page.goto('http://127.0.0.1:'+server.address().port+'/')
    const times=await page.evaluate(names=>Promise.all(names.map(name=>new Promise((ok,fail)=>{
      const a=new Audio()
      const timer=setTimeout(()=>fail(Error('Timeout '+name)),8000)
      a.muted=true
      a.onended=()=>{clearTimeout(timer);ok(Math.round(1000*a.duration))}
      a.onerror=()=>fail(Error(name+' media error '+a.error?.code))
      a.src='/'+name
      a.play().catch(fail)
    }))),names)
    assert.ok(times.every((ms,i)=>ms>=files[i].ms-1 && ms<=files[i].ms+80))
    console.log('PASS webkit HTMLAudioElement, three muted plays to ended, reported ms',times)
  }finally{server.close()}
}

for(const engine of [chromium,firefox,webkit]){
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({offline:true})
    if(engine===webkit && !await page.evaluate(()=>typeof OfflineAudioContext==='function')){
      await mediaCheck(browser)
      continue
    }
    const result = await page.evaluate(async ({files,meta})=>{
      const rate = meta.rate
      const ctx = new OfflineAudioContext(1,rate*2,rate)
      const peak = a=>a.reduce((m,v)=>Math.max(m,Math.abs(v)),0)
      const db = v=>20*Math.log10(v)
      const hits = []
      const clips = []
      for(const f of files){
        const bytes = Uint8Array.from(atob(f.audio),c=>c.charCodeAt(0))
        const clip = await ctx.decodeAudioData(bytes.buffer)
        const a = clip.getChannelData(0)
        if(clip.numberOfChannels!==1 || clip.length!==f.samples || clip.sampleRate!==rate)
          throw Error(f.file+' unexpected format or padding, '+clip.length+' samples')
        if(Math.abs(db(peak(a))-f.peakDb)>.5 || peak(a.slice(0,240))<.025)
          throw Error(f.file+' unexpected attack')
        clips.push(clip)
      }
      function put(i,ms,level){
        const src=ctx.createBufferSource(), volume=ctx.createGain()
        src.buffer=clips[i]
        volume.gain.value=level
        src.connect(volume).connect(ctx.destination)
        src.start(ms/1000)
        hits.push({ms,i,level})
      }
      put(0,0,meta.level)
      // The eight recorded input times relative to the first click.
      let last=-Infinity
      for(const t of [0,66,127,194,264,345,427,495]){
        if(t-last<meta.cooldownMs)continue
        put((hits.length-1)%3,t+250,last<0?meta.level:meta.sweepLevel)
        last=t
      }
      const accepted=hits.slice(1).map(h=>h.ms-250)
      // Additional tight retriggers, one per cooldown, at full effects slider.
      for(let i=0;i<8;i++)put(i%3,910+i*meta.cooldownMs,meta.sweepLevel)
      const a=(await ctx.startRendering()).getChannelData(0)
      for(const [n,h] of hits.entries()){
        const start=h.ms*48, end=start+files[h.i].samples
        const expected=files[h.i].peakDb+db(h.level)
        if(Math.abs(db(peak(a.subarray(start,end)))-expected)>.5)throw Error('level at '+h.ms)
        if(peak(a.subarray(end+1,(hits[n+1]?.ms??2000)*48-1))>.0001)throw Error('overlap at '+h.ms)
      }
      return {accepted,peak:db(peak(a)),total:hits.length}
    },{files,meta})
    assert.deepEqual(result.accepted,[0,127,264,427])
    assert.ok(result.peak<-18)
    console.log('PASS',engine.name(),files.length,'MP3s,',result.total,'events, sweep ms',
      result.accepted.join(', '),'peak',result.peak.toFixed(2),'dBFS')
  } finally {await browser.close()}
}
