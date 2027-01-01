// A real, isolated two-player realm on its seventh contribution. No saved-state edits.
// Run from repo root with GAME_URL pointing at a matching clean web export.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createLocal} from '../../server/local.ts'
import {rng} from '../../packages/game-core/common.ts'
import {costs,DAY,HOUR} from '../../packages/game-core/world.ts'
import {lightOffer} from '../../packages/game-core/lanterns.ts'

const base=process.env.GAME_URL
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const proof=process.argv.includes('--proof')
const dir='.cache/quality/amrudin/fair-'+new URL(base).port+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const epoch=Date.UTC(2026,11,31)
let now=epoch
const local=createLocal({now:()=>now,random:rng(7)})
const players=[1,2].map(i=>'00000000-0000-4000-8000-00000000000'+i)
const as='traveller'
async function run(i,cmd){
 const reply=await local.as(players[i])(cmd)
 assert.ok(reply.ok,cmd.op+' '+reply.error)
 return reply
}
const read=i=>run(i,{op:'war.state',as})
const gold=r=>r.world.crews[0].gold
const log=[]
for(const i of [0,1]){
 await run(i,{op:'hello'})
 await run(i,{op:'war.join',crew:0,as})
}
now=epoch+DAY
for(const building of ['watchtower','road','harbor']){
 const from=gold(await read(0))
 const result=await run(0,{op:'war.build',as,building,region:'scale'})
 assert.equal(gold(result),from-costs[building])
 log.push({building,from,to:gold(result)})
}
for(let n=0;n<6;n++){
 now=epoch+(1+Math.floor(n/2))*DAY+12*HOUR
 const i=n%2,r=await read(i)
 const out=await run(i,{op:'war.light',as,owner:players[i],realm:r.realm,...lightOffer(r.world,0)})
 assert.equal(gold(out),gold(r)-50)
 log.push({seat:i,light:n+1,from:gold(r),to:gold(out),stage:out.fair.stage})
}
now=epoch+4*DAY+12*HOUR
const start=await read(0)
assert.deepEqual(start.fair,{stage:4,lit:false})
assert.equal(start.world.crews[0].buildings.length,3)
const browser=await chromium.launch()
const errors=[]
try{
 const ctx=await browser.newContext({locale:'en',hasTouch:true,isMobile:true,viewport:{width:390,height:844},
   deviceScaleFactor:3,reducedMotion:'no-preference',serviceWorkers:'block'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(8500)
 page.on('pageerror',e=>errors.push(e.message))
 let armed=false,submissions=0
 await ctx.routeWebSocket('**/*',socket=>{errors.push('socket');socket.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin+'/'===base&&req.method()==='GET'&&url.pathname!=='/_play')return route.continue()
   if(req.url()!==base+'_play'||req.method()!=='POST'){errors.push('unexpected transport');return route.abort()}
   const cmd=req.postDataJSON()
   if(cmd.op==='war.light'){
     if(!armed||cmd.realm!==start.realm||cmd.owner!==players[0]||cmd.crew!==0||cmd.cost!==50){
       errors.push('invalid confirmation')
       return route.abort()
     }
     armed=false
     submissions++
   }
   const {body,status}=await local.call(players[0],cmd)
   if(!body.ok)errors.push(cmd.op+' '+body.error)
   await route.fulfill({status,json:body})
 })
 await page.clock.install({time:new Date(now)})
 await page.addInitScript(()=>{
   localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,music:false,ambience:false,sound:true}))
   // Observe the real game effects. Keep the decoded dry samples separate.
   window.contacts=[]
   const gain=new WeakMap(),connect=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start
   AudioNode.prototype.connect=function(node,...args){
     if(this instanceof AudioBufferSourceNode&&node instanceof GainNode)gain.set(this,node)
     return connect.call(this,node,...args)
   }
   AudioBufferSourceNode.prototype.start=function(...args){
     const value=start.apply(this,args)
     if(window.frameNumber!=null&&this.buffer&&this.buffer.duration<4){
       window.contacts.push({frame:window.frameNumber,rate:this.buffer.sampleRate,
         channels:this.buffer.numberOfChannels,amplitude:gain.get(this)?.gain.value,
         speed:this.playbackRate.value,args,pcm:Array.from(this.buffer.getChannelData(0))})
     }
     return value
   }
 })
 const id=t=>page.getByTestId(t)
 await page.goto(base)
 await id('navigation').waitFor()
 const close=page.getByRole('button',{name:'Close replay',exact:true})
 if(await close.isVisible())await close.tap()
 await id('tab-Crew').tap()
 await id('crew-live').tap()
 await id('war-board').waitFor()
 await id('tab-Crew').tap()
 await id('crew-members').waitFor()
 await id('capital').tap()
 await id('building-market').waitFor()
 await id('fair-open').tap()
 await id('fair-stage-4').waitFor()
 await id('fair-review').waitFor()
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+750)))
 const cd=await ctx.newCDPSession(page)
 console.log('Viewport',await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio,visualViewport.scale]))
 const points=[]
 async function touch(name,down){
   const b=await id(name).boundingBox()
   assert(b&&await id(name).isEnabled())
   const x=b.x+b.width/2,y=b.y+b.height/2
   assert(await id(name).evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[x,y]))
   await cd.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:down?[{x,y}]:[]})
   return [x,y]
 }
 const frames=168
 for(let f=0;f<frames;f++){
   await page.evaluate(n=>window.frameNumber=n,f)
   if(f===30||f===33||f===95||f===98){
     const name=f<40?'fair-review':'fair-confirm',down=f===30||f===95
     if(f===98)armed=true
     const point=await touch(name,down)
     points.push({frame:f,name,down,point})
   }
   await page.clock.runFor(Math.round((f+1)*1000/24)-Math.round(f*1000/24))
   if(f===60){
     const review=await id('fair-sheet').innerText()
     console.log('Review',review.trim().replaceAll('\n',' '))
     assert.ok(review.includes(gold(start)+' → '+(gold(start)-50)))
     assert.equal(submissions,0)
   }
   if(f===150)assert.ok(await id('fair-stage-5').isVisible())
   if(!proof||[12,31,60,96,99,105,114,150].includes(f)){
     const frame=await page.screenshot({type:'png',scale:'device'})
     if(f===0||proof)console.log(f,frame.readUInt32BE(16),frame.readUInt32BE(20))
     assert.equal(frame.readUInt32BE(16),1170)
     assert.equal(frame.readUInt32BE(20),2532)
     await writeFile(dir+'/'+String(f).padStart(3,'0')+'.png',frame,{flag:'wx'})
   }
 }
 const contacts=await page.evaluate(()=>window.contacts)
 for(const [i,c] of contacts.entries()){
   await writeFile(dir+'/effect-'+i+'.f32',Buffer.from(Float32Array.from(c.pcm).buffer))
   c.samples=c.pcm.length
   delete c.pcm
 }
 const result=await read(0),other=await read(1)
 assert.equal(result.realm,start.realm)
 assert.equal(other.realm,start.realm)
 assert.equal(gold(result),gold(start)-50)
 assert.equal(gold(other),gold(result))
 assert.equal(result.fair.stage,5)
 assert.equal(other.fair.stage,5)
 assert.equal(submissions,1)
 assert.deepEqual(errors,[])
 log.push({seat:0,light:7,from:gold(start),to:gold(result),stage:result.fair.stage})
 const meta={proof,frames,fps:24,origin:base,log,points,contacts,errors}
 await writeFile(dir+'/take.json',JSON.stringify(meta,null,2)+'\n')
 console.log(JSON.stringify(meta))
}finally{await browser.close()}
