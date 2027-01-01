// Local release export, genuine in-memory engine, no connected accounts.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {createLocal} from '../server/local.ts'
import {dealNobody,nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import {readDailySchedule} from '../packages/game-core/dailyRevision.ts'
import {rng} from '../packages/game-core/common.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/almanac-play/'+new URL(base).port+'-'+Date.now()
await mkdir(dir,{recursive:true})
const storage='witlands.journey.2',clean=s=>s.replace(/[\s\u00ad]/gu,'')
const cases=[
 ['en','2027-01-02',390,844,true],['bs','2027-01-01',360,740,false],
 ['hr','2027-01-06',568,234,false],['sr','2027-01-03',320,568,true]
]
const dailySchedule=readDailySchedule({DAILY_REV_SCHEDULE:'almanac-1@2027-01-01/2032-01-01'})
async function run(browser,[locale,day,width,height,interrupt]){
 const tag=browser.browserType().name()+'-'+locale,errors=[],opens=[],finished=[]
 const offset=Date.parse(day+'T12:00Z')-Date.now(),now=()=>Date.now()+offset
 const server=createLocal({now,random:rng(18),dailySchedule})
 const user='qa-'+tag,ctx=await browser.newContext({locale,viewport:{width,height},isMobile:true,hasTouch:true,
  serviceWorkers:'block',reducedMotion:'reduce'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 p.setDefaultTimeout(9000)
 const shot=name=>p.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
 const state=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage)
 p.on('pageerror',e=>errors.push(e.message))
 await p.clock.setSystemTime(now())
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin+'/'!==base){errors.push('external');return route.abort()}
  if(req.method()==='GET'&&url.pathname!=='/_play')return route.continue()
  if(req.method()!=='POST'||req.url()!==base+'_play'){errors.push('route');return route.abort()}
  const ask=req.postDataJSON()
  const {body,status}=await server.call(user,ask)
  if(!body.ok)errors.push(ask.op+':'+body.error)
  if(ask.op==='round.start')opens.push({ask,body})
  if(ask.op==='round.finish'){
   finished.push({ask,body})
   if(interrupt&&finished.length===1&&body.ok)return route.abort('connectionreset')
  }
  return route.fulfill({status,json:body})
 })
 const boot=async fn=>{
  const hello=p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='hello')
  await fn()
  const welcome=await (await hello).json()
  assert.equal(welcome.user,user)
  assert.deepEqual(welcome.dailySchedule,dailySchedule)
 }
 try{
  const older=await server.as(user)({op:'round.start',game:'nobody',mode:'daily',locale,difficulty:'medium'})
  assert.equal(older.error,'upgrade')
  await boot(()=>p.goto(base))
  await id('drop').waitFor({timeout:18000})
  await p.waitForFunction(key=>!!localStorage.getItem(key),storage)
  await p.evaluate(([key,locale])=>{
    const j=JSON.parse(localStorage.getItem(key))
    j.save.locale=locale
    Object.assign(j.save.settings,{calm:true,large:locale!=='en'})
    localStorage.setItem(key,JSON.stringify(j))
  },[storage,locale])
  await boot(()=>p.reload())
  for(const k of ['size-plus','drop','tab-Play','pick-nobody','mode-daily'])await tap(k)
  const before=(await state()).save
  await tap('launch')
  await id('answer').waitFor()
  assert.equal(opens.length,1)
  const {ask,body:{ticket:t}}=opens[0]
  assert.deepEqual(ask.supports.daily,['almanac-1'])
  assert.equal(t.day,day)
  assert.equal(t.locale,locale)
  assert.equal(t.dailyRev,'almanac-1')
  const round=dealNobody(t,t.snapshot),answers=[],examples=[]
  for(let i=0;i<5;i++){
    const panel=nobodyPanel(round,i),q=round.ids[i]
    await id('answer').waitFor()
    assert.equal(clean(await id('arena-marquee').innerText()),clean(panel.question))
    const wanted=q==='decathlon'?'Q170004':undefined
    const hit=panel.picks.find(x=>x.qid===wanted)??panel.picks[Math.floor(panel.picks.length/2)]
    if(i===0){
      // Text entry is allowed before the large artwork arrives. Keep both
      // first input and settled screenshots and require a visible stadium.
      const first=Date.now()
      await shot('entry')
      await p.waitForFunction(day=>{
        const stage=document.querySelector('[data-testid="arena-art"]')
        if(stage&&getComputedStyle(stage).opacity!=='1')return false
        const art=Array.from(document.querySelectorAll('[style*="background-image"]')).filter(el=>el.getBoundingClientRect().width>60)
        return ['/grandstand/arena.',...(day?['/crowd/stadium.']:[])].every(part=>
          art.some(el=>el.style.backgroundImage.includes(part)))
      },t.variant==='day')
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      console.log(tag,'entry to stadium check including screenshot',Date.now()-first,'ms')
      await shot('question')
    }
    if(q==='decathlon'||q==='greek_letters'){
      await id('answer').fill(q==='decathlon'?'100 m hurdles':'stigma')
      await tap('answer-submit')
      await id('answer').waitFor()
      assert.equal(await id('nobody-next').count(),0)
      assert.equal(await id('nobody-offer').count(),0)
    }
    await id('answer').fill(hit.name)
    await tap('answer-submit')
    await id('nobody-next').waitFor()
    const expected=nobodyResult(round,i,hit.name)
    assert.equal(expected.pick.qid,hit.qid)
    for(const [j,x] of expected.missed.entries()){
      const item=await id('missed-'+j).innerText()
      assert.ok(clean(item).includes(clean(x.name)),q+' '+x.name+' '+item)
    }
    if(i===0||q==='greek_letters')await shot('answers-'+i)
    examples.push(expected.missed.map(x=>x.qid))
    answers.push({id:q,text:hit.name,ms:0})
    await tap('nobody-next')
  }
  if(interrupt){
    await id('retry-finish').waitFor()
    assert.equal(finished[0].body.ok,true)
    const held=await state()
    assert.equal(held.unconfirmed.length,1)
    assert.equal(held.unconfirmed[0].ticket.dailyRev,t.dailyRev)
    assert.equal(held.save.rounds,before.rounds)
    await boot(()=>p.reload())
    await id('recover-finish').waitFor()
    await tap('retry-finish')
  }
  await id('result-score').waitFor()
  assert.equal(await id('friend-entry').count(),0)
  assert.equal(opens.length,1)
  assert.equal(finished.length,interrupt?2:1)
  const proof=finished.at(-1)
  assert.equal(!!proof.body.repeat,interrupt)
  assert.equal(proof.ask.key,t.key)
  assert.deepEqual(proof.ask,finished[0].ask)
  assert.deepEqual(proof.ask.moves.answers.map(a=>({...a,ms:0})),answers)
  const input={round,moves:proof.ask.moves,elapsedMs:proof.body.elapsedMs}
  assert.ok(nobody.validate(input))
  const score=nobody.score(input)
  assert.equal(proof.body.score,score)
  assert.equal(proof.body.daily.day,day)
  const j=await state()
  assert.equal(j.save.nobodyDays[day],t.dailyRev)
  assert.equal(j.save.history[0].score,score)
  assert.equal(j.save.history[0].dailyRev,t.dailyRev)
  assert.equal(j.save.rounds,before.rounds+1)
  assert.equal(j.unconfirmed?.length??0,0)
  await shot('result')
  const params=new URLSearchParams({game:'nobody',difficulty:t.difficulty,mode:t.mode,locale,seed:t.seed,day,dailyRev:t.dailyRev})
  await p.goto(base+'?'+params)
  await id('answer').waitFor()
  assert.equal(clean(await id('arena-marquee').innerText()),clean(nobodyPanel(round,0).question))
  await p.goto(base+'?'+params+'&dailyRev=unknown')
  await id('unsupported-round').waitFor()
  assert.equal(await id('answer').count(),0)
  assert.equal(opens.length,1)
  assert.equal((await state()).save.rounds,j.save.rounds)
  assert.deepEqual(errors,[])
  const summary={tag,day,ids:round.ids,interrupt,score,examples,errors}
  await writeFile(dir+'/'+tag+'.json',JSON.stringify(summary,null,2))
  console.log(tag,day,interrupt?'recovered':'direct',score)
 }catch(e){
  await shot('error').catch(()=>{})
  console.error(tag,errors,opens.map(x=>x.body.error??x.body.ticket.dailyRev),finished.map(x=>x.body.error??x.body.score))
  throw e
 }finally{await ctx.close()}
}
console.log(dir)
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue
 const browser=await engine.launch()
 try{for(const c of cases)if(!process.env.LOCALE_ONLY||process.env.LOCALE_ONLY===c[0])await run(browser,c)}
 finally{await browser.close()}
}
