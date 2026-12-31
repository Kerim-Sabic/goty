// Controlled time verifies exact target labels, timing windows and graded feedback.
// Real unpaused RAF and pointer input are exercised separately in precision-play.mjs.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {generatePrecision,precisionEvaluation} from '../packages/game-core/precision.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const samples=new Map()
for(let seed=0;seed<1500 && samples.size<21;seed++){
  const t=generatePrecision(seed,false).tests[0]
  if(t.kind==='stopwatch'&&!samples.has(t.targetMs))samples.set(t.targetMs,{t,seed})
}
assert.equal(samples.size,21)

const phrases={
  en:['Right on time!','early','late'],bs:['Tačno na vrijeme!','prerano','prekasno'],
  hr:['Točno na vrijeme!','prerano','prekasno'],sr:['Тачно на време!','прерано','прекасно']
}
const start=418*2**32
for(const engine of [chromium,webkit]){
  if(process.env.ENGINE && engine.name()!==process.env.ENGINE)continue
  const browser=await engine.launch()
  try{
    for(const [locale,[onTime,early,late]] of Object.entries(phrases)){
      const ctx=await browser.newContext({locale,viewport:{width:320,height:568},serviceWorkers:'block'})
      const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[]
      await ctx.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url())
        if(url.origin+'/'!==base){errors.push('external URL');return route.abort()}
        if(url.pathname==='/_play' && req.method()==='POST' && /^round\./.test(req.postDataJSON().op))errors.push('round requested')
        return route.continue()
      })
      p.setDefaultTimeout(3600)
      p.on('pageerror',e=>errors.push(e.message))
      await p.clock.install({time:new Date(start)})
      await p.goto(base)
      await id('drop').waitFor()
      await p.waitForFunction(()=>!!localStorage.getItem('witlands.journey.2'))
      await p.evaluate(locale=>{
        const key='witlands.journey.2',j=JSON.parse(localStorage.getItem(key))
        j.save.locale=locale
        Object.assign(j.save.settings,{sound:false,music:false,large:true,reduced:true})
        localStorage.setItem(key,JSON.stringify(j))
      },locale)
      await p.reload()
      await id('drop').click()
      await id('tab-Play').click()
      await id('pick-perfect').click()
      await id('precision-entry').waitFor()
      await p.clock.pauseAt(new Date(start+60000))
      const read=key=>id(key).innerText()
      const press=async key=>{
        await p.waitForFunction(k=>document.querySelector('[data-testid="'+k+'"][role="button"]')?.getAttribute('aria-disabled')!=='true' && document.querySelector('[data-testid="'+k+'"]')!==null,key)
        await id(key).press('Enter')
      }
      const time=ms=>(ms/1000).toFixed(2).replace('.',locale==='en'?'.':',')
      const specs=[...[...samples.keys()].sort((a,b)=>a-b).map(goal=>[goal,0]),[2500,-500],[11000,250],[12000,3000]]
      for(const [goal,diff] of specs){
        const {t,seed}=samples.get(goal),duration=goal+diff
        if(process.env.TRACE) console.log(locale,goal,diff)
        await p.clock.setSystemTime(new Date(start+seed))
        await press('precision-entry')
        await id('stopwatch-touch').waitFor()
        assert.ok((await p.locator('body').innerText()).includes(time(goal)+'s'))
        const action=await read('perfect-cta')
        await press('perfect-cta')
        await p.waitForFunction(a=>document.querySelector('[data-testid="perfect-cta"]').innerText!==a,action)
        await p.clock.fastForward(1200)
        await p.waitForFunction(()=>document.querySelector('[data-testid="stopwatch-readout"]')?.textContent.startsWith('1'))
        assert.match(await read('stopwatch-readout'),/^1[.,]/)
        await p.clock.fastForward(100)
        await p.waitForFunction(()=>document.querySelector('[data-testid="stopwatch-readout"]')?.textContent.includes('•'))
        assert.match(await read('stopwatch-readout'),/•/)
        await p.clock.fastForward(duration-1300)
        if(duration<15000)await press('perfect-cta')
        else await p.clock.fastForward(100)
        await id('perfect-craft-score').waitFor()
        assert.equal(await read('stopwatch-readout'),time(duration))
        const n=precisionEvaluation(t,{kind:'stopwatch',stoppedMs:duration}).score
        assert.equal(await read('perfect-craft-score'),String(n))
        assert.equal(await read('perfect-feedback'),diff===0?onTime:time(Math.abs(diff))+'s '+(diff<0?early:late))
        await press('precision-exit')
        await id('precision-entry').waitFor()
      }
      assert.deepEqual(errors,[])
      console.log(engine.name(),locale,'PASS 21 goals, early, late, timeout')
      await ctx.close()
    }
  }finally{await browser.close()}
}
