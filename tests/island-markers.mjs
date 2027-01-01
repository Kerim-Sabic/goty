import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8588/':'http://127.0.0.1:8590/')
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base))
const url=new URL(base)
const out='.cache/quality/mesa/markers/'+url.port
await mkdir(out,{recursive:true})
const cases=[[320,568,'sr'],[390,844,'en'],[568,234,'sr'],[432,850,'hr'],[390,844,'bs']]
const results=[]
const engine=process.argv.includes('--webkit')?webkit:chromium
const browser=await engine.launch()

// Read the actual hit stack before tapping, with no locator scroll or forced clicks.
async function run(width,height,locale){
 const key=[engine.name(),locale,width].join('-')
 const ctx=await browser.newContext({viewport:{width,height},locale:({sr:'sr-RS',bs:'bs-BA',hr:'hr-HR',en:'en-US'})[locale],hasTouch:true,isMobile:true,serviceWorkers:'block'})
 try{
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  const p=await ctx.newPage()
  p.setDefaultTimeout(8000)
  const id=k=>p.getByTestId(k)
  const active=()=>p.locator('[data-testid^=plot-][aria-pressed=true]').getAttribute('data-testid')
  const labels=()=>p.locator('[data-testid^=plot-]').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))
  const scores=()=>p.locator('[data-testid^=score-]').evaluateAll(es=>es.map(e=>Number(e.dataset.testid.split('-')[1])).sort((a,b)=>a-b))
  const shot=state=>p.screenshot({path:out+'/'+key+'-'+state+'.png'})
  const tap=async k=>{
   const [x,y,hit]=await id(k).evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
    return [x,y,e.contains(document.elementFromPoint(x,y))]
   })
   assert(hit,key+' covered '+k+' at '+x+','+y)
   await p.touchscreen.tap(x,y)
  }
  const inspect=async n=>{
   assert.equal(await active(),'plot-'+n,key)
   assert.deepEqual(await scores(),n===7?[6,7]:[n,7].sort((a,b)=>a-b),key)
  }
  const large=locale==='en'?'':'&large=1'
  await p.goto(url.href+'?locale='+locale+large,{waitUntil:'domcontentloaded'})
  await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor({timeout:30000})
  await tap('size-plus')
  await tap('drop')
  await id('plot-7').waitFor({timeout:20000})
  // Let the existing 1150 ms capture ripple settle before comparing geometry.
  await p.waitForTimeout(1250)
  await p.evaluate(()=>document.fonts.ready.then(()=>true))
  await shot('entry')
  const all=await labels()
  assert.equal(new Set(all).size,14)
  const report={key,entry:await scores(),switches:await id('map-scores').count()}
  if(before){
   assert.equal(report.entry.length,14)
   return report
  }
  await inspect(7)
  const toggle=id('map-scores')
  assert.equal(report.switches,1)
  assert.equal(await toggle.getAttribute('aria-label'),{en:'Scores',sr:'Бодови',hr:'Bodovi',bs:'Bodovi'}[locale])
  assert.equal(await toggle.getAttribute('aria-pressed'),'false')
  report.size=await toggle.evaluate(e=>{
   const {x,y,width:w,height:h}=e.getBoundingClientRect()
   for(const dx of [7,w/2,w-7])for(const dy of [7,h/2,h-7])
    if(!e.contains(document.elementFromPoint(x+dx,y+dy)))throw Error('score switch obstructed')
   return [w,h]
  })
  assert(report.size.every(v=>v>=44))
  await tap('score-6')
  await inspect(6)
  await tap('score-7')
  await inspect(7)
  // Every non-home plot must work even when there is no plaque to tap.
  for(const i of [0,1,2,3,4,5,6,8,9,10,11,12,13]){
   assert.equal(await id('score-'+i).count(),0)
   await tap('plot-'+i)
   await inspect(i)
  }
  await shot('selected')
  await tap('map-scores')
  await id('score-0').waitFor()
  assert.equal(await active(),'plot-13')
  assert.equal(await toggle.getAttribute('aria-pressed'),'true')
  assert.equal((await scores()).length,14)
  assert.deepEqual(await labels(),all)
  for(let i=0;i<14;i++){
   const badge=id('score-'+i)
   assert.equal(await badge.getAttribute('tabindex'),'-1')
   const value=(await badge.innerText()).trim().match(/\d+$/)?.[0]
   assert(value&&(await id('plot-'+i).getAttribute('aria-label')).split(' · ').includes(value))
  }
  await shot('all')
  await tap('score-1')
  assert.equal(await active(),'plot-1')
  await toggle.press('Space')
  await inspect(1)
  assert(await toggle.evaluate(e=>document.activeElement===e))
  await id('plot-7').press('Enter')
  await inspect(7)
  await tap('plotPrevious')
  await inspect(6)
  await tap('plotNext')
  await inspect(7)
  assert.deepEqual(await labels(),all)
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.rounds),1)
  return report
 }finally{await ctx.close()}
}
try{
 for(const args of cases){
  const result=await run(...args)
  results.push(result)
  console.log(result.key,result.entry.length,'markers',result.size??'baseline')
 }
 assert.equal(results.length,cases.length)
 await writeFile(out+'/'+engine.name()+ '.json',JSON.stringify(results,null,2))
}finally{await browser.close()}
