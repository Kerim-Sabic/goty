// Private quiz links only. All choices go through actual browser controls.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {top,topName,topTurns,topValue} from '../packages/game-core/top.ts'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8523/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric HTTP loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const out='.cache/quality/mesa/quiz-input/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const reports=[]
const clean=s=>s.replace(/\s+/g,' ').replaceAll('\u00ad','').trim().toLowerCase()

// Look for text that actually crosses a clipping edge. Exclude subpixel rounding.
function measure(el){
  const b=el.getBoundingClientRect()
  let left=0,top=0,right=innerWidth,bottom=innerHeight
  for(let a=el;a;a=a.parentElement){
    const s=getComputedStyle(a),r=a.getBoundingClientRect()
    if(s.overflowX!=='visible'){left=Math.max(left,r.left);right=Math.min(right,r.right)}
    if(s.overflowY!=='visible'){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom)}
  }
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),range=document.createRange()
  let n,over=0
  while((n=walker.nextNode())){
    if(!n.textContent.trim())continue
    range.selectNodeContents(n)
    for(const r of range.getClientRects())if(r.width>0)over=Math.max(over,left-r.left,top-r.top,r.right-right,r.bottom-bottom)
  }
  const hit=el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  return {w:b.width,h:b.height,hit,over:Math.round(over*10)/10}
}

async function run(browser,locale,game){
  const small=locale==='sr',type=browser.browserType(),tag=type.name()+'-'+locale+'-'+game
  const viewport=small?{width:320,height:568}:{width:390,height:844}
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport,locale:small?'sr-RS':'en-US',serviceWorkers:'block'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),cdp=type===chromium?await ctx.newCDPSession(p):null
  p.setDefaultTimeout(6000)
  const report={tag,held:cdp?'touch':'mouse',issues:[],cases:{},geometry:[]}
  reports.push(report)
  const check=(v,k)=>{if(!v)report.issues.push(k)}
  const seed=game==='top'?870:25,mode=game==='top'?'endless':'duel',core=game==='top'?top:nobody
  const round=core.generate(seed,'medium',locale,mode)
  const url=base+'?game='+game+'&mode='+mode+'&seed='+seed+'&locale='+locale+'&difficulty=medium'+(small?'&large=1':'')
  const id=k=>p.getByTestId(k),answer=id('answer'),submit='answer-submit',next=game+'-next'
  const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  const shot=k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png',timeout:4000})
  const press=k=>p.keyboard.press(k)
  const history=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history)
  const now=()=>p.evaluate(()=>Math.floor(performance.now()))
  let active
  await p.addInitScript(()=>{
    window.events=[]
    const trace=(name,data)=>window.events.push({t:Math.round(performance.now()),name,...data})
    for(const name of ['pointerdown','pointerup','pointercancel','click','keydown','focus','blur','resize']){
      window.addEventListener(name,e=>{
        if(!e.isTrusted)return
        const target=e.target.closest?.('[data-testid]')?.dataset.testid
        trace(name,{target,kind:e.pointerType,x:e.clientX,y:e.clientY,
          key:e.key?.length>1?e.key:undefined,repeat:e.repeat})
      },{capture:true,passive:true})
    }
    let previous=''
    new MutationObserver(()=>{
      const find=k=>document.querySelector('[data-testid="'+k+'"]')
      const screen=['answer','nobody-next','top-left','top-next'].find(find)??'-'
      if(screen!==previous){
        trace('screen',{screen,points:(find('top-score')??find('arena-score'))?.textContent})
        previous=screen
      }
    }).observe(document,{childList:true,subtree:true})
  })
  async function save(){
    if(active)active.events=await p.evaluate(()=>window.events)
  }
  async function open(name){
    await save()
    active=report.cases[name]={}
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await id(game==='top'?'top-left':'answer').waitFor()
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await frame()
  }
  async function point(k){
    const b=await id(k).boundingBox()
    return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}
  }
  const tap=a=>p.touchscreen.tap(a.x,a.y)
  const twice=async a=>{await tap(a);await tap(a)}
  async function geometry(k,index,control=false){
    const g=await id(k).evaluate(measure)
    report.geometry.push({index,k,...g})
    // Marquee glyph boxes extend up to 2 px beyond their compact line height.
    check(g.over<=(k==='arena-marquee'?2:1),k+' overflow '+index)
    if(control)check(g.hit&&g.h>=44&&g.w>=44,k+' hit '+index)
  }
  // Require the visible target, not its previous orientation's stale box.
  async function settled(k){
    await p.evaluate(()=>{window.sameRect=0;window.lastRect=''})
    await p.waitForFunction(k=>{
      const el=document.querySelector('[data-testid="'+k+'"]')
      if(!el)return false
      const b=el.getBoundingClientRect(),token=[b.x,b.y,b.width,b.height].join()
      window.sameRect=token===window.lastRect?window.sameRect+1:0
      window.lastRect=token
      return b.top>=0&&b.bottom<=innerHeight&&window.sameRect>=4
    },k)
  }
  async function rotate(k){
    const a=await point(k)
    const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    if(cdp)await send('touchStart',[{...a,id:1}])
    else{await p.mouse.move(a.x,a.y);await p.mouse.down()}
    await p.setViewportSize({width:viewport.height,height:viewport.width})
    await p.waitForFunction(w=>innerWidth===w,viewport.height)
    await frame()
    if(cdp)await send('touchEnd',[])
    else await p.mouse.up()
    await frame()
    await p.setViewportSize(viewport)
    await p.waitForFunction(w=>innerWidth===w,viewport.width)
    await frame()
    await settled(await id(next).isVisible()?next:k)
    active.rotationCommitted=await id(next).isVisible()
    if(active.rotationCommitted)await shot('rotated')
  }
  async function verdict(moves,old){
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length===n+1,old.length)
    const [entry,...others]=await history()
    const input={round,moves,elapsedMs:entry.ms}
    report.replay={actual:entry.score,expected:core.score(input),valid:core.validate(input),ms:entry.ms}
    check(entry.game===game&&entry.seed===seed&&JSON.stringify(others)===JSON.stringify(old),'history')
    check(report.replay.valid&&entry.score===report.replay.expected,'replay')
    await p.getByText(String(entry.score),{exact:true}).first().waitFor()
    await shot('result')
  }
  async function comparisons(){
    const turns=topTurns(round),side=i=>turns[i].winner?'top-right':'top-left'
    await open('rotation')
    await rotate(side(0))
    if(active.rotationCommitted)check(await id('top-score').innerText()==='10','rotation wrong side')
    else{
      await tap(await point(side(0)))
      await id(next).waitFor()
      check(await id('top-score').innerText()==='10','rotation recovery')
    }
    await open('round')
    const old=await history(),picks=[]
    for(let i=0;i<turns.length;i++){
      const turn=turns[i],choice=side(i)
      await id(choice).waitFor()
      const at=await point(choice)
      if(i===1||i===6){
        // First available contact without waiting for artwork or animations.
        await tap(at)
      }else{
        for(const s of [0,1]){
          const name='top-name-'+s,known=i>0&&turns[i-1].winner===s
          check(clean(await id(name).innerText())===clean(topName(turn.pair[s],locale)),'name '+i+' '+s)
          check(await id('top-value-'+s).isVisible()===known,'value leak '+i+' '+s)
          await geometry(name,i)
          await geometry(s?'top-right':'top-left',i,true)
        }
        if(i===2)await shot('choices')
        if(i===0||i===7)await twice(at)
        else if(i===3){
          const key=turn.winner?'ArrowRight':'ArrowLeft'
          await p.keyboard.down(key)
          await p.keyboard.down(key)
          await p.keyboard.up(key)
        }else if(i===4)await id(choice).press('Enter')
        else await tap(at)
      }
      const first=await id(next).waitFor({timeout:650}).then(()=>true,()=>false)
      if(!first){
        check(false,'lost first choice '+i)
        await shot('lost-'+i)
        await id(choice).tap()
        await id(next).waitFor()
      }
      picks.push(turn.winner)
      check(Number(await id('top-score').innerText())===(i+1)*10,'wrong selection '+i)
      for(const s of [0,1]){
        const value='top-value-'+s
        check(clean(await id(value).innerText())===clean(topValue(round.kind,turn.pair[s].value)),'value '+i+' '+s)
        await geometry(value,i)
        await geometry('top-name-'+s,'reveal-'+i)
      }
      await geometry(next,i,true)
      if(i===2)await shot('reveal')
      if(i===0||i===5)await twice(await point(next))
      else if(i===3||i===4)await press('Enter')
      else await tap(await point(next))
      if(i<9){
        if(!await id('top-left').waitFor({timeout:750}).then(()=>true,()=>false)){
          check(false,'advance '+i)
          if(await id(next).isVisible())await id(next).tap()
        }
        await id('top-left').waitFor()
        check(await id('top-value-'+(1-turn.winner)).count()===0,'new fact disclosed '+i)
      }
    }
    await verdict({picks},old)
  }
  async function prompts(){
    const panels=round.ids.map((_,i)=>nobodyPanel(round,i))
    const picks=panels.map((a,i)=>a.picks[i===1?Math.floor(a.picks.length*.75):0])
    async function type(s){
      await answer.tap()
      await p.keyboard.insertText(s)
      check(await answer.inputValue()===s,'input mismatch')
    }
    await open('double')
    await type(picks[0].name)
    await twice(await point(submit))
    await frame()
    active.skipped=await answer.isVisible()
    if(!active.skipped)await id(next).waitFor()
    check(!active.skipped,'double submit skipped reveal')
    if(active.skipped)await settled('answer')
    await shot('double')
    if(active.skipped)check(!await answer.inputValue()&&clean(await id('arena-marquee').innerText())===clean(panels[1].question),'double leaked')
    await open('rotation')
    await type(picks[0].name)
    await rotate(submit)
    if(!active.rotationCommitted){
      check(await answer.inputValue()===picks[0].name,'rotation draft lost')
      await id(submit).tap()
    }
    await id(next).waitFor()
    check(clean(await id('arena-answer').innerText())===clean(picks[0].name),'rotation answer')
    await open('round')
    const old=await history(),answers=[]
    let sum=0
    for(let i=0;i<3;i++){
      await answer.waitFor()
      const start=await now()
      const text=picks[i].name,r=nobodyResult(round,i,text)
      check(await answer.inputValue()===''&&!await id('arena-answer').count()&&!await id('nobody-missed').count(),'leak '+i)
      check(clean(await id('arena-marquee').innerText())===clean(panels[i].question),'question '+i)
      await settled('arena-marquee')
      await geometry('arena-marquee',i)
      if(i===2)await shot('question')
      await geometry('answer',i,true)
      if(i===0){
        await type('zzzzzzzz')
        await press('Enter')
        await frame()
        check(!await answer.inputValue(),'rejection did not clear')
        await shot('reject')
        active.rejectFocus=await answer.evaluate(el=>document.activeElement===el)
        await press('a')
        active.retryKey=await answer.inputValue()==='a'
        check(active.retryKey,'retry key lost')
        if(active.retryKey)await press('Backspace')
        else await answer.tap()
        await p.keyboard.insertText(text)
      }else await type(text)
      check(await answer.inputValue()===text,'draft '+i)
      await geometry(submit,i,true)
      const ms=await now()-start
      if(i===0){
        await p.keyboard.down('Enter')
        await id(next).waitFor()
        await p.keyboard.down('Enter')
        await p.keyboard.up('Enter')
        check(await id(next).isVisible(),'held enter skipped reveal')
      }else await tap(await point(submit))
      await id(next).waitFor()
      answers.push({id:round.ids[i],text,ms})
      sum+=r.score
      check(Number(await id('arena-score').innerText())===Math.round(sum/(i+1)),'score '+i)
      check(clean(await id('arena-answer').innerText())===clean(r.pick.name),'response '+i)
      await settled('arena-answer')
      await geometry('arena-answer',i)
      // Inspect hit testing after the double-submit interlock has released.
      // The raw double contact above is always sent without waiting.
      await p.waitForFunction(k=>document.querySelector('[data-testid="'+k+'"]')?.getAttribute('aria-disabled')!=='true',next,{timeout:1000})
      await geometry(next,i,true)
      for(let j=0;j<5;j++)await geometry('missed-'+j,i)
      await shot('feedback-'+i)
      if(i===0)await press('Enter')
      else if(i===1)await twice(await point(next))
      else await id(next).tap()
    }
    await verdict({answers},old)
  }
  try{
    if(game==='top')await comparisons()
    else await prompts()
  }catch(e){
    report.error=e.message.split('\n')[0]
    await shot('stalled').catch(()=>{})
  }finally{
    await save().catch(()=>{})
    await writeFile(out+'/'+tag+'.json',JSON.stringify(report,null,2))
    await ctx.close()
    console.log(tag,report.error??'',report.replay?.actual,report.issues.join(', '))
  }
}
for(const type of [chromium,webkit]){
  const browser=await type.launch()
  try{for(const locale of ['sr','en'])for(const game of ['top','nobody'])await run(browser,locale,game)}
  finally{await browser.close()}
}
if(reports.some(r=>r.error||(!before&&r.issues.length)))process.exitCode=1
