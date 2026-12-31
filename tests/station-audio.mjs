// Run against the actual MP3s, without a host or audio output device.
import {chromium,firefox} from 'playwright'
import {createHash} from 'node:crypto'
import {readFile,readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir=new URL('../assets/station/',import.meta.url)
const meta=JSON.parse(await readFile(new URL('../audio/station.json',import.meta.url),'utf8'))
const {rate,timelineMs,level}=meta
assert.deepEqual([rate,timelineMs,meta.kbps,meta.channels,level],[48000,1670,96,1,.33])
const names=Array.from({length:8},(_,i)=>'station-'+Math.floor(i/2)+'-'+i%2+'.mp3')
assert.deepEqual((await readdir(dir)).filter(n=>n.endsWith('.mp3')).sort(),names)
assert.deepEqual(meta.takes.map(t=>t.file),names)
assert.equal(new Set(meta.takes.map(t=>t.sha256)).size,8)
assert.equal(meta.takes.reduce((s,t)=>s+t.bytes,0),meta.bytes)
const expected=[[1,3,5,10],[2,4,5,10],[2,4,6,10],[2,4,5,10]]
const contacts=[['punch',763],['noon',765],['flag',902],['lift',766]]
assert.equal(meta.takes.length,8)
for(let i=0;i<4;i++){
  const [a,b]=meta.takes.slice(i*2,i*2+2)
  assert.ok(Math.abs(a.k50Db-b.k50Db)<.65)
}
const files=await Promise.all(meta.takes.map(async t=>{
  const file=await readFile(new URL(t.file,dir))
  assert.equal(createHash('sha256').update(file).digest('hex'),t.sha256)
  assert.equal(file.length,t.bytes)
  assert.ok(t.ms===timelineMs&&t.truePeakDb<-5&&t.edgeDb<-68&&Math.abs(t.dc)<.0002)
  assert.ok(t.atDefaultK50Db>=-32&&t.atDefaultK50Db<=-29)
  assert.equal(t.file,'station-'+t.look+'-'+t.take+'.mp3')
  assert.equal(t.samples,80160)
  assert.deepEqual(t.accents.map(a=>a.frame),expected[t.look])
  const [action,ms]=contacts[t.look]
  assert.equal(t.accents.find(a=>a.action===action).atMs,ms)
  return {...t,audio:file.toString('base64')}
}))

for(const engine of [chromium,firefox]){
  const browser=await engine.launch()
  try{
    const page=await browser.newPage({offline:true})
    const result=await page.evaluate(async({files,rate,level,timelineMs})=>{
      const frames=timelineMs*rate/1000,count=48
      const ctx=new OfflineAudioContext(1,frames*count,rate)
      let verified=0
      const decoded=[]
      const db=v=>20*Math.log10(v)
      const peak=arr=>arr.reduce((a,b)=>Math.max(a,Math.abs(b)),0)
      for(const f of files){
        const bytes=Uint8Array.from(atob(f.audio),c=>c.charCodeAt(0))
        const clip=await ctx.decodeAudioData(bytes.buffer)
        if(clip.length!==frames||clip.numberOfChannels!==1)throw Error('format '+f.file)
        const x=clip.getChannelData(0)
        if(Math.abs(db(peak(x))-f.peakDb)>.35)throw Error('level '+f.file)
        for(const a of f.accents){
          const part=x.subarray(a.frame*frames/12,(a.frame+1)*frames/12)
          if(db(peak(part))<-36||Math.floor(a.peakMs*12/timelineMs)!==a.frame)
            throw Error(f.file+' frame '+a.frame)
          if(['punch','cricket','noon','flag','lift'].includes(a.action)){
            const y=x.subarray(a.atMs*48,(a.atMs+36)*48)
            if(peak(y)<peak(part)*.95)throw Error(f.file+' contact timing')
          }
          const center=Math.round(a.peakMs*48)
          if(peak(x.subarray(center-48,center+48))<peak(part)*.95)throw Error('peak timing '+f.file)
          verified++
        }
        decoded.push(clip)
      }
      // Back-to-back plays for 80.16 seconds of rendered mono. No cross-fade.
      for(let n=0;n<count;n++){
        const source=ctx.createBufferSource(),gain=ctx.createGain()
        gain.gain.value=level
        source.buffer=decoded[n%8]
        source.connect(gain).connect(ctx.destination)
        source.start(n*frames/rate)
      }
      const output=(await ctx.startRendering()).getChannelData(0)
      let boundary=0
      for(let n=0;n<count;n++){
        const a=n*frames
        const played=output.subarray(a,a+frames)
        if(Math.abs(db(peak(played)/level)-files[n%8].peakDb)>.35)throw Error('repeat '+n)
        if(a)boundary=Math.max(boundary,Math.abs(output[a]-output[a-1]))
      }
      return {verified,count,peak:db(peak(output)),boundary}
    },{files,rate,level,timelineMs})
    assert.equal(result.verified,32)
    assert.ok(result.peak<-14&&result.boundary<.0005)
    console.log('PASS',engine.name(),result)
  }finally{await browser.close()}
}
