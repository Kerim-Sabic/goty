import localNotes from '../content/nobody/discovery/local-notes.json' with {type:'json'}
import highlights from '../content/nobody/discovery/highlights.json' with { type:'json' }
import challenge from '../content/nobody/discovery/challenge.json' with { type:'json' }
import notes from '../content/nobody/discovery/windows.json' with { type:'json' }
// Real gameplay in an isolated guest, no backend or external requests.
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import spotlight from '../content/nobody/discovery/spotlight.json' with {type:'json'}
import regionalNotes from '../content/nobody/discovery/local-spotlight.json' with {type:'json'}
import {discoveryResult,dealDiscovery,discoveryBank,discoveryIds} from '../packages/game-core/rare.ts'
const [port,only]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port))
const base='http://127.0.0.1:'+port+'/'
const root='.cache/quality/rare-play/'+port+'-'+Date.now()
await mkdir(root,{recursive:true})
console.log(root)
const key='witlands.journey.2'
async function journey(browser,[locale,width,height]){
 const tag=browser.browserType().name()+'-'+locale
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale,
   serviceWorkers:'block',reducedMotion:locale==='en'?'no-preference':'reduce'})
 const errors=[]
 page.setDefaultTimeout(11000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(['blob:','data:'].includes(u.protocol))return route.continue()
   if(u.origin+'/'!==base||req.method()!=='GET'||u.pathname==='/_play'){
     errors.push('Unexpected '+req.method()+' '+u.pathname)
     return route.abort()
   }
   if(!req.isNavigationRequest())return route.continue()
   const response=await route.fetch({maxRedirects:0})
   return route.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const id=k=>page.getByTestId(k),tap=k=>id(k).tap()
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready)
   await page.screenshot({path:root+'/'+tag+'-'+name+'.png'})
 }

 const wait=ms=>page.waitForTimeout(ms)
 async function hit(k){
  const el=id(k)
  await el.waitFor()
  const pos=await el.evaluate(e=>{
    const {width:w,height:h,left:x,top:y}=e.getBoundingClientRect()
    return [x,y,w,h,e.contains(document.elementFromPoint(x+w/2,y+h/2)),
       x>=-1&&y>=-1&&x+w<=innerWidth+1&&y+h<=innerHeight+1]
  })
  assert(pos[4]&&pos[5],k+' '+JSON.stringify(pos))
  return pos
 }

 const enter=async v=>{await id('answer').fill(v);await tap('answer-submit')}
 const deal={locale,mode:'endless',difficulty:'easy'}
 async function open(prompt,difficulty='easy',variant){
   const request={...deal,difficulty,variant}
   let seed=0
   while(seed<2048&&discoveryIds({...request,seed})[0]!==prompt)seed++
   assert(seed<2048)
   await page.goto(base+'?game=nobody&mode=endless&difficulty='+difficulty+'&locale='+locale+'&seed='+seed+'&edition=discovery-1'+(variant?'&variant='+variant:''))
   await id('answer').waitFor()
   await wait(300)
   return dealDiscovery({...request,seed})
 }
 async function check(r,v){
   const result=discoveryResult(r,0,v)
   await id('discovery-tier').waitFor()
   await wait(880)
   const label=await id('arena-answer').innerText()
   assert(label.includes(result.pick.name),label+' / '+result.pick.name)
   assert.equal(await id('arena-score').innerText(),String(result.score))
   if(await id('rare-compare').count()){
     await hit('rare-beat')
     await tap('rare-compare')
     assert.equal(await id('rare-beat').count(),0)
   }
   assert.equal(await id('nobody-missed').locator('[data-testid^="missed-"]').count(),5)
   await hit('nobody-next')
   const note=(r.variant==='field-3'?localNotes.find(n=>n.qid===result.pick.qid):undefined)??highlights.find(n=>n.qid===result.pick.qid)??spotlight.find(n=>n.qid===result.pick.qid)??regionalNotes.find(n=>n.qid===result.pick.qid)??notes.find(n=>n.id===r.ids[0])??challenge.find(c=>c.id===r.ids[0])?.field
   await tap('discovery-note')
   assert.equal(await id('discovery-fact').innerText(),note.note[locale])
   assert.ok((await id('discovery-note').innerText()).includes(new URL(note.source).hostname))
   await id('discovery-fact').scrollIntoViewIfNeeded()
   await shot('field-'+r.ids[0]+'-'+result.pick.qid.replaceAll(':','-'))
   await tap('discovery-note')
   await hit('nobody-next')
   await shot(r.ids[0]+'-'+result.pick.qid.replaceAll(':','-'))
   console.log(tag,r.ids[0],v,result.pick.name,result.score)
 }
 try{
   let r=await open('kitchen')
   await shot('kitchen')
   for(const s of ['plane','spook','salt','olive oil']){
     await enter(s)
     await id('nobody-retry-hint').waitFor()
     await page.waitForFunction(()=>document.querySelector('[data-testid="answer"]').value==='')
     assert.equal(await id('nobody-offer').count(),0)
     assert.equal(await id('discovery-tier').count(),0)
   }
   await tap('nobody-report')
   const report=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.disputes.1')).at(-1))
   assert.equal(report.text,'olive oil')
   assert.equal(report.locale,locale)
   assert.equal(report.edition,'discovery-1')
   assert(!('variant' in report))
   await enter('sopon')
   await id('nobody-yes').waitFor()
   assert.equal(await id('discovery-tier').count(),0)
   await tap('nobody-yes')
   await check(r,'spoon')
   for(const [prompt,term] of [['kitchen',({en:'Air fryer',bs:'dzezva',hr:'žlice',sr:'филџан'})[locale]],
     ['instruments',({en:'Saz',bs:'frulu',hr:'Diple',sr:'Фрула'})[locale]]]){
     r=await open(prompt)
     await enter(term)
     await check(r,term)
   }
   r=await open('instruments','easy','field-2')
   const regional=({en:'Qanun',bs:'Šupeljka',hr:'Lira',sr:'Шупељка'})[locale]
   await enter(regional)
   await check(r,regional)
   r=await open('workshop','easy','field-3')
   const meter=({en:'Multimeter',bs:'multimetrom',hr:'Multimetar',sr:'Мултиметар'})[locale]
   await enter(meter)
   await check(r,meter)
   r=await open('chemistry','hard','field-3')
   await enter(({en:'Smith',bs:'Smit',hr:'Smith',sr:'Смит'})[locale])
   await id('nobody-pick-0').waitFor()
   await hit('nobody-pick-0')
   await hit('nobody-pick-1')
   assert.equal(await id('discovery-tier').count(),0)
   const choice=browser.browserType().name()==='chromium'?0:1
   const chosen=await id('nobody-pick-'+choice).innerText()
   const actual=discoveryResult(r,0,chosen)
   assert.equal(actual.pick.qid,choice?'Q232289':'Q56868017')
   await shot('smith')
   await tap('nobody-pick-'+choice)
   await check(r,chosen)
   r=await open('instruments','easy','field-1')
   await enter(locale==='sr'?'бисерница':'bisernica')
   await id('nobody-yes').waitFor()
   assert.equal(await id('discovery-tier').count(),0)
   const canonical=discoveryResult(r,0,'Tamburica').pick.name
   assert((await id('nobody-offer-text').innerText()).includes(canonical))
   await shot('family-offer')
   await tap('nobody-yes')
   await check(r,canonical)
   const [family,phrase]=({en:['measuring_jobs','pharmacist'],bs:['bih_mountains','Konjuh'],hr:['cake','kvasac'],sr:['kitchen','кувало']})[locale]
   r=await open(family,'easy','field-1')
   await enter(phrase)
   await check(r,phrase)
   const i=['en','bs','hr','sr'].indexOf(locale)
   const card=challenge[(i+(browser.browserType().name()==='webkit'?3:0))%challenge.length]
   const term=card.answers.find(x=>x.qid===card.field.qid)[locale]
   r=await open(card.id,card.tier)
   await enter(term)
   await check(r,term)
   await page.goto(base+'?locale='+locale)
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await page.reload()
   await tap('tab-Play')
   await tap('pick-nobody')
   await tap('launch')
   const seen=[]
   for(let i=0;i<4;i++){
     await id('answer').waitFor()
     await wait(430)
     const text=(await page.locator('body').innerText()).toLowerCase().replace(/\s+/gu,'')
     const category=discoveryBank.find(c=>text.includes(c.question[locale].toLowerCase().replace(/\s+/gu,'')))
     assert(category,text.slice(0,235))
     assert(!seen.includes(category.id))
     seen.push(category.id)
     const x=category.answers[0]
     await enter(x[locale])
     await id('discovery-tier').waitFor()
     await wait(690)
     await tap('nobody-next')
     await id('results').waitFor()
     const h=(await read()).history[0]
     assert.equal(h.edition,'discovery-1')
     assert.equal(h.game,'nobody')
     assert.equal(h.variant,'field-3')
     assert.equal(h.mode,'endless')
     const round=dealDiscovery({...deal,seed:h.seed,variant:h.variant})
     assert.equal(round.ids[0],category.id)
     assert.equal(h.score,discoveryResult(round,0,x[locale]).score)
     if(i<3)await tap('retry')
   }
   console.log(tag,'ordinary menu to result',seen.join(','))
   assert.deepEqual(errors,[])
 }catch(e){
   console.log(errors.slice(-2),(await page.locator('body').innerText()).slice(0,360))
   await shot('failure')
   throw e
 }finally{await page.close()}
}
for(const engine of [chromium,webkit]){
 if(only&&only!=='both'&&engine.name()!==only)continue
 const browser=await engine.launch()
 try{
  for(const v of [['en',390,844],['sr',320,568],['bs',568,250],['hr',640,320]]){
    if(!process.argv[4]||process.argv[4]===v[0])await journey(browser,v)
  }
 }finally{await browser.close()}
}
