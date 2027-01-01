import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import {dailySeed} from '../packages/game-core/common.ts'
import {startFriend} from '../packages/game-core/nobodyFriend.ts'

const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const failures=[]
const guests=[['en',1000,800],['sr',320,568],['bs',390,844],['hr',568,234]]
const clean=s=>s.replace(/[\s\u00ad]/gu,'')
async function play(browser,[locale,width,height]){
 const tag=browser.browserType().name()+' '+locale,keys=locale==='en'
 const ctx=await browser.newContext({locale,viewport:{width,height},isMobile:!keys,hasTouch:true,
   serviceWorkers:'block',reducedMotion:'reduce'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap(),errors=[]
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==base){errors.push(req.method());return r.abort()}
   if(req.resourceType()!=='document')return r.continue()
   const response=await r.fetch({maxRedirects:0})
   return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const absent=async k=>assert.equal(await id(k).count(),0,k)
 async function finish(pass=false){
   await id('answer').waitFor()
   const prior=(await save()).save
   const q=clean(await id('arena-marquee').innerText())
   const panel=Array.from({length:12},(_,s)=>nobodyPanel(nobody.generate(s,'easy',locale),0)).find(x=>clean(x.question)===q)
   assert.ok(panel,q)
   const candidates=panel.picks.filter(x=>x.name.length>=4&&x.name.length<=16)
   const raw=pass?null:candidates[Math.floor(candidates.length/2)].name+'...'
   if(pass)await tap('nobody-skip')
   else{
     await id('answer').fill(raw)
     await tap('answer-submit')
   }
   await id('nobody-next').waitFor()
   await absent('friend-entry')
   await tap('nobody-next')
   await id('result-score').waitFor()
   const settled=await save(),s=settled.save,h=s.history[0]
   assert.equal(s.history.length,prior.history.length+1)
   assert.equal(s.rounds,prior.rounds+1)
   assert.equal(h.game,'nobody')
   assert.ok(Number.isSafeInteger(h.seed))
   const round=nobody.generate(h.seed,'easy',locale)
   assert.equal(clean(nobodyPanel(round,0).question),q)
   const answer=nobodyResult(round,0,raw)
   assert.equal(h.score,answer.score)
   console.log(tag,pass?'pass':'accepted',h.seed,round.ids[0],h.score)
   if(pass||before)return absent('friend-entry')
   const owner=startFriend({round,ticket:{...round,id:'nobody',day:undefined},score:h.score,elapsedMs:0,
     moves:{answers:[{id:round.ids[0],text:raw,ms:0}]}},0)
   assert.ok(owner)
   await handover(owner,raw,panel,settled)
 }
 async function handover(owner,raw,panel,settled){
   const f=k=>id('friend-'+k),text=async k=>clean(await f(k).innerText())
   const score=await id('result-score').innerText()
   const words={
     en:['You know me!','Fooled you!','Your guess and my answer','My answer','Your guess','Bluff'],
     sr:['Погодак!','Добра варка!','Твој избор и мој одговор','Мој одговор','Твој избор','Варка'],
     bs:['Pogodak!','Dobra varka!','Tvoj izbor i moj odgovor','Moj odgovor','Tvoj izbor','Varka']
   }[locale==='hr'?'bs':locale]
   const focus=async k=>assert.equal(await p.evaluate(()=>document.activeElement?.dataset.testid),'friend-'+k)
   const press=k=>keys?f(k).press('Enter'):f(k).tap()
   const pages=['owner','pass','guess','review']
   async function stage(k){
     await f(k).waitFor()
     if(keys)await focus('heading')
     await absent('results');await absent('result-score');await absent('friend-entry')
     assert.equal(await f('back').count(),1)
     for(const page of pages)if(page!==k)await absent('friend-'+page)
     const exposed=await p.locator('body').evaluate(b=>[b.textContent,...Array.from(b.querySelectorAll('[aria-label],[title]'),e=>e.ariaLabel||e.title)])
     assert.ok(!exposed.some(t=>t?.includes(raw)))
     if(k==='pass'){
       await absent('friend-question')
       await absent('friend-pick-0')
       for(const name of [owner.original,...owner.alternatives])assert.ok(!exposed.some(t=>t?.includes(name)),name)
       assert.ok(!/\d/.test(await f(k).innerText()))
     }else assert.equal(await text('question'),clean(panel.question))
     if(k!=='owner'){
       await absent('friend-original')
       await absent('friend-decoy-0')
     }
     if(k!=='review')await absent('friend-answer-0')
     assert.deepEqual(await save(),settled)
   }
   async function rotate(k){
     if(locale!=='sr')return
     const v=p.viewportSize().width===320?{width:568,height:234}:{width:320,height:568}
     await p.setViewportSize(v)
     await p.waitForFunction(({width,height,k})=>{
       const rect=document.querySelector('[data-testid="friend-'+k+'"]')?.getBoundingClientRect()
       return rect?.width===width&&rect.height===height
     },{...v,k})
     await stage(k)
   }
   // Allow the documented 230 ms guard to expire before deliberate inputs.
   const deliberate=()=>p.waitForTimeout(250)
   let previous
   for(const hit of [true,false]){
     await press('entry');await stage('owner')
     assert.equal(await text('original'),clean(owner.original))
     const count=await p.locator('[data-testid^=friend-decoy-]').count()
     assert.equal(count,owner.alternatives.length)
     const options=[]
     for(let i=0;i<count;i++){
       const shown=await text('decoy-'+i)
       const name=owner.alternatives.find(n=>clean(String(i+1)+n)===shown)
       assert.ok(name,shown)
       options.push(name)
     }
     assert.deepEqual([...options].sort(),[...owner.alternatives].sort())
     await deliberate()
     if(keys)await p.keyboard.press('1')
     else await press('decoy-0')
     await stage('pass');await rotate('pass')
     await deliberate()
     if(keys){
       await p.keyboard.press('Tab');await focus('ready')
       await p.keyboard.down('Enter')
       await p.keyboard.press('1')
       await p.keyboard.down('Enter');await p.keyboard.up('Enter')
     }else await press('ready')
     await stage('guess');await rotate('guess')
     await f('pick-0').waitFor();await f('pick-1').waitFor()
     const names=[],styles=[]
     for(const i of [0,1]){
       const button=f('pick-'+i),label=await button.getAttribute('aria-label')
       const name=[owner.original,options[0]].find(n=>label===String(i+1)+'. '+n)
       assert.ok(name,label);names.push(name)
       assert.equal(await text('pick-'+i),clean(String(i+1)+name))
       assert.ok(await button.isEnabled())
       styles.push(await button.evaluate(e=>{
         const b=e.getBoundingClientRect(),s=getComputedStyle(e)
         return [b.x,b.width,b.height,s.backgroundColor,s.opacity,...['role','aria-pressed','aria-selected','aria-describedby','tabindex'].map(a=>e.getAttribute(a))]
       }))
     }
     assert.equal(new Set(names).size,2)
     const heading={en:'Which one did I say?',sr:'Који је мој одговор?',bs:'Koji je moj odgovor?',hr:'Koji je moj odgovor?'}[locale]
     assert.equal(await text('heading'),clean(heading))
     const expected=clean(heading+panel.question+'1'+names[0]+'2'+names[1])
     assert.equal(await text('guess'),expected)
     const [upper,lower]=await Promise.all([0,1].map(i=>f('pick-'+i).boundingBox()))
     assert.ok(upper.width>0&&upper.height>=44&&lower.y>=upper.y+upper.height)
     assert.deepEqual(styles[0],styles[1])
     assert.equal(styles[0][5],'button')
     assert.equal(styles[0][6],null)
     assert.equal(styles[0][7],null)
     if(previous)assert.deepEqual(names,previous)
     previous=names
     const original=names.indexOf(owner.original),chosen=hit?original:1-original
     await deliberate()
     if(keys)await p.keyboard.press(String(chosen+1))
     else await press('pick-'+chosen)
     await stage('review');await rotate('review')
     assert.equal(await text('heading'),clean(words[hit?0:1]))
     for(const [i,name] of names.entries()){
       const detail=words[i===original?(hit?2:3):hit?5:4]
       const hands=panel.picks.find(x=>x.name===name).hands
       const row=f('answer-'+i),spoken=await row.getAttribute('aria-label')
       assert.ok(spoken.startsWith(detail+', '+name+', '+hands+' '),spoken)
       assert.equal(await text('answer-'+i),clean(spoken.replace(detail+', '+name+', ',detail+name)))
     }
     await deliberate()
     if(!hit&&keys)await p.keyboard.press('Escape')
     else if(!hit)await press('back')
     else if(keys){
       await f('done').focus()
       await p.keyboard.down('Enter')
       await focus('entry')
       await p.keyboard.down('Enter');await p.keyboard.up('Enter')
       if(await f('owner').isVisible()){
         failures.push(tag+' held Enter reopened owner '+settled.save.history[0].seed)
         await p.keyboard.press('Escape')
       }
     }else await press('done')
     await f('entry').waitFor()
     if(keys)await focus('entry')
     assert.equal(await id('result-score').innerText(),score)
     assert.deepEqual(await save(),settled)
   }
 }
 try{
   await p.goto(base)
   await id('drop').waitFor({timeout:18000})
   await p.waitForFunction(()=>!!localStorage.getItem('witlands.journey.2'))
   await p.evaluate(locale=>{
     const key='witlands.journey.2',data=JSON.parse(localStorage.getItem(key))
     data.save.locale=locale
     Object.assign(data.save.settings,{calm:true,large:locale!=='en'})
     localStorage.setItem(key,JSON.stringify(data))
   },locale)
   await p.reload()
   for(const k of ['size-plus','drop','tab-Play','pick-nobody','mode-endless','launch'])await tap(k)
   await finish()
   if(keys){await tap('retry');await finish()}
   await tap('retry')
   await finish(true)
   if(keys){
     for(const k of ['result-return','tab-Play','pick-nobody','mode-daily','launch'])await tap(k)
     const daily=nobody.generate(dailySeed('nobody'),'medium',locale,'daily')
     for(let i=0;i<daily.ids.length;i++){
       const panel=nobodyPanel(daily,i)
       await id('answer').waitFor()
       assert.equal(clean(await id('arena-marquee').innerText()),clean(panel.question))
       await id('answer').fill(panel.picks[0].name)
       await tap('answer-submit');await tap('nobody-next')
     }
     await id('result-score').waitFor()
     await absent('friend-entry')
     console.log(tag,'Daily excluded',daily.seed)
   }
   await p.goto(base+'?game=nobody&mode=endless&difficulty=easy&seed=4&locale='+locale)
   await id('answer').fill(nobodyPanel(nobody.generate(4,'easy',locale),0).picks[0].name)
   await tap('answer-submit');await tap('nobody-next')
   await id('result-score').waitFor()
   await absent('friend-entry')
   assert.deepEqual(errors,[])
 }catch(e){console.error(tag,(await p.locator('body').innerText()).slice(-450),errors);throw e}
 finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{for(const guest of guests)await play(browser,guest)}
 finally{await browser.close()}
}
assert.deepEqual(failures,[])
