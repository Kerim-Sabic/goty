// Fresh WebKit guests, serially. Pass alternating ports for matched comparisons.
import assert from 'node:assert/strict'
import {webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const ports=process.argv.slice(2).map(Number)
assert(ports.length&&ports.every(p=>Number.isInteger(p)&&p>0&&p<65536))
const folder='.cache/quality/amrudin/wk-start-'+Date.now()
mkdirSync(folder)
console.log(folder)
for(const [i,port] of ports.entries()){
 const b=await webkit.launch()
 try{
 const origin='http://127.0.0.1:'+port+'/'
 const errors=[]
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'en-US',serviceWorkers:'block'})
 await p.route('**/*',r=>(r.request().url().startsWith(origin)||r.request().url().startsWith('blob:'+origin))&&r.request().method()==='GET'?r.continue():r.abort())
 await p.routeWebSocket('**/*',s=>s.close())
 await p.addInitScript(()=>{
   const events=window.gateEvents=[]
   const players=new Set()
   let el
   const rec=(s,d='')=>events.push({s,t:Math.round(performance.now()),d,pos:el?.currentTime,ready:el?.readyState,paused:el?.paused,v:el?.volume})
   for(const k of ['pointerup','pointerdown','touchstart','touchend','click','focus','blur'])window.addEventListener(k,e=>rec(k),true)
   const orig=HTMLMediaElement.prototype.play
   HTMLMediaElement.prototype.play=function(...a){
     if(!this.src.includes('/music/gate.'))return orig.apply(this,a)
     players.add(this)
     if(players.size>1)rec('another player')
     if(!el){
       el=this
       for(const k of ['playing','canplay','pause','waiting','stalled','loadedmetadata','error','emptied','volumechange','loadstart'])el.addEventListener(k,()=>rec(k))
     }
     rec('play')
     const v=orig.apply(this,a)
     v.then(()=>rec('ok'),e=>rec('denied',e.name))
     return v
   }
 })
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(8000)
 await p.goto(origin,{waitUntil:'domcontentloaded'})
 await p.getByTestId('drop').waitFor()
 await p.touchscreen.tap(188,80)
 await p.waitForTimeout(2500)
 const ev=await p.evaluate(()=>window.gateEvents)
 const first=e=>ev.find(x=>x.s===e)?.t
 console.log(port,'play to playing',first('playing')-first('play'),'ms', 'tap to playing',first('playing')-first('pointerdown'),'ms')
 writeFileSync(folder+'/'+port+'-'+i+'.json',JSON.stringify(ev,null,1))
 assert.deepEqual(errors,[])
 assert.ok(first('pointerdown')!=null)
 assert.ok(first('playing')>=first('play'))
 assert.equal(ev.filter(e=>e.s==='playing').length,1)
 assert.ok(ev.some(e=>e.s==='ok'))
 assert.ok(ev.every(e=>e.s!=='another player'&&e.s!=='error'))
 }finally{await b.close()}
}
