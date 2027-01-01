import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import {shownAnswers,checkEncore} from '../packages/game-core/nobodyEncore.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/cipher/encore/'+new URL(base).port
await mkdir(dir,{recursive:true})
const browser=await chromium.launch()
const key='witlands.journey.2'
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
  const normalize=s=>s.replace(/\s+/g,'')
  try{
   await p.goto(base)
   await id('drop').waitFor({timeout:18000})
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   await p.evaluate(([k,l])=>{
     const data=JSON.parse(localStorage.getItem(k))
     data.save.locale=l
     Object.assign(data.save.settings,{large:l!=='en',calm:l==='bs'||l==='sr',reduced:true,sound:false,music:false})
     localStorage.setItem(k,JSON.stringify(data))
   },[key,locale])
   await p.reload()
   for(const k of ['size-plus','drop','tab-Play','pick-nobody','mode-endless','launch']){
    await id(k).waitFor()
    if(await id('network-notice').isVisible())await press('network-notice')
    await (mobile?id(k).tap():id(k).click())
   }
   await id('answer').waitFor()
   assert.equal(await id('encore-open').count(),0)
   const q=await id('arena-marquee').innerText()
   const r=Array.from({length:12},(_,i)=>nobody.generate(i,'easy',locale,'endless'))
    .find(b=>normalize(nobodyPanel(b,0).question)===normalize(q))
   assert.ok(r,q)
   const picks=nobodyPanel(r,0).picks
   const primary=pass?null:(tiny?picks.at(-1):picks.find(p=>p.hands>=25&&p.hands<=75)??picks[0]).name
   const first=nobodyResult(r,0,primary)
   const extra=picks.find(x=>checkEncore(r,first,x.name).kind==='found')
   if(pass)await press('nobody-skip')
   else{
    await id('answer').fill(primary)
    await press('answer-submit')
   }
   await id('encore-open').waitFor()
   await p.waitForFunction(()=>!document.querySelector('[data-testid=encore-open]').matches('[aria-disabled=true]'))
   const before=await save()
   calls.length=0
   const score=async()=>assert.equal(Number(await id('arena-score').innerText()),first.score)
   await score()
   await reach('nobody-next','encore-open')
   await shot('reveal')
   if(tiny)await p.setViewportSize({width:568,height:234})
   const focus=()=>p.evaluate(()=>document.activeElement?.getAttribute('data-testid'))
   if(mobile)await press('encore-open')
   else{
    for(let i=0;i<15&&await focus()!=='encore-open';i++)await p.keyboard.press('Tab')
    assert.equal(await focus(),'encore-open')
    await p.keyboard.press('Enter')
   }
   await id('encore-input').waitFor()
   if(!mobile){
     assert.equal(await focus(),'encore-back')
     await p.keyboard.press('Tab')
     assert.equal(await focus(),'encore-input')
   }
   await reach('encore-input','encore-check','encore-back')
   assert.equal(normalize(await id('encore-used').innerText()),normalize(shownAnswers(first).map(x=>x.name).join('·')))
   assert.ok((await id('encore-count').innerText()).endsWith('('+shownAnswers(first).length+')'))
   const reachable=await id('encore-list').evaluate(e=>{
     e.scrollTop=e.scrollHeight
     const end=e.querySelector('[data-testid=encore-used]').getBoundingClientRect().bottom
     e.scrollTop=0
     return end<=e.getBoundingClientRect().bottom+1
   })
   assert.ok(reachable,'last exclusion reachable')
   const submit=async value=>{
    await id('encore-input').fill(value)
    if(mobile)await press('encore-check')
    else await p.keyboard.press('Enter')
   }
   await submit(shownAnswers(first)[0].name)
   const duplicate=await id('encore-message').innerText()
   await shot('retry')
   await submit('zzzqqqqxxxx')
   assert.notEqual(await id('encore-message').innerText(),duplicate)
   if(mobile)await press('encore-back')
   else{
    await p.keyboard.press('Escape')
    assert.equal(await focus(),'encore-open')
    await p.keyboard.press('Enter')
    assert.equal(await focus(),'encore-back')
    await p.keyboard.down('Enter')
    await p.keyboard.down('Enter')
    await p.keyboard.up('Enter')
    assert.equal(await focus(),'encore-open')
    console.log('Tab, Enter, Escape and held Back restored focus')
   }
   await id('encore').waitFor({state:'detached'})
   await score()
   await press('encore-open')
   await submit(extra.name)
   const result=await id('encore-found').innerText()
   assert.ok(result.includes(extra.name)&&result.includes(String(extra.hands))&&result.includes(shownAnswers(first)[0].name),result)
   await shot('found')
   await press('encore-back')
   await press('encore-open')
   assert.equal(await id('encore-found').innerText(),result)
   await press('encore-back')
   await id('encore').waitFor({state:'detached'})
   await score()
   await reach('nobody-next','encore-open')
   assert.deepEqual(await save(),before)
   assert.deepEqual(calls.filter(op=>op!=='hello'),[])
   await press('nobody-next')
   await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.history.length>n,[key,before.history.length])
   const after=await save()
   assert.equal(after.rounds,before.rounds+1)
   assert.equal(after.history.length,before.history.length+1)
   assert.deepEqual(after.history.filter(x=>x.game==='nobody').map(x=>x.score),[first.score])
   await p.goto(base+'?game=nobody&mode=endless&difficulty=easy&seed=4&locale='+locale)
   await id('answer').fill(nobodyPanel(nobody.generate(4,'easy',locale),0).picks[0].name)
   await press('answer-submit')
   await id('nobody-next').waitFor()
   assert.equal(await id('encore-open').count(),0)
   assert.deepEqual(errors,[])
   console.log(locale,r.ids[0],first.score,'unchanged, one history entry, challenge excluded')
  }catch(e){
   await shot('failure')
   console.error((await p.locator('body').innerText()).slice(-400),errors)
   throw e
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
