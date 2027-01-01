// Use the marked local in-memory host only. Start a real guest with no injected state.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {discoveryBank,dealDiscovery,discoveryResult,discoveryPanel} from '../packages/game-core/rare.ts'
import {shownAnswers} from '../packages/game-core/nobodyEncore.ts'

const [port,only,single]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port))
const base='http://127.0.0.1:'+port+'/'
const marker='<meta name="witlands-local" content="in-memory">'
assert((await (await fetch(base,{redirect:'error'})).text()).includes(marker))
const out='.cache/quality/find-three/'+port+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const local='witlands.journey.2'
async function journey(browser,locale,width,height,server){
 const tag=browser.browserType().name()+'-'+locale+'-'+(server?'connected':'guest')
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale,reducedMotion:'reduce',serviceWorkers:'block'})
 const errors=[],id=k=>page.getByTestId(k),tap=k=>id(k).tap(),wait=n=>page.waitForTimeout(n)
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,local)
 let receipts=0,start,flagged
 page.setDefaultTimeout(9500)
 page.on('pageerror',e=>errors.push(e.name))
 await page.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(['blob:','data:'].includes(u.protocol))return r.continue()
  if(u.origin+'/'!==base||req.method()!=='GET'&&(!server||u.pathname!=='/_play')){
    errors.push('unexpected request')
    return r.abort()
  }
  if(server&&u.pathname==='/_play'&&req.method()==='POST'){
   const op=req.postDataJSON().op
   if(op==='round.finish')receipts++
   if(op==='round.report'){
    const response=await r.fetch()
    flagged=(await response.json()).report
    return r.fulfill({response})
   }
   if(op==='round.start'){
    const response=await r.fetch()
    start=(await response.json()).ticket
    return r.fulfill({response})
   }
  }
  if(server||!req.isNavigationRequest())return r.continue()
  const response=await r.fetch()
  return r.fulfill({response,body:(await response.text()).replace(marker,'')})
 })
 const shot=async label=>page.screenshot({path:out+'/'+tag+'-'+label+'.png'})
 const trial=async term=>{
  await id('encore-input').fill(term)
  await tap('encore-check')
 }
 const opener=server?'result-find-three':'encore-open'
 try{
  await page.goto(base+'?locale='+locale)
  await tap('size-plus')
  await tap('drop')
  await id('plotNext').waitFor()
  await page.reload()
  await tap('tab-Play')
  await id(server?'play-room':'play-options').waitFor()
  await tap('pick-nobody')
  await tap('launch')
  await id('answer').waitFor()
  await wait(400)
  const text=(await page.locator('body').innerText()).toLowerCase().replace(/\s+/gu,'')
  const category=discoveryBank.find(c=>text.includes(c.question[locale].toLowerCase().replace(/\s+/gu,'')))
  assert(category,'localized card')
  if(server){assert.equal(start?.edition,'discovery-1');assert.equal(start.variant,'field-3')}
  const seed=server?start.seed:1
  const deal={locale,seed,mode:'endless',difficulty:'easy',variant:'field-3'}
  const sample=server?dealDiscovery(start,start.snapshot):{...dealDiscovery(deal),ids:[category.id]}
  assert.equal(sample.ids[0],category.id)
  // Flag one synthetic miss, then play and settle the same prompt.
  await id('answer').fill('zzexampleword')
  await tap('answer-submit')
  await tap('nobody-report')
  if(server){
   const until=Date.now()+4500
   while(!flagged&&Date.now()<until)await wait(50)
   assert.equal(flagged?.status,'pending')
   assert.equal(await page.evaluate(()=>localStorage.getItem('witlands.disputes.1')),null)
  }else flagged=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.disputes.1')).at(-1))
  assert.deepEqual([flagged.prompt,flagged.variant,flagged.edition,flagged.text,flagged.locale],
    [category.id,'field-3','discovery-1','zzexampleword',locale])
  await page.waitForFunction(()=>document.querySelector('[data-testid="answer"]').value==='')
  const picks=discoveryPanel(sample,0).picks
  const low=picks.at(-1)
  await id('answer').fill(low.name)
  await tap('answer-submit')
  await id('discovery-tier').waitFor()
  await wait(750)
  const original=await id('arena-score').innerText()
  assert.equal(+original,100-low.hands)
  if(await id('rare-compare').count())await tap('rare-compare')
  const names=await page.locator('[data-testid^="missed-"]').allInnerTexts()
  assert.equal(names.length,5)
  let spare=picks.filter(p=>p.qid!==low.qid&&!names.some(n=>n.includes(p.name)))
  if(server){
    const shown=new Set(shownAnswers(discoveryResult(sample,0,low.name)).map(p=>p.qid))
    spare=picks.filter(p=>!shown.has(p.qid))
    assert.equal(await id('encore-open').count(),0)
    await tap('nobody-next')
    await id('results').waitFor()
  }
  await id(opener).waitFor()
  const before=await saved()
  await tap(opener)
  await id('encore-input').waitFor()
  await id('encore-goal').waitFor()
  await wait(120)
  await shot('start')
  await trial(low.name)
  await id('encore-message').waitFor()
  const previous=await id('encore-message').innerText()
  let best=low
  for(const [i,p] of spare.slice(0,3).reverse().entries()){
   if(i){
    await tap('encore-another')
    await trial(spare[3-i].name)
    assert.equal(await id('encore-message').innerText(),previous)
   }
   await trial(p.name)
   await id('encore-standing').waitFor()
   if(p.hands<best.hands)best=p
   const label=await id('encore-best').innerText()
   assert(label.includes(best.name)&&label.includes((100-best.hands)+'/100'),label)
   assert.equal(await id('encore-another').count(),i<2?1:0)
   if(i===0)await shot('improvement')
  }
  await shot('finish')
  await tap('encore-back')
  await tap(opener)
  await id('encore-standing').waitFor()
  assert.equal(await id('encore-input').count(),0)
  await tap('encore-back')
  assert.deepEqual(await saved(),before)
  if(!server){
   assert.equal(await id('arena-score').innerText(),original)
   await tap('nobody-next')
   await id('results').waitFor()
  }
  const h=(await saved()).history[0]
  assert.equal(h.game,'nobody')
  assert.equal(h.score,+original)
  assert.equal(receipts,server?1:0)
  assert.deepEqual(errors,[])
  console.log(tag,category.id,'score',original,'best',100-best.hands,'receipts',receipts)
 }catch(e){await shot('error');console.log(tag,errors);throw e}
 finally{await page.close()}
}
for(const b of [chromium,webkit]){
 if(only&&only!=='both'&&b.name()!==only)continue
 const browser=await b.launch()
 try{
  for(const v of [['en',390,844,true],['sr',320,568,false],['bs',568,250,true],['hr',640,320,false]]){
   if(!single||single===v[0])await journey(browser,...v)
  }
 }finally{await browser.close()}
}
