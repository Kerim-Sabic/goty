// Encore ("Find three") is gone from ordinary guest Endless. A fresh guest round is a five-prompt
// Oddsea dive: one answer per prompt, no Encore, no second answer, one settlement.
// allowsEncore() still requires a local one-prompt Endless round, and no guest path deals one now:
// fresh play and Play again are dives, plot attacks carry a target and links are challenges.
// The Encore interaction checks were therefore replaced by absence checks on every reveal.
// Reports are covered in tests/find-three-play.mjs, the Results handover in tests/nobody-friend-play.mjs.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {dealDiscovery,discoveryBank} from '../packages/game-core/rare.ts'
import {sessionPanel,sessionOffer,sessionResult} from '../packages/game-core/answerSession.ts'
import {allowsEncore} from '../packages/game-core/nobodyEncore.ts'
import {DIVE,FIRST_DIVE} from '../packages/game-core/fieldVariant.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/cipher/encore/'+new URL(base).port
await mkdir(dir,{recursive:true})
const browser=await chromium.launch()
const key='witlands.journey.2'
const normalize=s=>s.replace(/[\s\u00ad]+/gu,'')
const sample=(locale,id)=>({version:'discovery-1',seed:1,difficulty:'easy',locale,mode:'endless',ids:[id],variant:DIVE})
const accepted=(round,i)=>sessionPanel(round,i).picks.filter(x=>sessionOffer(round,i,x.name).kind==='accept'&&sessionResult(round,i,x.name)?.pick?.qid===x.qid)
try{
 for(const [locale,width,height] of [['sr',320,568],['en',1152,800],['bs',320,568],['hr',390,844]]){
  const mobile=width<600,pass=locale==='bs',tiny=locale==='sr'
  const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:mobile,isMobile:mobile,
    reducedMotion:'reduce',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[],calls=[]
  p.setDefaultTimeout(7000)
  p.on('pageerror',e=>errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>{
   const req=r.request()
   if(req.method()!=='GET')calls.push(req.postDataJSON()?.op)
   return req.method()==='GET'&&new URL(req.url()).origin+'/'===base?r.continue():r.abort()
  })
  const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
  const press=async k=>{
   if(mobile)return id(k).tap()
   await id(k).focus()
   await p.keyboard.press('Enter')
  }
  const shot=async name=>p.screenshot({path:dir+'/'+locale+'-'+name+'.png'})
  async function reach(...keys){
   for(const k of keys){
    const b=await id(k).evaluate(e=>{
     const r=e.getBoundingClientRect()
     return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom,r.width,r.height,
      e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]
    })
    assert.ok(b.slice(0,4).every(n=>n>=-.5)&&b[4]>=44&&b[5]>=44&&b[6],k+' '+b)
   }
  }
  async function rotate(w,h){
   // Playwright resolves before the visualViewport resize reaches React.
   // Require the actual ocean to fill the new viewport before testing the button.
   await p.setViewportSize({width:w,height:h})
   await p.waitForFunction(([w,h])=>{
    const r=document.querySelector('[data-testid=oddsea]')?.getBoundingClientRect()
    return !!r&&Math.abs(r.width-w)<1&&Math.abs(r.height-h)<1
   },[w,h],{timeout:1500})
   await reach('nobody-next')
  }
  const noEncore=async where=>{
   for(const k of ['encore-open','encore','encore-input','result-find-three','rare-beat','rare-compare','rare-bank'])
    assert.equal(await id(k).count(),0,k+' shown '+where)
  }
  // Next unlocks about 260 ms after each reveal, including the last.
  const unlocked=()=>p.waitForFunction(()=>document.querySelector('[data-testid=nobody-next]')?.getAttribute('aria-disabled')!=='true')
  try{
   await p.goto(base+'?solo=1')
   await id('drop').waitFor({timeout:18000})
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   // Reapply until the reloaded game shows the settings, so a late save cannot leave a stale setup.
   for(let attempt=0;;attempt++){
    await p.evaluate(([k,l])=>{
      const data=JSON.parse(localStorage.getItem(k))
      data.save.locale=l
      Object.assign(data.save.settings,{large:l!=='en',calm:l==='bs'||l==='sr',reduced:true,sound:false,music:false})
      localStorage.setItem(k,JSON.stringify(data))
    },[key,locale])
    await p.reload()
    await id('drop').waitFor({timeout:18000})
    const s=await save()
    if(s.locale===locale&&s.settings.calm===(locale==='bs'||locale==='sr'))break
    assert.ok(attempt<2,'settings did not persist')
   }
   for(const k of ['size-plus','drop','tab-Play','pick-nobody','mode-endless','launch']){
    await id(k).waitFor()
    if(await id('network-notice').isVisible())await press('network-notice')
    await (mobile?id(k).tap():id(k).click())
   }
   await id('answer').waitFor()
   await noEncore('before the first answer')
   const before=await save()
   calls.length=0
   const ids=[],scores=[]
   let previous=''
   for(let i=0;i<5;i++){
    await id('answer').waitFor()
    if(i)await p.waitForFunction(q=>document.querySelector('[data-testid=arena-marquee]')?.innerText!==q,previous)
    previous=await id('arena-marquee').innerText()
    const prompt=discoveryBank.find(c=>normalize(sessionPanel(sample(locale,c.id),0).question)===normalize(previous))?.id
    assert.ok(prompt,previous)
    ids.push(prompt)
    await noEncore('on prompt '+(i+1))
    const list=accepted(sample(locale,prompt),0)
    // Bosnian passes the second prompt in Calm. Serbian takes the most common answers, others a middle one.
    const skip=pass&&i===1
    const primary=skip?null:(tiny?list.at(-1):list.find(x=>x.hands>=25&&x.hands<=75)??list[0]).name
    if(skip)await press('nobody-skip')
    else{
     await id('answer').fill(primary)
     await press('answer-submit')
    }
    await id('nobody-next').waitFor()
    await unlocked()
    const score=primary===null?0:sessionResult(sample(locale,prompt),0,primary).score
    scores.push(score)
    if(primary!==null)assert.equal(+(await id('rare-points').innerText()).trim(),score)
    assert.equal(Number(await id('arena-score').innerText()),Math.round(scores.reduce((a,b)=>a+b,0)/scores.length))
    await noEncore('on reveal '+(i+1))
    await reach('nobody-next')
    if(i===0)await shot('reveal')
    if(tiny&&i===2){
     await rotate(568,234)
     await noEncore('in short landscape')
     await rotate(width,height)
    }
    assert.deepEqual(await save(),before,'nothing is saved before the last prompt')
    await press('nobody-next')
   }
   await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.history.length>n,[key,before.history.length])
   await id('results').waitFor()
   await noEncore('on Results')
   const after=await save(),h=after.history[0]
   assert.equal(after.rounds,before.rounds+1)
   assert.equal(after.history.length,before.history.length+1)
   assert.deepEqual([h.game,h.mode,h.variant,h.edition],['nobody','endless',DIVE,'discovery-1'])
   const round=dealDiscovery({seed:h.seed,difficulty:h.difficulty??'easy',locale,mode:'endless',variant:DIVE})
   assert.deepEqual([...round.ids],ids)
   const depth=scores.reduce((a,b)=>a+b,0)
   assert.equal(await id('odd-total').innerText(),depth+' m')
   assert.equal(h.score,Math.round(depth/5))
   assert.equal(allowsEncore(round,true),false,'a dive never offers Encore')
   assert.deepEqual(calls.filter(op=>op!=='hello'),[])
   await shot('results')
   // A shared dive link is a challenge ticket: one answer per prompt and no Encore either.
   const link=dealDiscovery({seed:4,difficulty:'easy',locale,mode:'endless',variant:FIRST_DIVE})
   await p.goto(base+'?solo=1&game=nobody&mode=endless&difficulty=easy&seed=4&locale='+locale+'&edition=discovery-1&variant='+FIRST_DIVE)
   await id('answer').waitFor()
   assert.equal(normalize(await id('arena-marquee').innerText()),normalize(sessionPanel(link,0).question))
   const linked=accepted(link,0)[0]
   await id('answer').fill(linked.name)
   await press('answer-submit')
   await id('nobody-next').waitFor()
   assert.equal(await id('rare-points').innerText(),String(100-linked.hands))
   await noEncore('on a link')
   assert.deepEqual(errors,[])
   console.log(locale,ids.join(','),scores.join('+'),'=',h.score,'no Encore, one history entry, link excluded')
  }catch(e){
   await shot('failure')
   console.error((await p.locator('body').innerText()).slice(-400),errors)
   throw e
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
