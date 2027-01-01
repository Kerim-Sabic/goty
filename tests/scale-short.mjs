// First launch and private Scale only. No clocks, scores or storage injected.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {scale,chain} from '../packages/game-core/scale.ts'
import anchors from '../art/scale/anchors.json' with {type:'json'}

const base=process.env.GAME_URL??'http://127.0.0.1:8542/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric HTTP loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const out='.cache/quality/mesa/scale-short/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const reports=[]
const round2=n=>Math.round(n*100)/100

// Measure the calibrated silhouette inside the transparent square. Shadows excluded.
function snapshot({specs,reference}){
  const id=k=>document.querySelector('[data-testid="'+k+'"]')
  const field=id('playfield')
  const out={scroll:field.scrollTop,content:field.scrollHeight,viewport:[innerWidth,innerHeight]}
  function box(el,mask){
    if(!el)return null
    const b=el.getBoundingClientRect(),[x0,y0,x1,y1]=mask??[0,0,768,768]
    const x=b.x+x0*b.width/768,y=b.y+y0*b.height/768,w=(x1-x0)*b.width/768,h=(y1-y0)*b.height/768
    let left=0,right=innerWidth,top=0,bottom=innerHeight
    for(let a=el.parentElement;a;a=a.parentElement){
      const r=a.getBoundingClientRect(),s=getComputedStyle(a)
      if(s.overflowX!=='visible'){left=Math.max(left,r.left);right=Math.min(right,r.right)}
      if(s.overflowY!=='visible'){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom)}
    }
    const visibleH=Math.max(0,Math.min(y+h,bottom)-Math.max(y,top))
    const visibleW=Math.max(0,Math.min(x+w,right)-Math.max(x,left))
    return {x,y,w,h,visibleH,visibleW,full:w>0&&h>0&&visibleH>=h-1&&visibleW>=w-1,
      hit:el.contains(document.elementFromPoint(x+w/2,y+h/2))}
  }
  for(const k of ['guess','size-minus','size-plus','ruler','drop','scale-scene','scale-magnifier','scale-stamp','result-score']){
    const el=id(k)
    if(el)out[k]={...box(el),disabled:el.getAttribute('aria-disabled')==='true'}
  }
  const texts=Array.from(id('scale').querySelectorAll('*')).filter(e=>!e.children.length&&e.textContent.trim())
  out.refText=box(texts.find(e=>e!==id('guess')&&e.textContent.trim()===reference))
  out.measurements=texts.map(e=>e.textContent.trim()).filter(s=>/\d+\s+(cm|m|см|м)$/.test(s))
  out.reading=id('guess')?.textContent.trim()
  out.rulerValue=Number(id('ruler')?.getAttribute('aria-valuenow'))
  out.stamp=id('scale-stamp')?.getAttribute('aria-label')
  out.score=id('result-score')?.textContent
  for(const [side,{name,bbox,ppm}] of Object.entries(specs)){
    const el=id('scale-'+side),img=el?.querySelector('img')
    if(!img)continue
    const b=img.getBoundingClientRect()
    out[side]={...box(img,bbox),side:b.width,ppm:b.width*ppm/768,square:Math.abs(b.height-b.width)<1,
      ready:img.complete&&img.naturalWidth===768&&img.src.includes('/scale/'+name+'.'),
      opacity:Number(getComputedStyle(el).opacity)}
  }
  return out
}

async function run(browser,locale,scenario,height){
  const engine=browser.browserType().name(),sr=locale==='sr',rotate=scenario==='rotate',direct=scenario==='direct'
  const tag=[engine,locale,scenario,height].join('-')
  const row={tag,issues:[],recovery:[]}
  reports.push(row)
  const check=(ok,s)=>{if(!ok&&!row.issues.includes(s))row.issues.push(s)}
  const viewport=rotate?{width:320,height:568}:{width:568,height}
  const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,locale:sr?'sr-RS':'en-US',serviceWorkers:'block'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),cdp=engine==='chromium'?await ctx.newCDPSession(p):null
  p.setDefaultTimeout(8000)
  const seed=direct?9:0,round=scale.generate(seed,'easy',locale,'endless')
  const ref=chain[round.reference],item=chain[round.piece]
  const label=(n,unit)=>(sr?String(n).replace('.',','):String(n))+' '+(sr?{cm:'см',m:'м'}[unit]:unit)
  const spec=({id})=>({name:id,bbox:anchors[id].bbox,ppm:anchors[id].real.pxPerMeter})
  const config={specs:{reference:spec(ref),target:spec(item)},reference:label(ref.truth,ref.unit)}
  const read=()=>p.evaluate(snapshot,config)
  const id=k=>p.getByTestId(k),shot=k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png',timeout:3000})
  const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  const state=()=>p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save,r=s.history[0]
    return {rounds:s.rounds,n:s.history.length,started:s.started,score:r?.score,ms:r?.ms,game:r?.game}
  })
  await p.addInitScript(()=>{
    window.moves=[]
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','resize']){
      addEventListener(type,e=>{
        if(e.isTrusted)window.moves.push({type,kind:e.pointerType,x:e.clientX,y:e.clientY,k:e.target.closest?.('[data-testid]')?.dataset.testid})
      },{passive:true,capture:true})
    }
    const watch=()=>{
      const id=k=>document.querySelector('[data-testid="'+k+'"]')
      if(!window.first&&id('drop')&&id('drop').getAttribute('aria-disabled')!=='true'){
        window.first=['reference','target'].map(side=>{
          const img=id('scale-'+side)?.querySelector('img')
          return !!(img?.complete&&img.naturalWidth)
        })
      }
      if(id('scale-stamp')){
        window.tally??=[]
        const n=id('result-score')?.textContent
        if(n&&window.tally.at(-1)!==n)window.tally.push(n)
      }
    }
    new MutationObserver(watch).observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-disabled']})
  })
  async function stable(){
    await p.evaluate(()=>{window.same=0;window.lastBox=''})
    await p.waitForFunction(()=>{
      const id=k=>document.querySelector('[data-testid="'+k+'"]')
      const a=id('scale-target'),b=id('drop')
      if(!a||!b||b.getAttribute('aria-disabled')==='true'||+getComputedStyle(a).opacity<.99)return false
      const token=[a,b,id('ruler'),id('scale-reference')].map(el=>{
        const r=el.getBoundingClientRect()
        return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*10)).join()
      }).join()
      window.same=token===window.lastBox?window.same+1:0
      window.lastBox=token
      return window.same>=5
    })
  }
  function art(s,amount,phase){
    const {reference:a,target:b}=s
    check(a?.ready&&b?.ready&&a.square&&b.square&&b.opacity>=.99,phase+' art')
    if(!a||!b)return
    const expected=a.ppm*amount/item.truth
    s.scaleError=round2(Math.abs(b.ppm/expected-1)*100)
    check(s.scaleError<=2,phase+' proportions')
    // A small calibrated reference may have a separate inset.
    check(Math.max(a.w,a.h)>=20||s['scale-magnifier']?.full,phase+' tiny reference')
    check(Math.max(b.w,b.h)>=20,phase+' tiny target')
  }
  function visible(s,list,phase){
    const missing=list.filter(k=>!s[k]?.full)
    s.clipped=missing
    if(missing.length)check(false,phase+' clipped')
  }
  async function action(k){
    let b=(await read())[k]
    if(!b.full){
      const dy=Math.round(b.y+b.h/2-height/2)
      row.recovery.push({k,dy})
      const f=await id('playfield').boundingBox()
      if(cdp){
        await p.mouse.move(f.x+6,height/2)
        await p.mouse.wheel(0,dy)
      }else await id('playfield').evaluate((e,d)=>e.scrollBy(0,d),dy)
      await stable()
      b=(await read())[k]
    }
    if(!b.hit||b.disabled)throw Error('unreachable '+k)
    await p.touchscreen.tap(Math.round(b.x+b.w/2),Math.round(b.y+b.h/2))
  }
  async function turn(){
    const g=row.portrait['scale-scene']
    const x=Math.round(g.x+g.w*.52),y=Math.round(g.y+g.h*.47)
    const send=(type,dy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:dy===undefined?[]:[{x,y:y+dy,id:1}]})
    if(cdp){await send('touchStart',0);await send('touchMove',-34)}
    else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-34,{steps:3})}
    await stable()
    row.held=(await read()).reading
    check(row.held!==row.portrait.reading,'no drag')
    await shot('held')
    await p.setViewportSize({width:568,height})
    await p.waitForFunction(h=>innerWidth===568&&innerHeight===h,height)
    await stable()
    row.turned=(await read()).reading
    if(cdp)await send('touchEnd')
    else await p.mouse.up()
    await stable()
    check(!await id('scale-stamp').count(),'rotation locked')
  }
  let stage='load'
  try{
    await p.goto(base+'?locale='+locale+(sr?'&large=1':'')+(direct?'&game=scale&mode=endless&seed=9&difficulty=easy':''),{waitUntil:'domcontentloaded'})
    await id('drop').waitFor()
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await stable()
    row.firstReady=await p.evaluate(()=>window.first)
    check(row.firstReady?.every(Boolean),'art before lock')
    row.before=await state()
    const main=['reference','target','guess','refText','size-minus','size-plus','ruler','drop']
    if(rotate){
      stage='rotation'
      row.portrait=await read()
      visible(row.portrait,main,'portrait')
      await turn()
    }
    stage='first'
    const start=row.start=await read()
    await shot('first')
    visible(start,main,'first')
    check(start.scroll===0,'stale scroll')
    for(const k of ['size-minus','size-plus','ruler','drop']){
      const b=start[k]
      if(b?.full)check(b.hit&&b.w>=44&&b.h>=44,'hit '+k)
    }
    const n=start.rulerValue
    if(!rotate)check(n===round.start,'initial estimate')
    else check(row.held===start.reading,'rotation jump')
    check(start.reading===label(n,item.unit)&&!!start.refText,'initial units')
    art(start,n,'initial')
    stage='nudge'
    await action('size-minus')
    await stable()
    row.minus=await read()
    check(row.minus.rulerValue===round2(n-item.step),'one minus')
    await action('size-plus')
    await stable()
    check((await read()).rulerValue===n,'one plus')
    await action('size-plus')
    await stable()
    const chosen=round2(n+item.step)
    row.changed=await read()
    check(row.changed.reading===label(chosen,item.unit)&&row.changed.rulerValue===chosen,'estimate')
    art(row.changed,chosen,'adjusted')
    await shot('adjusted')
    stage='lock'
    row.expected=scale.score({round,moves:{guess:chosen},elapsedMs:Math.round(await p.evaluate(()=>performance.now()))})
    await action('drop')
    await id('scale-stamp').waitFor({timeout:900})
    row.reveal=await read()
    const reveal=row.reveal
    visible(reveal,['guess','refText','scale-stamp','result-score'],'reveal')
    check(reveal.stamp===row.expected+' / 100','stamp')
    check(reveal.measurements.some(s=>s.endsWith(label(chosen,item.unit))&&s.length>label(chosen,item.unit).length),'chosen label')
    check(reveal.reading===label(item.truth,item.unit),'truth')
    await p.waitForFunction(v=>document.querySelector('[data-testid=scale-stamp] [data-testid=result-score]')?.textContent===String(v),row.expected,{timeout:950})
    row.finalArt=await read()
    art(row.finalArt,item.truth,'true')
    visible(row.finalArt,['reference','target','guess','refText','scale-stamp','result-score'],'landed')
    await shot('reveal')
    stage='arrival'
    await id(direct?'result-stats':'map').waitFor()
    await frame()
    row.after=await state()
    check(row.after.game==='scale'&&row.after.n===row.before.n+1&&row.after.rounds===row.before.rounds+1&&
      row.after.score===row.expected&&scale.validate({round,moves:{guess:chosen},elapsedMs:row.after.ms}),'settlement')
    row.tally=await p.evaluate(()=>window.tally)
    check(Number(row.tally?.at(-1))===row.expected,'skipped score')
    if(!direct)check(row.after.started,'map')
    await frame()
    await shot('arrival')
    if(!before)check(!row.recovery.length,'scroll assistance')
  }catch(e){
    row.error=stage+' '+e.message.split('\n')[0].slice(0,110)
    await shot('stalled').catch(()=>{})
  }finally{
    row.events=await p.evaluate(()=>window.moves)
    await ctx.close()
    await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
    console.log(tag,row.error??row.after?.score,row.issues.join(', '))
  }
}
for(const type of [chromium,webkit]){
  const browser=await type.launch()
  try{
    for(const h of [234,320])for(const scenario of ['intro','direct','rotate']){
      await Promise.all(['sr','en'].map(l=>run(browser,l,scenario,h)))
    }
  }finally{await browser.close()}
}
if(reports.some(r=>r.error||(!before&&r.issues.length)))process.exitCode=1
