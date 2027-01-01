import {PNG} from 'pngjs'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'

const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'),'Choose --before or --strict')
const base=process.env.GAME_URL??'http://127.0.0.1:8603/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const url=new URL(base),engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/mesa/grove-bloom/'+url.port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const browser=await engine.launch()
async function run(width,height,locale,quiet){
 const p=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,
  reducedMotion:quiet?'reduce':'no-preference',serviceWorkers:'block',deviceScaleFactor:1})
 try{
  p.setDefaultTimeout(10000)
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
  const shot=k=>p.screenshot({path:dir+'/'+width+'-'+k+'.png'})
  const labels=()=>p.locator('[data-testid^=plot-]').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))
  const flower=id('grove-bloom')
  await p.routeWebSocket('**/*',s=>s.close())
  await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await p.goto(url.href+'?locale='+locale+(locale==='sr'?'&large=1':''))
  await tap('size-plus')
  await tap('drop')
  await id('plot-7').waitFor()
  const samples=await p.evaluate(()=>new Promise(resolve=>{
   const start=performance.now(),frames=[]
   function tick(t){
    const el=document.querySelector('[data-testid=grove-bloom]')
    const w=el?.getBoundingClientRect().width??0
    if(frames.at(-1)?.w!==w)frames.push({ms:Math.round(t-start),w})
    if(t-start<1300)requestAnimationFrame(tick)
    else resolve(frames)
   }
   requestAnimationFrame(tick)
  }))
  const initial=await labels()
  assert.equal(new Set(initial).size,14)
  assert.equal(await id('realm-title').innerText(),'Petalreach')
  const score=Number((await id('score-7').innerText()).match(/\d+$/)?.[0])
  assert(score>42)
  const settled=samples.at(-1).w
  const checkOpen=async()=>{
   if(before)return assert.equal(await flower.count(),0)
   await flower.waitFor()
   const box=await flower.boundingBox()
   assert(box&&Math.abs(box.width-settled)<.5,'bloom must persist fully open')
   assert(await flower.evaluate(e=>e.getAttribute('aria-hidden')==='true'&&getComputedStyle(e).pointerEvents==='none'))
  }
  if(!before){
   assert(settled>=13.9&&settled<=28.1)
   const positive=samples.filter(f=>f.w>0)
   if(quiet)assert.equal(positive.length,1,'reduced motion opened in steps')
   else assert(positive.length>=3&&positive.every((f,i)=>!i||positive[i-1].w<f.w),'expected one opening')
  }
  await checkOpen()
  await shot('claimed')
  await tap('map-scores')
  await id('score-0').waitFor()
  assert.equal(await p.locator('[data-testid^=score-]').count(),14)
  assert.deepEqual(await labels(),initial)
  const image=PNG.sync.read(await shot('scores'))
  const rects=await p.locator('[data-testid^=score-]').evaluateAll(es=>es.map(e=>{
   const {x,y,width,height}=e.getBoundingClientRect()
   return [e.dataset.testid,x,y,width,height]
  }))
  const box=before?null:await flower.boundingBox()
  let coral=0
  if(!before){
   assert(box)
   const {x,y,width:w,height:h}=box
   for(const [k,left,top,bw,bh] of rects){
    const dx=Math.min(x+w,left+bw)-Math.max(x,left)
    const dy=Math.min(y+h,top+bh)-Math.max(y,top)
    assert(dx<.6||dy<.6,k+' overlaps flower')
   }
   for(let row=Math.ceil(y);row<y+h;row++)for(let col=Math.ceil(x);col<x+w;col++){
    const i=(row*image.width+col)*4
    const [r,g,b]=image.data.subarray(i,i+3)
    if(r>245&&Math.abs(g-121)<9&&Math.abs(b-137)<9)coral++
   }
   assert(coral>=3,'petals hidden')
  }
  await writeFile(dir+'/'+width+'.json',JSON.stringify({samples,rects,score,box,coral}))
  console.log(width,score,samples.length,'sizes',samples.at(-1).w)
  await tap('score-6')
  await id('plot-6').and(p.locator('[aria-pressed=true]')).waitFor()
  if(box)await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
  else await tap('score-7')
  await id('plot-7').and(p.locator('[aria-pressed=true]')).waitFor()
  await checkOpen()
  await tap('map-scores')
  if(width===390){
   await tap('next-realm')
   await id('map').getByText('Meridian',{exact:true}).waitFor()
   await id('plot-7').waitFor()
   assert.equal(await flower.count(),0)
   await tap('previous-realm')
   await id('map-canal').waitFor()
   await id('plot-7').waitFor()
   await checkOpen()
   await tap('map-canal')
   await tap('survey-plus')
   await tap('survey-lock')
   await id('survey-garden').waitFor()
   await p.reload()
   await id('map-crossing').waitFor()
   assert.equal(await flower.count(),0)
   await shot('bridge')
  }else{
   await p.reload()
   await id('plot-7').waitFor()
   await checkOpen()
   await shot('return')
  }
 }finally{await p.close()}
}
try{
 const miss=await browser.newPage({locale:'en',viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 miss.setDefaultTimeout(9000)
 await miss.routeWebSocket('**/*',s=>s.close())
 await miss.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
 await miss.goto(url.href)
 // A key sent to the inert title is intentionally consumed on a slow first visit.
 await miss.locator('#first-light').waitFor({state:'hidden'})
 const ruler=miss.getByTestId('ruler')
 await ruler.press('Home')
 await miss.waitForFunction(()=>{const r=document.querySelector('[data-testid=ruler]')
   return r?.hasAttribute('aria-valuemin')&&r.getAttribute('aria-valuenow')===r.getAttribute('aria-valuemin')})
 await miss.getByTestId('drop').tap()
 await miss.getByText('A whisker off',{exact:true}).waitFor()
 await miss.getByRole('button',{name:'Back',exact:true}).tap()
 await miss.getByTestId('plot-7').waitFor()
 assert.equal(await miss.getByTestId('grove-bloom').count(),0)
 assert.equal((await miss.getByTestId('score-7').innerText()).trim(),'42')
 await miss.screenshot({path:dir+'/miss.png'})
 await miss.close()
 await run(390,844,'en',false)
 await run(320,568,'sr',false)
 await run(568,234,'sr',true)
}finally{await browser.close()}
