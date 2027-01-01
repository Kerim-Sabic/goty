import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {dailySeed,seedFor,utcDate} from '../packages/game-core/common.ts'
import {createEndlessSpacing} from '../packages/game-core/endlessSpacing.ts'
import {perfect} from '../packages/game-core/perfect.ts'
import {lasso} from '../packages/game-core/lasso.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const browser=await chromium.launch()
try{
  const ctx=await browser.newContext({locale:'en',viewport:{width:390,height:844},hasTouch:true,
    isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(10000)
  const id=k=>p.getByTestId(k)
  const tap=async k=>{
    if(await id('network-notice').isVisible())await id('network-notice').tap()
    await id(k).tap()
  }
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  await p.goto(base)
  await id('drop').waitFor({timeout:20000})
  for(const k of ['size-plus','drop','tab-Play','pick-lasso'])await tap(k)
  const prior=await save()
  assert.equal(prior.locale,'en')
  // Use the normal launch path. Fix only the wall clock, with a fresh time per start.
  const anchor=Date.UTC(2027,0,1,12)
  const plan=createEndlessSpacing()
  const words=(seed,daily)=>lasso.generate(seed,daily?'medium':'easy','en',daily?'daily':'endless').words
  let nonce,changed=0
  for(let i=0;i<10;i++){
    const daily=i===3,time=anchor+i*30000
    await p.clock.setFixedTime(time)
    await tap('pick-lasso')
    await tap(daily?'mode-daily':'mode-endless')
    await tap('launch')
    await id('tile-15').waitFor()
    const board=await Promise.all(Array.from({length:16},(_,j)=>id('tile-'+j).getAttribute('aria-label')))
    if(i===0){
      // The introductory Scale capture can also advance the session counter.
      nonce=[0,1,2].find(n=>words(seedFor(time,n,'lasso'),false).every((w,j)=>w===board[j]))
      assert.notEqual(nonce,undefined,'first local seed')
    }
    const original=seedFor(time,nonce++,'lasso')
    const expected=daily?dailySeed('lasso',utcDate(time)):plan('lasso','en',original)
    assert.deepEqual(board,words(expected,daily),'board '+i)
    if(!daily&&expected!==original)changed++
    await id('lasso').getByRole('button',{name:'Back',exact:true}).tap()
    await id('arcade').waitFor()
  }
  assert.ok(changed>0)
  const headings={circle:'Chalk circle',stopwatch:'Stop at 7.00s',slice:'Cut in half',color:'Match the glaze',angle:'Copy the angle'}
  let different=0
  for(let i=10;i<19;i++){
    const time=anchor+i*30000
    await p.clock.setFixedTime(time)
    await tap('pick-perfect')
    await tap('mode-endless')
    await tap('launch')
    const seed=seedFor(time,nonce++,'perfect')
    const kind=value=>perfect.generate(value,'easy','en','endless').tests[0].kind
    const expected=kind(plan('perfect','en',seed))
    if(expected!==kind(seed))different++
    assert.equal(await id('perfect-heading').textContent(),headings[expected])
    await p.getByRole('button',{name:'Back',exact:true}).tap()
    await id('arcade').waitFor()
  }
  assert.ok(different>0)
  console.log('Perfect 9 first crafts matched,',different,'different from unspaced')
  const after=await save()
  for(const k of ['xp','rounds','scouts','history'])assert.deepEqual(after[k],prior[k],k)
  assert.equal(after.daily[utcDate(anchor)+'/lasso'],-1)
  assert.deepEqual(errors,[])
  console.log('Lasso 9 Endless + 1 interleaved Daily, 160 tile labels matched,',changed,'changed seeds, no quit rewards')
}finally{
  await browser.close()
}
