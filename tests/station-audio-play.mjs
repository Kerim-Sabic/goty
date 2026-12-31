// Local guest only. Record real source starts and actual sprite cell changes.
import {chromium,webkit} from 'playwright'
import {probe} from './playback-probe.mjs'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const [port='8400',engine='chromium',mode='verify']=process.argv.slice(2)
assert.ok(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535)
assert.ok(['chromium','webkit'].includes(engine))
const host='http://127.0.0.1:'+port+'/'
const out='.cache/quality/amrudin/station/'+port+'-'+engine+'-'+Date.now()
assert.ok(['baseline','verify'].includes(mode))
const baseline=mode==='baseline'
const meta=baseline?null:JSON.parse(await readFile('audio/station.json','utf8'))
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
  if(/^station-\d-\d$/.test(name)&&r.url().startsWith(host))sources.set(name,r.url())
})
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(8500)
await p.route('**/*',r=>r.request().url().startsWith(host)||r.request().url().startsWith('blob:'+host)?r.continue():r.abort())
await p.addInitScript(probe,{record})
const checks=[]
async function tour(){
  await p.goto(host)
  await id('drop').waitFor()
  await p.evaluate(()=>{
    const active=new Set()
    const media=new Set()
    window.mediaFiles=()=>[...media].map(m=>m.src)
    window.running=()=>active.size+[...media].filter(m=>!m.paused&&!m.ended).length
    window.voices=()=>played.filter(e=>/^station-/.test(e.name))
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
        if(played.at(-1)?.name.startsWith('station-'))observe(this)
        return v
      }
    }
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(...a){
      if(/\/station-\d-\d\./.test(this.src))media.add(this)
      return play.apply(this,a)
    }
    let prev
    function sample(){
      const img=document.querySelector('img[src*="meridian-wear/"][src*="-cheer."]')
      let cell=-1
      if(img?.complete&&img.naturalWidth){
        const s=img.parentElement.style
        cell=Math.round(-parseFloat(s.left)*4/parseFloat(s.width))+4*Math.round(-parseFloat(s.top)*3/parseFloat(s.height))
      }
      if(cell!==prev)framesSeen.push({at:performance.now(),cell})
      prev=cell
      requestAnimationFrame(sample)
    }
    sample()
  })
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
    assert.deepEqual(await p.evaluate(m=>played.slice(m).filter(e=>/^(button|ridge)-/.test(e.name)),m),[])
  }
  await tap('drop')
  await tap('tab-Hero')
  await tap('hero-keepers')
  await tap('family-meridian')
  await id('petal-cheer').waitFor()
  await quiet(0)
  for(let i=0;i<4;i++){
    await tap('petal-'+i)
    await p.waitForTimeout(300)
    await quiet(baseline?0:i*2)
    if(baseline){
      const start=await p.evaluate(()=>({m:framesSeen.length,e:played.length}))
      await tap('petal-cheer')
      await p.waitForFunction(n=>framesSeen.length>=n+11&&framesSeen.at(-1).cell===-1,start.m)
      const seen=await p.evaluate(({m,e})=>({frames:framesSeen.slice(m),events:played.slice(e)}),start)
      checks.push(seen)
      console.log(i,seen.frames.length-1,'poses',seen.events.map(x=>x.name))
      assert.equal(await count(),0)
      continue
    }
    for(let j=0;j<2;j++){
      const mark=await p.evaluate(()=>framesSeen.length)
      await cheer()
      assert.equal(await p.evaluate(()=>running()),1,'single active cheer')
      await p.waitForFunction(m=>framesSeen.length>m+2&&framesSeen.at(-1).cell===-1&&running()===0,mark)
      const {cue,frames}=await p.evaluate(m=>({cue:voices().at(-1),frames:framesSeen.slice(m)}),mark)
      assert.equal(await p.evaluate(()=>played.filter(e=>/^ridge-/.test(e.name)).length),0)
      assert.ok(cue.name.startsWith('station-'+i+'-'))
      assert.ok(Math.abs(cue.level-meta.level*.78)<.0001&&cue.rate===1)
      const take=meta.takes.find(t=>t.file===cue.name+'.mp3')
      const cells=frames.filter(f=>f.cell>=0).map(f=>f.cell)
      const accents=take.accents.map(a=>{
        const hit=cue.at+a.peakMs
        const frame=frames.find(f=>f.cell===a.frame)
        return {expected:a.frame,atPeak:frames.filter(f=>f.at<=hit).at(-1)?.cell,
          offsetMs:frame?Math.round(hit-frame.at):null}
      })
      console.log(cue.name,cells.length,'frames, peak cells',accents.map(a=>a.atPeak))
      checks.push({cue,frames,accents})
      assert.ok(cells.length>=10)
      assert.ok(accents.every(a=>Math.abs(a.expected-a.atPeak)<=1))
    }
  }
  if(!baseline)assert.equal(new Set(checks.map(c=>c.cue.name)).size,8)
  if(record){
    const {b64,begin,end}=await p.evaluate(()=>window.stopMix())
    await writeFile(out+'/wardrobe.webm',Buffer.from(b64,'base64'))
    await writeFile(out+'/capture.json',JSON.stringify({begin,end}))
  }

  if(baseline){
    assert.equal(sources.size,0)
    assert.deepEqual(errors,[])
    console.log('PASS baseline confirms four animations without Station voices')
    return
  }
  await cheer()
  await p.waitForTimeout(250)
  assert.equal(await p.evaluate(()=>running()),1,'reused take paused prematurely')
  await cheer()
  await p.waitForTimeout(135)
  assert.equal(await p.evaluate(()=>running()),1,'replay overlap')
  await tap('petal-1')
  await quiet(10)
  await cheer()
  await tap('petal-back')
  await quiet(11)
  await tap('hero-keepers')
  await tap('family-meridian')
  for(let i=4;i<8;i++){
    await tap('petal-'+i)
    await tap('petal-cheer')
    await quiet(11)
  }
  await tap('petal-0')
  // WebKit can finish the selection click's play promise after the tap resolves.
  await quiet(11)
  await cheer()
  await tap('petal-canal')
  await quiet(12)
  await tap('family-meridian')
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
  await tap('family-meridian')
  await tap('petal-1')
  await tap('petal-cheer')
  await quiet(13)
  await tap('petal-back')
  await pref('sound')
  await pref('calm')
  await tap('hero-keepers')
  await tap('family-meridian')
  await tap('petal-2')
  await tap('petal-cheer')
  await quiet(13)
  assert.deepEqual(errors,[])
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
  const data=await p.evaluate(()=>({events:window.played,live:window.running?.(),frames:window.framesSeen}))
  await writeFile(out+'/run.json',JSON.stringify({checks,...data,errors,urls:[...sources.values()]},null,2))
  await b.close()
}
