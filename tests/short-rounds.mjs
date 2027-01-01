// Viewport-first checks. No locator actions that silently bring controls into view.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {top,topTurns,topName} from '../packages/game-core/top.ts'
import {generate,evaluateTest} from '../packages/game-core/perfect.ts'
import {sliceOffset} from '../packages/game-core/slicePresentation.ts'

const port=process.argv.find(a=>/^\d+$/.test(a))
const base=port?'http://127.0.0.1:'+port+'/':process.env.GAME_URL??'http://127.0.0.1:8534/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric HTTP loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const out='.cache/quality/mesa/short-rounds/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const reports=[]
const clean=s=>s.toLowerCase().replace(/\s+/g,' ').replaceAll('\u00ad','').trim()
const cta='perfect-cta',craft='perfect-craft-score',avg='perfect-avg'
const keys={
  top:['top-back','top-question','top-score','top-left','top-right','top-name-0','top-name-1'],
  reveal:['top-score','top-name-0','top-name-1','top-value-0','top-value-1','top-feedback','top-next'],
  angle:['angle-ref','angle-pad','angle-dec','angle-inc',cta],
  color:['color-target',cta],
  match:['color-mix','slider-hue','slider-sat','slider-light',cta],
  circle:['circle-pad'],slice:['slice-pad'],stopwatch:['stopwatch-readout','stopwatch-touch',cta],
  grade:[craft,cta,'perfect-feedback']
}

function inspect(list){
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const field=by('playfield')
  const out={size:[innerWidth,innerHeight],offset:field.scrollTop,content:field.scrollHeight,items:{}}
  for(const k of list){
    const el=k==='back'?by('perfect')?.querySelector('[role=button]'):by(k)
    if(!el)continue
    const b=el.getBoundingClientRect()
    let left=0,top=0,right=innerWidth,bottom=innerHeight
    for(let a=el.parentElement;a;a=a.parentElement){
      const s=getComputedStyle(a),r=a.getBoundingClientRect()
      if(s.overflowX!=='visible'){left=Math.max(left,r.left);right=Math.min(right,r.right)}
      if(s.overflowY!=='visible'){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom)}
    }
    const height=Math.max(0,Math.min(bottom,b.bottom)-Math.max(top,b.top))
    const width=Math.max(0,Math.min(right,b.right)-Math.max(left,b.left))
    const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
    out.items[k]={x:b.x,y:b.y,w:b.width,h:b.height,height,width,hit:el.contains(hit),
      full:b.width>0&&b.height>0&&width>=b.width-1&&height>=b.height-1,
      overflow:Math.max(el.scrollHeight-el.clientHeight,el.scrollWidth-el.clientWidth)}
  }
  return out
}

async function play(browser,locale,rotate,seed,extended=false){
  const game=seed===127||seed===42?'perfect':'top'
  const small=extended||locale==='sr',engine=browser.browserType().name()
  const tag=[engine,locale,extended?'edge':rotate?'rotate':'short',game,seed].join('-')
  const wide=extended&&seed===5
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,locale:small?'sr-RS':'en-US',
    viewport:rotate?{width:320,height:568}:wide?{width:844,height:390}:{width:extended?550:568,height:234},serviceWorkers:'block'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),cdp=engine==='chromium'?await ctx.newCDPSession(p):null
  p.setDefaultTimeout(5500)
  const row={tag,states:{},rescues:[],issues:[],scores:[]}
  reports.push(row)
  const id=k=>p.getByTestId(k),snapshot=list=>p.evaluate(inspect,list)
  const shot=k=>p.screenshot({path:out+'/'+tag+'-'+k+'.png',timeout:4000})
  const check=(v,msg)=>{if(!v&&!row.issues.includes(msg))row.issues.push(msg)}
  const history=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history)
  const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const tap=a=>p.touchscreen.tap(a.x,a.y)
  const point=(r,u=.5,v=.5)=>({x:Math.round(r.x+r.w*u),y:Math.round(r.y+r.h*v)})
  let phase='boot'
  await p.addInitScript(()=>{
    window.contacts=[]
    for(const name of ['pointerdown','pointerup','pointercancel','click']){
      addEventListener(name,e=>{
        if(e.isTrusted)window.contacts.push({name,t:Math.round(performance.now()),kind:e.pointerType,
          target:e.target.closest?.('[data-testid]')?.dataset.testid,x:e.clientX,y:e.clientY})
      },{capture:true,passive:true})
    }
  })
  async function stable(k){
    await id(k).waitFor({state:'attached'})
    await p.evaluate(()=>{window.still=0;window.rect=''})
    await p.waitForFunction(k=>{
      const e=document.querySelector('[data-testid="'+k+'"]')
      if(!e)return false
      const b=e.getBoundingClientRect(),s=[innerWidth,innerHeight,b.x,b.y,b.width,b.height].join()
      window.still=s===window.rect&&b.width>0?window.still+1:0
      window.rect=s
      return window.still>=4
    },k)
  }
  async function record(name,kind,capture=true){
    phase=name
    const list=keys[kind],all=game==='perfect'?[...list,'back',avg]:[...list,'top-info']
    if(!before)all.push(game==='perfect'?'perfect-heading':'top-scope')
    const s=row.states[name]=await snapshot(all)
    check(!s.offset,'old scroll offset')
    for(const k of all){
      const r=s.items[k]
      check(r?.full,kind+' offscreen '+k)
      if(r?.full&&/^(top-left|top-right|top-next|top-back|top-info|back|perfect-cta|angle-inc|angle-dec|angle-pad|slider-|circle-pad|slice-pad|stopwatch-touch)/.test(k)){
        check(r.hit,kind+' center '+k)
        check(r.w>=44&&r.h>=44,kind+' size '+k)
      }
      if(r&&/^(top-name|top-value|top-question|top-scope|perfect-heading|perfect-feedback)/.test(k))check(r.overflow<=2,kind+' text '+k)
    }
    if(capture)await shot(name)
    return s
  }
  // Recovery is kept separate from initial visibility. Mobile WebKit cannot wheel.
  async function reach(k){
    let r=(await snapshot([k])).items[k]
    if(!r)throw Error('missing '+k)
    if(!r.full){
      const field=await id('playfield').boundingBox()
      const offset=Math.round(r.y+r.h/2-field.height/2)
      const method=cdp?'wheel':'scrollBy'
      if(cdp){
        await p.mouse.move(field.x+5,field.height/2)
        await p.mouse.wheel(0,offset)
      }else await id('playfield').evaluate((e,d)=>e.scrollBy(0,d),offset)
      await stable(k)
      r=(await snapshot([k])).items[k]
      row.rescues.push({phase,k,method,offset,full:r.full,hit:r.hit})
    }
    if(!r.hit)throw Error('no center '+k)
    return r
  }
  async function touch(k,u=.5,v=.5){
    const a=point(await reach(k),u,v)
    if(!await id(k).evaluate((el,a)=>el.contains(document.elementFromPoint(a.x,a.y)),a))throw Error('miss '+k)
    await tap(a)
  }
  async function transition(k,after){
    await touch(k)
    if(!await id(after).waitFor({timeout:950}).then(()=>true,()=>false)){
      check(false,'first tap '+phase)
      await shot(phase+'-miss')
      if(await id(k).isVisible())await touch(k)
      await id(after).waitFor()
    }
  }
  async function stroke(a){
    for(const [i,pt] of a.entries()){
      if(cdp)await send(i?'touchMove':'touchStart',[{...pt,id:1}])
      else{await p.mouse.move(pt.x,pt.y);if(!i)await p.mouse.down()}
    }
    if(cdp)await send('touchEnd',[])
    else await p.mouse.up()
  }
  async function comparisons(){
    const round=top.generate(seed,'medium',locale,'endless'),turns=topTurns(round)
    const picks=[]
    for(const [i,t] of turns.entries()){
      const k=t.winner?'top-right':'top-left'
      if(i===0||i===1)await stable(k)
      const s=await record('choice'+i,'top',i<2)
      if(!i&&!before){
        await transition('top-info','top-close')
        await touch('top-close')
        await id('top-close').waitFor({state:'detached'})
      }
      if(i===0)row.targetBefore=s.items[k]
      for(const side of [0,1]){
        check(clean(await id('top-name-'+side).innerText())===clean(topName(t.pair[side],locale)),'wrong card')
        check(await id('top-value-'+side).isVisible()===(i>0&&turns[i-1].winner===side),'leak')
      }
      await reach(k)
      if(i===0)await shot('reachable')
      await transition(k,'top-next')
      picks.push(t.winner)
      await record('reveal'+i,'reveal',i===0||extended&&t.pair.some(f=>topName(f,locale).length>=25))
      check(Number(await id('top-score').innerText())===picks.length*10,'comparison score')
      if(i<9)await transition('top-next','top-left')
      else await touch('top-next')
    }
    return ms=>top.score({round,moves:{picks},elapsedMs:ms})
  }
  async function crafts(){
    const round=generate(seed,'medium',locale,'endless')
    for(const [i,t] of round.tests.entries()){
      const kind=t.kind,k=keys[kind][0]
      await stable(k)
      await record(kind,kind)
      let expected
      if(kind==='angle'){
        await touch('angle-pad',.14,.57)
        await frame()
        const angleDeg=Number(await id('angle-pad').getAttribute('aria-valuenow'))
        check(angleDeg!==t.startDeg,'unchanged angle')
        expected=evaluateTest(t,{kind,angleDeg},'medium').score
        await transition(cta,craft)
      }else if(kind==='color'){
        // Let the actual three-second memory phase expire.
        await stable('slider-hue')
        await record('match','match')
        await touch('slider-hue',.86)
        await frame()
        const h=Number(await id('slider-hue').getAttribute('aria-valuenow'))
        check(h!==t.start.h,'unchanged hue')
        expected=evaluateTest(t,{kind,guess:{...t.start,h}},'medium').score
        await transition(cta,craft)
      }else if(kind==='stopwatch'){
        await touch('stopwatch-touch')
        await p.waitForFunction(()=>/0[.,][3-9]/.test(document.querySelector('[data-testid=stopwatch-readout]')?.textContent??''))
        await record('running','stopwatch')
        await p.waitForFunction(()=>document.querySelector('[data-testid=stopwatch-readout]')?.textContent.includes('•'))
        await p.waitForFunction(()=>performance.now()-window.contacts.findLast(e=>e.name==='pointerdown').t>=6500)
        await touch('stopwatch-touch')
      }else{
        const b=await reach(kind+'-pad')
        if(kind==='circle'){
          await stroke(Array.from({length:33},(_,j)=>point(b,.5+.32*Math.cos(j*Math.PI/16),.5+.32*Math.sin(j*Math.PI/16))))
        }else{
          const ys=t.vertices.map(v=>v.y)
          const y=sliceOffset(t,round).y+(Math.min(...ys)+Math.max(...ys))/2
          await stroke(Array.from({length:10},(_,j)=>point(b,.04+.102*j,y)))
        }
      }
      await stable(craft)
      await record(kind+'Grade','grade',i!==1)
      const actual=Number(await id(craft).innerText())
      row.scores.push(actual)
      if(expected!==undefined)check(expected===actual,kind+' score')
      if(kind==='stopwatch'){
        const shown=(await id('stopwatch-readout').innerText()).replace(',','.')
        row.stopped=shown
        check(Array.from({length:21},(_,j)=>Math.round(Number(shown)*1000)-10+j).some(stoppedMs=>
          (stoppedMs/1000).toFixed(2)===shown&&evaluateTest(t,{kind,stoppedMs},'medium').score===actual),'watch score')
      }
      check(Number(await id(avg).innerText())===Math.round(row.scores.reduce((a,b)=>a+b)/(i+1)),'average')
      if(i<2)await transition(cta,keys[round.tests[i+1].kind][0])
      else await touch(cta)
    }
    return ()=>Math.round(row.scores.reduce((a,b)=>a+b)/3)
  }
  try{
    const first=game==='top'?'top-left':seed===127?'angle-pad':'circle-pad'
    await p.goto(base+'?game='+game+'&seed='+seed+'&mode=endless&locale='+locale+'&difficulty=medium'+(small?'&large=1':''),{waitUntil:'domcontentloaded'})
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await stable(first)
    if(rotate){
      await record('portrait',game==='top'?'top':seed===127?'angle':'circle')
      await p.setViewportSize({width:568,height:320})
      await p.waitForFunction(()=>innerWidth===568&&innerHeight===320)
      await stable(first)
    }
    const old=await history()
    const expected=await (game==='top'?comparisons():crafts())
    phase='result'
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length===n+1,old.length)
    const [entry,...rest]=await history()
    row.verdict={score:entry.score,expected:expected(entry.ms),ms:entry.ms}
    check(!row.rescues.length,'required scrolling')
    check(entry.game===game&&entry.seed===seed&&row.verdict.expected===entry.score&&JSON.stringify(old)===JSON.stringify(rest),'history')
    await stable('result-stats')
    row.states.results=await snapshot(['result-stats','result-return'])
    await shot('results')
  }catch(e){
    row.error=phase+' '+e.message.split('\n')[0].slice(0,120)
    await shot('stalled').catch(()=>{})
  }finally{
    row.events=await p.evaluate(()=>window.contacts)
    await ctx.close()
    await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
    console.log(tag,row.error??row.verdict?.score,'issues',row.issues.length,'rescues',row.rescues.length)
  }
}
for(const engine of [chromium,webkit]){
  if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
  const browser=await engine.launch()
  try{
    if(process.argv.includes('--languages')){
      for(const seed of [7,5,4,10,42,127])for(const pair of [['bs','hr'],['sr','en']]){
        if(seed===10&&pair[0]==='sr')continue
        await Promise.all(pair.map(l=>play(browser,l,false,seed,true)))
      }
    }else for(const rotate of [false,true])for(const seed of [870,127,42]){
      await Promise.all(['sr','en'].map(l=>play(browser,l,rotate,seed)))
    }
  }finally{await browser.close()}
}
if(!reports.length||reports.some(r=>r.error||(!before&&r.issues.length)))process.exitCode=1
