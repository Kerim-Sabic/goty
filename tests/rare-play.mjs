import diveNotes from '../content/nobody/discovery/dive-notes.json' with {type:'json'}
import localNotes from '../content/nobody/discovery/local-notes.json' with {type:'json'}
import highlights from '../content/nobody/discovery/highlights.json' with { type:'json' }
import challenge from '../content/nobody/discovery/challenge.json' with { type:'json' }
import notes from '../content/nobody/discovery/windows.json' with { type:'json' }
// Oddsea Discovery in an isolated guest, no backend or external requests. One answer per
// prompt: one-question links keep their own scoring, the Play menu deals a five-prompt dive.
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import spotlight from '../content/nobody/discovery/spotlight.json' with {type:'json'}
import regionalNotes from '../content/nobody/discovery/local-spotlight.json' with {type:'json'}
import {discoveryResult,discoveryPanel,dealDiscovery,discoveryBank,discoveryIds} from '../packages/game-core/rare.ts'
import {DIVE,FIRST_DIVE} from '../packages/game-core/fieldVariant.ts'
import {oddity} from '../packages/game-core/oddity.ts'
import {points} from '../packages/game-core/common.ts'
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
   return route.continue()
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
   await page.goto(base+'?solo=1&game=nobody&mode=endless&difficulty='+difficulty+'&locale='+locale+'&seed='+seed+'&edition=discovery-1'+(variant?'&variant='+variant:''))
   await id('answer').waitFor()
   await wait(300)
   return dealDiscovery({...request,seed})
 }
 // One answer per prompt: no second try, bank or comparison in any edition.
 const single=async()=>{for(const k of ['rare-beat','rare-compare','rare-bank'])assert.equal(await id(k).count(),0,k)}
 async function check(r,v){
   const result=discoveryResult(r,0,v)
   await id('discovery-tier').waitFor()
   const tier=oddity(result.score,discoveryPanel(r,0).picks)
   assert.equal(await id('discovery-tier').innerText(),tier.name[locale])
   await page.waitForFunction(score=>document.querySelector('[data-testid=odd-depth]')?.textContent===score+' m',result.score,{timeout:2400})
   const label=await id('arena-answer').innerText()
   assert(label.includes(result.pick.name),label+' / '+result.pick.name)
   assert.equal(await id('arena-score').innerText(),String(result.score))
   assert.equal((await id('rare-points').innerText()).trim(),String(result.score))
   await single()
   // A link is a challenge ticket: no optional Encore.
   assert.equal(await id('encore-open').count(),0)
   await hit('nobody-next')
   // Details stay folded until odd-others opens them.
   assert.equal(await id('nobody-missed').count(),0)
   await hit('odd-others')
   await tap('odd-others')
   await id('nobody-missed').waitFor()
   assert.equal(await id('nobody-missed').locator('[data-testid^="missed-"]').count(),5)
   await id('nobody-estimate').waitFor()
   const split=r.variant===DIVE?tier.name[locale]+' · '+result.score+(locale==='sr'?' м':' m'):
     '100 − '+result.pick.hands+' = '+result.score
   if(r.variant===DIVE)assert.equal(result.score,tier.metres)
   else assert.equal(result.score,100-result.pick.hands)
   await id('arena-split').waitFor()
   assert.equal((await id('arena-split').textContent()).replace(/\s+/gu,' ').trim(),result.pick.name+' '+split)
   const note=diveNotes.find(n=>n.qid===result.pick.qid)??localNotes.find(n=>n.qid===result.pick.qid)??highlights.find(n=>n.qid===result.pick.qid)??spotlight.find(n=>n.qid===result.pick.qid)??regionalNotes.find(n=>n.qid===result.pick.qid)??notes.find(n=>n.id===r.ids[0])??challenge.find(c=>c.id===r.ids[0])?.field
   assert(note,'field note for '+r.ids[0])
   // With a note, its fact shows in the details without another tap.
   await id('discovery-fact').scrollIntoViewIfNeeded()
   assert(await id('discovery-fact').isVisible(),'fact visible')
   assert.equal(await id('discovery-fact').innerText(),note.note[locale])
   assert.ok((await id('discovery-note').innerText()).includes(new URL(note.source).hostname))
   await shot('field-'+(r.variant?r.variant+'-':'')+r.ids[0]+'-'+result.pick.qid.replaceAll(':','-'))
   await id('odd-close').scrollIntoViewIfNeeded()
   await tap('odd-close')
   await page.waitForFunction(()=>!document.querySelector('[data-testid="nobody-missed"]'))
   await single()
   await hit('nobody-next')
   await shot((r.variant?r.variant+'-':'')+r.ids[0]+'-'+result.pick.qid.replaceAll(':','-'))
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
   // Compare the same challenge answer before and after the reward change.
   for(const stamp of [FIRST_DIVE,DIVE]){
     r=await open('kitchen','easy',stamp)
     await enter('plate')
     await check(r,'plate')
   }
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
   // An answer with a specific note owns its reveal. An unrelated example
   // can be read in the drawer, but never appears on the main dive screen.
   const squash=text=>text.replace(/[\s\u00ad]/gu,'')
   const gallium=notes.find(n=>n.id==='elements').note[locale]
   const neon=diveNotes.find(n=>n.qid==='Q654').note[locale]
   for(const name of [locale==='sr'?'неон':'neon',({en:'carbon',bs:'ugljik',hr:'ugljik',sr:'угљеник'})[locale]]){
     r=await open('elements','easy','field-3')
     await enter(name)
     await id('discovery-tier').waitFor()
     const screen=squash(await id('oddsea').innerText())
     assert(!screen.includes(squash(gallium)),name+' inherited a category example')
     assert.equal(screen.includes(squash(neon)),height>=706&&discoveryResult(r,0,name).pick.qid==='Q654')
     await check(r,name)
   }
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
   await page.goto(base+'?solo=1&locale='+locale)
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await page.reload()
   assert.equal(await page.locator('meta[name="witlands-local"]').count(),0)
   await tap('tab-Play')
   await tap('pick-nobody')
   await tap('launch')
   // The Play menu deals a dive: five prompts, one answer each, mean score.
   const dives=[]
   for(let d=0;d<2;d++){
     const seen=[],scores=[]
     for(let i=0;i<5;i++){
       await id('answer').waitFor()
       await wait(430)
       const marquee=(await id('arena-marquee').innerText()).toLowerCase().replace(/\s+/gu,'')
       const category=discoveryBank.find(c=>c.question[locale].toLowerCase().replace(/\s+/gu,'')===marquee)
       assert(category,marquee.slice(0,235))
       assert(!seen.includes(category.id))
       seen.push(category.id)
       const x=category.answers[0]
       await enter(x[locale])
       await id('discovery-tier').waitFor()
       await single()
       assert.equal(await id('encore-open').count(),0)
       scores.push(+(await id('rare-points').innerText()).trim())
       assert.equal((await id('arena-score').innerText()).trim(),String(points(scores.reduce((a,b)=>a+b,0)/scores.length)))
       await wait(690)
       await tap('nobody-next')
     }
     await id('results').waitFor()
     assert.equal(await id('result-find-three').count(),0)
     const h=(await read()).history[0]
     assert.equal(h.edition,'discovery-1')
     assert.equal(h.game,'nobody')
     assert.equal(h.variant,DIVE)
     assert.equal(h.mode,'endless')
     const round=dealDiscovery({...deal,difficulty:h.difficulty??'easy',seed:h.seed,variant:h.variant})
     assert.deepEqual([...round.ids],seen)
     const expected=round.ids.map((q,i)=>discoveryResult(round,i,discoveryBank.find(c=>c.id===q).answers[0][locale]).score)
     assert.deepEqual(scores,expected)
     const depth=expected.reduce((a,b)=>a+b,0)
     assert.equal(await id('odd-total').innerText(),depth+' m')
     assert.equal(h.score,points(depth/5))
     dives.push(seen.join('+'))
     if(d===0)await tap('retry')
   }
   const seen=dives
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
