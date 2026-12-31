// Local guest only. Record real source starts and actual sprite cell changes.
import {chromium,webkit,firefox} from 'playwright'
import {probe} from './playback-probe.mjs'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const manifest=async bank=>JSON.parse(await readFile(new URL('../audio/'+bank+'.json',import.meta.url),'utf8'))
export async function playBank(bank,world){
  const defaultPort=bank==='keeper'||bank==='harbor'?'8419':'8414'
  const [port=defaultPort,engine='chromium']=process.argv.slice(2)
  const family=world==='petalreach'?'petal-canal':'family-'+world
  const sheetDir=world==='petalreach'?world:world+'-wear'
  assert.ok(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535)
  assert.ok(['chromium','webkit'].includes(engine))
  const host='http://127.0.0.1:'+port+'/'
  const out='.cache/quality/amrudin/'+bank+'/'+port+'-'+engine+'-'+Date.now()
  const meta=await manifest(bank)
  await mkdir(out,{recursive:true})
  console.log('Evidence',out)
  const record=engine==='chromium'
  const b=await (record?chromium:webkit).launch()
  const p=await b.newPage({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'})
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
  const errors=[]
  const sources=new Map()
  p.on('request',r=>{
    const name=new URL(r.url()).pathname.split('/').pop().split('.')[0]
    if(name.startsWith(bank+'-')&&/-\d-\d$/.test(name)&&r.url().startsWith(host))sources.set(name,r.url())
  })
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(8500)
  await p.route('**/*',r=>r.request().url().startsWith(host)||r.request().url().startsWith('blob:'+host)?r.continue():r.abort())
  await p.addInitScript(probe,{record})
  const checks=[]
  async function tour(){
    await p.goto(host)
    await id('drop').waitFor()
    await p.evaluate(({bank,sheetDir})=>{
      const active=new Set()
      const media=new Set()
      window.mediaFiles=()=>[...media].map(m=>m.src)
      window.running=()=>active.size+[...media].filter(m=>!m.paused&&!m.ended).length
      window.voices=()=>played.filter(e=>e.name.startsWith(bank+'-'))
      window.framesSeen=[]
      function observe(node){
        const release=()=>active.delete(node)
        active.add(node)
        node.addEventListener('ended',release,{once:true})
        return release
      }
      if(window.AudioContext){
        const original=AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start=function(...a){
          const v=original.apply(this,a)
          if(played.at(-1)?.name.startsWith(bank+'-'))observe(this)
          return v
        }
      }
      const play=HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play=function(...a){
        if(this.src.includes('/'+bank+'-'))media.add(this)
        return play.apply(this,a)
      }
      let prev
      function sample(){
        const img=document.querySelector('img[src*="/'+sheetDir+'/"][src*="-cheer."]')
        let cell=-1
        if(img?.complete&&img.naturalWidth){
          const s=img.parentElement.style
          cell=Math.round(-parseFloat(s.left)*4/parseFloat(s.width))+4*Math.round(-parseFloat(s.top)*3/parseFloat(s.height))
        }
        if(cell!==prev)framesSeen.push({at:performance.now(),cell,
          sheet:img?.src.split('/').pop().split('.')[0]})
        prev=cell
        requestAnimationFrame(sample)
      }
      sample()
    },{bank,sheetDir})
    const count=()=>p.evaluate(()=>voices().length)
    const quiet=async n=>{
      await p.waitForTimeout(310)
      assert.equal(await count(),n)
      assert.equal(await p.evaluate(()=>running()),0)
    }
    const cheer=async()=>{
      const [n,m]=await p.evaluate(()=>[voices().length,played.length])
      await tap('petal-cheer')
      await p.waitForFunction(n=>voices().length>n,n)
      assert.equal(await count(),n+1)
      const buttons=await p.evaluate(m=>played.slice(m).filter(e=>e.name.startsWith('button-')),m)
      assert.deepEqual(buttons,[])
    }
    await tap('drop')
    await tap('tab-Hero')
    await tap('hero-keepers')
    await tap(family)
    await id('petal-cheer').waitFor()
    await quiet(0)
    for(let i=0;i<4;i++){
      await tap('petal-'+i)
      await quiet(i*2)
      assert.equal((await id('petal-title').innerText()).trim(),meta.names[i])
      for(let j=0;j<2;j++){
        const mark=await p.evaluate(()=>framesSeen.length)
        await cheer()
        assert.equal(await p.evaluate(()=>running()),1,'single active cheer')
        await p.waitForFunction(m=>framesSeen.length>m+2&&framesSeen.at(-1).cell===-1&&running()===0,mark)
        const {cue,frames}=await p.evaluate(m=>({cue:voices().at(-1),frames:framesSeen.slice(m)}),mark)
        assert.ok(cue.name.startsWith(bank+'-'+i+'-'))
        assert.ok(Math.abs(cue.level-meta.level*.78)<.0001&&cue.rate===1)
        const take=meta.takes.find(t=>t.file===cue.name+'.mp3')
        const visible=frames.filter(f=>f.cell>=0)
        assert.ok(visible.every(f=>f.sheet===i+'-cheer'),'voice must match the visible outfit')
        const cells=visible.map(f=>f.cell)
        const accents=take.accents.map(a=>{
          const hit=cue.at+a.peakMs
          const frame=frames.find(f=>f.cell===a.frame)
          return {expected:a.frame,atPeak:frames.filter(f=>f.at<=hit).at(-1)?.cell,
            offsetMs:frame?Math.round(hit-frame.at):null}
        })
        console.log(cue.name,cells.length,'frames, peak cells',accents.map(a=>a.atPeak))
        checks.push({cue,frames,accents})
        assert.ok(cells.length>=10)
        // Allow a single compositor delay on a neighboring cell, but the
        // intended pose must actually appear and the contact must be near it.
        assert.ok(accents.every(a=>Math.abs(a.expected-a.atPeak)<=1&&
          a.offsetMs!==null&&a.offsetMs>=-45&&a.offsetMs<=185))
      }
    }
    assert.equal(new Set(checks.map(c=>c.cue.name)).size,8)
    if(record){
      const {b64,begin,end}=await p.evaluate(()=>window.stopMix())
      await writeFile(out+'/wardrobe.webm',Buffer.from(b64,'base64'))
      await writeFile(out+'/capture.json',JSON.stringify({begin,end}))
    }

    await cheer()
    await p.waitForTimeout(250)
    assert.equal(await p.evaluate(()=>running()),1,'reused take paused prematurely')
    await cheer()
    await p.waitForTimeout(135)
    assert.equal(await p.evaluate(()=>running()),1,'replay overlap')
    const quick=await p.evaluate(()=>voices().slice(-2))
    assert.notEqual(quick[0].name,quick[1].name)
    await tap('petal-1')
    await quiet(10)
    await cheer()
    await tap('petal-back')
    await quiet(11)
    await tap('hero-keepers')
    await tap(family)
    for(let i=4;i<8;i++){
      await tap('petal-'+i)
      await tap('petal-cheer')
      await quiet(11)
    }
    await tap('petal-0')
    // WebKit can finish the selection click's play promise after the tap resolves.
    await quiet(11)
    await cheer()
    await tap(family==='petal-canal'?'petal-cloud':'petal-canal')
    await quiet(12)
    await tap(family)
    await tap('petal-0')
    await quiet(12)
    await cheer()
    await p.emulateMedia({reducedMotion:'reduce'})
    await quiet(13)
    await tap('petal-cheer')
    await quiet(13)
    await p.emulateMedia({reducedMotion:'no-preference'})
    await quiet(13)
    await tap('petal-back')
    const pref=async k=>{
      await p.getByRole('button',{name:'Settings',exact:true}).first().tap()
      await tap('toggle-'+k)
      await p.getByRole('button',{name:'Back',exact:true}).first().tap()
      if(!await id('hero-keepers').isVisible())await tap('tab-Hero')
    }
    await pref('sound')
    await tap('hero-keepers')
    await tap(family)
    await tap('petal-1')
    await tap('petal-cheer')
    await quiet(13)
    await tap('petal-back')
    await pref('sound')
    await pref('calm')
    await tap('hero-keepers')
    await tap(family)
    await tap('petal-2')
    await tap('petal-cheer')
    await quiet(13)
    assert.deepEqual(errors,[])
    const foreign=await p.evaluate(bank=>played.filter(e=>
      /^(ridge|station|kiln|winter|keeper|harbor)-\d-\d$/.test(e.name)&&!e.name.startsWith(bank+'-')),bank)
    assert.deepEqual(foreign,[])
    const accents=checks.flatMap(x=>x.accents)
    console.log('On intended cell',accents.filter(a=>a.expected===a.atPeak).length,'of',accents.length)
    // WebKit may fetch media outside Playwright's page request events.
    for(const url of await p.evaluate(()=>mediaFiles())){
      assert.ok(url.startsWith(host))
      sources.set(new URL(url).pathname.split('/').pop().split('.')[0],url)
    }
    assert.equal(sources.size,8)
    for(const [name,url] of sources){
      const file=await p.request.get(url,{maxRedirects:0})
      assert.equal(file.status(),200)
      const hash=createHash('sha256').update(await file.body()).digest('hex')
      assert.equal(hash,meta.takes.find(t=>t.file===name+'.mp3').sha256,'stale export '+name)
    }
    console.log('PASS eight takes, replay, switch, exit, other collection, reduced, mute and Calm')
  }
  try{await tour()}finally{
    try{
      const data=await p.evaluate(()=>({events:window.played,live:window.running?.(),frames:window.framesSeen}))
      await writeFile(out+'/run.json',JSON.stringify({checks,...data,errors,urls:[...sources.values()]},null,2))
    }finally{await b.close()}
  }
}

export async function checkBank(bank, expected){
  const dir=new URL('../assets/'+bank+'/',import.meta.url)
  const meta=await manifest(bank)
  const {rate,timelineMs,level}=meta
  assert.deepEqual([rate,timelineMs,meta.kbps,meta.channels,level],[48000,1670,96,1,.33])
  const names=Array.from({length:8},(_,i)=>bank+'-'+Math.floor(i/2)+'-'+i%2+'.mp3')
  assert.deepEqual((await readdir(dir)).filter(n=>n.endsWith('.mp3')).sort(),names)
  assert.deepEqual(meta.takes.map(t=>t.file),names)
  assert.equal(new Set(meta.takes.map(t=>t.sha256)).size,8)
  assert.equal(meta.takes.reduce((s,t)=>s+t.bytes,0),meta.bytes)
  assert.equal(meta.takes.length,8)
  assert.ok(meta.overlapPeakDb < -6)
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
    assert.equal(t.file,bank+'-'+t.look+'-'+t.take+'.mp3')
    assert.equal(t.samples,80160)
    assert.deepEqual(t.accents.map(a=>a.frame),expected[t.look])
    for(const a of t.accents){
      assert.equal(a.atMs,Math.round((a.frame+.46)*timelineMs/12))
      assert.ok(Math.abs(a.peakMs-a.atMs)<=36&&a.k50Db>-37)
    }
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
            const center=Math.round(a.peakMs*48)
            if(peak(x.subarray(center-48,center+48))<peak(part)*.95)throw Error('peak timing '+f.file)
            verified++
          }
          decoded.push(clip)
        }
        // Compare both decoded performances and stress simultaneous starts.
        const overlapFrames=frames+4*237*48
        let maximum=0
        for(let i=0;i<8;i+=2){
          const x=decoded[i].getChannelData(0),y=decoded[i+1].getChannelData(0)
          const dot=(x,y)=>x.reduce((sum,v,j)=>sum+v*y[j],0)
          if(Math.abs(dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y)))>=.65)throw Error('similar takes '+i)
          const mix=new Float32Array(overlapFrames)
          for(let n=0;n<5;n++){
            const samples=n%2?y:x
            for(let j=0;j<frames;j++)mix[n*237*48+j]+=samples[j]*level
          }
          maximum=Math.max(maximum,peak(mix))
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
        return {verified,count,peak:db(peak(output)),overlap:db(maximum),boundary}
      },{files,rate,level,timelineMs})
      assert.equal(result.verified,32)
      assert.ok(Math.abs(result.overlap-meta.overlapPeakDb)<.35)
      assert.ok(result.peak<-14&&result.boundary<.0005)
      console.log('PASS',engine.name(),result)
    }finally{await browser.close()}
  }
}
