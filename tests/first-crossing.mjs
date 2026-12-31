// A fresh profile with no URL parameters. Measure an explicit continuation,
// cancellation and return without manufacturing an arcade round.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
const url=process.env.GAME_URL||'http://127.0.0.1:8377/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/quality/first-crossing/'+new URL(url).port+'/'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch()
try{
 for(const [width,height,locale,consent] of [[320,568,'sr',true],[390,844,'en',true],[360,640,'bs',false],[430,932,'hr',true]]){
  const p=await browser.newPage({viewport:{width,height},locale,hasTouch:true,isMobile:true,reducedMotion:locale==='en'?'no-preference':'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(6500)
  await p.addInitScript(({consent,large})=>{
   if(!localStorage.getItem('witlands.journey.2')){
    if(consent)localStorage.setItem('witlands.insights.opt-in','yes')
    localStorage.setItem('witlands.save.1',JSON.stringify({large,calm:large,sound:false,haptics:false}))
   }
  },{consent,large:locale!=='en'})
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
  const names=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.insights.local')||'[]').map(e=>e.name))
  const snapshot=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  const check=async(counts)=>{
   const events=await names()
   if(!consent)assert.deepEqual(events,[])
   for(const [i,key] of ['crossing_chosen','crossing_adjusted','crossing_locked'].entries())
    assert.equal(events.filter(n=>n===key).length,consent?counts[i]:0,key)
   assert.ok(!events.includes('second_round_started'))
  }
  const snap=async name=>{
   await p.evaluate(()=>document.fonts.ready)
   await p.waitForTimeout(250)
   await p.screenshot({path:out+'/'+locale+'-'+name+'.png'})
  }
  try{
   await p.goto(url)
   await id('ruler').press('ArrowRight')
   await tap('drop')
   await id('map-canal').waitFor()
   await p.waitForTimeout(locale==='en'?1400:350)
   await snap('map')
   await check([0,0,0])
   const before=await snapshot()
   assert.equal(before.rounds,1)
   assert.ok(!before.bridge)
   const targets=await p.evaluate(()=>['first-lock','map-canal','share-win','war-map'].map(k=>{
    const e=document.querySelector('[data-testid='+k+']'),r=e.getBoundingClientRect()
    return {x:r.x,w:r.width,h:r.height,y:r.y,label:e.ariaLabel,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}
   }))
   let edge=0
   for(const t of targets){
    assert.ok(t.x>=edge-.2&&t.w>=43.9&&t.h>=43.9&&t.x+t.w<=width+.2&&t.hit&&t.label,JSON.stringify(t))
    edge=t.x+t.w
   }
   await tap('map-canal')
   await id('survey-lock').waitFor()
   await check([1,0,0])
   await tap('survey-back')
   await id('share-win').waitFor()
   await tap('map-canal')
   await tap('survey-plus')
   await tap('survey-minus')
   await check([2,1,0])
   await tap('survey-lock')
   await id('survey-garden').waitFor()
   await check([2,1,1])
   await tap('survey-garden')
   await id('garden-board').waitFor()
   await snap('garden')
   const after=await snapshot()
   assert.equal(after.bridge.last.guess,3)
   assert.equal(after.xp,before.xp)
   assert.equal(after.rounds,before.rounds)
   await p.reload()
   await tap('map-expedition')
   await tap('route-next')
   await id('garden-board').waitFor()
   await check([2,1,1])
   assert.deepEqual(errors,[])
   console.log(engine.name(),width,locale,'first capture, deliberate crossing, exit, garden, reload and consent passed')
  }catch(e){await snap('error');throw e}
  finally{await p.close()}
 }
}finally{await browser.close()}
