// Use the marked local in-memory host only. Start a real guest with no injected state.
// Oddsea has no Find Three on fresh dives: guest and connected Play deal DIVE, one answer
// per prompt, and a one-question link is a challenge ticket. This journey proves the optional
// Encore stays absent, while the answer report and one-answer scoring keep working.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {discoveryBank,dealDiscovery,discoveryResult,discoveryPanel} from '../packages/game-core/rare.ts'
import {DIVE} from '../packages/game-core/fieldVariant.ts'
import {oddity} from '../packages/game-core/oddity.ts'
import {points} from '../packages/game-core/common.ts'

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
  return r.continue()
 })
 const shot=async label=>page.screenshot({path:out+'/'+tag+'-'+label+'.png'})
 const squash=t=>t.toLowerCase().replace(/\s+/gu,'')
 const noEncore=async()=>{
  for(const k of ['encore-open','result-find-three','encore-input','rare-beat','rare-compare','rare-bank'])
   assert.equal(await id(k).count(),0,k+' is shown')
 }
 try{
  const entry=base+(server?'?':'?solo=1&')
  await page.goto(entry+'locale='+locale)
  await tap('size-plus')
  await tap('drop')
  await id('plotNext').waitFor()
  await page.reload()
  assert.equal(await page.locator('meta[name="witlands-local"]').count(),Number(server))
  await tap('tab-Play')
  await id(server?'play-room':'play-options').waitFor()
  await tap('pick-nobody')
  await tap('launch')
  await id('answer').waitFor()
  await wait(400)
  let round
  if(server){
   assert.equal(start?.edition,'discovery-1')
   assert.equal(start.variant,DIVE)
   round=dealDiscovery(start,start.snapshot)
   assert.equal(round.ids.length,5)
  }else round={...dealDiscovery({locale,seed:1,mode:'endless',difficulty:'easy',variant:DIVE}),ids:[]}
  const scores=[]
  for(let i=0;i<5;i++){
   await id('answer').waitFor()
   const marquee=squash(await id('arena-marquee').innerText())
   const category=discoveryBank.find(c=>squash(c.question[locale])===marquee)
   assert(category,'localized card')
   if(server)assert.equal(round.ids[i],category.id)
   else round.ids.push(category.id)
   if(i===0){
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
      [category.id,DIVE,'discovery-1','zzexampleword',locale])
    await page.waitForFunction(()=>document.querySelector('[data-testid="answer"]').value==='')
   }
   const {picks}=discoveryPanel(round,i),low=picks.at(-1)
   await id('answer').fill(low.name)
   await tap('answer-submit')
   await id('discovery-tier').waitFor()
   await wait(750)
   const score=discoveryResult(round,i,low.name).score
   assert.equal(score,100-low.hands)
   const tier=oddity(score,picks)
   assert.equal(score,tier.metres)
   assert.equal(await id('discovery-tier').innerText(),tier.name[locale])
   assert.equal(+(await id('rare-points').innerText()).trim(),score)
   scores.push(score)
   assert.equal(+(await id('arena-score').innerText()).trim(),points(scores.reduce((a,b)=>a+b,0)/scores.length))
   await noEncore()
   if(i===0){
    await tap('odd-others')
    await id('nobody-missed').waitFor()
    const split=low.name+' '+tier.name[locale]+' · '+score+(locale==='sr'?' м':' m')
    assert.equal((await id('arena-split').textContent()).replace(/\s+/gu,' ').trim(),split)
    assert.equal(await page.locator('[data-testid^="missed-"]').count(),5)
    await noEncore()
    await shot('details')
    await tap('odd-close')
    await page.waitForFunction(()=>!document.querySelector('[data-testid="nobody-missed"]'))
   }
   await page.waitForFunction(()=>document.querySelector('[data-testid="nobody-next"]')?.getAttribute('aria-disabled')!=='true')
   await tap('nobody-next')
  }
  await id('results').waitFor()
  await wait(300)
  await noEncore()
  await shot('results')
  const mean=points(scores.reduce((a,b)=>a+b,0)/5)
  const h=(await saved()).history[0]
  assert.equal(h.game,'nobody')
  assert.equal(h.variant,DIVE)
  assert.equal(h.score,mean)
  assert.deepEqual([...dealDiscovery({locale,seed:h.seed,mode:'endless',difficulty:h.difficulty??'easy',variant:DIVE}).ids],round.ids)
  assert.equal(receipts,server?1:0)
  // A one-question link keeps its own scoring and, as a challenge ticket, offers no Encore.
  const link=dealDiscovery({locale,seed:1,mode:'endless',difficulty:'easy',variant:'field-3'})
  await page.goto(entry+'game=nobody&mode=endless&difficulty=easy&locale='+locale+'&seed=1&edition=discovery-1&variant=field-3')
  await id('answer').waitFor()
  const pick=discoveryPanel(link,0).picks.at(-1)
  await id('answer').fill(pick.name)
  await tap('answer-submit')
  await id('discovery-tier').waitFor()
  await wait(750)
  assert.equal(+(await id('arena-score').innerText()).trim(),discoveryResult(link,0,pick.name).score)
  await noEncore()
  await tap('odd-others')
  assert.equal((await id('arena-split').textContent()).replace(/\s+/gu,' ').trim(),
    pick.name+' 100 − '+pick.hands+' = '+(100-pick.hands))
  assert.deepEqual(errors,[])
  console.log(tag,round.ids.join(','),'scores',scores.join('+'),'mean',mean,'receipts',receipts)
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
