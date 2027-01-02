// Record actual browser paint timestamps and the Web Audio output.
// Five live Oddsea answers on the guest host. No save injection or score overrides.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'

const [port,take]=process.argv.slice(2)
assert(/^[1-9]\d{3,4}$/.test(port)&&+port<65536&&take&&/^[-a-z0-9]+$/.test(take),'expected port and a fresh take name')
const base='http://127.0.0.1:'+port+'/'
const out='.cache/kitchen-'+take
await mkdir(out)
// Use the hardware compositor for the full-resolution reveal when available.
const gpu=process.platform==='win32'?['--enable-gpu','--use-angle=d3d11']:[]
const browser=await chromium.launch({args:[...gpu,'--autoplay-policy=no-user-gesture-required','--force-device-scale-factor=2.5']})
let start,end
const frames=[],hits=[],errors=[]
try{
 const page=await browser.newPage({viewport:{width:432,height:768},deviceScaleFactor:2.5,isMobile:true,hasTouch:true,locale:'en',serviceWorkers:'block'})
 await page.routeWebSocket('**/*',s=>s.close())
 await page.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url())
  if(['blob:','data:'].includes(u.protocol))return r.continue()
  if(!q.url().startsWith(base)||q.method()!=='GET'){errors.push('Unexpected request');return r.abort()}
  return r.continue()
 })
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(to,...args){
   if(to===this.context.destination){
    if(!window.capture){
      const sink=this.context.createMediaStreamDestination()
      const rec=new MediaRecorder(sink.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
      const chunks=[]
      rec.ondataavailable=e=>chunks.push(e.data)
      window.capture={rec,sink,chunks}
    }
    connect.call(this,window.capture.sink)
   }
   return connect.call(this,to,...args)
  }
 })
 const id=k=>page.getByTestId(k),wait=ms=>page.waitForTimeout(ms),tap=k=>id(k).tap()
 await page.goto(base+'?solo=1&game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=dive-2&locale=en')
 assert.equal(await page.locator('meta[name="witlands-local"]').count(),0)
 await id('oddsea').waitFor()
 await id('answer').waitFor()
 await page.evaluate(()=>document.fonts.ready.then(()=>{}))
 await tap('answer')
 await page.waitForFunction(()=>window.capture?.sink?.context?.state==='running')
 await page.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('[data-testid=arena-art] img')).map(i=>i.decode())))
 const paints=await page.evaluateHandle(()=>{
   const times=[]
   const log=t=>{times.push(t+performance.timeOrigin);requestAnimationFrame(log)}
   requestAnimationFrame(log)
   return times
 })
 const cdp=await page.context().newCDPSession(page)
 cdp.on('Page.screencastFrame',e=>{
  void cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{})
  frames.push({t:1000*e.metadata.timestamp,data:Buffer.from(e.data,'base64')})
 })
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:1080,maxHeight:1920,everyNthFrame:1})
 await wait(220)
 start=await page.evaluate(()=>{window.capture.rec.start();return performance.timeOrigin+performance.now()})
 // The compositor throttles the screencast when only a few pixels are
 // changing (hovering or the settled score). Collect actual page pixels
 // in those gaps, with a midpoint timestamp for each supplemental frame.
 let recording=true
 const supplement=(async()=>{
   while(recording){
     await wait(12)
     if(!recording||Date.now()-(frames.at(-1)?.t??0)<40)continue
     const t=Date.now()
     const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:95,optimizeForSpeed:true})
     frames.push({t:(t+Date.now())/2,data:Buffer.from(data,'base64')})
   }
 })()
 void supplement.catch(()=>{}) // interrupted recordings close the browser
 let depth=0
 for(const [i,[word,score]] of [['plate',30],['barium',50],['oryx',70],['Gabon',85],['anise',100]].entries()){
  if(i){await tap('nobody-next');await id('answer').waitFor();await wait(160);await tap('answer')}
  const question=await id('arena-marquee').innerText()
  assert.equal(await id('nobody-round').innerText(),(i+1)+' / 5')
  await wait(question.length>32?1390:1060)
  await id('answer').pressSequentially(word,{delay:126})
  await wait(420)
  await tap('answer-submit')
  await id('rare-points').waitFor()
  assert.equal(await id('rare-points').innerText(),String(score))
  assert.equal(await id('answer').count(),0)
  const tier=await id('discovery-tier').innerText()
  assert.equal(tier,['Common','Uncommon','Rare','Epic','Legendary'][i])
  depth+=score
  hits.push({question,word,tier,score,depth,ms:Math.round(await page.evaluate(()=>performance.timeOrigin+performance.now())-start)})
  await wait(i===4?3400:i===3?2500:2040)
  assert.equal(await id('odd-depth').innerText(),depth+' m')
 }
 await tap('nobody-next')
 await id('results').waitFor()
 assert.equal(await id('odd-total').innerText(),'335 m')
 assert.equal(await id('result-score').innerText(),'67')
 // Chrome emits a screencast frame only after a repaint. The final tally
 // settles into a static image. Sample the actual page during that hold too.
 await wait(1670)
 recording=false
 await supplement
 const times=await paints.jsonValue()
 const rafs=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
 console.log('Browser animation callbacks',times.length,'p95',rafs[Math.floor(rafs.length*.95)],'max',rafs.at(-1))
 const saved=await page.evaluate(async()=>{
  const {rec,chunks}=window.capture
  const finished=new Promise(ok=>rec.onstop=ok)
  const at=performance.timeOrigin+performance.now()
  rec.stop()
  await finished
  const r=new FileReader(),get=new Promise(ok=>r.onload=()=>ok(r.result))
  r.readAsDataURL(new Blob(chunks))
  return {at,data:await get}
 })
 end=saved.at
 await cdp.send('Page.stopScreencast')
 await writeFile(out+'/sound.webm',Buffer.from(saved.data.split(',')[1],'base64'))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
frames.sort((a,b)=>a.t-b.t)
const gaps=frames.slice(1).map((f,i)=>f.t-frames[i].t).sort((a,b)=>a-b)
const log={take,hits,ms:Math.round(end-start),frames:frames.length,first:frames[0]?.t-start,tail:end-frames.at(-1)?.t,p95:gaps[Math.floor(gaps.length*.95)],max:gaps.at(-1)}
console.log(log)
for(let i=1;i<frames.length;i++)if(frames[i].t-frames[i-1].t>=150)
 console.log('Capture interval',Math.round(frames[i-1].t-start),Math.round(frames[i].t-start))
assert.ok(frames.length>95&&Math.abs(log.first)<1000&&log.tail<400&&log.p95<=60&&log.max<200,'inspect the frame cadence before encoding')
await writeFile(out+'/take.json',JSON.stringify({...log,times:frames.map(f=>Math.round(f.t-start))}))
const ff=spawn('ffmpeg',['-n','-v','error','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0','-i',out+'/sound.webm','-map','0:v','-map','1:a','-vf','scale=out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p','-c:v','libx264','-crf','15','-preset','fast','-threads','3','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:a','aac','-b:a','192k','-movflags','+faststart',out+'/kitchen.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
const done=once(ff,'close')
let n=0
for(let t=start;t<end;t+=1000/30){
 while(n+1<frames.length&&frames[n+1].t<=t)n++
 if(!ff.stdin.write(frames[n].data))await once(ff.stdin,'drain')
}
ff.stdin.end()
assert.equal((await done)[0],0)
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height,duration,channels','-of','json',out+'/kitchen.mp4'],{encoding:'utf8',windowsHide:true}))
const video=probe.streams.find(s=>s.codec_type==='video')
const audio=probe.streams.find(s=>s.codec_type==='audio')
assert.equal(video.width,1080)
assert.equal(video.height,1920)
assert.equal(audio.channels,2)
assert.ok(Math.abs(Number(video.duration)-Number(audio.duration))<.15)
console.log('Review',out+'/kitchen.mp4')
