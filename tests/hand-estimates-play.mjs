// Real game and server rules. Only the prior-day observations and the
// disposable guest identity are fixtures. No hosted endpoints or real votes.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {createEngine} from '../server/engine.ts'
import {memoryStore} from '../server/store.ts'
import {dailySeed,utcDate} from '../packages/game-core/common.ts'
import {nobody,nobodyPanel,nobodyResult,PRIOR_WEIGHT} from '../packages/game-core/nobody.ts'

const base=process.env.GAME_URL||'http://127.0.0.1:8541/'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const out='.cache/quality/amrudin/hands/'+new URL(base).port
await mkdir(out,{recursive:true})
const storage='witlands.journey.2'
const labels={
  en:['Estimate','Estimated hands'],sr:['Процена','Процена броја руку'],
  bs:['Procjena','Procjena broja ruku'],hr:['Procjena','Procjena broja ruku'],
}

async function run(browser,locale){
  const language=labels[locale]
  const tag=browser.browserType().name()+'-'+locale
  const context=await browser.newContext({isMobile:true,hasTouch:true,serviceWorkers:'block',
    viewport:locale==='en'?{width:390,height:844}:{width:320,height:568}})
  const errors=[]
  const page=await context.newPage()
  const by=k=>page.getByTestId(k)
  const tap=k=>by(k).tap()
  const shot=k=>page.screenshot({path:out+'/'+tag+'-'+k+'.png'})
  const current=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,storage)
  const response=op=>page.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op===op)
  const store=memoryStore()
  const {handle}=createEngine({store})
  const date=utcDate(),cutoff=Date.parse(date)
  const empty=nobody.generate(dailySeed('nobody',date),'medium',locale,'daily')
  const match=nobodyPanel(empty,0).picks[0]
  const earlier={prompt:empty.ids[0],locale,qid:match.qid,at:cutoff-1}
  await store.commit({answers:[
    ...Array.from({length:7},(_,i)=>({...earlier,user:'prior-'+i})),
    {...earlier,user:'later',at:cutoff},
    {...earlier,user:'other',locale:locale==='en'?'hr':'en'},
  ]})
  let ticket,verdict
  page.setDefaultTimeout(8500)
  page.on('pageerror',e=>errors.push(e.name))
  await context.routeWebSocket('**/*',s=>s.close())
  await context.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url())
    if(url.origin+'/'!==base)return r.abort()
    if(req.method()==='GET')return r.continue()
    if(url.pathname!=='/_play'||req.method()!=='POST')return r.abort()
    const ask=req.postDataJSON()
    if(!['hello','daily.status','sync','look.set','round.start','round.finish'].includes(ask.op))return r.abort()
    const {body,status}=await handle('fixture-player',ask)
    if(!body.ok)errors.push(ask.op+' '+body.error)
    if(ask.op==='round.start')ticket=body.ticket
    if(ask.op==='round.finish')verdict=body.score
    return r.fulfill({status,json:body})
  })
  try{
    await page.addInitScript(k=>{
      if(!localStorage.getItem(k))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,large:true,sound:false,music:false}))
    },storage)
    await Promise.all([response('daily.status'),page.goto(base)])
    await by('navigation').waitFor()
    await page.evaluate(([k,locale])=>{
      const j=JSON.parse(localStorage.getItem(k))
      j.save.locale=locale
      j.save.settings.large=true
      localStorage.setItem(k,JSON.stringify(j))
    },[storage,locale])
    await Promise.all([response('daily.status'),page.reload()])
    for(const k of ['tab-Play','pick-nobody','mode-daily','launch'])await tap(k)
    await by('answer').waitFor()
    assert.equal(ticket?.snapshot?.cutoffMs,cutoff)
    const round=nobody.generate(ticket.seed,ticket.difficulty,ticket.locale,ticket.mode,ticket.snapshot)
    assert.equal(round.locale,locale)
    const {sample,picks}=nobodyPanel(round,0)
    assert.equal(sample,7)
    const updated=picks.find(p=>p.qid===match.qid)
    assert.ok(updated.hands>match.hands)
    let total=0
    for(let i=0;i<round.ids.length;i++){
      const entry=i===0?updated:nobodyPanel(round,i).picks[0]
      const result=nobodyResult(round,i,entry.name)
      await by('answer').fill(entry.name)
      await tap('answer-submit')
      await by('nobody-next').waitFor()
      assert.equal(await by('nobody-estimate').innerText(),language[0])
      total+=result.score
      assert.equal(Number(await by('arena-score').innerText()),Math.round(total/(i+1)))
      if(i===0){
        await tap('nobody-info')
        const sampleText=await by('nobody-sample').innerText()
        assert.ok(sampleText.endsWith('· 7'))
        assert.ok((await by('nobody-cutoff').innerText()).endsWith(date+' (UTC)'))
        assert.ok((await by('nobody-weight').innerText()).includes(String(PRIOR_WEIGHT)))
        await by('nobody-sample').evaluate(el=>el.scrollIntoView({block:'start'}))
        await shot('detail')
        await tap('nobody-about-close')
      }
      await tap('nobody-next')
    }
    await by('result-atlas').waitFor()
    const {atlas,history}=await current()
    assert.equal(verdict,Math.round(total/round.ids.length))
    assert.equal(history[0].score,verdict)
    await tap('result-atlas')
    const last=atlas.at(-1),card=by('discovery-'+(atlas.length-1))
    const count=last.description.match(/ · (\d+) \/ 100 hands$/)?.[1]
    assert.ok(count&&last.art==='realm/0')
    assert.ok((await card.innerText()).includes(language[1]+' '+count+' / 100'))
    await shot('atlas')
    assert.deepEqual((await current()).atlas,atlas)
    assert.deepEqual(errors,[])
    console.log(tag,'sample',sample,'prompts',round.ids.length,'score matched, Atlas intact')
  }catch(err){
    await shot('error').catch(()=>{})
    console.error(tag,errors)
    throw err
  }finally{await context.close()}
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{for(const locale of Object.keys(labels))await run(browser,locale)}
  finally{await browser.close()}
}
