// Film a real local playthrough. Audio comes from a second connection at
// the game's Web Audio destination, including media element music.
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {probe} from '../tests/playback-probe.mjs'
import {canal} from '../packages/game-core/garden.ts'
import {solveLine} from '../packages/game-core/line.ts'

const url=process.env.GAME_URL||'http://127.0.0.1:8363/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const out='.cache/quality/takes/'+new URL(url).port
await mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']})
const viewport={width:390,height:844}
const page=await browser.newPage({viewport,recordVideo:{dir:out,size:viewport},deviceScaleFactor:2,locale:'en',isMobile:true,hasTouch:true})
page.setDefaultTimeout(6000)
const wait=n=>page.waitForTimeout(n)
const id=n=>page.getByTestId(n),tap=n=>id(n).tap()
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.addInitScript(probe,{record:true})
// A simultaneous high-DPI screenshot can resize a video frame in Chromium.
// Mark the playback clock instead and extract the actual frame afterwards.
const marks={}
const frame=async label=>{marks[label]=await page.evaluate(()=>window.mixSeconds())}
// Record two visual sync slates outside the shot. Closing a browser can
// extend its final video frame. Never infer the audio offset from duration.
async function slate(){
 return page.evaluate(async()=>{
   const mark=document.createElement('div')
   mark.style.cssText='position:fixed;inset:0 auto auto 0;width:24px;height:24px;background:#00ff00;z-index:2147483647'
   document.body.appendChild(mark)
   const when=await new Promise(done=>requestAnimationFrame(()=>done(window.mixSeconds())))
   await new Promise(done=>setTimeout(done,240))
   mark.remove()
   return when
 })
}
function syncFrames(file){
 const pixels=execFileSync('ffmpeg',['-loglevel','error','-i',file,'-vf','fps=25,crop=10:10:6:6,scale=1:1','-f','rawvideo','-pix_fmt','rgb24','-'])
 const frames=[]
 for(let i=0;i<pixels.length;i+=3)
   if(pixels[i]<60&&pixels[i+1]>190&&pixels[i+2]<60)frames.push(i/75)
 const hits=frames.filter((t,i)=>!i||t-frames[i-1]>.18)
 assert.equal(hits.length,2,'expected two reference edges, got '+hits)
 return hits
}
try{
 await page.goto(url+'?expedition=survey')
 await id('survey-ruler').waitFor()
 await page.evaluate(()=>document.fonts.ready)
 await page.waitForFunction(()=>typeof window.mixSeconds==='function')
 const start=await slate()
 await wait(1250)
 await frame('before')
 const r=await id('survey-ruler').boundingBox()
 await page.mouse.move(r.x+r.width*.32,r.y+19)
 await page.mouse.down()
 await page.mouse.move(r.x+r.width*.61,r.y+19,{steps:31})
 await page.mouse.up()
 await wait(540)
 await tap('survey-lock')
 await id('survey-answer').waitFor()
 await wait(3830)
 await frame('crossed')
 await tap('survey-garden')
 await id('garden-board').waitFor()
 await wait(700)
 const cells=await Promise.all(solveLine(canal).map(async n=>{
   const r=await id('pool-'+n).boundingBox()
   return [r.x+r.width/2,r.y+r.height/2]
 }))
 await page.mouse.move(...cells.shift())
 await page.mouse.down()
 for(const pt of cells)await page.mouse.move(...pt,{steps:7})
 await page.mouse.up()
 await id('garden-market').waitFor()
 await wait(1460)
 await frame('bloom')
 await tap('garden-market')
 await wait(950)
 await tap('gift-koi')
 await wait(1000)
 await tap('market-place')
 await id('market-result').waitFor()
 await wait(1650)
 await frame('festival')
 await tap('market-done')
 await wait(1160)
 await tap('route-map')
 await wait(1400)
 await frame('map')
 for(const tab of ['Play','Crew','Hero','Map']){
   await tap('tab-'+tab)
   await wait(1030)
 }
 await wait(1250)
 assert.deepEqual(errors,[])
 const finish=await slate()
 const {b64,begin,end}=await page.evaluate(()=>window.stopMix())
 const played=await page.evaluate(()=>window.played)
 assert.ok(played.some(e=>e.name==='garden-gate'))
 assert.ok(played.filter(e=>e.name.startsWith('pip-paw-')).length>10)
 const video=page.video()
 const closed=await page.evaluate(()=>performance.now())
 await page.close()
 const path=await video.path()
 await writeFile(out+'/mix.webm',Buffer.from(b64,'base64'))
 const duration=file=>Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',file],{encoding:'utf8'}))
 const [first,last]=syncFrames(path)
 const speed=(last-first)/(finish-start)
 assert.ok(Math.abs(1-speed)<.03,'capture clock drift exceeds 3%')
 const trim=.42,length=finish-start-trim-.15
 await writeFile(out+'/events.json',JSON.stringify({begin,end,closed,start,finish,first,last,speed,trim,marks,played},null,2))
 execFileSync('ffmpeg',['-loglevel','error','-y','-ss',(first+trim*speed).toFixed(3),'-i',path,'-ss',(start+trim).toFixed(3),'-i',out+'/mix.webm','-vf','setpts=(PTS-STARTPTS)/'+speed.toFixed(7),'-t',length.toFixed(3),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-pix_fmt','yuv420p','-crf','15','-preset','fast','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',out+'/petalreach.mp4'])
 const film=out+'/petalreach.mp4'
 const luma=execFileSync('ffmpeg',['-v','error','-i',film,'-vf','crop=iw/3:ih/3:iw*2/3:ih*2/3,scale=1:1:flags=area','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','gray','-'])
 assert.ok(luma.length>length*23,'too few decoded frames')
 const bad=luma.findIndex(y=>y<5)
 assert.equal(bad,-1,'blank lower right corner on frame '+bad)
 for(const [name,at] of Object.entries(marks)){
   execFileSync('ffmpeg',['-v','error','-y','-ss',Math.max(0,at-start-trim-.08).toFixed(3),'-i',film,'-frames:v','1',out+'/'+name+'.png'])
 }
 console.log(luma.length,'frames checked')
 console.log(out,duration(out+'/petalreach.mp4'),'seconds',played.length,'playback starts')
}finally{await browser.close()}
