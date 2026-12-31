// End-to-end in a loopback export. Only locale, settings and the session clock are fixtures.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {generatePrecision,precisionEvaluation,precisionScore} from '../packages/game-core/precision.ts'
import {sliceOffset,canonicalCut} from '../packages/game-core/slicePresentation.ts'
import {precisionText} from '../src/PrecisionCopy.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const store='witlands.journey.2', dir='.cache/quality/lead/precision/'+new URL(base).port+(process.env.DAY?'-day':'')
const profiles=[[320,568,'sr',true,20],[390,844,'en',false,1194],[430,932,'bs',false,659],[820,1060,'hr',false,9]]
const filter=(k,f)=>!process.env[k]||process.env[k].split(',').includes(f)
const target={circle:'circle-pad',angle:'angle-pad',color:'color-target',stopwatch:'stopwatch-touch',slice:'slice-pad'}
await mkdir(dir,{recursive:true})

async function run(browser,[width,height,locale,calm,seed]) {
  const mobile=width<600, tag=browser.browserType().name()+'-'+locale
  const ctx=await browser.newContext({locale,timezoneId:process.env.DAY?'America/Los_Angeles':'Europe/Warsaw',viewport:{width,height},hasTouch:mobile,isMobile:mobile,
    reducedMotion:calm?'reduce':'no-preference',serviceWorkers:'block'})
  const page=await ctx.newPage(),requests=[],errors=[]
  page.setDefaultTimeout(7000)
  page.on('pageerror',e=>errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>{errors.push('unexpected socket');s.close()})
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin+'/'!==base){errors.push('external request');return route.abort()}
    if(req.method()==='POST')requests.push(url.pathname==='/_play'?req.postDataJSON()?.op:url.pathname)
    return route.continue()
  })
  const id=k=>page.getByTestId(k), press=k=>mobile?id(k).tap():id(k).click()
  const key=k=>page.keyboard.press(k)
  const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,store)
  const rendered=()=>page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
  })
  const shot=async k=>{await rendered();await page.screenshot({path:dir+'/'+tag+'-'+k+'.png'})}
  const clock=n=>page.clock.setFixedTime(new Date(418*2**32+n))
  const centerHit=async k=>{
    const hit=await id(k).evaluate(el=>{
      const a=el.getBoundingClientRect(),x=(a.left+a.right)/2,y=(a.top+a.bottom)/2
      return {hit:el.contains(document.elementFromPoint(x,y)),left:a.left,top:a.top,right:a.right,bottom:a.bottom}
    })
    assert.ok(hit.hit&&hit.left>=-.1&&hit.right<=width+.1&&hit.top>=-.1&&hit.bottom<=height+.1,k+' '+JSON.stringify(hit))
  }
  const board=generatePrecision(seed,calm)
  const clickCTA=async()=>{
    if(mobile)await press('perfect-cta')
    else {await id('perfect-cta').focus();await key('Enter')}
  }
  const attempt=async (t,retry=false)=>{
    const role=t.kind, prefix=(retry?'retry-':'')+role
    const field=id(target[role])
    await field.waitFor()
    await id('perfect-craft-score').waitFor({state:'hidden'})
    await shot(prefix)
    const hint=await id('precision-rule').innerText()
    assert.equal(hint,precisionText(locale,retry?'original':'weight'))
    await centerHit(target[role])
    if(role==='angle'){
      const rect=await id('precision-rule').boundingBox()
      const upper=await id('angle-ref').boundingBox(),lower=await id('angle-dec').boundingBox()
      const tips=await id('perfect-feedback').boundingBox()
      const clear=Math.min(upper.y-rect.y-rect.height,tips.y-lower.y-lower.height)
      console.log(tag,'angle clearance',clear)
      assert.ok(clear>=2,'angle clipped by rule or feedback')
      for(const key of ['angle-ref','angle-inc','angle-dec'])await centerHit(key)
    }
    let expected,delta=0
    if(role==='color'){
      await clickCTA()
      await id('color-mix').waitFor()
      const start=t.start
      for(const [k,channel] of [['hue','h'],['sat','s'],['light','l']]){
        const slider=id('slider-'+k)
        await centerHit('slider-'+k)
        assert.equal(Number(await slider.getAttribute('aria-valuenow')),start[channel])
        const min=Number(await slider.getAttribute('aria-valuemin')),max=Number(await slider.getAttribute('aria-valuemax'))
        const rect=await slider.boundingBox()
        const x=rect.width*(t.target[channel]-min)/(max-min)
        if(mobile)await slider.tap({position:{x,y:rect.height/2}})
        else await slider.click({position:{x,y:rect.height/2}})
        await rendered()
        const after=Number(await slider.getAttribute('aria-valuenow'))
        console.log(tag,'pigment',channel,start[channel],after,t.target[channel])
        assert.ok(Math.abs(after-t.target[channel])<=Math.ceil((max-min)/rect.width)+1,tag+' '+k+' did not reach target')
      }
      await shot(prefix+'-mix')
      const guess={}
      for(const [k,channel] of [['hue','h'],['sat','s'],['light','l']])guess[channel]=Number(await id('slider-'+k).getAttribute('aria-valuenow'))
      expected=precisionEvaluation(t,{kind:'color',guess}).score
      await clickCTA()
    }
    if(role==='angle'){
      assert.equal(Number(await field.getAttribute('aria-valuenow')),t.startDeg)
      await field.focus()
      if(retry) {
        const d=t.targetDeg-t.startDeg
        for(let i=0;i<Math.abs(d);i++)await key(d>0?'ArrowRight':'ArrowLeft')
      }else await key('ArrowRight')
      await rendered()
      const angleDeg=Number(await field.getAttribute('aria-valuenow'))
      expected=precisionEvaluation(t,{kind:role,angleDeg}).score
      await clickCTA()
    }
    const before=(role==='circle'||role==='slice')?await field.boundingBox():null
    if(role==='circle'||role==='slice'){
      const b=await field.boundingBox()
      const at=(x,y,n=1)=>page.mouse.move(b.x+x*b.width,b.y+y*b.height,{steps:n})
      if(role==='circle'){
        console.log(tag,prefix,'guide radius',Number((t.targetRadius*b.width).toFixed(2)))
        const {x,y}=t.guideCenter,r=t.targetRadius
        await at(x+r,y)
        await page.mouse.down()
        for(let j=1;j<=65;j++)await at(x+r*Math.cos(j*Math.PI*2/65),y+r*Math.sin(j*Math.PI*2/65))
        await page.mouse.up()
      }else{
        const off=sliceOffset(t,board.source)
        const ys=t.vertices.map(v=>v.y+off.y),y=(Math.max(...ys)+Math.min(...ys))/2
        if(!mobile){
          await field.focus()
          await key('Space')
          await key('Escape')
          assert.equal(await id('perfect-craft-score').count(),0)
          const n=Math.round((y-.5)/.05)
          for(let i=0;i<4;i++)await key('ArrowLeft')
          for(let i=0;i<Math.abs(n);i++)await key(n>0?'ArrowDown':'ArrowUp')
          await key('Space')
          for(let i=0;i<20;i++)await key('ArrowRight')
          await key('Space')
          expected=precisionEvaluation(t,canonicalCut({x:0,y:.5+.05*n},{x:1,y:.5+.05*n},off)).score
          delta=1
        }else{
          await at(.01,y);await page.mouse.down();await at(.99,y,14);await page.mouse.up()
          expected=precisionEvaluation(t,canonicalCut({x:.01,y},{x:.99,y},off)).score
          delta=5
        }
      }
    }
    if(role==='stopwatch'){
      const goal=(t.targetMs/1000).toFixed(2).replace('.',locale==='en'?'.':',')+'s'
      const text=await page.locator('body').innerText()
      assert.ok(text.includes(goal),text)
      assert.ok(t.targetMs===7000||!text.includes(locale==='en'?'7.00s':'7,00s'))
      await clickCTA()
      await page.waitForFunction(()=>document.querySelector('[data-testid="stopwatch-readout"]')?.textContent.includes('•'))
      await shot(prefix+'-hidden')
      assert.ok((await page.locator('body').innerText()).includes(goal))
      await clickCTA()
    }
    await id('perfect-craft-score').waitFor()
    await centerHit('perfect-cta')
    if(role==='circle'||role==='slice'){
      const box=await field.boundingBox()
      assert.ok(Math.abs(box.width-before.width)<1,'moving drawing board')
    }
    const score=Number(await id('perfect-craft-score').innerText())
    if(role==='stopwatch'){
      const stoppedMs=Math.round(Number((await id('stopwatch-readout').innerText()).replace(',','.'))*1000)
      expected=precisionEvaluation(t,{kind:role,stoppedMs}).score
      delta=2
    }
    if(expected!==undefined)assert.ok(Math.abs(score-expected)<=delta,[tag,prefix,score,expected].join(' '))
    else assert.ok(score>=85,tag+' traced '+score)
    await shot(prefix+'-mark')
    await clickCTA()
    return score
  }

  try{
    await page.goto(base)
    await id('drop').waitFor()
    await page.waitForFunction(k=>!!localStorage.getItem(k),store)
    await page.evaluate(([key,locale,calm])=>{
      const j=JSON.parse(localStorage.getItem(key))
      j.save.locale=locale
      Object.assign(j.save.settings,{large:locale!=='en',calm,reduced:calm,sound:false,music:false})
      localStorage.setItem(key,JSON.stringify(j))
    },[store,locale,calm])
    await clock(seed)
    await page.reload()
    await press('drop')
    await press('tab-Play')
    await press('pick-perfect')
    for(const name of ['daily','duel','war']){
      await press('mode-'+name)
      assert.equal(await id('precision-entry').count(),0)
    }
    await press('mode-endless')
    await id('precision-entry').waitFor()
    await shot('entry')
    await centerHit('precision-entry')
    const original=await save()
    requests.length=0
    await clock(seed)
    await press('precision-entry')
    const marks=[]
    for(const t of board.tests)marks.push(await attempt(t))
    await id('precision-review').waitFor()
    const total=precisionScore(...marks),weak=marks.indexOf(Math.min(...marks))
    assert.equal(await id('precision-score').innerText(),total+'/100')
    for(const [i,n] of marks.entries())assert.equal(await id('precision-mark-'+i).innerText(),String(n))
    await shot('review')
    await centerHit('precision-again')
    await id('precision-retry').scrollIntoViewIfNeeded()
    await press('precision-retry')
    const updated=await attempt(board.tests[weak],true)
    if(board.tests[weak].kind==='angle'){
      assert.equal(updated,100)
      assert.notEqual(updated,marks[weak])
    }
    await id('precision-latest').waitFor()
    await shot('last')
    assert.ok((await id('precision-latest').innerText()).includes(updated+'/100'))
    assert.equal(await id('precision-score').innerText(),total+'/100')
    for(const [i,n] of marks.entries())assert.equal(await id('precision-mark-'+i).innerText(),String(n))
    await clock(seed+1)
    await press('precision-again')
    await id('precision-practice').waitFor()
    await id(target[generatePrecision(seed+1,calm).tests[0].kind]).waitFor()
    assert.equal(await id('precision-mark-0').count(),0)
    await press('precision-exit')
    await id('precision-entry').waitFor()
    assert.deepEqual(await save(),original)
    assert.deepEqual(requests.filter(op=>!['hello','daily.status','look.set','world.state'].includes(op)),[])
    assert.deepEqual(errors,[])
    console.log(tag,'PASS',marks,'score',total,'retried',board.tests[weak].kind,updated,'save identical')
  }catch(e){
    await page.screenshot({path:dir+'/'+tag+'-failure.png'}).catch(()=>{})
    console.error(tag,'failed',errors.slice(0,2),e.message.slice(0,360))
    throw e
  }finally{await ctx.close()}
}
for(const engine of [chromium,webkit])if(filter('ENGINES',engine.name())){
  const browser=await engine.launch()
  try{for(const spec of profiles)if(filter('LANGS',spec[2]))await run(browser,spec)}
  finally{await browser.close()}
}
