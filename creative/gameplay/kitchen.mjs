// Record actual browser paint timestamps and the Web Audio output.
// This private seed challenge uses no test data, save injection or score overrides.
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
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--force-device-scale-factor=2.5']})
let start,end
const frames=[],hits=[],errors=[]
try{
 const page=await browser.newPage({viewport:{width:432,height:768},deviceScaleFactor:2.5,isMobile:true,hasTouch:true,locale:'en',serviceWorkers:'block'})
 await page.routeWebSocket('**/*',s=>s.close())
 await page.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url())
  if(['blob:','data:'].includes(u.protocol))return r.continue()
  if(!q.url().startsWith(base)||q.method()!=='GET'){errors.push('Unexpected request');return r.abort()}
  if(!q.isNavigationRequest())return r.continue()
  const reply=await r.fetch({maxRedirects:0})
  await r.fulfill({response:reply,body:(await reply.text()).replace('<meta name="witlands-local" content="in-memory">','')})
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
 await page.goto(base+'?game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=field-3&locale=en')
 await id('answer').waitFor()
 await page.evaluate(()=>document.fonts.ready.then(()=>{}))
 await tap('answer')
 await page.waitForFunction(()=>window.capture?.sink?.context?.state==='running')
 await page.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('[data-testid=arena-art] img')).map(i=>i.decode())))
 const cdp=await page.context().newCDPSession(page)
 cdp.on('Page.screencastFrame',e=>{
  void cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{})
  frames.push({t:1000*e.metadata.timestamp,data:Buffer.from(e.data,'base64')})
 })
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:1080,maxHeight:1920,everyNthFrame:1})
 await wait(220)
 start=await page.evaluate(()=>{window.capture.rec.start();return performance.timeOrigin+performance.now()})
 await wait(1200)
 for(const [i,[word,score]] of [['spoon',32],['air fryer',54],['dzezva',84]].entries()){
  if(i){await tap('rare-beat');await wait(340);await tap('answer');await wait(160)}
  await id('answer').pressSequentially(word,{delay:105})
  await wait(420)
  await tap('answer-submit')
  await id('rare-points').waitFor()
  assert.equal(await id('rare-points').innerText(),String(score))
  hits.push({word,score,ms:Math.round(await page.evaluate(()=>performance.timeOrigin+performance.now())-start)})
  await wait([1850,1900,3900][i])
 }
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
const gaps=frames.slice(1).map((f,i)=>f.t-frames[i].t).sort((a,b)=>a-b)
const log={take,hits,ms:Math.round(end-start),frames:frames.length,first:frames[0]?.t-start,tail:end-frames.at(-1)?.t,p95:gaps[Math.floor(gaps.length*.95)],max:gaps.at(-1)}
console.log(log)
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
