import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile, readdir} from 'node:fs/promises'
import test from 'node:test'
import {fieldSource, nextField, fieldFocus, fieldSpacingMs} from '../src/fieldScore.ts'

const manifest = JSON.parse(await readFile(new URL('../audio/fields.json',import.meta.url),'utf8'))
const dir = new URL('../assets/fields/',import.meta.url)
const order = ['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']
const places = JSON.parse(await readFile(new URL('../audio/places.json',import.meta.url),'utf8'))
const files = order.flatMap((key,i) => [...manifest.realms[key].takes,...places.events.slice(i*2,i*2+2)])
const location = file => new URL((/-[34]\.mp3$/.test(file)?'../places/':'')+file, dir)

test('literal Metro paths, decoded metadata and released bytes agree', async () => {
  const src = await readFile(new URL('../src/fieldScore.ts',import.meta.url),'utf8')
  const paths = [...src.matchAll(/require\(['"]\.\.\/assets\/(?:fields|places)\/([^'"]+)['"]\)/g)].map(m=>m[1])
  assert.deepEqual(paths,order.flatMap(key=>[0,1,2,3,4].map(i=>key+'-'+i+'.mp3')))
  const all = (await readdir(dir)).concat(await readdir(new URL('../places/',dir)))
  assert.deepEqual(all.filter(f=>f.endsWith('.mp3')).sort(), [...paths].sort())
  assert.deepEqual([places.rate,places.channels,places.kbps],[48000,1,96])
  assert.deepEqual([manifest.rate,manifest.channels,manifest.kbps],[48000,1,96])
  assert.equal(new Set(files.map(f=>f.sha256)).size,30)
  for (const [i,clip] of files.entries()) {
    assert.equal(clip.file,paths[i])
    const data = await readFile(location(clip.file))
    assert.equal(createHash('sha256').update(data).digest('hex'),clip.sha256)
    assert.equal(data.length,clip.bytes)
    assert.ok(clip.durationMs > 0 && clip.durationMs < 2500)
    assert.ok(clip.truePeakDb <= -5 && clip.edgeDb <= -58)
    if(clip.file==='sunken-crown-4.mp3'){
      assert.equal(clip.beforeTrimK200Db,-22.446)
      assert.ok(Math.abs(clip.k200Db-clip.beforeTrimK200Db+5)<.12)
      assert.equal(clip.sha256,'c3b2259ef3247781c6bf3fc4610bb81af8a98b0cfa31e8508388dea9e4ee3b40')
    }else assert.ok(Math.abs(clip.k200Db+22)<=.85)
  }
  assert.equal(files.reduce((n,f)=>n+f.bytes,0),manifest.bytes+places.bytes)
  assert.ok(manifest.bytes < 500000)
  assert.ok(places.bytes<360000)
  assert.throws(()=>fieldSource(0,5),RangeError)
  assert.throws(()=>fieldSource(-1,0),RangeError)
})

test('49,152 consecutive schedules cover each eligible take without repeats or overlaps', () => {
  for (const [world,name] of order.entries()) for (const night of [false,true]) {
    const realm = manifest.realms[name]
    const delays = new Set(), takes = new Set()
    let previous
    for (let seed=-2048;seed<2048;seed++) {
      const event = nextField(world,night,false,seed,previous)
      assert.deepEqual(nextField(world,night,false,seed,previous),event)
      assert.equal(event.world,world)
      assert.equal(event.durationMs,files[world*5+event.take].durationMs)
      assert.equal(event.level,realm.level*(night ? manifest.nightMultiplier : 1))
      assert.notEqual(event.take,previous?.take)
      assert.notEqual(event.take,previous?.previousTake)
      const [low,high] = previous ? (night?[20000,36000]:[12000,23000]) : (night?[2400,4000]:[1200,2300])
      assert.ok(Number.isInteger(event.delayMs) && event.delayMs>=low && event.delayMs<=high)
      assert.ok(event.delayMs > (previous?.durationMs ?? 0))
      takes.add(event.take)
      delays.add(event.delayMs)
      previous = Object.freeze(event)
    }
    assert.ok(delays.size>2500)
    assert.deepEqual([...takes].sort(),night && world===0 ? [1,2,3,4] : [0,1,2,3,4])
  }
})

test('Calm, dusk, dawn, map switches and invalid values', () => {
  for (const invalid of [-1,6,1.5,NaN,Infinity]) assert.equal(nextField(invalid,false,false,1),undefined)
  assert.equal(nextField(0,false,false,NaN),undefined)
  for (let world=0;world<6;world++) for (let seed=0;seed<256;seed++) {
    const day = nextField(world,false,false,seed)
    const night = nextField(world,true,false,seed,day)
    assert.notEqual(night.take,day.take)
    if (!world) assert.notEqual(night.take,0)
    assert.ok(night.level < day.level && night.delayMs >= 20000)
    const dawn = nextField(world,false,false,seed,night)
    assert.notEqual(dawn.take,night.take)
    assert.ok(dawn.level === day.level && dawn.delayMs >= 12000 && dawn.delayMs<=23000)
    for (const dark of [false,true]) {
      assert.equal(nextField(world,dark,true,seed,night),undefined)
      const arrival = nextField((world+1)%6,dark,false,seed,night)
      assert.ok(fieldSpacingMs>night.durationMs)
      assert.ok(dark ? arrival.delayMs>=2400 && arrival.delayMs<=4000 :
                       arrival.delayMs>=1200 && arrival.delayMs<=2300)
      assert.ok(arrival.take===3||arrival.take===4)
    }
  }
})


// Windows WebKit exposes HTMLAudioElement but lacks OfflineAudioContext.
// Exercise its real media path on loopback, including byte-range requests.
async function webkitPlayback(browser, clips) {
  const {createServer} = await import('node:http')
  const server = createServer((req,res)=>{
    if (req.url==='/') {
      res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Local audio</title>')
      return
    }
    const clip = clips[Number(req.url.slice(1))]
    if (!clip) return res.writeHead(404).end()
    const data = Buffer.from(clip.data,'base64')
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
    const start = range ? Number(range[1]) : 0
    const end = range?.[2] ? Math.min(Number(range[2]),data.length-1) : data.length-1
    if (end<start) return res.writeHead(416).end()
    const headers = {'Accept-Ranges':'bytes','Content-Type':'audio/mpeg','Content-Length':end-start+1}
    if (range) headers['Content-Range']='bytes '+start+'-'+end+'/'+data.length
    res.writeHead(range ? 206 : 200,headers).end(data.subarray(start,end+1))
  })
  try {
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
    const page = await browser.newPage()
    await page.goto('http://127.0.0.1:'+server.address().port+'/')
    const durations = await page.evaluate(async count=>Promise.all(Array.from({length:count},(_,i)=>
      new Promise((resolve,reject)=>{
        const a = new Audio()
        const timeout = setTimeout(()=>reject(Error('Timed out '+i)),10000)
        a.muted = true
        a.onended = ()=>{ clearTimeout(timeout); resolve(a.duration) }
        a.onerror = ()=>reject(Error('MP3 '+i+': '+a.error?.code))
        a.src = '/'+i
        a.play().catch(reject)
      }))),clips.length)
    for (const [i,duration] of durations.entries()) {
      // This engine may include the MP3 encoder delay and end padding.
      assert.ok(duration<2.5 && Math.abs(duration*48000-clips[i].frames)<=3840)
    }
  } finally { server.close() }
}

// Optional offline browser proof. Regular unit runs don't require installed browsers.
if (process.env.FIELD_BROWSERS==='1') {
  const {chromium, firefox, webkit} = await import('playwright')
  const clips = await Promise.all(files.map(async f=>({
    data:(await readFile(location(f.file))).toString('base64'), frames:f.durationMs*48
  })))
  for (const engine of [chromium,firefox,webkit]) test(engine.name()+' local MP3 check',async t=>{
    const browser = await engine.launch()
    try {
      const page = await browser.newPage({offline:true})
      const count = await page.evaluate(async clips=>{
        if (typeof OfflineAudioContext==='undefined') return null
        const ctx = new OfflineAudioContext(1,48000,48000)
        for (const [i,clip] of clips.entries()) {
          const raw = Uint8Array.from(atob(clip.data),c=>c.charCodeAt(0))
          const audio = await ctx.decodeAudioData(raw.buffer)
          const peak = audio.getChannelData(0).reduce((n,v)=>Math.max(n,Math.abs(v)),0)
          if (audio.length!==clip.frames || audio.numberOfChannels!==1 || !(peak>.1 && peak<.6))
            throw Error('clip '+i+' frames '+audio.length+' peak '+peak)
        }
        return clips.length
      },clips)
      if (count===null && engine===webkit) {
        await webkitPlayback(browser,clips)
        t.diagnostic('30 muted loopback HTMLAudio playbacks to ended, 80 ms padding tolerance')
        return
      }
      assert.equal(count,30)
    } finally { await browser.close() }
  })
}

test('undeveloped visits, recent history, camera extremes and mono-safe bounds',()=>{
  for(let world=0;world<6;world++)for(const night of [true,false]){
    let previous
    for(let i=0;i<2048;i++){
      const established=i%4===3
      const event=nextField(world,night,false,i,previous,true,established)
      assert.ok(established||event.take!==4)
      assert.notEqual(event.take,previous?.take)
      assert.notEqual(event.take,previous?.previousTake)
      if(world===0&&night)assert.notEqual(event.take,0)
      previous=event
    }
  }
  const near=fieldFocus(.2,0,1,true),far=fieldFocus(.2,0,.25,true)
  assert.ok(near.amplitude>far.amplitude&&near.cutoff>far.cutoff)
  assert.equal(fieldFocus(-.2,0,1,true).pan,-near.pan)
  for(const x of [0,-1,1,5,Infinity,NaN]){
    const f=fieldFocus(x,0,1,false)
    assert.ok(Math.abs(f.pan)<=.68&&f.amplitude<=1&&f.amplitude>.5&&f.cutoff>2400)
  }
})
