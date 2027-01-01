// Use the marked local in-memory host only. Start a real guest with no injected state.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {discovery,discoveryBank,dealDiscovery,discoveryPanel,discoveryMatch,discoveryOffer,weighTries} from '../packages/game-core/rare.ts'

const [port,only,single]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port),'usage: node tests/three-shots-play.mjs PORT [both|chromium|webkit] [locale]')
assert(!only||['both','chromium','webkit'].includes(only),'browser must be both, chromium or webkit')
const base='http://127.0.0.1:'+port+'/'
const marker='<meta name="witlands-local" content="in-memory">'
assert((await (await fetch(base,{redirect:'error'})).text()).includes(marker))
const out='.cache/quality/three-shots/'+port+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const local='witlands.journey.2'

function choosePlan(picks){
 const weakest=picks.at(-1)
 assert(weakest&&picks.length>=3,'need at least three verified answers')
 const rarest=picks.find(p=>p.qid!==weakest.qid&&p.hands<weakest.hands&&
  picks.some(q=>q.qid!==weakest.qid&&q.qid!==p.qid&&q.hands<p.hands))
 const weaker=rarest&&[...picks].reverse().find(p=>p.qid!==weakest.qid&&p.qid!==rarest.qid&&p.hands>rarest.hands)
 if(rarest&&weaker)return [weakest,rarest,weaker]
 const second=picks.at(-2),highest=picks[0]
 assert(second&&highest&&new Set([weakest.qid,second.qid,highest.qid]).size===3,'fallback trio')
 return [weakest,second,highest]
}

async function journey(browser,locale,width,height,server,large){
 const tag=browser.browserType().name()+'-'+locale+'-'+(server?'connected':'guest')+(large?'-large':'')
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale,reducedMotion:'reduce',serviceWorkers:'block'})
 const errors=[],id=k=>page.getByTestId(k),tap=k=>id(k).tap(),wait=n=>page.waitForTimeout(n)
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,local)
 const ready=k=>page.waitForFunction(t=>{
  const e=document.querySelector('[data-testid="'+t+'"]')
  return !!e&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'
 },k)
 let receipts=0,start,finishBody,finishReply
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
   const body=req.postDataJSON()
   if(body.op==='round.start'){
    const response=await r.fetch()
    start=(await response.json()).ticket
    return r.fulfill({response})
   }
   if(body.op==='round.finish'){
    receipts++
    finishBody=body
    const response=await r.fetch()
    finishReply=await response.json()
    return r.fulfill({response})
   }
  }
  if(server||!req.isNavigationRequest())return r.continue()
  const response=await r.fetch()
  return r.fulfill({response,body:(await response.text()).replace(marker,'')})
 })
 const shot=label=>page.screenshot({path:out+'/'+tag+'-'+label+'.png'})
 const submit=async value=>{
  await id('answer').fill(value)
  await ready('answer-submit')
  await tap('answer-submit')
 }
 const rejectCheck=async value=>{
  await submit(value)
  await id('nobody-retry-hint').waitFor()
  await page.waitForFunction(()=>document.querySelector('[data-testid="answer"]')?.value==='')
  assert.equal(await id('discovery-tier').count(),0)
 }
 try{
  await page.goto(base+'?locale='+locale+(large?'&large=1':''))
  await tap('size-plus')
  await tap('drop')
  await id('plotNext').waitFor()
  await page.reload()
  await tap('tab-Play')
  await id(server?'play-room':'play-options').waitFor()
  await tap('pick-nobody')
  await tap('launch')
  await id('answer').waitFor()
  await wait(350)
  await shot('open')
  const text=(await page.locator('body').innerText()).toLowerCase().replace(/\s+/gu,'')
  const category=discoveryBank.find(c=>text.includes(c.question[locale].toLowerCase().replace(/\s+/gu,'')))
  assert(category,'localized card')
  if(server){assert.equal(start?.edition,'discovery-1');assert.equal(start.variant,'field-3')}
  const seed=server?start.seed:1
  const deal={locale,seed,mode:'endless',difficulty:'easy',variant:'field-3'}
  const sample=server?dealDiscovery(start,start.snapshot):{...dealDiscovery(deal),ids:[category.id]}
  assert.equal(sample.ids[0],category.id)
  await id('rare-hint').waitFor()
  await tap('rare-hint')
  await id('rare-cue').waitFor()
  await shot('hint')
  const panel=discoveryPanel(sample,0).picks
  const verified=panel.filter(p=>discoveryOffer(category.id,p.name,locale,'field-3').kind==='accept'&&
   discoveryMatch(category.id,p.name,locale,'field-3')?.qid===p.qid)
  const plan=choosePlan(verified)
  // Unverified input clears with retry hint and must never enter moves.tries.
  await rejectCheck('zzexampleword')
  const tried=[]
  let best=null
  for(const [i,pick] of plan.entries()){
   if(i===1)await rejectCheck(tried[0].name)
   await submit(pick.name)
   await id('discovery-tier').waitFor()
   await wait(280)
   await ready('nobody-next')
   tried.push(pick)
   if(!best||pick.hands<best.hands)best=pick
   const expectScore=String(100-best.hands)
   await page.waitForFunction(s=>document.querySelector('[data-testid="arena-score"]')?.textContent?.trim()===s,expectScore)
   assert.equal((await id('arena-score').innerText()).trim(),expectScore)
   const seen=new Set(tried.map(p=>p.qid))
   const canBeat=tried.length<3&&panel.some(p=>!seen.has(p.qid)&&p.hands<best.hands)
   await shot('reveal-'+(i+1))
   if(canBeat){
    await id('rare-beat').waitFor()
    await ready('rare-beat')
    await tap('rare-beat')
    await id('answer').waitFor()
   }else{
    assert.equal(await id('rare-beat').count(),0)
    break
   }
  }
  await ready('nobody-next')
  await tap('nobody-next')
  await id('results').waitFor()
  const bestScore=100-best.hands
  const h=(await saved()).history[0]
  assert.equal(h.game,'nobody')
  assert.equal(h.score,bestScore)
  assert.equal(receipts,server?1:0)
  if(server){
   assert(finishBody&&finishReply,'round.finish captured')
   const answers=finishBody.moves?.answers
   assert.equal(answers?.length,1)
   const m=answers[0]
   assert.equal(m.id,category.id)
   assert.equal(m.text,best.name)
   assert.ok(Array.isArray(m.tries)&&m.tries.length===tried.length)
   for(const tr of m.tries){
    assert.deepEqual(Object.keys(tr).sort(),['ms','text'])
    assert.equal(typeof tr.text,'string')
    assert.ok(Number.isSafeInteger(tr.ms)&&tr.ms>=0&&tr.ms<20000)
   }
   assert.deepEqual(m.tries.map(tr=>discoveryMatch(category.id,tr.text,locale,'field-3')?.qid),tried.map(p=>p.qid))
   const weighed=weighTries(sample,m.tries)
   assert(weighed,'weighTries accepts final tries')
   assert.equal(weighed.move.text,m.text)
   assert.equal(weighed.move.ms,m.ms)
   assert.equal(weighed.result.score,bestScore)
   assert.equal(finishReply.score,bestScore)
   assert.equal(discovery.validate({round:sample,moves:finishBody.moves,elapsedMs:finishReply.elapsedMs}),true)
   assert.equal(discovery.score({round:sample,moves:finishBody.moves,elapsedMs:finishReply.elapsedMs}),bestScore)
  }
  assert.deepEqual(errors,[])
  console.log(tag,category.id,'tries',tried.length,'best',bestScore,'receipts',receipts)
 }catch(e){await shot('error');console.log(tag,errors);throw e}
 finally{await page.close()}
}

for(const b of [chromium,webkit]){
 if(only&&only!=='both'&&b.name()!==only)continue
 const browser=await b.launch()
 try{
  for(const v of [['en',390,844,true,false],['bs',320,568,false,false],['hr',667,375,true,false],['sr',568,285,false,true]]){
   if(!single||single===v[0])await journey(browser,...v)
  }
 }finally{await browser.close()}
}
