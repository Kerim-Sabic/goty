// Guess mine after a guest's five-prompt Oddsea dive, in the integrated web game.
// GAME_URL: the served loopback root with a trailing slash (tools/host.mjs).
// Every launch adds ?solo=1, which serves the page without the local-service
// marker, so the game runs as an offline guest and nothing has to be rewritten.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {dealDiscovery,discoveryBank,discovery} from '../packages/game-core/rare.ts'
import {sessionPanel,sessionOffer,sessionResult} from '../packages/game-core/answerSession.ts'
import {dailySeed} from '../packages/game-core/common.ts'
import {PROMPT_MS} from '../packages/game-core/nobody.ts'
import {startFriend} from '../packages/game-core/nobodyFriend.ts'
import {DIVE,FIRST_DIVE} from '../packages/game-core/fieldVariant.ts'
import {oddity} from '../packages/game-core/oddity.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const solo=base+'?solo=1'
const failures=[]
const guests=[['en',1000,800],['sr',320,568],['bs',390,844],['hr',568,234]]
const clean=s=>s.replace(/[\s­]/gu,'')
const EDITION='discovery-1'
// Which answers a prompt is dealt does not depend on the seed: a one-prompt probe reads its panel.
const probe=(locale,id)=>({version:EDITION,seed:1,difficulty:'easy',locale,mode:'endless',ids:[id],variant:DIVE})
const prompts=Object.fromEntries(['en','bs','hr','sr'].map(l=>[l,new Map(discoveryBank.map(c=>[clean(sessionPanel(probe(l,c.id),0).question),c.id]))]))
/** Typed answers accepted outright (no Yes/No offer), ordered rarest first. Prefer a short name with three extra periods. */
function typeable(round,i){
 const accept=raw=>p=>sessionOffer(round,i,raw(p)).kind==='accept'&&sessionResult(round,i,raw(p))?.pick?.qid===p.qid
 const picks=sessionPanel(round,i).picks
 const dotted=picks.filter(p=>[...p.name].length>=4&&[...p.name].length<=16).filter(accept(p=>p.name+'...')).map(p=>p.name+'...')
 const plain=picks.filter(accept(p=>p.name)).map(p=>p.name)
 const list=dotted.length>=3?dotted:plain
 assert.ok(list.length,round.ids[i])
 return list
}
/** The prompt a dive hands over: best single score, earliest on a tie, never a pass. */
function bestPrompt(round,texts){
 let at=-1,score=-1
 texts.forEach((t,i)=>{const hit=t===null?null:sessionResult(round,i,t);if(hit?.pick&&hit.score>score){at=i;score=hit.score}})
 return at
}
async function play(browser,[locale,width,height]){
 const tag=browser.browserType().name()+' '+locale,keys=locale==='en'
 const ctx=await browser.newContext({locale,viewport:{width,height},isMobile:!keys,hasTouch:true,
   serviceWorkers:'block',reducedMotion:'reduce'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap(),errors=[]
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==base){errors.push(req.method()+' '+req.url());return r.abort()}
   return r.continue()
 })
 const absent=async k=>assert.equal(await id(k).count(),0,k)
 // The reveal unlocks Next after about 260 ms. Wait it out so a tap is never swallowed.
 const next=async()=>{await id('nobody-next').waitFor();await p.waitForTimeout(320);await tap('nobody-next')}
 /** Answer one dealt board prompt by prompt. plan[i]: null passes, a fraction picks from rarest (0) to most common (1). */
 async function board(plan,expected){
   const questions=[],texts=[]
   for(let i=0;i<plan.length;i++){
     await id('answer').waitFor()
     const q=clean(await id('arena-marquee').innerText())
     if(i)assert.notEqual(q,questions.at(-1),'a new prompt')
     const prompt=expected?expected.ids[i]:prompts[locale].get(q)
     assert.ok(prompt,q)
     const round=expected??probe(locale,prompt),at=expected?i:0
     assert.equal(q,clean(sessionPanel(round,at).question),'the marquee is the exact localized question')
     questions.push(q)
     if(plan[i]===null){await tap('nobody-skip');texts.push(null)}
     else{
       const list=typeable(round,at),raw=list[Math.round(plan[i]*(list.length-1))]
       await id('answer').fill(raw);await tap('answer-submit');texts.push(raw)
     }
     await id('nobody-next').waitFor()
     if(texts[i]!==null){
       const result=sessionResult(round,at,texts[i])
       assert.equal(await id('rare-points').innerText(),String(result.score))
     }
     await absent('friend-entry')
     await next()
   }
   await id('result-score').waitFor()
   return {questions,texts}
 }
 /** A fresh or Play again dive from real Play: settle, recompute, then hand over the best answer. */
 async function dive(plan,label){
   const prior=(await save()).save
   const {questions,texts}=await board(plan)
   const settled=await save(),s=settled.save,h=s.history[0]
   assert.equal(s.history.length,prior.history.length+1)
   assert.equal(s.rounds,prior.rounds+1)
   assert.deepEqual([h.game,h.mode,h.variant,h.edition,h.difficulty],['nobody','endless',DIVE,EDITION,'easy'])
   assert.ok(Number.isSafeInteger(h.seed))
   const round=dealDiscovery({seed:h.seed,difficulty:'easy',locale,mode:'endless',variant:DIVE})
   assert.deepEqual(round.ids.map((_,i)=>clean(sessionPanel(round,i).question)),questions)
   const answers=round.ids.map((pid,i)=>({id:pid,text:texts[i],ms:0}))
   const elapsedMs=5*PROMPT_MS,input={round,moves:{answers},elapsedMs}
   assert.ok(discovery.validate(input))
   const scores=texts.map((t,i)=>t===null?0:sessionResult(round,i,t).score)
   assert.equal(h.score,discovery.score(input))
   assert.equal(h.score,Math.round(scores.reduce((a,b)=>a+b,0)/5),'normal five-prompt average')
   const owner=startFriend({...input,score:h.score,
     ticket:{id:'nobody',seed:h.seed,locale,difficulty:'easy',mode:'endless',variant:DIVE,edition:EDITION}},0)
   console.log(tag,label,h.seed,round.ids.join(','),h.score,owner?'eligible':'no handover')
   assert.equal(owner?.tiered,true,'a settled guest dive offers a tiered handover')
   const best=bestPrompt(round,texts)
   const panel=sessionPanel(round,best)
   assert.equal(owner.question,panel.question,'the best scored answer is handed over')
   await handover(owner,texts,panel,settled)
 }
 async function handover(owner,texts,panel,settled){
   const f=k=>id('friend-'+k),text=async k=>clean(await f(k).innerText())
   const score=await id('result-score').innerText()
   // Typed input with the extra periods never reaches the screen; other prompts' answers do not either.
   const raws=texts.filter(t=>t?.endsWith('...'))
   const words={
     en:['You know me!','Fooled you!','Your guess and my answer','My answer','Your guess','Bluff'],
     sr:['Погодак!','Добра варка!','Твој избор и мој одговор','Мој одговор','Твој избор','Варка'],
     bs:['Pogodak!','Dobra varka!','Tvoj izbor i moj odgovor','Moj odgovor','Tvoj izbor','Varka']
   }[locale==='hr'?'bs':locale]
   const focus=async k=>assert.equal(await p.evaluate(()=>document.activeElement?.dataset.testid),'friend-'+k)
   const press=k=>keys?f(k).press('Enter'):f(k).tap()
   const pages=['owner','pass','guess','review']
   const wide=()=>{const v=p.viewportSize();return v.width>=550&&v.height<530}
   async function stage(k){
     await f(k).waitFor()
     if(keys)await focus('heading')
     await absent('results');await absent('result-score');await absent('friend-entry')
     assert.equal(await f('back').count(),1)
     for(const page of pages)if(page!==k)await absent('friend-'+page)
     const exposed=await p.locator('body').evaluate(b=>[b.textContent,...Array.from(b.querySelectorAll('[aria-label],[title]'),e=>e.ariaLabel||e.title)])
     for(const raw of raws)assert.ok(!exposed.some(t=>t?.includes(raw)),raw)
     assert.ok(!/\bXP\b/i.test(await f(k).innerText()),'no XP on '+k)
     if(k==='pass'){
       await absent('friend-question')
       await absent('friend-pick-0')
       if(!wide())assert.equal(await f('hidden').count(),1)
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
     const names0=new Set(panel.picks.map(x=>x.name))
     assert.ok([owner.original,...options].every(n=>names0.has(n)),'every name is from the chosen prompt')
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
       const drop=100-hands,tier=oddity(drop,panel.picks)
       assert.equal(drop,tier.metres)
       const row=f('answer-'+i),spoken=await row.getAttribute('aria-label')
       assert.equal(spoken,detail+', '+name+', '+tier.name[locale]+' · '+drop+(locale==='sr'?' м':' m'))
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
   await p.goto(solo)
   await id('drop').waitFor({timeout:18000})
   assert.equal(await p.locator('meta[name=witlands-local]').count(),0,'?solo=1 serves no service marker')
   // Finish the first-run measure so the journey is written, then change settings and reload.
   await p.waitForFunction(()=>document.querySelector('[data-testid=drop]')?.getAttribute('aria-disabled')!=='true')
   await tap('size-plus');await tap('drop');await id('plotNext').waitFor()
   await p.waitForFunction(()=>!!localStorage.getItem('witlands.journey.2'))
   // A late save from the previous page can overwrite the edit. Reapply until the reloaded game shows it.
   for(let attempt=0;;attempt++){
     await p.evaluate(locale=>{
       const key='witlands.journey.2',data=JSON.parse(localStorage.getItem(key))
       data.save.locale=locale
       Object.assign(data.save.settings,{calm:true,large:locale!=='en'})
       localStorage.setItem(key,JSON.stringify(data))
     },locale)
     await p.reload()
     await id('plotNext').waitFor({timeout:18000})
     const {save:s}=await save()
     if(s.locale===locale&&s.settings.calm===true&&s.settings.large===(locale!=='en'))break
     assert.ok(attempt<2,'settings did not persist')
   }
   if(await id('network-notice').isVisible())await tap('network-notice')
   for(const k of ['tab-Play','pick-nobody','mode-endless','launch'])await tap(k)
   // Rarer answers land on different prompts, so the best is seldom the first. One prompt is passed.
   await dive([.6,.9,.1,null,.5],'fresh')
   if(keys){await tap('retry');await dive([.3,null,.8,.3,.7],'Play again')}
   await tap('retry')
   const prior=(await save()).save
   await board([null,null,null,null,null])
   const s=(await save()).save,h=s.history[0]
   assert.equal(s.history.length,prior.history.length+1)
   assert.deepEqual([h.variant,h.score],[DIVE,0])
   await absent('friend-entry')
   console.log(tag,'all passed',h.seed)
   if(keys){
     for(const k of ['result-return','tab-Play','pick-nobody','mode-daily','launch'])await tap(k)
     const day=new Date().toISOString().slice(0,10)
     const daily=dealDiscovery({seed:dailySeed('nobody',day),difficulty:'medium',locale,mode:'daily',day})
     await board(daily.ids.map(()=>0),daily)
     await absent('friend-entry')
     console.log(tag,'Daily excluded',daily.seed)
   }
   // A shared dive is still a challenge, even with an otherwise eligible stamp.
   for(const variant of keys?[FIRST_DIVE,DIVE]:[FIRST_DIVE]){
     const seed=4,linked=dealDiscovery({seed,difficulty:'easy',locale,mode:'endless',variant})
     await p.goto(solo+'&game=nobody&mode=endless&difficulty=easy&seed='+seed+'&locale='+locale+'&edition='+EDITION+'&variant='+variant)
     await board(linked.ids.map(()=>0),linked)
     await absent('friend-entry')
     console.log(tag,'link excluded',variant,seed)
   }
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
