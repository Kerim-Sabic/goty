// Browser scheduling probe. A fulfilled play() cannot establish speaker latency.
import {webkit} from 'playwright'
import assert from 'node:assert/strict'

const base=process.env.GAME_URL||'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const browser=await webkit.launch()
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 await page.addInitScript(()=>{
   Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined})
   window.probe=[]
   const original=HTMLMediaElement.prototype.play
   HTMLMediaElement.prototype.play=function(...args){
     const clip=this.src.split('/').at(-1).split('.')[0]
     const start=performance.now()
     const entry={clip,ready:this.readyState}
     const promise=original.apply(this,args)
     if(/^(button|miss)-/.test(clip)){
       window.probe.push(entry)
       promise.then(()=>{entry.ms=Math.round(performance.now()-start)},e=>{entry.error=e.name})
     }
     return promise
   }
 })
 for(let i=0;i<4;i++){
   await page.goto(base+'?game=top&seed=25',{waitUntil:'domcontentloaded'})
   await page.getByTestId('top-right').waitFor()
   await page.evaluate(()=>new Promise(resolve=>{
     const start=performance.now()
     function frame(t){if(t-start>=600)resolve();else requestAnimationFrame(frame)}
     requestAnimationFrame(frame)
   }))
   await page.getByTestId('top-right').tap()
   await page.getByTestId('top-next').tap()
   await page.getByTestId('retry').waitFor()
   await page.waitForFunction(()=>window.probe.filter(x=>x.ms!=null||x.error).length>=2,null,{timeout:3500})
   const cues=await page.evaluate(()=>window.probe)
   assert.deepEqual(cues.map(x=>x.clip.split('-')[0]),['miss','button'])
   assert.ok(cues.every(x=>x.ms>=0),JSON.stringify(cues))
   console.log(cues)
 }
}finally{await browser.close()}
