import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {lasso} from '../packages/game-core/lasso.ts'
import {generateLassoWorkshop,workshopExplanation} from '../packages/game-core/lassoWorkshop.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const engine=process.env.WORD_BROWSER??'chromium'
assert(['chromium','webkit'].includes(engine))
const dir='.cache/quality/cipher/workshop/'+new URL(base).port+'/'+engine
await mkdir(dir,{recursive:true})
const browser=await ({chromium,webkit})[engine].launch()
try{
 for(const [locale,width,height] of [['sr',320,568],['en',1280,800],['bs',390,844],['hr',360,640]]){
  if(process.env.LOCALE&&process.env.LOCALE!==locale)continue
  const mobile=width<600,calm=locale==='sr',key='witlands.journey.2'
  const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:mobile,isMobile:mobile,
    colorScheme:mobile?'light':'dark',serviceWorkers:'block',reducedMotion:calm?'reduce':'no-preference'})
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
  const ready=async()=>p.waitForFunction(()=>{
    const tiles=[...document.querySelectorAll('[data-testid^="tile-"]')]
    if(tiles.length!==16)return false
    const pos=tiles.map(n=>JSON.stringify(n.getBoundingClientRect())).join()
    window.settled=pos===window.prevPos?window.settled+1:0
    window.prevPos=pos
    return window.settled>5
  })
  const check=async()=>{
    const issues=await id('workshop').evaluate(root=>{
      const bad=[]
      for(const el of root.querySelectorAll('[data-testid^="workshop-"],[role=button]')){
        const b=el.getBoundingClientRect()
        if(el.getAttribute('aria-hidden')==='true'||!b.width||!b.height)continue
        if(b.left<-.6||b.right>innerWidth+.6||b.top<-.6||b.bottom>innerHeight+.6||
          (!el.childElementCount&&(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)))
          bad.push([el.dataset.testid,b.x,b.y,b.width,b.height])
      }
      return bad
    })
    assert.deepEqual(issues,[])
    for(const k of ['lasso-speed','lasso-score','lasso-worth','results','result-stats'])assert.equal(await id(k).count(),0,k)
  }
  const labels=()=>p.locator('[data-testid^="tile-"]').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))
  const open=async()=>{
    await ready()
    const seed=Number(await id('workshop').getAttribute('data-workshop-seed'))
    const round=generateLassoWorkshop(seed,locale,true)
    assert.deepEqual(await labels(),round.words)
    assert.equal(await id('workshop-count').innerText(),'0/4')
    const visible=await id('workshop').evaluate(el=>el.textContent+' '+[...el.querySelectorAll('[aria-label]')].map(n=>n.ariaLabel).join(' '))
    for(const g of round.groups)assert.ok(!visible.includes(g.name),g.name)
    assert.equal(await id('workshop-why').count(),0)
    await check()
    return round
  }
  const pull=async a=>{
    await ready()
    for(const i of a)await press('tile-'+i)
    assert.equal(await id('lasso-pull').isEnabled(),true)
    await press('lasso-pull')
  }
  try{
    await p.goto(base)
    await id('drop').waitFor({timeout:18000})
    await p.waitForFunction(k=>!!localStorage.getItem(k),key)
    await p.evaluate(([k,l])=>{
      const data=JSON.parse(localStorage.getItem(k))
      data.save.locale=l
      Object.assign(data.save.settings,{large:l!=='en',calm:l==='sr',reduced:l==='sr',sound:false,music:false})
      localStorage.setItem(k,JSON.stringify(data))
    },[key,locale])
    await p.reload()
    for(const k of ['size-plus','drop','tab-Play','pick-lasso','mode-endless']){
      if(await id('network-notice').isVisible())await press('network-notice')
      await id(k).waitFor()
      await (mobile?id(k).tap():id(k).click())
    }
    await id('workshop-start').waitFor()
    const before=await save()
    calls.length=0
    await press('workshop-start')
    const round=await open(),pulls=[]
    if(calm){
      await press('tile-0')
      await p.setViewportSize({width:568,height:234})
      await ready()
      assert.equal(await id('tile-0').getAttribute('aria-pressed'),'true')
      await press('lasso-drop')
    }
    for(const i of [2,0,3,1]){
      const set=round.groups[i].members
      await pull(set)
      pulls.push(set)
      await p.waitForFunction(n=>document.querySelector('[data-testid=workshop-count]')?.textContent===n+'/4',pulls.length)
      assert.equal(await id('workshop-why').innerText(),workshopExplanation(round,pulls,i))
      await ready()
      await check()
      if(i===2)await shot('catch')
    }
    await press('workshop-review')
    for(const [j,i] of [2,0,3,1].entries()){
      await press('workshop-page-'+j)
      assert.equal(await id('workshop-name').innerText(),round.groups[i].name)
      assert.equal(await id('workshop-reason').innerText(),workshopExplanation(round,pulls,i))
      for(const n of round.groups[i].members)assert.equal(await id('workshop-word-'+n).innerText(),round.words[n])
      await check()
    }
    await shot('book')
    await press('workshop-next')
    const next=await open()
    assert.equal(next.seed,round.seed+1)
    assert.ok(next.groups.every(g=>!round.groups.some(a=>g.id===a.id)))
    const partial=locale==='en'||locale==='bs'
    if(partial){
      await pull(next.groups[3].members)
      await id('workshop-why').waitFor()
    }
    for(const i of next.groups[1].members){
      await pull([...next.groups[0].members.slice(0,3),i])
      await p.locator('[data-testid=lasso-recall],[data-testid=workshop-review]').first().waitFor()
      assert.equal(await id('workshop-why').count(),0)
    }
    await press('workshop-review')
    await id('workshop-reason').waitFor()
    for(const g of next.groups)assert.ok(!(await id('workshop-book').innerText()).includes(g.name))
    const missed=[...next.groups[0].members.slice(0,3),next.groups[1].members[3]]
    for(const i of missed)assert.equal(await id('workshop-word-'+i).innerText(),next.words[i])
    if(partial){
      await press('workshop-page-0')
      assert.equal(await id('workshop-reason').innerText(),workshopExplanation(next,[next.groups[3].members],3))
      for(const g of next.groups.slice(0,3))assert.ok(!(await id('workshop-book').innerText()).includes(g.name))
    }
    await check()
    await press('workshop-retry')
    assert.deepEqual(await open(),next)
    if(calm)await p.setViewportSize({width,height})
    if(!mobile){
      for(const g of next.groups){
        await pull(g.members)
        await id('workshop-why').waitFor()
      }
      await press('workshop-review')
      await press('workshop-exit')
    }else await press('workshop-close')
    await id('workshop-start').waitFor()
    for(let visit=1;visit<=3;visit++){
      await press('workshop-start')
      const back=await open()
      assert.equal(back.seed,next.seed+visit)
      await press('workshop-close')
      await id('workshop-start').waitFor()
    }
    console.log(locale,'three returns continued from the retry board')
    assert.deepEqual(await save(),before)
    assert.deepEqual(calls.filter(op=>op!=='hello'),[])
    await p.goto(base+'?game=lasso&mode=endless&difficulty=easy&seed=109&locale='+locale)
    await id('tile-15').waitFor()
    await ready()
    assert.deepEqual(await labels(),lasso.generate(109,'easy',locale).words)
    await id(calm?'lasso-speed-rule':'lasso-worth').waitFor()
    assert.equal(await id('workshop').count(),0)
    assert.deepEqual(errors,[])
    console.log(locale,width,height,round.seed,'4 catches, review, next, loss, retry, exit, save and legacy passed')
  }catch(e){await shot('failure');console.error(locale,errors);throw e}
  finally{await ctx.close()}
 }
}finally{await browser.close()}
