// Natural three-craft deal, no practice mode, injected DOM input or clock overrides.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {generate,evaluateTest,validate,score} from '../packages/game-core/perfect.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8523/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Use numeric HTTP loopback')
const strict=process.argv.includes('--strict')
const out='.cache/quality/mesa/perfect-gesture/'+new URL(base).port+'/'+(strict?'strict':'observed')
await mkdir(out,{recursive:true})
const reports=[]
async function run(browser,locale){
  const small=locale==='sr',type=browser.browserType(),tag=type.name()+'-'+locale
  const viewport=small?{width:320,height:568}:{width:390,height:844}
  const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:true,serviceWorkers:'block',locale:small?'sr-RS':'en-US'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),cdp=type===chromium?await ctx.newCDPSession(p):null
  p.setDefaultTimeout(9000)
  const row={tag,drag:cdp?'touch':'mouse',observations:{},issues:[],scores:[]}
  reports.push(row)
  const round=generate(127,'medium',locale,'endless')
  const check=(v,label)=>{if(!v)row.issues.push(label)}
  const id=k=>p.getByTestId(k),pad='angle-pad',hue='slider-hue',cta='perfect-cta',watch='stopwatch-touch'
  const result=id('perfect-craft-score')
  const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  const shot=name=>p.screenshot({path:out+'/'+tag+'-'+name+'.png',timeout:3500})
  const val=k=>id(k).evaluate(e=>Number(e.getAttribute('aria-valuenow')))
  async function point(k,f=.5,g=.5,i=1){
    const b=await id(k).boundingBox()
    return {x:Math.round(b.x+b.width*f),y:Math.round(b.y+b.height*g),id:i}
  }
  const tap=a=>p.touchscreen.tap(a.x,a.y)
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const down=async a=>{if(cdp)return send('touchStart',a);await p.mouse.move(a.x,a.y);await p.mouse.down()}
  const move=a=>cdp?send('touchMove',a):p.mouse.move(a.x,a.y)
  const end=()=>cdp?send('touchEnd'):p.mouse.up()
  const note=label=>p.evaluate(label=>window.trace.push({label}),label)
  await p.addInitScript(()=>{
    window.trace=[]
    // The last rendered value can lag pointerdown in WebKit. Keep each
    // channel's final non-null value even when reveal removes the rail.
    window.lastValues={}
    const read=()=>{
      for(const k of ['angle-pad','slider-hue','slider-sat','slider-light']){
        const v=document.querySelector('[data-testid="'+k+'"]')?.getAttribute('aria-valuenow')
        if(v!=null)window.lastValues[k]=Number(v)
      }
    }
    new MutationObserver(read).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-valuenow']})
    for(const name of ['pointerdown','pointermove','pointercancel','pointerup','click','keydown','blur','focus','resize','visibilitychange']){
      window.addEventListener(name,e=>{
        if(!e.isTrusted||(name==='pointermove'&&!e.buttons))return
        window.trace.push({name,t:Math.round(performance.now()),key:e.key,kind:e.pointerType,primary:e.isPrimary,
          target:e.target===window?'window':e.target.closest?.('[data-testid]')?.dataset.testid,
          x:e.clientX,y:e.clientY,hidden:document.hidden,
          values:(name==='pointerdown'||name==='click')?['angle-pad','slider-hue','slider-sat','slider-light'].map(k=>
            document.querySelector('[data-testid="'+k+'"]')?.getAttribute('aria-valuenow')):undefined})
      },{capture:true,passive:true})
    }
  })
  async function interrupt(k){
    await note('resize '+k)
    const a=await point(k,.72,.32)
    const drift={...a,x:a.x+(k===pad?3:0),y:a.y+2}
    // Matched control, identical input with the layout held steady.
    await down(a)
    await frame()
    await move(drift)
    await end()
    await frame()
    const control=await val(k)
    await down(a)
    await frame()
    const held=await val(k)
    await p.setViewportSize({width:viewport.height,height:viewport.width})
    await p.waitForFunction(w=>innerWidth===w,viewport.height)
    await frame()
    await frame()
    const resized=await id(k).boundingBox()
    await move(drift)
    await frame()
    await frame()
    await end()
    await p.setViewportSize(viewport)
    await p.waitForFunction(w=>innerWidth===w,viewport.width)
    await frame()
    const restored=await val(k)
    row.observations[k+' resize']={control,held,resized,restored}
    check(restored===held||Math.abs(control-restored)<=1,k+' resize')
    if(cdp){
      await note('second '+k)
      const first=await point(k,.28,.28),other=await point(k,.85,.7,2)
      await send('touchStart',first)
      await frame()
      const one=await val(k)
      await send('touchStart',first,other)
      await send('touchMove',first,{...other,x:other.x-32})
      await frame()
      const two=await val(k)
      await send('touchCancel')
      await frame()
      const cancelled=await val(k)
      row.observations[k+' second']={one,two,cancelled}
      check(one===two&&one===cancelled,k+' second')
    }
    check(!await result.count(),k+' accidental lock')
    const value=await val(k)
    const delta=k===pad?1:3,sign=value>100?-1:1
    await id(k).press(sign<0?'ArrowLeft':'ArrowRight')
    check(await val(k)===value+sign*delta,k+' keyboard recovery')
    await id(k).press('Tab')
  }
  async function hurry(k,start,mid,finish,stable=false){
    await note((stable?'settled ':'quick ')+k)
    const lock=await point(cta)
    await down(start)
    await move(mid)
    await move(finish)
    await end()
    if(stable){await frame();await frame();await frame()}
    await tap(lock)
    const first=await result.waitFor({timeout:550}).then(()=>true,()=>false)
    check(first,k+(stable?' stable lock':' first lock'))
    if(!first){
      await shot(k+'-miss')
      await id(cta).tap()
    }
    await result.waitFor()
    return first
  }
  const history=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history)
  try{
    const url=base+'?game=perfect&mode=endless&seed=127&locale='+locale+'&difficulty=medium'+(small?'&large=1':'')
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await id(pad).waitFor()
    await frame()
    const start=await point(pad,.25,.2),mid=await point(pad,.13,.36),last=await point(pad,.13,.6)
    row.stable=await hurry(pad,start,mid,last,true)
    row.stableScore=Number(await result.innerText())
    row.stableEvents=await p.evaluate(()=>window.trace)
    await p.reload({waitUntil:'domcontentloaded'})
    await id(pad).waitFor()
    await frame()
    const initial=await history()
    check(await val(pad)===round.tests[0].startDeg,'angle start')
    await interrupt(pad)
    const b=await id(pad).boundingBox()
    const arm=await point(pad,.13,.6)
    const deg=Math.round((Math.atan2(b.y+b.height/2-arm.y,arm.x-b.x-b.width/2)*180/Math.PI+360-round.tests[0].playerBaseDeg)%360)
    row.angleFirst=await hurry(pad,await point(pad,.25,.2),await point(pad,.13,.36),arm)
    const locked=()=>p.evaluate(()=>['angle-pad','slider-hue','slider-sat','slider-light'].map(k=>window.lastValues[k]))
    const registered=Number((await locked())[0])
    check(row.stableScore===Number(await result.innerText()),'settled versus quick')
    row.angle={deg,registered}
    check(Math.abs(deg-registered)<=1,'angle endpoint')
    const angle={kind:'angle',angleDeg:registered}
    const grade=async(i,m)=>{
      const expected=evaluateTest(round.tests[i],m,'medium').score
      const actual=Number(await result.innerText())
      row.scores.push(actual)
      check(actual===expected,'craft '+i+' core')
    }
    await grade(0,angle)
    await shot('angle')
    await id(cta).tap()
    await id('color-target').waitFor()
    await id(hue).waitFor()
    await frame()
    await interrupt(hue)
    const box=await id(hue).boundingBox(),finish=await point(hue,.88)
    const expectedH=Math.round(360*(finish.x-box.x)/box.width)
    row.colorFirst=await hurry(hue,await point(hue,.31),await point(hue,.62),finish)
    await shot('color')
    const [,h,s,l]=(await locked()).map(Number)
    const color={kind:'color',guess:{h,s,l}}
    check(Math.abs(expectedH-h)<=1&&s===round.tests[1].start.s&&l===round.tests[1].start.l,'color endpoint')
    row.color=color.guess
    await grade(1,color)
    await id(cta).tap()
    await id(watch).waitFor()
    await frame()
    await note('watch')
    await tap(await point(watch))
    await p.waitForFunction(()=>/0[.,][3-9]/.test(document.querySelector('[data-testid=stopwatch-readout]')?.textContent??''))
    await id(cta).press('Tab')
    const blurred=await p.evaluate(()=>!document.hasFocus())
    await p.keyboard.press('Shift+Tab')
    row.restored=await p.evaluate(()=>document.hasFocus()&&document.activeElement?.dataset.testid==='perfect-cta')
    check(blurred&&row.restored,'watch keyboard focus')
    await p.waitForFunction(()=>document.querySelector('[data-testid=stopwatch-readout]')?.textContent.includes('•'))
    check(!await result.count(),'auto stop')
    // Real elapsed play, no replacement of the application's time source.
    await p.waitForFunction(()=>performance.now()-window.trace.findLast(e=>e.name==='pointerdown').t>=6600)
    if(row.restored)await p.keyboard.press('Enter')
    else await id(cta).press('Enter')
    await result.waitFor()
    await shot('watch')
    const displayed=(await id('stopwatch-readout').innerText()).replace(',','.')
    const watchScore=Number(await result.innerText())
    row.scores.push(watchScore)
    const possible=[]
    for(let stoppedMs=100;stoppedMs<=15000;stoppedMs++){
      if((stoppedMs/1000).toFixed(2)!==displayed)continue
      const move={kind:'stopwatch',stoppedMs}
      if(evaluateTest(round.tests[2],move,'medium').score===watchScore)possible.push(move)
    }
    row.watch={displayed,possibilities:possible.length}
    check(possible.length>0&&watchScore>0,'watch core')
    await id(cta).tap()
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length===n+1,initial.length)
    const [record,...older]=await history()
    row.final=record.score
    check(record.game==='perfect'&&record.seed===127&&JSON.stringify(older)===JSON.stringify(initial),'history')
    check(possible.some(m=>{
      const input={round,moves:{tests:[angle,color,m]},elapsedMs:record.ms}
      return validate(input)&&score(input)===record.score
    }),'round core')
  }catch(e){
    row.error=e.message.split('\n')[0]
    await shot('stalled').catch(()=>{})
  }finally{
    row.events=await p.evaluate(()=>window.trace)
    row.blurs=row.events.filter(e=>e.name==='blur'&&e.target==='window').length
    await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
    await ctx.close()
    console.log(tag,row.error??'',row.issues,row.scores,row.final,row.blurs)
  }
}
for(const type of [chromium,webkit]){
  const browser=await type.launch()
  try{for(const locale of ['sr','en'])await run(browser,locale)}
  finally{await browser.close()}
}
if(reports.some(r=>r.error||(strict&&r.issues.length)))process.exitCode=1
