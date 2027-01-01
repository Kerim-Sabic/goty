import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {lasso} from '../packages/game-core/lasso.ts'

const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/cipher/lasso/'+new URL(base).port
await mkdir(dir,{recursive:true})
const browser=await chromium.launch()
try{
 for(const [locale,width,height,colorScheme] of [['sr',320,568,'dark'],['hr',550,234,'light'],['en',1280,800,'light'],['bs',568,234,'dark']]){
   const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:width<600,hasTouch:true,colorScheme,serviceWorkers:'block'})
   const p=await ctx.newPage(),id=k=>p.getByTestId(k),tile=i=>'tile-'+i,errors=[]
   p.setDefaultTimeout(7000)
   p.on('pageerror',e=>errors.push(e.message))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
   const variant=locale==='hr'||locale==='en'?'calm':undefined
   const r=lasso.generate(29,'hard',locale,'endless',variant)
   const [a,b,c,d]=r.groups.map(g=>g.members)
   const miss=[...a.slice(0,3),b[0]].sort((x,y)=>x-y)
   const tap=async k=>{
     const rect=await id(k).boundingBox()
     const {x,y,width:w,height:h}=rect
     assert.ok(x>=-.5&&y>=-.5&&x+w<=width+.5&&y+h<=height+.5&&Math.min(w,h)>=43.9,k+' '+JSON.stringify(rect))
     assert.ok(await id(k).evaluate(el=>{
       const b=el.getBoundingClientRect()
       return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
     }),k+' blocked')
     await p.touchscreen.tap(x+w/2,y+h/2)
   }
   const selected=()=>p.locator('[data-testid^=tile-][aria-pressed=true]').evaluateAll(es=>es.map(el=>Number(el.dataset.testid.slice(5))).sort((a,b)=>a-b))
   const lives=()=>id('lasso-ropes').getAttribute('aria-label')
   const shot=async name=>{
     // Capture the settled rope, including the ring spring inside each tile.
     await p.waitForFunction(()=>{
       const style=[...document.querySelectorAll('[data-testid^=tile-] *')].map(el=>el.style.transform).join()
       window.ringFrames=style===window.previousRing?window.ringFrames+1:0
       window.previousRing=style
       return window.ringFrames>=4
     })
     const label=id('lasso-status')
     assert.ok(await label.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1))
     await p.screenshot({path:dir+'/'+locale+'-'+name+'.png'})
   }
   const settle=async()=>p.waitForFunction(()=>{
     const rects=[...document.querySelectorAll('[data-testid^=tile-]')].map(el=>JSON.stringify(el.getBoundingClientRect())).join()
     window.stable=rects===window.lastRects?window.stable+1:0
     window.lastRects=rects
     return window.stable>=8&&!document.querySelector('[data-testid^=tile-][aria-pressed=true]')
       &&document.querySelector('[data-testid^=tile-]:not([aria-disabled=true])')
   })
   const submit=async group=>{
     for(const i of group)await tap(tile(i))
     await tap('lasso-pull')
   }
   await p.goto(base+'?game=lasso&mode=endless&seed=29&difficulty=hard&locale='+locale+'&large=1'+(variant?'&variant=calm':''))
   await id(tile(15)).waitFor({timeout:18000})
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await settle()
   const initial=await lives()
   await submit(miss)
   await settle()
   const left=await lives()
   assert.notEqual(initial,left)
   await shot('near')
   if(before){
     assert.equal(await id('lasso-recall').count(),0)
     console.log(locale,'baseline',left)
     await ctx.close()
     continue
   }
   await tap('lasso-recall')
   assert.deepEqual(await selected(),miss)
   assert.ok(await id('lasso-pull').isDisabled())
   await p.keyboard.press('Escape')
   assert.deepEqual(await selected(),[])
   await submit(c)
   await settle()
   await tap('lasso-recall')
   assert.deepEqual(await selected(),miss)
   assert.equal(await lives(),left)
   await shot('swap')
   if(locale==='en'){
     await id(tile(b[0])).focus()
     await p.keyboard.press('Enter')
   }else await tap(tile(b[0]))
   assert.equal((await selected()).length,3)
   await tap(tile(a[3]))
   assert.deepEqual(await selected(),a)
   await tap('lasso-pull')
   await settle()
   assert.equal(await id('lasso-recall').count(),0)
   assert.equal(await lives(),left)
   await submit(b)
   await settle()
   await submit(d)
   if(!r.timed){
     await id('lasso-continue').waitFor()
     await tap('lasso-continue')
   }
   await id('results').waitFor()
   const result=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
   assert.equal(result.game,'lasso')
   assert.equal(result.score,lasso.score({round:r,moves:{pulls:[miss,c,a,b,d]},elapsedMs:result.ms}))
   assert.deepEqual(errors,[])
   console.log(locale,width,height,left,'recalled, dropped, pivoted, revised, replay',result.score)
   await ctx.close()
 }
}finally{await browser.close()}
