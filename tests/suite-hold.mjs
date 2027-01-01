// A real player's first Petalreach visit. Do not seek, accelerate or replace media.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const host=process.env.GAME_URL
assert.match(host??'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.argv.includes('--webkit')?webkit:chromium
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
 // A navigation action within the island must keep the current melody.
 await id('tab-Hero').tap()
 await id('tab-Map').tap()
 await page.waitForFunction(()=>phrases.some(e=>e.name==='highwater'&&e.event==='ended'),undefined,{timeout:120000})
 await playing('petalreach')
 const events=await page.evaluate(()=>phrases)
 const cues=events.filter(e=>e.name!=='gate')
 assert.deepEqual(cues.filter(e=>e.event==='playing').map(e=>e.name),['highwater','petalreach'])
 assert(!cues.some(e=>e.audible>1||e.event==='error'))
 const a=cues[0],end=cues.find(e=>e.event==='ended'),b=cues.at(-1)
 assert(Math.abs(end.duration-104.14)<.12)
 assert(Math.abs(end.time-end.duration)<.12)
 assert(end.elapsed-a.elapsed>103)
 assert(b.elapsed-end.elapsed>=47.95&&b.elapsed-end.elapsed<53)
 assert.deepEqual(errors,[])
 console.log(engine.name(),'overture',end.time,'natural rest',b.elapsed-end.elapsed,'next',b.name,out)
}finally{
 const events=await page.evaluate(()=>window.phrases).catch(()=>[])
 await writeFile(out+'/phrases.json',JSON.stringify({events,errors,requests},null,2))
 await browser.close()
}
