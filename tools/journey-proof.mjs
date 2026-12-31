// Run against an isolated host.mjs server. Interrupt one reply after the
// server scored the round to exercise the real retry and reward path.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chain} from '../packages/game-core/scale.ts'

const host=process.env.GAME_URL||'http://127.0.0.1:8150/'
assert.match(host,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const folder='design-log/'+(process.argv[2]||'journey')
await mkdir(folder,{recursive:true})
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
const errors=[],proof={errors}
const page=await browser.newPage({hasTouch:true,isMobile:true,locale:'en',viewport:{width:390,height:844}})
page.setDefaultTimeout(8500)
page.on('pageerror',e=>errors.push(e.message.slice(0,120)))
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().split('/').at(-1))})
const id=k=>page.getByTestId(k),tap=k=>id(k).tap()
const button=name=>page.getByRole('button',{name,exact:true}).first().tap()
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
const frame=ms=>page.evaluate(ms=>new Promise(done=>{
 const start=performance.now()
 function check(){if(performance.now()-start>ms)done();else requestAnimationFrame(check)}
 check()
}),ms)
const shot=async(name,ms=110)=>{
 await frame(ms)
 await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode().catch(()=>{}))))
 await page.screenshot({path:folder+'/'+name+'.png'})
}
async function resize(amount){
 const b=await id('ruler').boundingBox()
 await page.touchscreen.tap(b.x+14+amount*(b.width-28),b.y+b.height/2)
 await frame(84)
}
async function compareFooting(name){
 const boxes=[]
 for(const fraction of [0,1]){
   await resize(fraction)
   const a=await id('scale-reference').boundingBox(),b=await id('scale-target').boundingBox()
   const x=b.x+b.width/2,feet=b.y+b.height*(722/768)
   boxes.push({a,x,feet,size:b.width})
   await shot(name+(fraction?'-high':'-low'))
 }
 const [a,b]=boxes
 for(const k of ['x','y','width','height'])assert.ok(Math.abs(a.a[k]-b.a[k])<.6,'moving reference '+k)
 assert.ok(Math.abs(a.feet-b.feet)<.65,'feet moved')
 assert.ok(Math.abs(a.x-b.x)<.65&&b.size>a.size*2,'right object failed to resize')
 proof[name]={referenceDrift:Math.abs(a.a.x-b.a.x),groundDrift:Math.abs(a.feet-b.feet),ratio:b.size/a.size}
}
try{
 await page.goto(host,{waitUntil:'domcontentloaded'})
 await id('drop').waitFor();await frame(515)
 if(driver===chromium){
   const client=await page.context().newCDPSession(page)
   const pad=await id('scale-scene').boundingBox()
   const x=pad.x+.61*pad.width,y=pad.y+.63*pad.height
   const gesture=(type,r)=>client.send('Input.dispatchTouchEvent',{type,
     touchPoints:r==null?[]:[{id:1,x:x-r,y},{id:2,x:x+r,y}]})
   const read=async()=>Number.parseFloat(await id('guess').innerText())
   const before=await read()
   await gesture('touchStart',38)
   for(const r of [40,43,46,49,52,54,56])await gesture('touchMove',r)
   await gesture('touchEnd')
   await frame(140)
   const after=await read()
   proof.pinch={before,after}
   assert.ok(after>before+3&&after<38,'unexpected pinch range '+after)
   await page.keyboard.press('ArrowDown')
   await frame(95);assert.equal(await read(),after-1)
   await client.detach()
 }
 await resize((30-14)/(44-14))
 await tap('drop');await id('map').waitFor();await shot('home',1210)
 await tap('attack');await page.getByText('Size the TV',{exact:true}).waitFor()
 await frame(525);await tap('drop')
 await page.getByText('Size the fridge',{exact:true}).waitFor();await frame(550)
 await compareFooting('fridge')
 await resize((180-84)/(265-84))
 assert.equal(await id('guess').innerText(),'180 cm')
 await shot('comparison')
 await tap('drop');await shot('comparison-contact',305);await shot('comparison-reveal',363)
 await page.getByText('Size the city car',{exact:true}).waitFor();await frame(500)
 await button('Back');await id('map').waitFor()
 await tap('score-0');await tap('attack');await id('scale').waitFor();await frame(540)
 const subject=await id('ruler').getAttribute('aria-label')
 const item=chain.find(o=>subject.toLowerCase()==='resize '+o.name.toLowerCase())??
   (subject==='Resize Pip'?chain[0]:subject==='Resize TV'?chain[1]:undefined)
 assert.ok(item,subject)
 await resize((item.truth-item.lo)/(item.hi-item.lo));await tap('drop')
 await page.getByText('Hex captured',{exact:true}).waitFor()
 await shot('claimed',790)
 proof.captured=(await saved()).preview[0]
 assert.ok(proof.captured>63)
 await button('Back to map');await id('map').waitFor();await shot('return',1240)
 assert.equal(await id('plot-0').getAttribute('aria-pressed'),'true')
 assert.match(await id('map-status').innerText(),new RegExp('Best '+proof.captured))
 await button('Play');await tap('pick-scale');await tap('mode-daily')
 await id('play-room').waitFor()
 assert.equal(await id('mode-daily').getAttribute('aria-pressed'),'true')
 const requests=[]
 await page.route('**/_play',async route=>{
   const body=route.request().postDataJSON()
   if(body.op!=='round.finish')return route.continue()
   requests.push(body)
   if(requests.length!==1)return route.continue()
   const response=await route.fetch()
   assert.ok((await response.json()).ok)
   await route.abort('failed')
 })
 const start=await saved()
 await tap('launch');await id('drop').waitFor();await frame(510);await tap('drop')
 await id('retry-finish').waitFor()
 assert.equal((await saved()).save.rounds,start.save.rounds)
 await tap('retry-finish');await id('retry').waitFor()
 await frame(710)
 assert.equal(requests.length,2)
 assert.deepEqual(requests[0],requests[1])
 await page.unroute('**/_play')
 const afterDaily=await saved()
 assert.equal(afterDaily.save.rounds,start.save.rounds+1)
 assert.equal(afterDaily.solo.players.traveller.scouts,start.solo.players.traveller.scouts+1)
 await tap('share');await id('moment-card').waitFor()
 assert.equal(Number.parseInt(await id('moment-score').innerText(),10),afterDaily.save.history[0].score)
 await tap('moment-exit');await tap('retry');await id('drop').waitFor();await frame(520);await tap('drop')
 await id('retry').waitFor();await button('Back to map');await id('map').waitFor()
 await page.reload();await id('map').waitFor()
 const restored=await saved()
 assert.equal(restored.save.rounds,start.save.rounds+2)
 assert.equal(restored.solo.players.traveller.scouts,start.solo.players.traveller.scouts+2)
 assert.equal(restored.save.scouts,restored.solo.players.traveller.scouts)
 assert.equal(restored.preview[0],proof.captured)
 proof.lostReply={requests:requests.length,credited:afterDaily.save.rounds-start.save.rounds}
 proof.scouts=[start,afterDaily,restored].map(j=>j.save.scouts)
 await page.goto(host+'?game=scale&variant=step-6&seed=1',{waitUntil:'domcontentloaded'})
 await id('scale-magnifier').waitFor();await frame(560);await compareFooting('moon')
 await page.setViewportSize({width:320,height:568});await shot('small-moon',450)
 assert.deepEqual(errors,[])
 await writeFile(folder+'/summary.json',JSON.stringify(proof,null,2))
 console.log(JSON.stringify(proof))
}catch(e){
 await shot('failure')
 console.error((await page.locator('body').innerText()).slice(-170))
 throw e
}finally{await browser.close()}
