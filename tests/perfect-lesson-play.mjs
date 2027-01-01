import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {generatePrecision,precisionEvaluation} from '../packages/game-core/precision.ts'
import {perfectLesson} from '../packages/game-core/perfectLesson.ts'

const baseline=process.argv.includes('--before')
const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/cipher/perfect/'+new URL(base).port
await mkdir(dir,{recursive:true})
const store='witlands.journey.2'
function fixture(seed){
  const t=generatePrecision(seed,true).tests[0]
  assert.equal(t.kind,'color')
  const lesson=perfectLesson(t.target,t.start)
  const mark=precisionEvaluation(t,{kind:'color',guess:t.start}).score
  return {lesson,mark}
}
const browser=await chromium.launch()
try{
 for(const [locale,width,height,colorScheme] of [['sr',320,568,'dark'],['en',1280,800,'light'],['hr',320,568,'light'],['bs',1280,800,'dark']]){
   const mobile=width<600
   const seed=locale==='sr'||locale==='en'?62:7
   const {lesson,mark}=fixture(seed)
   const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:mobile,isMobile:mobile,colorScheme,serviceWorkers:'block'})
   const p=await ctx.newPage(),errors=[],id=k=>p.getByTestId(k)
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(9000)
   await ctx.routeWebSocket('**/*',ws=>ws.close())
   await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
   const press=async k=>mobile?id(k).tap():id(k).click()
   const save=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).save,store)
   const mix=()=>id('color-mix').evaluate(el=>getComputedStyle(el).backgroundColor)
   await p.goto(base)
   await id('drop').waitFor()
   await p.waitForFunction(key=>!!localStorage.getItem(key),store)
   await p.evaluate(([key,locale])=>{
     const j=JSON.parse(localStorage.getItem(key))
     j.save.locale=locale
     Object.assign(j.save.settings,{large:true,calm:true,reduced:true,sound:false,music:false})
     localStorage.setItem(key,JSON.stringify(j))
   },[store,locale])
   await p.clock.setFixedTime(new Date(418*2**32+seed))
   await p.reload()
   for(const k of ['drop','tab-Play','pick-perfect','mode-endless'])await press(k)
   await id('precision-entry').waitFor()
   const before=await save()
   await press('precision-entry')
   await id('color-target').waitFor()
   assert.equal(await id('perfect-lesson').count(),0)
   await press('perfect-cta')
   await id('color-mix').waitFor()
   assert.equal(await id('perfect-lesson').count(),0)
   const original=await mix()
   await press('perfect-cta')
   await id('perfect-craft-score').waitFor()
   if(await id('network-notice').isVisible())await press('network-notice')
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   assert.equal(Number(await id('perfect-craft-score').innerText()),mark)
   if(baseline){
     assert.equal(await id('perfect-lesson').count(),0)
     await p.screenshot({path:dir+'/'+locale+'.png'})
     console.log(locale,seed,'baseline',mark)
     await ctx.close()
     continue
   }
   await id('perfect-lesson').waitFor()
   assert.equal(await mix(),original)
   const originalText=await id('lesson-change').innerText()
   assert.ok(originalText.replaceAll('\u2212','-').includes(String(lesson.best.step)))
   assert.match(await id('perfect-feedback').innerText(),/stays|ostaje|остаје/u)
   await p.screenshot({path:dir+'/'+locale+'-suggestion.png'})
   for(const {axis,change} of lesson.options){
     const button=id('lesson-'+axis)
     const b=await button.boundingBox()
     assert.ok(b.height>=44&&b.x>=0&&b.x+b.width<=width+1)
     if(mobile)await button.tap()
     else {await button.focus();await p.keyboard.press('Enter')}
     assert.notEqual(await mix(),original)
     assert.ok((await id('lesson-change').innerText()).replaceAll('\u2212','-').includes(change+'%'))
     assert.equal(Number(await id('perfect-craft-score').innerText()),mark)
   }
   await p.screenshot({path:dir+'/'+locale+'.png'})
   await press('lesson-l')
   assert.equal(await mix(),original)
   assert.equal(await id('lesson-change').innerText(),originalText)
   await press('lesson-h')
   await press('perfect-cta')
   await id('perfect-lesson').waitFor({state:'detached'})
   assert.deepEqual(await save(),before)
   assert.deepEqual(errors,[])
   console.log(locale,width,colorScheme,originalText,'3 previews, reset, unchanged mark',mark,'save unchanged')
   await ctx.close()
 }
}finally{await browser.close()}
