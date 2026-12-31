// Geometry and keyboard diagnostics on a production export. Reaches controls
// by their screen coordinates, without relying on how React nests the label.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'
const url=process.env.GAME_URL||'http://127.0.0.1:8265/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const root='.cache/quality/controls/'+new URL(url).port+'/'+engine.name()
await mkdir(root,{recursive:true})
const browser=await engine.launch(),issues=[],errors=[],report=[]
function survey(){
 const controls=[]
 for(const el of document.querySelectorAll('[role="button"],button,[role="switch"],[role="slider"],input')){
   const box=el.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2
   const key=el.dataset.testid??el.getAttribute('aria-label')??el.innerText.slice(0,25)
   if(!box.width||!box.height||getComputedStyle(el).visibility==='hidden')continue
   let inScroll=false,visible=true
   for(let a=el.parentElement;a;a=a.parentElement){
    const style=getComputedStyle(a),rect=a.getBoundingClientRect()
    if(['scroll','auto'].includes(style.overflowY)&&a.scrollHeight>a.clientHeight){
     inScroll=true
     if(cy<rect.top||cy>rect.bottom)visible=false
    }
    if(['scroll','auto'].includes(style.overflowX)&&(cx<rect.left||cx>rect.right))visible=false
   }
   if(!visible)continue
   const hit=document.elementFromPoint(cx,cy)
   const enabled=el.getAttribute('aria-disabled')!=='true'&&!el.disabled
   const control={key,x:Math.round(box.x),y:Math.round(box.y),w:Math.round(box.width),h:Math.round(box.height),enabled}
   if(!el.getAttribute('aria-label')&&!el.innerText.trim()&&!el.getAttribute('aria-labelledby')&&!el.placeholder)control.issue='label'
   // The badge and artwork are separate touch regions with one action.
   const ownBadge=/^plot-\d+$/.test(key)&&hit?.closest('[data-testid^="score-"]')?.dataset.testid===key.replace('plot-','score-')
   if(enabled&&!ownBadge&&!el.contains(hit))control.issue='covered by '+(hit?.closest('button')?.getAttribute('aria-label')??hit?.tagName??'edge')
   if(box.x<-1||box.right>innerWidth+1||!inScroll&&(box.y<-1||box.bottom>innerHeight+1))control.issue='edge'
   controls.push(control)
 }
 return controls
}
try{
 const sizes=process.env.SMALL?[[320,568,'sr']]:[[320,568,'sr'],[390,844,'en'],[1280,768,'hr']]
 for(const [width,height,locale] of sizes){
  const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:width<600,isMobile:width<600,reducedMotion:'reduce'})
  const page=await ctx.newPage(),res=locale+'-'+width
  const profile='&large='+(width===320?'1':'0')+'&locale='+locale
  const id=k=>page.getByTestId(k)
  const byName=k=>page.getByRole('button',{name:translate(locale,k),exact:true}).first()
  page.setDefaultTimeout(8500)
  page.on('pageerror',e=>errors.push(e.message.slice(0,120)))
  async function snapshot(name){
   await page.evaluate(async frames=>{
    await document.fonts.ready
    await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>null)))
    await new Promise(done=>{
     let count=0
     function next(){if(++count===frames)done();else requestAnimationFrame(next)}
     requestAnimationFrame(next)
    })
   },name==='map'?22:4)
   const controls=await page.evaluate(survey)
   report.push({name,res,controls})
   for(const c of controls)if(c.issue)issues.push({name,res,...c})
   await page.screenshot({path:root+'/'+res+'-'+name+'.png'})
  }
  try{
   await page.goto(url+'?'+profile.slice(1))
   await id('drop').waitFor()
   await snapshot('opening')
   await id('drop').click()
   await id('map').waitFor()
   await snapshot('map')
   await byName('Play').click()
   await id('launch').waitFor()
   await snapshot('play')
   await id('mode-daily').click()
   await snapshot('daily')
   await byName('Hero').click()
   await id('chest').waitFor()
   await snapshot('hero')
   await id('hero-shop').click()
   await id('storefront').waitFor()
   await snapshot('store')
   for(const game of ['lockpick','nobody','perfect','line','lasso','top','touchdown','siege']){
    await page.goto(url+'?game='+game+'&seed=25&mode=endless'+profile+(game==='lockpick'?'&variant=four':''))
    await page.locator('button,[role=button]').first().waitFor()
    await snapshot(game)
   }
  }catch(e){console.error(res,(await page.locator('body').innerText()).slice(0,230));throw e}
  finally{await ctx.close()}
 }
}finally{
 await browser.close()
 await writeFile(root+'/report.json',JSON.stringify({report,errors,issues},null,1))
}
console.log({screens:report.length,controls:report.flatMap(r=>r.controls).length,issues:issues.length,errors:errors.length})
for(const i of issues.slice(0,25))console.log(i.name,i.res,i.key,i.issue,i.x,i.y,i.w,i.h)
assert.deepEqual(errors,[])
if(!process.env.INSPECT)assert.equal(issues.length,0)
