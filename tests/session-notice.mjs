// Local guest transport only. Leave gameplay, host responses and clocks untouched.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {isDeepStrictEqual as same} from 'node:util'
import {registry,deal} from '../server/registry.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {nobodyPanel} from '../packages/game-core/nobody.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8534/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric HTTP loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const out='.cache/quality/mesa/session-notice/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const reports=[]
const fields={
  nobody:['answer','nobody-exit','nobody-info','arena-score','arena-clock','arena-marquee','answer-submit'],
  top:['top-left','top-right','top-score','top-back','top-info','top-question'],
  line:['line-board','line-exit','line-clock','line-progress','line-undo','line-clear'],
  lasso:['tile-0','lasso-ropes','lasso-worth','lasso-speed','lasso-drop','lasso-pull','back']
}
const storage='witlands.journey.2'

// A bounding-box collision alone does not prove that an input was intercepted.
function inspect(keys){
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const notice=by('network-notice'),n=notice?.getBoundingClientRect()
  const box=r=>[r.x,r.y,r.width,r.height].map(x=>Math.round(10*x)/10)
  function cover(r){
    return !n?0:Math.round(100*Math.max(0,Math.min(n.right,r.right)-Math.max(n.left,r.left))*
      Math.max(0,Math.min(n.bottom,r.bottom)-Math.max(n.top,r.top))/(r.width*r.height||1))
  }
  const results={notice:n?box(n):null,targets:{},text:[]}
  for(const k of keys){
    const el=k==='back'?by('lasso').querySelector('[role=button]'):by(k)
    if(!el)continue
    const r=el.getBoundingClientRect()
    const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    let blocked=0
    for(const x of [.1,.3,.5,.7,.9])for(const y of [.1,.3,.5,.7,.9]){
      const hit=document.elementFromPoint(r.x+r.width*x,r.y+r.height*y)
      if(hit&&notice?.contains(hit))blocked++
    }
    results.targets[k]={box:box(r),cover:cover(r),blocked,center:el.contains(center),noticeHit:!!center&&!!notice?.contains(center)}
  }
  // No text content in logs. Only index and geometry of obscured upper labels.
  if(n){
    const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),range=document.createRange()
    let node
    while((node=walk.nextNode())){
      if(!node.textContent.trim()||notice.contains(node))continue
      range.selectNodeContents(node)
      for(const r of range.getClientRects()){
        if(cover(r)>0)results.text.push({box:box(r),cover:cover(r),parent:node.parentElement.closest('[data-testid]')?.dataset.testid})
      }
    }
  }
  return results
}

async function play(browser,locale,game){
  const engine=browser.browserType().name(),tag=engine+'-'+locale+'-'+game,small=locale==='sr'
  const viewport=small?{width:320,height:568}:{width:390,height:844}
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport,serviceWorkers:'block',locale:small?'sr-RS':'en-US'})
  const p=await ctx.newPage(),row={tag,events:[],issues:[]}
  reports.push(row)
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),notice=id('network-notice')
  const shot=k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png',mask:[p.locator('input,textarea')],timeout:4000})
  const check=(v,label)=>{if(!v)row.issues.push(label)}
  const frames=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  const state=()=>p.evaluate(key=>{
    const j=JSON.parse(localStorage.getItem(key))
    return {rounds:j.save.rounds,history:j.save.history.length,queue:j.unconfirmed?.length??0,xp:j.save.xp}
  },storage)
  const inspectNow=(keys=fields[game])=>p.evaluate(inspect,keys)
  const response=op=>p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op===op,{timeout:20000})
  let owner,ticket,lost=false,original,stage='setup'
  p.setDefaultTimeout(8000)
  ctx.on('weberror',()=>row.issues.push('page error'))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin+'/'!==base)return route.abort()
    if(req.method()==='GET')return route.continue()
    if(u.pathname!=='/_play'||req.method()!=='POST')return route.abort()
    const ask=req.postDataJSON(),op=ask.op
    if(!['hello','daily.status','sync','look.set','round.start','round.finish'].includes(op))return route.abort()
    if(op==='round.finish'){
      check(!!ticket&&ask.key===ticket.key,'ticket changed')
      if(original)check(same(original,ask),'answer changed')
      original??=ask
    }
    if(lost){
      row.events.push(op+' blocked')
      return route.abort('connectionreset')
    }
    try{
      const res=await route.fetch({maxRedirects:0,maxRetries:0})
      const body=await res.json()
      check(res.status()===200&&body.ok,'host rejected '+op)
      row.events.push(op+(body.ok?' ok':' failed'))
      if(op==='hello'){
        check(!!body.user&&(!owner||owner===body.user),'owner changed')
        owner=body.user
      }
      if(op==='round.start'){
        check(!ticket,'duplicate deal')
        ticket=body.ticket
      }
      if(op==='round.finish')row.score=body.score
      await route.fulfill({response:res})
    }catch{
      row.issues.push('transport '+op)
      await route.abort().catch(()=>{})
    }
  })
  try{
    const boot=reload=>Promise.all([response('daily.status'),reload?p.reload():p.goto(base)])
    await p.addInitScript(s=>{
      if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,large:s,sound:false,music:false}))
    },small)
    await boot(false)
    await id('navigation').waitFor()
    if(small){
      await p.evaluate(k=>{
        const j=JSON.parse(localStorage.getItem(k))
        j.save.locale='sr'
        j.save.settings.large=true
        localStorage.setItem(k,JSON.stringify(j))
      },storage)
      await boot(true)
    }
    stage='deal'
    for(const k of ['tab-Play','pick-'+game,'mode-daily','launch'])await tap(k)
    await id(fields[game][0]).waitFor()
    if(!ticket?.key||ticket.id!==game||ticket.locale!==locale||ticket.mode!=='daily'||!owner)throw Error('deal')
    const round=deal(registry[game],{...ticket,game},ticket.snapshot)
    await frames()
    const turns=game==='top'?topTurns(round):null
    const side=(i,win)=>turns[i].winner===Number(win)?'top-right':'top-left'
    if(turns){
      await tap(side(0,true))
      await tap('top-next')
      await id('top-left').waitFor()
      check(await id('top-score').innerText()==='10','first score')
    }
    if(game==='nobody'){
      await tap('answer')
      await p.keyboard.insertText(nobodyPanel(round,0).picks[0].name)
    }
    if(game==='lasso')await tap('tile-0')
    stage='loss'
    row.initial=await state()
    row.online=await inspectNow()
    check(!row.online.notice,'pre-existing notice')
    const failure=p.waitForEvent('requestfailed',{predicate:req=>req.url()===base+'_play'&&req.postDataJSON().op==='hello',timeout:19000})
    lost=true
    await shot('online')
    await failure
    await frames()
    row.offline=await inspectNow()
    await shot('lost')
    check(!row.offline.notice,'interruption banner on live board')
    if(game==='nobody')check(row.offline.targets['nobody-info']?.center,'info blocked')
    for(const [k,g] of Object.entries(row.offline.targets)){
      if(g.cover||g.noticeHit)check(false,k+' covered '+g.cover+'%')
    }
    check(same(row.initial,await state()),'loss mutated progress')
    stage='recovery'
    if(game==='top'){
      await tap(side(1,false))
      await tap('top-next')
      await id('retry-finish').waitFor()
      row.verify=await inspectNow(['retry-finish','finish-later'])
      check(!row.verify.notice&&row.verify.targets['retry-finish'].center,'verify blocked')
      check((await state()).queue===1,'no pending answer')
      await shot('verify')
      lost=false
      await tap('retry-finish')
      await id('result-stats').waitFor()
      row.final=await state()
      check(row.final.rounds===row.initial.rounds+1&&row.final.history===row.initial.history+1&&
        !row.final.queue&&row.score===10&&row.events.filter(e=>e==='round.finish ok').length===1,'settlement')
      await frames()
      check(!await notice.isVisible(),'stale on result')
      await shot('paid')
    }else{
      const dismiss=game==='nobody'||game==='lasso'
      if(dismiss&&await notice.isVisible()){
        await notice.tap()
        await notice.waitFor({state:'hidden'})
        row.dismissed=await inspectNow()
        check(!row.dismissed.notice,'dismiss failed')
      }
      const back=response('daily.status')
      lost=false
      if(game==='nobody'){
        const name=nobodyPanel(round,0).picks[0].name
        check(await id('answer').inputValue()===name,'draft lost')
        await tap('answer-submit')
        await id('nobody-next').waitFor()
        row.quizScore=Number(await id('arena-score').innerText())
        check(row.quizScore===100-nobodyPanel(round,0).picks[0].hands,'bad answer')
      }
      await back
      await frames()
      row.restored=await inspectNow([...fields[game],'nobody-next'])
      check(!row.restored.notice,'stale on reconnect')
      check(same(row.initial,await state()),'reconnect mutated progress')
      if(game==='nobody')check(await id('nobody-next').isVisible()&&Number(await id('arena-score').innerText())===row.quizScore,'reveal lost')
      if(game==='lasso')check(await id('tile-0').getAttribute('aria-pressed')==='true','selection lost')
      await shot('restored')
    }
  }catch(e){
    row.error=stage+' '+e.name
    await shot('stalled').catch(()=>{})
  }finally{
    await ctx.close()
    await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
    console.log(tag,row.error??'',row.issues.join(', '),row.offline?.notice,row.offline?.text.map(t=>t.cover))
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    for(const game of ['nobody','top','line','lasso']){
      await Promise.all(['sr','en'].map(locale=>play(browser,locale,game)))
    }
  }finally{await browser.close()}
}
if(reports.some(r=>r.error||(!before&&r.issues.length)))process.exitCode=1
