// Local-only MP3 decoder and overlap check. No server, media output or user profile.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile, readdir} from 'node:fs/promises'
import {chromium, firefox, webkit} from 'playwright'

const dir = new URL('../assets/contact/', import.meta.url)
const manifest = JSON.parse(await readFile(new URL('../audio/contact.json', import.meta.url),'utf8'))
const names = ['nav-map','nav-play','nav-crew','nav-hero','pip-paw','pip-curious','bridge-seat','water-step','water-gate','water-float','rope-knot',
 'key-soft','key-primary','key-card','key-catch','key-slip','key-mode','key-info','key-clasp','key-plot','key-review','key-dismiss','key-toggle','key-social']
assert.deepEqual(Object.keys(manifest.effects).sort(), [...names].sort())
assert.deepEqual([manifest.rate,manifest.channels,manifest.kbps], [48000,1,96])
const files = []
for (const name of names) {
  const {level,takes} = manifest.effects[name]
  assert.ok(level > 0 && level <= 1)
  assert.equal(takes.length,3)
  for (const [i,t] of takes.entries()) {
    assert.equal(t.file, name+'-'+i+'.mp3')
    const bytes = await readFile(new URL(t.file,dir))
    assert.equal(createHash('sha256').update(bytes).digest('hex'),t.sha256)
    assert.equal(bytes.length,t.bytes)
    files.push({...t, level, audio:bytes.toString('base64')})
  }
}
assert.equal(new Set(files.map(f=>f.sha256)).size,names.length*3)
assert.equal(files.reduce((sum,f)=>sum+f.bytes,0),manifest.bytes)
assert.deepEqual((await readdir(dir)).filter(f=>f.endsWith('.mp3')).sort(), [...files.map(f=>f.file),...[0,1,2].map(i=>'rail-tick-'+i+'.mp3')].sort())

async function check(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({offline:true})
    const result = await page.evaluate(async files => {
      if (typeof OfflineAudioContext === 'undefined') return null
      const rate = 48000
      const context = new OfflineAudioContext(1,rate*4,rate)
      const db = x => 20*Math.log10(x)
      const peak = samples => samples.reduce((p,x)=>Math.max(p, Math.abs(x)),0)
      const buffers = []
      for (const file of files) {
        const bytes = Uint8Array.from(atob(file.audio), c=>c.charCodeAt(0))
        const b = await context.decodeAudioData(bytes.buffer)
        if (b.numberOfChannels!==1 || b.sampleRate!==rate || b.length!==file.samples)
          throw Error(file.file+' decoded '+b.numberOfChannels+' channels, '+b.length+' samples, expected '+file.samples)
        const samples = b.getChannelData(0)
        const p = peak(samples)
        if (!(p>0 && p<1 && Math.abs(db(p)-file.peakDb)<.5)) throw Error(file.file+' unexpected peak '+p)
        buffers.push(b)
      }
      // Full effects slider. Interleave tabs over Pip, including the runtime pitch range.
      const put = (index,ms,speed) => {
        const src = context.createBufferSource()
        src.buffer = buffers[index]
        src.playbackRate.value = speed
        const amp = context.createGain()
        amp.gain.value = files[index].level
        src.connect(amp).connect(context.destination)
        src.start(ms/1000)
      }
      for (let n=0;n<20;n++) put(12+n%3,125*n, n%2 ? .96 : 1.04)
      for (let n=0;n<12;n++) put(3*(n%4)+Math.floor(n/4),1440+95*n,[1.04,1,.96][n%3])
      for (let n=0;n<3;n++) put(15+n,2500+400*n,[1,.96,1.04][n])
      for(let n=0;n<12;n++)put(18+n,160*n,1)
      for(let n=0;n<9;n++)put(30+n%3,2560+n*95,1)
      const samples = (await context.startRendering()).getChannelData(0)
      const windows = Array.from({length:20},(_,i)=>[125*i,90]).concat([[2500,350],[2900,350],[3300,350]])
      for (const [at,duration] of windows)
        if (peak(samples.subarray(at*48,(at+duration)*48))<.01) throw Error('Silent mix at '+at+' ms')
      return {count:buffers.length, db:db(peak(samples)), tail:peak(samples.subarray(3800*48))}
    },files)
    if (!result) {
      assert.equal(engine.name(),'webkit','Web Audio expected on Chromium and Firefox')
      console.log('SKIP webkit lacks OfflineAudioContext')
      return
    }
    assert.equal(result.count,names.length*3)
    assert.ok(result.db < -3)
    assert.equal(result.tail,0)
    console.log('PASS',engine.name(),result.count,'MP3s, exact frames, 56 events, peak',result.db.toFixed(2),'dBFS')
  } finally {
    await browser.close()
  }
}

for (const engine of [chromium,firefox,webkit]) await check(engine)
