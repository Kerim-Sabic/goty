import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {init,reward} from '../packages/game-core/progress.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {replayScale} from '../packages/game-core/scaleRevision.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8553/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const out='.cache/quality/mesa/reward-short/'+new URL(base).port+'/'
const storage='witlands.journey.2'
await mkdir(out,{recursive:true})

// Only the pre-round local progression is synthetic. No tickets or guest data are seeded.
function fixture(locale){
  let s={...init(locale),started:true,chosen:true}
  Object.assign(s.settings,{large:locale==='sr',sound:false,haptics:false,music:false})
  for(const [game,count] of [['perfect',5],['line',4],['scale',2]])
    for(let seed=1;seed<=count;seed++)
      s=reward(s,{game,seed,mode:'endless',day:'2026-12-30',ms:2500,score:40})
  assert.deepEqual(earnedCollections(s),[])
  return s
}

// Include the nested Results scroller. A visible outer rectangle alone can be misleading.
function bounds(el){
  const r=el.getBoundingClientRect()
  let l=0,t=0,b=innerHeight,h=innerWidth
  const scroll=[]
  for(let e=el.parentElement;e;e=e.parentElement){
    const v=e.getBoundingClientRect(),s=getComputedStyle(e)
    if(s.overflowX!=='visible'){l=Math.max(l,v.left);h=Math.min(h,v.right)}
    if(s.overflowY!=='visible'){
      t=Math.max(t,v.top);b=Math.min(b,v.bottom)
      if(e.scrollHeight>e.clientHeight+1)scroll.push([e.scrollTop,e.scrollHeight-e.clientHeight])
    }
  }
  const point=[r.x+r.width/2,r.y+r.height/2]
  return {rect:[r.x,r.y,r.width,r.height].map(Math.round),point,scroll,
    fits:r.left>=l-1&&r.top>=t-1&&r.right<=h+1&&r.bottom<=b+1,
    height:Math.round(Math.max(0,Math.min(b,r.bottom)-Math.max(t,r.top))),
    hit:el.contains(document.elementFromPoint(...point)),size:r.width>=43.5&&r.height>=43.5}
}

async function run(browser,locale){
  const sr=locale==='sr',tag=browser.browserType().name()+'-'+locale
  const ctx=await browser.newContext({viewport:sr?{width:568,height:234}:{width:844,height:390},
    isMobile:true,hasTouch:true,locale,serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  p.setDefaultTimeout(9000)
  const row={tag,views:{},issues:[],hello:0}
  const starts=[],ends=[]
  let guest,stage='boot'
  const state=()=>p.evaluate(k=>{
    const j=JSON.parse(localStorage.getItem(k))
    return {save:j.save,scouts:j.solo.players.traveller.scouts,key:j.lastSettlement,pending:j.unconfirmed?.length??0}
  },storage)
  const paint=()=>p.evaluate(async()=>{
    await document.fonts.ready
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
  })
  const shot=label=>p.screenshot({path:out+tag+'-'+label+'.png'})
  async function inspect(label,...keys){
    stage=label
    await id(keys[0]).waitFor()
    await paint()
    const view=row.views[label]={}
    for(const k of keys){
      const m=view[k]=await id(k).evaluate(bounds)
      const button=!['result-score','result-stats','outfit-total','recover-finish','play-rule'].includes(k)
      // A readable collection count can direct guests to a scrollable list.
      // Both individual buttons still have to pass the actual tap test.
      if(k.startsWith('outfit-earned-'))continue
      if(!m.fits||button&&(!m.hit||!m.size))row.issues.push(label+' '+k)
    }
    if(label==='results'){
      const awards=Object.keys(view).filter(k=>k.startsWith('outfit-earned-'))
      if(awards.every(k=>view[k].fits&&view[k].hit)||view['outfit-total']?.fits)
        row.issues=row.issues.filter(s=>s!=='results outfit-total')
    }
    await shot(label)
  }
  async function tap(k){
    stage=k
    const el=id(k)
    await el.waitFor()
    await paint()
    let m=await el.evaluate(bounds)
    if(!m.fits||!m.hit){
      await el.evaluate(node=>{
        for(let e=node.parentElement;e;e=e.parentElement){
          if(!['auto','scroll'].includes(getComputedStyle(e).overflowY))continue
          const r=node.getBoundingClientRect(),v=e.getBoundingClientRect()
          e.scrollTop+=r.y+r.height/2-v.y-v.height/2
        }
      })
      await paint()
      m=await el.evaluate(bounds)
      row.views['scroll-'+k]=m
      await shot('scroll-'+k)
    }
    assert(m.hit&&m.size&&m.fits)
    await p.touchscreen.tap(...m.point)
  }
  async function boot(reload){
    const [res]=await Promise.all([
      p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),
      reload?p.reload():p.goto(base)
    ])
    const body=await res.json()
    assert(body.ok)
    return body.games.scale
  }
  try{
    await ctx.routeWebSocket('**/*',s=>s.close())
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.origin+'/'!==base)return route.abort()
      if(req.method()==='GET')return route.continue()
      if(req.method()!=='POST'||url.pathname!=='/_play')return route.abort()
      const ask=req.postDataJSON(),op=ask.op
      if(['daily.status','look.set','sync'].includes(op))return route.continue()
      if(!['hello','round.start','round.finish'].includes(op))return route.abort()
      const response=await route.fetch({maxRedirects:0,maxRetries:0})
      const body=await response.json()
      if(op==='hello'){
        if(!body.user||guest&&guest!==body.user)row.identityError=true
        guest=body.user
        row.hello++
      }else if(op==='round.start')starts.push(body.ticket)
      else{
        ends.push({ask,body})
        if(ends.length===1&&response.status()===200&&body.ok)return route.abort('connectionreset')
      }
      return route.fulfill({response})
    })
    await boot(false)
    await p.waitForFunction(k=>!!localStorage.getItem(k),storage)
    await p.evaluate(([k,s])=>{
      const j=JSON.parse(localStorage.getItem(k))
      j.save=s
      j.solo.players.traveller.scouts=s.scouts
      localStorage.setItem(k,JSON.stringify(j))
    },[storage,fixture(locale)])
    await boot(true)
    for(const k of ['tab-Play','pick-scale','mode-daily','launch'])await tap(k)
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    const before=await state(),s=before.save,t=starts[0]
    assert(s.rounds===11&&t.key&&t.locale===locale&&t.id==='scale'&&t.mode==='daily')
    await tap('size-plus')
    await tap('drop')
    await inspect('lost','retry-finish','finish-later')
    const first=ends[0]
    assert(first.ask.key===t.key&&first.body.ok&&!first.body.repeat)
    const replay=replayScale(t,first.ask.moves,first.body.elapsedMs)
    assert(replay.ok&&replay.score===first.body.score)
    const unpaid=async()=>{
      assert.equal(ends.length,1)
      assert.deepEqual(await state(),{...before,pending:1})
    }
    await unpaid()
    const daily=await boot(true)
    assert(daily.state==='done'&&daily.score===replay.score)
    await inspect('recover','recover-finish','retry-finish','finish-later')
    await tap('finish-later')
    await inspect('play','resume-finish','play-rule','launch','tab-Map')
    await tap('resume-finish')
    await inspect('resume','retry-finish','finish-later')
    await unpaid()
    await tap('retry-finish')
    await id('results').waitFor()
    const {ask,body}=ends[1]
    assert(ask.key===t.key&&body.ok&&body.repeat&&body.score===replay.score)
    assert.deepEqual(ask.moves,first.ask.moves)
    const paid=await state(),a=paid.save
    assert.equal(a.daily[body.daily.day+'/scale'],body.score)
    assert.equal(a.stats.scale.count,s.stats.scale.count+1)
    assert(paid.key===t.key&&!paid.pending&&paid.scouts===before.scouts+1&&a.scouts===s.scouts+1)
    assert(a.rounds===12&&a.history[0].seed===t.seed&&a.history[0].score===body.score)
    assert.deepEqual(a.history.slice(1),s.history)
    assert.deepEqual(earnedCollections(a),[3,4])
    row.reward={xp:a.xp-s.xp,scouts:a.scouts-s.scouts,rounds:a.rounds}
    assert.equal(row.reward.xp,10+Math.ceil(body.score*.6))
    const awards=['outfit-earned-3','outfit-earned-4']
    await p.waitForFunction(n=>document.querySelector('[data-testid=result-score]')?.textContent===String(n),body.score)
    await inspect('results','result-score','result-stats','outfit-total',...awards,'share','retry','result-return')
    assert((await id('result-stats').innerText()).includes('+'+row.reward.xp))
    assert((await id('outfit-total').innerText()).includes('2'))
    assert.equal(await p.locator('[data-testid^="outfit-earned-"]').count(),2)
    for(const i of [3,4]){
      await tap('outfit-earned-'+i)
      await id('petal-equip').waitFor()
      assert.equal(await id(collections[i].id).getAttribute('aria-pressed'),'true')
      await tap('petal-back')
      await inspect('return-'+i,'result-score',...awards,'result-return')
      assert.deepEqual(await state(),paid)
    }
    await tap('result-return')
    await id('map').waitFor()
    await id('plotNext').waitFor()
    await boot(true)
    await tap('tab-Play')
    await id('launch').waitFor()
    assert.equal(await id('resume-finish').count(),0)
    assert.deepEqual(await state(),paid)
    assert(!row.identityError&&row.hello>=4&&starts.length===1&&ends.length===2)
  }catch(e){
    row.error=stage+' '+e.name
    if(await id('results').count())await shot('error')
  }finally{
    await ctx.close()
    await writeFile(out+tag+'.json',JSON.stringify(row,null,2))
    console.log(tag,row.error??row.reward,row.issues)
    if(row.error||process.argv.includes('--strict')&&row.issues.length)process.exitCode=1
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{for(const lang of ['sr','en'])await run(browser,lang)}
  finally{await browser.close()}
}
