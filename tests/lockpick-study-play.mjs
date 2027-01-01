import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import bank from '../content/lockpick/words.json' with {type:'json'}
import {lockpick,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const engine=process.env.WORD_BROWSER??'chromium'
assert(['chromium','webkit'].includes(engine))
const dir='.cache/quality/cipher/openings/'+new URL(base).port+'/'+engine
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
const pool=bank[locale].medium
  const round=lockpick.generate(0,'medium',locale)
  const marks=(word,letters)=>lockpickView({...round,secrets:[word]},[letters]).locks[0].marks.join()
  const read=async prefix=>p.locator('[data-testid^="'+prefix+'"]').evaluateAll(ds=>ds.map(d=>d.getAttribute('aria-label')))
  const letters=ds=>ds.map(d=>d.split(': ')[1].split(',')[0].toLowerCase())
  const decode=ds=>ds.map(d=>{
    const m=d.split(', ')[1]
    if(['locked','zaključano','закључано'].includes(m))return 'lock'
    if(['rattles','zvecka','звецка'].includes(m))return 'rattle'
    assert.ok(['not in the lock','nije u bravi','није у брави','extra copy','višak','вишак'].includes(m),d)
    return 'none'
  })
  const check=async()=>{
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
    const bad=await id('lockpick-study').evaluate(root=>{
      const issues=[]
      for(const e of root.querySelectorAll('[data-testid^=opening-],[role=button],[data-testid^=dial-]')){
        const b=e.getBoundingClientRect()
        if(!b.width||!b.height)continue
        if(b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5||
          (!e.childElementCount&&(e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1)))
          issues.push([e.dataset.testid,b.x,b.y,b.width,b.height])
      }
      return issues
    })
    assert.deepEqual(bad,[])
    for(const k of ['lockpick-worth','lockpick-score','results','result-stats'])assert.equal(await id(k).count(),0)
  }
  async function run(pick,lose){
    await id('opening-pick-0').waitFor()
    await check()
    const offers=[]
    for(const i of [0,1]){
      const labels=await read('opening-dial-'+i+'-')
      assert.equal(labels.length,5)
      assert.ok(labels.every(x=>!x.includes(',')))
      const probe=letters(labels)
      assert.ok(!pool.includes(probe.join('')))
      offers.push(probe)
    }
    if(!lose)await shot('choose')
    await press('opening-pick-'+pick)
    let candidates=pool,guess=offers[pick],feedback
    const guesses=[]
    for(let turn=1;turn<=6;turn++){
      await p.waitForFunction(n=>document.querySelector('[data-testid=opening-turn]')?.textContent===n+'/6'&&
        document.querySelector('[data-testid=lockpick-review],[data-testid=lockpick-continue]'),turn)
      guesses.push(guess)
      const labels=await read('dial-0-')
      assert.deepEqual(letters(labels),guess)
      feedback=decode(labels)
      candidates=candidates.filter(word=>marks(word,guess)===feedback.join())
      assert.ok(candidates.length)
      assert.equal(await id('opening-result-0').count(),0)
      if(turn===1){
        if(calm&&!lose)await p.setViewportSize({width,height})
        await check()
        if(!lose)await shot('committed')
        await press('lockpick-review')
        assert.ok((await id('lockpick-status').innerText()).includes('1/1'))
        await press('lockpick-review')
      }
      if(await id('lockpick-continue').count())break
      const cost=probe=>{
        const outcomes=candidates.map(w=>marks(w,probe))
        return outcomes.reduce((s,m)=>s+outcomes.filter(x=>x===m).length,0)
      }
      const next=lose?offers[pick]:candidates.map(w=>lockpickLetters(w,locale)).sort((a,b)=>cost(a)-cost(b))[0]
      for(let i=0;i<5;i++)if(feedback[i]!=='lock'){
        if(mobile)await press('key-'+next[i])
        else await p.keyboard.press(next[i])
      }
      assert.ok(await id('lockpick-try').isEnabled())
      if(mobile)await press('lockpick-try')
      else await p.keyboard.press('Enter')
      guess=next
    }
    assert.equal(feedback.every(m=>m==='lock'),!lose)
    if(lose)assert.equal(guesses.length,6)
    await check()
    if(calm&&!lose)await p.setViewportSize({width:568,height:234})
    await press('lockpick-continue')
    await id('opening-result-1').waitFor()
    await check()
    const solution=(await id('opening-title').innerText()).toLowerCase()
    assert.ok(candidates.includes(solution))
    assert.ok(lockpickView({...round,secrets:[solution]},guesses).over)
    for(const [i,probe] of offers.entries()){
      const labels=await read('opening-dial-'+i+'-')
      assert.deepEqual(letters(labels),probe)
      const expected=marks(solution,probe)
      assert.equal(decode(labels).join(),expected)
      const remaining=pool.filter(w=>marks(w,probe)===expected).length
      assert.ok((await id('opening-detail-'+i).innerText()).endsWith('· '+remaining))
    }
    assert.ok((await id('opening-lesson').innerText()).trim())
    if(!lose)await shot('comparison')
    console.log(locale,lose?'loss':'solved',guesses.length,'both independent rows and counts matched')
    return offers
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
    for(const k of ['size-plus','drop','tab-Play','pick-lockpick','mode-endless']){
      if(await id('network-notice').isVisible())await press('network-notice')
      await id(k).waitFor()
      await (mobile?id(k).tap():id(k).click())
    }
    await id('play-openings').waitFor()
    const before=await save()
    calls.length=0
    await press('play-openings')
    await id('lockpick-study').waitFor()
    if(calm)await p.setViewportSize({width:568,height:234})
    const first=await run(0,false)
    await press('opening-next')
    if(calm)await p.setViewportSize({width,height})
    const second=await run(1,true)
    assert.ok(first.every(a=>second.every(b=>a.join()!==b.join())))
    await press('opening-exit')
    await id('play-openings').waitFor()
    const pair=offers=>offers.map(letters=>letters.join('')).sort().join('/')
    const seen=new Set([pair(first),pair(second)])
    for(let i=2;i<8;i++){
      await press('play-openings')
      await id('opening-pick-0').waitFor()
      const cards=await Promise.all([0,1].map(async j=>letters(await read('opening-dial-'+j+'-'))))
      assert(cards.every(c=>c.length===5))
      seen.add(pair(cards))
      await press('opening-exit')
      await id('play-openings').waitFor()
    }
    assert.equal(seen.size,8)
    console.log(locale,'eight different opening pairs including exits and re-entry')
    await press('play-openings')
    await press('opening-pick-1')
    await press('opening-close')
    await id('play-openings').waitFor()
    assert.deepEqual(await save(),before)
    assert.deepEqual(calls.filter(op=>op!=='hello'),[])
    assert.deepEqual(errors,[])
    await p.goto(base+'?game=lockpick&mode=endless&difficulty=easy&seed=109&locale='+locale)
    await id('lockpick-worth').waitFor()
    assert.equal(await id('lockpick-study').count(),0)
    console.log(locale,'guest save unchanged, no game calls, ordinary counter present')
  }catch(error){await shot('failure');console.error(locale,errors);throw error}
  finally{await ctx.close()}
 }
}finally{await browser.close()}
