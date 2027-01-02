// Oddsea dive from normal Play: five current prompts, one answer each, no tries.
// node tests/three-shots-play.mjs PORT [both|chromium|webkit] [locale]
// Local in-memory host only. Connected journeys use the real /_play server; guests open ?solo=1,
// which the host serves without the network marker, so no response is rewritten.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {discovery,discoveryBank,dealDiscovery,discoveryPanel,discoveryMatch,discoveryResult} from '../packages/game-core/rare.ts'
import {sessionOffer} from '../packages/game-core/answerSession.ts'
import {DIVE} from '../packages/game-core/fieldVariant.ts'
import {oddity} from '../packages/game-core/oddity.ts'
import {points} from '../packages/game-core/common.ts'

export const POOR='zzexampleword'
const squash=s=>s.toLowerCase().replace(/\s+/gu,'')
// The prompt a marquee shows: exact question first, else the longest contained one.
export function promptFor(text,locale){
 const t=squash(text)
 return discoveryBank.find(c=>squash(c.question[locale])===t)??
  discoveryBank.filter(c=>t.includes(squash(c.question[locale]))).sort((a,b)=>b.question[locale].length-a.question[locale].length)[0]
}
// Answers the game accepts outright for prompt i, spread from rarest to most common across the dive.
export function planPick(round,i){
 const id=round.ids[i]
 const verified=discoveryPanel(round,i).picks.filter(p=>sessionOffer(round,i,p.name).kind==='accept'&&
  discoveryMatch(id,p.name,round.locale,round.variant)?.qid===p.qid&&discoveryResult(round,i,p.name)?.pick?.qid===p.qid)
 assert(verified.length,'no verified answer for '+id)
 const pick=verified[Math.round(i/4*(verified.length-1))]
 return {...pick,score:100-pick.hands}
}
export function poorIsRejected(round,i){
 return sessionOffer(round,i,POOR).kind==='reject'||discoveryResult(round,i,POOR)===null&&!['form','choose'].includes(sessionOffer(round,i,POOR).kind)
}

const forbidden=['rare-beat','rare-bank','rare-compare','rare-higher','rare-change','encore-open','nobody-offer']

async function journey(browser,locale,width,height,server,large,base,out){
 const tag=browser.browserType().name()+'-'+locale+'-'+(server?'connected':'guest')+(large?'-large':'')
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale,reducedMotion:'reduce',serviceWorkers:'block'})
 const errors=[],id=k=>page.getByTestId(k),tap=k=>id(k).tap(),wait=n=>page.waitForTimeout(n)
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
 const ready=k=>page.waitForFunction(t=>{
  const e=document.querySelector('[data-testid="'+t+'"]')
  return !!e&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'
 },k)
 const textIs=(k,want,timeout)=>page.waitForFunction(([t,w])=>document.querySelector('[data-testid="'+t+'"]')?.textContent?.replace(/\s+/gu,' ').trim()===w,[k,want],{timeout})
 let hello,startAsk,start,finishBody,finishReply,receipts=0
 page.setDefaultTimeout(9500)
 page.on('pageerror',e=>errors.push(e.name))
 await page.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 // Observe only: every allowed request reaches the real host unchanged.
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(['blob:','data:'].includes(u.protocol))return r.continue()
  if(u.origin+'/'!==base||req.method()!=='GET'&&(!server||u.pathname!=='/_play')){errors.push('unexpected request');return r.abort()}
  if(!(server&&u.pathname==='/_play'&&req.method()==='POST'))return r.continue()
  const body=req.postDataJSON(),response=await r.fetch(),reply=await response.json()
  if(body.op==='hello')hello=reply
  if(body.op==='round.start'){startAsk=body;start=reply.ticket}
  if(body.op==='round.finish'){receipts++;finishBody=body;finishReply=reply}
  return r.fulfill({response,json:reply})
 })
 const shot=label=>page.screenshot({path:out+'/'+tag+'-'+label+'.png'})
 const submit=async value=>{
  await id('answer').fill(value)
  await ready('answer-submit')
  await tap('answer-submit')
 }
 const noExtras=async(playing=true)=>{
  for(const k of forbidden)assert.equal(await id(k).count(),0,k+' is shown')
  if(playing)assert.doesNotMatch(await page.locator('body').innerText(),/\b[1-3] ?\/ ?3\b/u,'a three-try counter is shown')
 }
 try{
  const entry=base+'?'+(server?'':'solo=1&')+'locale='+locale+(large?'&large=1':'')
  await page.goto(entry)
  assert.equal(await page.locator('meta[name="witlands-local"]').count(),server?1:0,'host marker')
  await tap('size-plus')
  await tap('drop')
  await id('plotNext').waitFor()
  await page.reload()
  assert.equal(await page.locator('meta[name="witlands-local"]').count(),server?1:0,'host marker after reload')
  await tap('tab-Play')
  await id(server?'play-room':'play-options').waitFor()
  await tap('pick-nobody')
  await tap('launch')
  await id('answer').waitFor()
  let round
  if(server){
   assert.equal(hello?.discoveryDive,DIVE,'hello offers the dive')
   assert.equal(startAsk?.variant,DIVE,'Play asks for the dive')
   assert.equal(start?.edition,'discovery-1')
   assert.equal(start.variant,DIVE)
   assert.equal(start.mode,'endless')
   round=dealDiscovery(start,start.snapshot)
   assert.equal(round.ids.length,5)
  }else round={...dealDiscovery({seed:1,difficulty:'easy',locale,mode:'endless',variant:DIVE}),ids:[]}
  const scores=[],picks=[]
  for(let i=0;i<5;i++){
   await id('answer').waitFor()
   await noExtras()
   // The marquee shows the current localized question during entry.
   const marquee=(await id('arena-marquee').innerText()).trim()
   const card=promptFor(marquee,locale)
   assert(card,'localized card '+marquee)
   if(server)assert.equal(round.ids[i],card.id,'prompt '+(i+1))
   else{assert(!round.ids.includes(card.id),'repeated prompt');round.ids.push(card.id)}
   assert.equal(squash(marquee),squash(card.question[locale]))
   if(i===0){
    await wait(350)
    await shot('1-open')
    await id('rare-hint').waitFor()
    await tap('rare-hint')
    await id('rare-cue').waitFor()
    // One poor input: the retry hint shows, the field clears, nothing is revealed.
    assert(poorIsRejected(round,0),'poor input is rejected by core')
    await submit(POOR)
    await id('nobody-retry-hint').waitFor()
    await page.waitForFunction(()=>document.querySelector('[data-testid="answer"]')?.value==='')
    assert.equal(await id('discovery-tier').count(),0)
   }
   const pick=planPick(round,i)
   await submit(pick.name)
   await id('discovery-tier').waitFor()
   const tier=oddity(pick.score,discoveryPanel(round,i).picks)
   assert.equal(tier.metres,pick.score)
   await textIs('discovery-tier',tier.name[locale])
   await textIs('rare-points',String(pick.score))
   scores.push(pick.score);picks.push(pick)
   const avg=String(points(scores.reduce((a,b)=>a+b,0)/scores.length))
   const depth=scores.reduce((a,b)=>a+b,0)
   assert.equal((await id('arena-answer').innerText()).replace(/\s+/gu,' ').trim(),pick.name.replace(/\s+/gu,' ').trim())
   await textIs('arena-score',avg)
   // One point is one metre: the depth is the running sum, given 2s to descend.
   await page.waitForFunction(d=>{
    const m=/^(\d+) [mм]$/u.exec(document.querySelector('[data-testid="odd-depth"]')?.textContent?.replace(/\s+/gu,' ').trim()??'')
    return !!m&&Number(m[1])===d
   },depth,{timeout:2000})
   assert(await id('odd-depth').isVisible(),'depth visible')
   await wait(300)
   assert.equal((await id('arena-score').innerText()).trim(),avg,'score steady')
   await noExtras()
   if(i===0)await shot('1-reveal')
   if(i===2)await shot('3-reveal')
   if(i===4)await shot('5-reveal')
   await ready('nobody-next')
   await tap('nobody-next')
  }
  // The last Next goes straight to results, with no extra sheet.
  await id('results').waitFor()
  await noExtras(false)
  const mean=points(scores.reduce((a,b)=>a+b,0)/5)
  const total=scores.reduce((a,b)=>a+b,0)
  await textIs('odd-total',total+' m')
  await textIs('result-score',String(mean))
  assert.equal(await id('odd-stops').locator('[data-testid^="odd-stop-"]').count(),5)
  for(const [i,score] of scores.entries())await textIs('odd-stop-'+i,String(score))
  await wait(260)
  await shot('results')
  const h=(await saved()).history[0]
  assert.equal(h.game,'nobody')
  assert.equal(h.mode,'endless')
  assert.equal(h.variant,DIVE)
  assert.equal(h.score,mean)
  assert.deepEqual([...dealDiscovery({seed:h.seed,difficulty:h.difficulty??'easy',locale,mode:'endless',variant:DIVE}).ids],round.ids,'saved seed deals the same dive')
  assert.equal(receipts,server?1:0)
  if(server){
   assert(finishBody&&finishReply,'round.finish captured')
   const answers=finishBody.moves?.answers
   assert.equal(answers?.length,5)
   for(const [i,m] of answers.entries()){
    assert.deepEqual(Object.keys(m).sort(),['id','ms','text'],'one answer, no tries')
    assert.equal(m.id,round.ids[i])
    assert.equal(m.text,picks[i].name)
    assert.ok(Number.isSafeInteger(m.ms)&&m.ms>=0&&m.ms<20000)
   }
   assert.equal(finishReply.score,mean)
   const input={round,moves:finishBody.moves,elapsedMs:finishReply.elapsedMs}
   assert.equal(discovery.validate(input),true)
   assert.equal(discovery.score(input),mean)
  }
  assert.deepEqual(errors,[])
  console.log(tag,round.ids.join(','),'scores',scores.join('+'),'depth',scores.reduce((a,b)=>a+b,0),'m avg',mean,'receipts',receipts)
 }catch(e){await shot('error').catch(()=>{});console.log(tag,errors);throw e}
 finally{await page.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [port,only,single]=process.argv.slice(2)
 assert(/^\d{4,5}$/.test(port),'usage: node tests/three-shots-play.mjs PORT [both|chromium|webkit] [locale]')
 assert(!only||['both','chromium','webkit'].includes(only),'browser must be both, chromium or webkit')
 const {chromium,webkit}=await import('playwright')
 const base='http://127.0.0.1:'+port+'/'
 const marker='<meta name="witlands-local" content="in-memory">'
 assert((await (await fetch(base,{redirect:'error'})).text()).includes(marker))
 assert(!(await (await fetch(base+'?solo=1',{redirect:'error'})).text()).includes(marker),'?solo=1 serves a guest page')
 const out='.cache/quality/three-shots/'+port+'-'+Date.now()
 await mkdir(out,{recursive:true})
 console.log(out)
 for(const b of [chromium,webkit]){
  if(only&&only!=='both'&&b.name()!==only)continue
  const browser=await b.launch()
  try{
   for(const v of [['en',390,844,true,false],['bs',320,568,false,false],['hr',667,375,true,false],['sr',568,285,false,true]]){
    if(!single||single===v[0])await journey(browser,...v,base,out)
   }
  }finally{await browser.close()}
 }
}
