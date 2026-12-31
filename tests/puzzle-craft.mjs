// Local, isolated arcade QA. Usage: GAME_URL=http://127.0.0.1:8350/ node tests/puzzle-craft.mjs
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
const base=process.env.GAME_URL||'http://127.0.0.1:8350/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/quality/mesa/puzzles/'+new URL(base).port+'-'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
const games='scale lasso line perfect perfect-stopwatch perfect-color perfect-angle perfect-slice top lockpick touchdown nobody siege'.split(' ')
const profiles=[[320,568,'sr'],[390,844,'en'],[1280,800,'hr'],[430,932,'bs']]
const report=[],errors=[]
async function run([width,height,locale]){
 const mobile=width<600
 const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,locale,
  serviceWorkers:'block',reducedMotion:width===320?'reduce':'no-preference'})
 p.setDefaultTimeout(11000)
 await p.addInitScript(({locale,large})=>{
  if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({
   captured:true,locale,large,reduced:large,calm:false,sound:false,music:false
  }))
 },{locale,large:width===320})
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 let game
 p.on('pageerror',e=>errors.push([game,width,e.message]))
 p.on('response',r=>{if(r.status()>=400)errors.push([game,width,r.status(),new URL(r.url()).pathname])})
 const id=name=>p.getByTestId(name)
 async function snap(label){
  await p.evaluate(async()=>{
   await document.fonts.ready
   // RN Web paints many assets as CSS backgrounds. Include those and allow
   // the renderer to present its first Skia frame before taking the capture.
   for(let pass=0;pass<3;pass++){
    const urls=new Set([...document.querySelectorAll('div')].map(el=>getComputedStyle(el).backgroundImage.match(/^url\(\x22?([^\x22)]+)/)?.[1]).filter(Boolean))
    const images=[...document.images,...[...urls].map(url=>{const img=new Image();img.src=url;return img})]
    await Promise.all(images.map(i=>i.decode().catch(()=>{})))
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   }
  })
  const controls=await p.evaluate(()=>[...document.querySelectorAll('[role=button],[role=slider],input,button')].map(el=>{
   const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
   const hit=document.elementFromPoint(x,y)
   return {name:el.dataset.testid??el.getAttribute('aria-label')??el.innerText.slice(0,15),w:Math.round(b.width),h:Math.round(b.height),
    blocked:!el.contains(hit)&&el.getAttribute('aria-disabled')!=='true',outside:b.left<-.6||b.right>innerWidth+.6||b.top<-.6||b.bottom>innerHeight+.6}
  }))
  report.push({width,label,controls})
  await p.screenshot({path:out+'/'+width+'-'+label+'.png'})
 }
 try{
  for(const item of games){
   const [name,variant]=item.split('-')
   game=name
   await p.goto(base+'?game='+game+'&mode=endless&seed=25&locale='+locale+(width===320?'&large=1':'')+
      '&variant='+(variant||(game==='perfect'?'circle':'')))
   await p.locator('[role=button]').first().waitFor()
   if(game==='lasso')await p.waitForFunction(()=>document.querySelectorAll('[data-testid^=tile-]').length===16&&[...document.querySelectorAll('[data-testid^=tile-]')].every(e=>+getComputedStyle(e.parentElement).opacity>.98))
   if(width===320)assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings.large),true)
   if(game==='touchdown')await p.waitForFunction(()=>document.querySelector('[data-testid=touchdown-action]')?.getAttribute('aria-disabled')!=='true')
   await snap(item)
  }
 }finally{await p.unrouteAll({behavior:'ignoreErrors'});await p.context().close()}
}
try{
 for(let i=0;i<profiles.length;i+=2)await Promise.all(profiles.slice(i,i+2).map(run))
}finally{
 await browser.close()
 await writeFile(out+'/audit.json',JSON.stringify({errors,report},null,1))
}
console.log(report.length,'views',report.flatMap(r=>r.controls).length,'controls',errors)
for(const {width,label,controls} of report){
 const flags=controls.filter(x=>x.outside||x.blocked||Math.min(x.w,x.h)<44)
 if(flags.length)console.log(width,label,flags.length,flags.slice(0,2))
}
assert.deepEqual(errors,[])
assert.deepEqual(report.flatMap(r=>r.controls).filter(c=>c.outside||c.blocked),[])
