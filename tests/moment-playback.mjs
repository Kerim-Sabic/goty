// Play the actual MediaRecorder downloads, at normal speed, through a local
// range-capable HTTP origin. This checks a recipient path after the download.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {webkit,chromium} from 'playwright'

const base=process.env.GAME_URL??'http://127.0.0.1:8449/'
assert.match(base,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/)
const before=process.argv.includes('--before')
const indexed=process.argv.includes('--indexed')
const directory='.cache/quality/mesa/moment/'+new URL(base).port+(indexed?'-indexed/':'/')
const names=indexed?['1-reduced-sr']:['0-motion-en','1-motion-sr','2-motion-bs','3-motion-hr','4-motion-en','5-motion-sr','1-reduced-sr']
const clips=names.filter(name=>!process.env.ONLY||process.env.ONLY.split(',').includes(name)).map(name=>{
 const file=directory+name+'.mp4'
 const duration=Number(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries',
   'stream=duration','-of','csv=p=0',file],{encoding:'utf8'}))
 assert.ok(duration>4.7&&duration<5.4)
 return {name,duration,body:readFileSync(file)}
})
assert.ok(clips.length,'No matching local downloads')

const server=createServer((req,res)=>{
 if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(
   '<video playsinline muted style="display:block"></video><button>Play</button>')
 const i=/^\/(\d+)\.mp4$/.exec(req.url)?.[1]
 const clip=clips[i]?.body
 if(!clip)return res.writeHead(404).end()
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'')
 const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),clip.length-1):clip.length-1
 if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+clip.length}).end()
 const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1}
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+clip.length
 res.writeHead(range?206:200,headers).end(clip.subarray(start,end+1))
})
await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
async function playback(browser,i,driver){
 const page=await browser.newPage({viewport:{width:740,height:1350}})
 try{
  await page.goto('http://127.0.0.1:'+server.address().port+'/')
  await page.evaluate(i=>{
   const v=document.querySelector('video')
   v.muted=true
   const clocks=[]
   v.ontimeupdate=()=>clocks.push(v.currentTime)
   window.started=new Promise(done=>{v.onplaying=()=>done(true)})
   v.src='/'+i+'.mp4'
   document.querySelector('button').onclick=()=>{
    const start=performance.now()
    window.finished=new Promise(done=>{
     const finish=reason=>{
      clearTimeout(timer)
      done({reason,clocks,seconds:v.duration,time:v.currentTime,width:v.videoWidth,height:v.videoHeight,
        elapsed:Math.round(performance.now()-start),rate:v.playbackRate,error:v.error?.message})
     }
     const timer=setTimeout(()=>finish('timeout'),12000)
     v.onended=()=>finish('ended')
     v.onerror=()=>finish('error')
     v.play().catch(e=>finish(e.name))
    })
   }
  },i)
  await page.locator('button').click()
  await page.evaluate(()=>Promise.race([window.started,window.finished]))
  const {name,duration}=clips[i]
  if(name==='2-motion-bs'){
   for(const [label,time] of [['rise',.8],['tally',1.5],['invite',3.3]]){
    await page.waitForFunction(s=>document.querySelector('video').currentTime>=s,time,{timeout:8000})
    await page.locator('video').screenshot({path:directory+driver+'-'+label+'.png'})
   }
  }
  const r=await page.evaluate(()=>window.finished)
  console.log(driver,name,r.reason,'media',r.seconds,'ffprobe',duration,'elapsed',r.elapsed,'ms')
  assert.equal(r.reason,'ended',r.error)
  assert.deepEqual([r.width,r.height,r.rate],[720,1280,1])
  assert.ok(r.clocks.length>4&&Math.max(...r.clocks)>4.2)
  assert.ok(r.elapsed>4250&&r.elapsed<11500)
  if(before&&driver==='webkit')assert.equal(r.seconds,0,'expected the old duration defect')
  else{
   assert.ok(Math.abs(r.seconds-duration)<.002,'movie duration and decoded timeline must agree')
   assert.ok(Math.abs(r.time-duration)<.09,'clock should reach the end')
   if(indexed){
    const visited=await page.evaluate(async()=>{
     const v=document.querySelector('video'),positions=[]
     for(const t of [4.3,.4]){
      await new Promise((resolve,reject)=>{
       const timeout=setTimeout(()=>reject(Error('seek timed out')),4000)
       v.onseeked=()=>{clearTimeout(timeout);positions.push(v.currentTime);resolve()}
       v.currentTime=t
      })
     }
     return positions
    })
    assert.ok(Math.abs(visited[0]-4.3)<.1&&Math.abs(visited[1]-.4)<.1)
   }
  }
 }finally{await page.close()}
}
try{
 for(const engine of [webkit,chromium]){
  const browser=await engine.launch()
  try{
   for(let i=0;i<clips.length;i++)await playback(browser,i,engine.name())
  }finally{await browser.close()}
 }
}finally{server.closeAllConnections();server.close()}
