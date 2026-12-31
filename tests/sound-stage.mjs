import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {probe} from './playback-probe.mjs'
const url=process.env.GAME_URL||'http://127.0.0.1:8363/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const folder='.cache/quality/sound-stage/'+new URL(url).port+'/'+engine.name()
await mkdir(folder,{recursive:true})
const browser=await engine.launch()
const page=await browser.newPage({viewport:{width:390,height:844},locale:'en',isMobile:true,hasTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(9000)
await page.addInitScript(probe,{})
const id=name=>page.getByTestId(name),tap=name=>id(name).tap()
const read=()=>page.evaluate(()=>window.played)
const collect=async name=>{
 const events=await read()
 await writeFile(folder+'/'+name+'.json',JSON.stringify(events,null,2))
 console.log(name,events.length,'playback starts')
 return events
}
const paws=events=>events.filter(e=>e.name.startsWith('pip-paw-'))
try{
 await page.goto(url+'?expedition=1')
 await id('drop').waitFor()
 await page.touchscreen.tap(20,150)
 await page.waitForTimeout(2300)
 assert.equal((await collect('welcome')).filter(e=>e.name==='gate').length,1)
 await page.goto(url+'?expedition=survey')
 await id('survey-lock').waitFor()
 await tap('survey-plus')
 await tap('survey-lock')
 await id('survey-answer').waitFor()
 await page.waitForTimeout(3550)
 const walk=await collect('walk')
 assert.equal(walk.filter(e=>e.name.startsWith('bridge-seat-')).length,1)
 const steps=paws(walk)
 assert.ok(steps.length>=16&&steps.length<=20,'live contacts '+steps.length)
 assert.equal(walk.filter(e=>e.name.startsWith('pip-curious-')).length,1)
 assert.equal(walk.filter(e=>e.name.startsWith('rail-tick-')).length,1)
 assert.ok(!walk.some(e=>e.name.startsWith('dial-turn-')))
 const levels=steps.map(s=>s.level/(s.pan==null?1:Math.SQRT2))
 assert.ok(Math.max(...levels)<.195&&Math.max(...levels)>.16&&Math.min(...levels)<.12,'two paw weights, tapered ends')
 if(steps[0].kind==='buffer'){
   assert.ok(steps[0].pan<-.18&&steps.at(-1).pan>.18,'contact travel')
   assert.ok(steps.slice(1).every((s,i)=>s.pan>steps[i].pan),'continuous position')
 }
 for(let i=1;i<steps.length;i++){
   assert.notEqual(steps[i].name,steps[i-1].name)
   assert.equal(steps[i].rate,1)
   assert.ok(steps[i].at-steps[i-1].at>45)
 }
 await tap('survey-next')
 await tap('survey-lock')
 await page.waitForTimeout(150)
 await tap('survey-skip')
 await page.waitForTimeout(3350)
 assert.equal(paws(await read()).length,steps.length)
 await page.emulateMedia({reducedMotion:'reduce'})
 await tap('survey-next')
 await tap('survey-lock')
 await page.waitForTimeout(850)
 assert.equal(paws(await read()).length,steps.length)
 assert.equal((await read()).filter(e=>e.name.startsWith('bridge-seat-')).length,1)
 await tap('survey-back')
 await id('route-map').waitFor()
 await page.waitForTimeout(500)
 assert.ok((await read()).some(e=>e.name==='garden-gate'))
 await tap('route-map')
 await id('map').waitFor()
 await page.waitForFunction(()=>window.played.some(e=>/^(cloudbreak|petalreach)-\d$/.test(e.name)),null,{timeout:12500})
 const cutoff=(await read()).length
 const box=await id('tab-Play').boundingBox()
 await page.mouse.move(box.x+10,box.y+22)
 await page.mouse.down()
 await page.mouse.move(box.x+10,box.y-100,{steps:6})
 await page.mouse.up()
 await tap('tab-Map')
 await page.waitForTimeout(250)
 assert.equal((await read()).slice(cutoff).filter(e=>e.name.startsWith('nav-')||e.name.startsWith('button-')).length,0)
 for(const name of ['Play','Crew','Hero','Map']){
   await tap('tab-'+name)
   await page.waitForTimeout(340)
 }
 const nav=(await collect('sequence')).slice(cutoff)
 assert.deepEqual(nav.filter(e=>e.name.startsWith('nav-')).map(e=>e.name.slice(0,-2)),['nav-play','nav-crew','nav-hero','nav-map'])
 assert.ok(nav.every(e=>!e.name.startsWith('button-')))
 await page.getByRole('button',{name:'Settings',exact:true}).first().tap()
 await tap('toggle-sound')
 await page.getByRole('button',{name:'Back',exact:true}).first().tap()
 const count=(await read()).length
 await tap('tab-Play')
 await tap('tab-Map')
 await page.waitForTimeout(500)
 assert.equal((await read()).slice(count).filter(e=>e.name.startsWith('nav-')).length,0)
 assert.deepEqual(errors,[])
 console.log('PASS',engine.name(),steps.length,'contacts, skip, reduced motion, field, four tabs, cancelled press, mute')
}finally{
 await collect('last')
 await browser.close()
}
