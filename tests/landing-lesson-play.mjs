// One engine per run. No injected saves, clock, answers or server responses.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {touchdown,touchdownPlace,greatCircleKm,project,unproject,wrap} from '../packages/game-core/touchdown.ts'

const before=process.argv.includes('--before')
const port=process.argv.slice(2).find(s=>!s.startsWith('--'))??(before?'8577':'8585')
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'numeric loopback port required')
const base='http://127.0.0.1:'+port+'/'
const engine=process.argv.includes('--webkit')?'webkit':'chromium'
const dir='.cache/quality/nabke/landing/'+port+'/'+engine+(before?'-before':'')
const key='witlands.journey.2',action='touchdown-action'
const reports=[]
const words={
  en:['Practice','closer','farther','Same distance'],
  bs:['Vježba','bliže','dalje','Ista udaljenost'],
  hr:['Vježba','bliže','dalje','Ista udaljenost'],
  sr:['Вежба','ближе','даље','Иста удаљеност']
}

async function run(browser,tag,width,height,locale,mode='endless'){
  const connected=tag==='guest'
  const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,
    deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:tag==='rotate'?'no-preference':'reduce'})
  const p=await ctx.newPage(), errors=[], starts=[],finishes=[]
  p.setDefaultTimeout(10500)
  p.on('pageerror',e=>errors.push(e.name))
  await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
  await ctx.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url())
    if(url.origin+'/'!==base){errors.push('external');return r.abort()}
    if(req.method()==='GET')return r.continue()
    if(req.method()!=='POST'||url.pathname!=='/_play'){errors.push('write');return r.abort()}
    const ask=req.postDataJSON()
    if(!connected){
      if(ask.op!=='hello')errors.push('unexpected challenge op')
      return r.abort()
    }
    if(['hello','daily.status','sync','look.set'].includes(ask.op))return r.continue()
    if(!['round.start','round.finish'].includes(ask.op)){errors.push('unexpected op');return r.abort()}
    const response=await r.fetch({maxRedirects:0,maxRetries:0})
    const result=await response.json()
    if(!result.ok)errors.push('server rejected')
    if(ask.op==='round.start')starts.push(result.ticket)
    else finishes.push({moves:ask.moves,result})
    return r.fulfill({response})
  })
  const id=n=>p.getByTestId(n),tap=n=>id(n).tap()
  const number=async n=>parseInt(await id(n).innerText(),10)
  const save=()=>p.evaluate(k=>{
    const j=JSON.parse(localStorage.getItem(k))
    if(!j)return null
    const {xp,scouts,rounds,history,settings}=j.save
    return {xp,scouts,rounds,history,calm:settings.calm,pending:j.unconfirmed?.length??0}
  },key)
  const settle=()=>p.evaluate(async()=>{
    await document.fonts.ready
    for(let n=0;n<6;n++)await new Promise(requestAnimationFrame)
  })
  const shot=async stage=>{
    await settle()
    await p.screenshot({path:dir+'/'+tag+'-'+stage+'.png'})
  }
  async function check(n,button=false){
    const state=await id(n).evaluate(el=>{
      const {x,y,width:w,height:h}=el.getBoundingClientRect()
      return {x,y,w,h,fits:x>=-1&&y>=-1&&x+w<=innerWidth+1&&y+h<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1,
        hit:el.contains(document.elementFromPoint(x+w/2,y+h/2)),label:el.getAttribute('aria-label')}
    })
    assert(state.fits,tag+' '+n+' clipped '+JSON.stringify(state))
    if(button)assert(state.hit&&state.w>=44&&state.h>=44&&state.label,tag+' '+n+' target')
    return state
  }
  async function drop(){
    await check(action,true)
    await tap(action)
    if(connected)await tap(action) // Calm requires an explicit landing
    await id('distance').filter({hasText:/\d/}).waitFor()
    await p.waitForFunction(()=>[...document.images].some(i=>i.src.includes('/flag.')&&i.naturalWidth))
    await settle()
  }
  async function globe(){
    const g=await id('globe').boundingBox(),top=g.width<width?0:height<655?107:height<750?122:151
    return {x:g.x+g.width/2,y:g.y+(g.height+top)/2,r:Math.min(g.width*.453,(g.height-top)*.455,280)}
  }
  try{
    let round
    if(connected){
      await p.goto(base)
      await tap('drop')
      await id('plotNext').waitFor()
      if(await id('network-notice').isVisible())await tap('network-notice')
      await p.getByRole('button',{name:'Settings',exact:true}).first().tap()
      await tap('toggle-calm')
      await tap('back-map')
      for(const n of ['tab-Play','pick-touchdown','mode-endless','launch'])await tap(n)
      await id(action).waitFor()
      const [t]=starts
      assert(t?.id==='touchdown'&&t.mode==='endless'&&t.locale===locale&&starts.length===1)
      round=touchdown.generate(t.seed,t.difficulty,t.locale,t.mode)
    }else{
      await p.goto(base+'?game=touchdown&locale='+locale+'&large=1&mode='+mode+'&seed=3&difficulty=medium')
      round=touchdown.generate(3,'medium',locale,mode)
    }
    await p.locator('[data-testid=touchdown-action]:not([aria-disabled=true])').waitFor()
    await settle()
    const prior=await save()
    if(connected)assert(prior.calm&&prior.rounds===1)
    const initial=await id('coordinates').innerText()
    assert.equal(await id('touchdown-city').innerText(),touchdownPlace(round).names[locale])
    assert.equal(await id('landing-practice').count(),0)
    const first={...round.start}
    const turns=tag==='far'?30:tag==='rotate'||tag==='away'?2:0
    for(let n=0;n<turns;n++){
      await p.keyboard.press('ArrowRight')
      first.lon=wrap(first.lon+6)
    }
    if(turns)await tap('zoom-in')
    await drop()
    const score=touchdown.score({round,moves:first,elapsedMs:2500})
    const km=Math.round(greatCircleKm(first,touchdownPlace(round)))
    assert.equal(await number('distance'),km)
    assert.equal(await number('touchdown-score'),score)
    assert(score<100)
    const row={tag,locale,mode,km,score}
    if(mode!=='endless'||before){
      assert.equal(await id('landing-practice').count(),0)
      if(mode==='endless')await shot('original')
    }else{
      const [practice,closer,farther,same]=words[locale]
      assert.equal((await check('landing-practice',true)).label,practice)
      if(tag==='rotate'||connected)await shot('original')
      await tap('landing-practice')
      await id('landing-first').waitFor()
      await shot('memory')
      assert.equal(await id('coordinates').innerText(),initial)
      assert.equal(await number('landing-first'),km)
      assert.equal(await id('distance').count(),0)
      assert.equal(await p.locator('img[src*="/flag."]').count(),0)
      await check('landing-memory')
      await check('landing-first')
      await check(action,true)
      assert.equal(await id('zoom-out').getAttribute('aria-disabled'),'true')
      const original=project(round.start,first),{x,y,r}=await globe()
      if(original.z<=0)assert.equal(await id('landing-ghost').count(),0)
      else{
        const ring=await id('landing-ghost').boundingBox()
        const err=Math.hypot(ring.x+ring.width/2-x-r*original.x,ring.y+ring.height/2-y-r*original.y)
        assert(err<1,'first pin projection')
        row.errorPx=+err.toFixed(3)
      }
      if(tag==='back'){
        await p.keyboard.press('ArrowDown')
        await tap('touchdown-back')
        await id('distance').filter({hasText:/\d/}).waitFor()
        assert.equal(await number('distance'),km)
        assert.equal(await id('landing-memory').count(),0)
      }else{
        let second={...round.start}
        if(tag==='rotate'||connected){
          if(tag==='rotate'){
            await p.setViewportSize({width:568,height:234})
            await p.waitForFunction(()=>document.querySelector('[data-testid="globe"]').clientHeight===234)
            await settle()
            assert.equal(await id('coordinates').innerText(),initial)
            await tap('zoom-in')
            await tap('zoom-out')
            await shot('rotated')
          }
          // Aim using the city already revealed on the first landing. Only the
          // unsubmitted practice tap consults its position.
          const lens=await globe(),v=project(round.start,touchdownPlace(round))
          const tx=Math.round(lens.x+v.x*lens.r+4),ty=Math.round(lens.y+v.y*lens.r)
          second=unproject(round.start,(tx-lens.x)/lens.r,(ty-lens.y)/lens.r)
          await p.touchscreen.tap(tx,ty)
        }else if(tag==='away'){
          await p.keyboard.press('ArrowUp')
          second.lat+=6
        }
        await drop()
        await shot('comparison')
        await check('landing-comparison')
        await check('landing-delta')
        assert.equal(await id('landing-ghost').count(),0)
        const expected=Math.round(greatCircleKm(second,touchdownPlace(round)))
        const actual=await number('distance')
        assert(Math.abs(actual-expected)<=1,tag+' practice distance '+actual+' vs '+expected)
        const delta=km-actual
        const label=await id('landing-delta').innerText()
        assert.equal(label,delta?Math.abs(delta)+(locale==='sr'?' км ':' km ')+(delta>0?closer:farther):same)
        if(tag==='away')assert(delta<0)
        else if(tag==='tie')assert.equal(delta,0)
        else assert(delta>0)
        row.practiceKm=actual
        row.delta=delta
      }
      assert.equal(await id('landing-practice').count(),0)
      assert.equal(await number('touchdown-score'),score)
    }
    assert.deepEqual(await save(),prior)
    assert.equal(finishes.length,0)
    await check(action,true)
    if(connected){
      await tap(action)
      await id('results').waitFor()
      await p.waitForFunction(n=>document.querySelector('[data-testid="result-score"]')?.textContent===String(n),score)
      await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.rounds===2,key)
      const after=await save()
      assert.equal(starts.length,1)
      assert.equal(finishes.length,1)
      const [{moves,result}]=finishes
      assert.deepEqual(moves,first)
      assert(result.ok&&!result.repeat&&result.score===score)
      assert.equal(after.pending,0)
      assert.equal(after.xp-prior.xp,10+Math.ceil(score*.6))
      assert.equal(after.scouts-prior.scouts,1)
      assert.equal(after.history.length,prior.history.length+1)
      const [h]=after.history
      assert(h.game==='touchdown'&&h.mode==='endless'&&h.seed===round.seed&&h.score===score&&h.ms===result.elapsedMs)
      await shot('result')
      Object.assign(row,{tickets:starts.length,finishes:finishes.length,rounds:after.rounds,xp:after.xp-prior.xp,scouts:after.scouts-prior.scouts})
    }
    assert.deepEqual(errors,[])
    reports.push(row)
    console.log('PASS',JSON.stringify(row))
  }catch(e){
    await p.screenshot({path:dir+'/'+tag+'-failure.png'}).catch(()=>{})
    console.error('Failed',tag,errors)
    throw e
  }finally{await ctx.close()}
}

await mkdir(dir,{recursive:true})
const browser=await (engine==='webkit'?webkit:chromium).launch()
try{
  for(const scenario of [
    ['guest',390,844,'en'],['far',568,234,'sr'],['rotate',320,568,'sr'],
    ['away',568,234,'bs'],['tie',320,568,'hr'],['back',390,844,'en'],
    ...['daily','duel','war'].map(mode=>[mode,320,568,'sr',mode])
  ])await run(browser,...scenario)
  assert.equal(reports.length,9)
  await writeFile(dir+'/summary.json',JSON.stringify({engine,before,reports},null,2)+'\n')
  console.log(engine,port,reports.length+'/9 complete',dir)
}finally{await browser.close()}
