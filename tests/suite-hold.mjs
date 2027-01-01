// A real visit and a complete arrangement. Do not seek, accelerate or replace media.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const host=process.env.GAME_URL
assert.match(host??'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.argv.includes('--webkit')?webkit:chromium
const suites={
 petalreach:['highwater',104.14],
 cloudbreak:['skypost',120.56,'previous-realm'],
 meridian:['watchmaker',124.35,'next-realm'],
 emberfall:['kilnsong',113.55,'next-realm','watchmaker'],
 frostveil:['lanternice',130.6,'next-realm','watchmaker','kilnsong'],
 'sunken-crown':['tidalkeys',134.45,'previous-realm','skypost']
}
const flags=process.argv.slice(2).filter(x=>x!=='--webkit')
assert.ok(flags.length<=1,'Select one realm')
const reply=flags.length?flags[0].slice(2):'petalreach'
assert.ok(Object.hasOwn(suites,reply),'Unknown realm '+reply)
const [first,duration,direction,...via]=suites[reply]
const browser=await engine.launch()
const out='.cache/quality/amrudin/arrivals/'+new URL(host).port+'-'+engine.name()+'-'+Date.now()
await mkdir(out,{recursive:true})
const errors=[],requests=[]
const page=await browser.newPage({viewport:{width:390,height:844},locale:'en',hasTouch:true,isMobile:true})
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(r.url().includes('/music/'))requests.push(new URL(r.url()).pathname)})
const id=n=>page.getByTestId(n)
try{
 await page.addInitScript(()=>{
   const start=HTMLMediaElement.prototype.play
   const voices=new Set()
   window.phrases=[]
   HTMLMediaElement.prototype.play=function(...args){
     if(!voices.has(this)&&this.src.includes('/music/')){
       voices.add(this)
       const name=this.src.split('/').at(-1).split('.')[0]
       // Read the ended position in capture. The game's onended handler
       // detaches the source immediately, resetting duration and currentTime.
       for(const event of ['playing','pause','ended','error'])this.addEventListener(event,()=>{
         const audible=[...voices].filter(v=>!v.paused&&!v.ended&&v.src).length
         phrases.push({event,name,elapsed:performance.now()/1000,time:this.currentTime,duration:this.duration,audible})
       },true)
     }
     return start.apply(this,args)
   }
 })
 await page.goto(host)
 await id('drop').waitFor()
 await page.waitForFunction(()=>!document.getElementById('first-light'))
 await id('size-plus').tap()
 await id('drop').tap()
 await id('plot-7').waitFor({timeout:12000})
 const playing=name=>page.waitForFunction(name=>phrases.some(e=>e.event==='playing'&&e.name===name),name,{timeout:64000})
 await playing('highwater')
 if(direction)for(const island of [...via,first]){
   await id(direction).tap()
   await playing(island)
   // Let the previous tail retire before the next manual realm change.
   if(island!==first)await page.waitForTimeout(600)
 }
 // A navigation action within the island must keep the current melody.
 await id('tab-Hero').tap()
 await id('tab-Map').tap()
 await page.waitForFunction(name=>phrases.some(e=>e.name===name&&e.event==='ended'),first,{timeout:Math.ceil((duration+16)*1000)})
 await playing(reply)
 const events=await page.evaluate(()=>phrases)
 const played=events.filter(e=>e.name!=='gate'&&e.event==='playing').map(e=>e.name)
 assert.deepEqual(played,direction?['highwater',...via,first,reply]:[first,reply])
 const cues=events.filter(e=>e.name===first||e.name===reply)
 // The first island can still be fading when the new one starts.
 assert(!events.some(e=>e.event==='error'))
 assert(!cues.some((e,i)=>e.audible>(direction&&i===0?2:1)))
 const a=cues[0],end=cues.find(e=>e.event==='ended'),b=cues.at(-1)
 assert(Math.abs(end.duration-duration)<.12)
 assert(Math.abs(end.time-end.duration)<.12)
 assert(end.elapsed-a.elapsed>duration-1)
 assert(b.elapsed-end.elapsed>=47.95&&b.elapsed-end.elapsed<53)
 assert.deepEqual(errors,[])
 console.log(engine.name(),'overture',end.time,'natural rest',b.elapsed-end.elapsed,'next',b.name,out)
}finally{
 const events=await page.evaluate(()=>window.phrases).catch(()=>[])
 await writeFile(out+'/phrases.json',JSON.stringify({events,errors,requests},null,2))
 await browser.close()
}
