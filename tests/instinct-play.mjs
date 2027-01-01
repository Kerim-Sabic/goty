import {PNG} from 'pngjs'
// Loopback export, clean browser context, guest data only.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {recallRound} from '../packages/game-core/recallTrial.ts'
import {circleRound} from '../packages/game-core/circleTrial.ts'
import {halfAnswer} from '../packages/game-core/halfTrial.ts'
import {parallelLayout,parallelRound} from '../packages/game-core/parallelTrial.ts'
import {reflectionAnswer} from '../packages/game-core/reflectionTrial.ts'
import {angleRound} from '../packages/game-core/angleTrial.ts'
import {instruments} from '../packages/game-core/instinct.ts'

const [port,only,scope]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port))
const range=scope==='endless'||scope==='issuer',extra=scope==='geometry'||scope==='circle'
const connected=scope==='server'||scope==='issuer'
const base='http://127.0.0.1:'+port+'/'
if(connected)assert((await (await fetch(base,{redirect:'error'})).text()).includes('<meta name="witlands-local" content="in-memory">'))
const root='.cache/quality/instinct/'+port+'-'+Date.now()
await mkdir(root,{recursive:true})
console.log(root)
const key='witlands.journey.2'
async function journey(browser,[locale,width,height]){
 const tag=browser.browserType().name()+'-'+locale
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale,
   serviceWorkers:'block',reducedMotion:locale==='en'?'no-preference':'reduce'})
 const errors=[],settlements=[]
 if(connected)page.on('response',r=>{
   if(r.url()===base+'_play'&&r.request().postDataJSON().op==='round.finish')settlements.push(r.json())
 })
 page.setDefaultTimeout(11000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(['blob:','data:'].includes(u.protocol))return route.continue()
   if(connected&&u.origin+'/'===base&&u.pathname==='/_play')return route.continue()
   if(u.origin+'/'!==base||req.method()!=='GET'||u.pathname==='/_play'){
     errors.push('Unexpected '+req.method()+' '+u.pathname)
     return route.abort()
   }
   if(connected||!req.isNavigationRequest())return route.continue()
   const response=await route.fetch({maxRedirects:0})
   return route.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const id=k=>page.getByTestId(k),tap=k=>id(k).tap()
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready)
   await page.screenshot({path:root+'/'+tag+'-'+name+'.png'})
 }

 const wait=ms=>page.waitForTimeout(ms)
 async function hit(k){
  const el=id(k)
  await el.waitFor()
  const pos=await el.evaluate(e=>{
    const {width:w,height:h,left:x,top:y}=e.getBoundingClientRect()
    return [x,y,w,h,e.contains(document.elementFromPoint(x+w/2,y+h/2)),
       x>=-1&&y>=-1&&x+w<=innerWidth+1&&y+h<=innerHeight+1]
  })
  assert(pos[4]&&pos[5],k+' '+JSON.stringify(pos))
  return pos
 }
 let now='opening'
 async function solve(k,seed){
   now=k
   await id('instinct-'+k).waitFor()
   await wait(240)
   await hit('instinct-board')
   await shot(k+'-in')
   if(['create','read','copy','mirror'].includes(k)){
    const png=PNG.sync.read(await id('instinct-board').screenshot())
    let bright=0
    for(let i=0;i<png.data.length;i+=4){
      if(png.data[i]>206&&png.data[i+1]>165||png.data[i+1]>200&&png.data[i+2]>150)bright++
    }
    assert(bright>png.width*png.height*.003,'unpainted dial '+k+' '+bright)
   }
   if(['tempo','duration','memory','rotation'].includes(k)){
    await hit('recall-start')
    await tap('recall-start')
    if(k==='duration')await wait(480)
    if(k==='tempo'){
      await page.waitForSelector('[data-testid="instinct-submit"]:not([aria-disabled="true"])')
      for(let n=0;n<4;n++){await tap('instinct-submit');await wait(460)}
    }
    if(k==='memory'){
      await id('recall-cell-0').waitFor()
      const cells=seed!=null?recallRound('memory',seed).cells:Array.from({length:6},(_,i)=>i)
      for(const cell of cells){
        if(await id('instinct-submit').isEnabled())break
        await tap('recall-cell-'+cell)
      }
    }
    if(k==='rotation')await tap('recall-forward')
   }else if(['count','center','landing','split'].includes(k)){
    if(k==='count'||k==='landing')await tap('spatial-replay')
    await tap('spatial-plus')
   }else if(k==='circle'){
    const [x,y,w,h]=await hit('instinct-board')
    const {center:c,radius:r}=seed===undefined?{center:{x:500,y:500},radius:290}:circleRound(seed)
    const position=(i,n)=>[x+(c.x+Math.cos(i*2*Math.PI/n)*r)*w/1000,y+(c.y+Math.sin(i*2*Math.PI/n)*r)*h/1000]
    if(seed!=null){
     await tap('circle-mode')
     await hit('circle-place')
     const p=position(0,16)
     await page.touchscreen.tap(...p)
     await tap('circle-undo')
     for(let i=0;i<=16;i++)await page.touchscreen.tap(...position(i,16))
     await shot('circle-points')
     assert(await id('instinct-submit').isEnabled())
     await tap('circle-reset')
     assert(!(await id('instinct-submit').isEnabled()))
     await tap('circle-mode')
    }
    if(seed!=null&&browser.browserType().name()==='chromium'){
     const session=await page.context().newCDPSession(page)
     const touch=(type,i)=>{
       const [x,y]=position(i??0,64)
       return session.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[{x,y,id:1}]})
     }
     try{
       await touch('touchStart',0)
       for(let i=1;i<=64;i++)await touch('touchMove',i)
       await touch('touchEnd')
       await wait(100)
       assert(await id('instinct-submit').isEnabled())
       await touch('touchStart',12)
       await touch('touchMove',34)
       await touch('touchMove',54)
       await touch('touchCancel')
       await wait(100)
       assert(await id('instinct-submit').isEnabled())
     }finally{await session.detach()}
    }else{
     await page.mouse.move(...position(0,64))
     await page.mouse.down()
     for(let i=1;i<=64;i++)await page.mouse.move(...position(i,64))
     await page.mouse.up()
    }
    if(seed!=null)await shot('circle-ink')
   }else if(extra){
    const [x,y,w,h]=await hit('instinct-board')
    if(k==='half'){
      const {value}=halfAnswer(seed)
      await page.touchscreen.tap(x+w*value/1000,y+h/2)
    }else if(k==='reflection'){
      const p=reflectionAnswer(seed)
      await page.touchscreen.tap(x+w*p.x/1000,y+h*p.y/500)
    }else{
      const round=parallelRound(seed),a=round.target*Math.PI/180
      const line=parallelLayout(round,w,h,width>height).player
      await page.touchscreen.tap(x+line.x+line.radius*Math.cos(a),y+line.y+line.radius*Math.sin(a))
    }
   }else if(k==='half'){
    await tap('half-plus')
   }else if(k==='reflection'){
    await tap('reflection-right')
   }else if(k==='parallel'){
    await tap('parallel-right')
   }else if(k==='read'){
     if(seed!=null){
       for(const [v,d] of [['0','↑'],['359,9','↓']]){
         await id('angle-input').fill(v)
         await tap('instinct-submit')
         assert((await id('angle-hint').innerText()).includes(d))
         assert.equal(await id('angle-result').count(),0)
       }
     }
     await id('angle-input').fill(seed==null?'126,5':String(angleRound('read',seed).target))
   }
   else if(k==='create'&&seed===137){
     const [x,y,w]=await hit('instinct-board')
     const a=angleRound(k,seed),rad=(a.base+a.target)*Math.PI/180
     await page.touchscreen.tap(Math.round(x+w*(.5+.41*Math.sin(rad))),Math.round(y+w*(.5-.41*Math.cos(rad))))
   }else await tap('angle-right')
   await hit('instinct-submit')
   await tap('instinct-submit')
   await id('instinct-score').waitFor()
   await wait(240)
   await shot(k+'-out')
   await hit('instinct-next')
   const points=parseInt(await id('instinct-score').innerText(),10)
   assert(Number.isInteger(points)&&points>=0&&points<=100)
   if(k==='circle'){
     await id('circle-proof').waitFor()
     await hit('circle-tip')
     assert((await id('circle-tip').innerText()).length>4)
     const grades=(await id('circle-proof').innerText()).match(/\d+(?:[.,]\d+)?%/g)??[]
     assert.equal(grades.length,4,'Every Circle result explains four measurements')
     if(points!==100)assert(grades.some(v=>v!=='100%'),grades.join(' '))
   }
   if(extra)assert(points>=90,k+' accurate touch gave '+points)
   if(seed===137&&['create','read','memory'].includes(k))assert(points>=98,k+' '+points)
   console.log(tag,k,points)
   return points
 }
 try{
   if(scope!=='round'&&!connected&&!range){
    await page.goto(base+'?instinct=create&seed=245&locale='+locale)
    await id('instinct-board').waitFor()
    await wait(350)
    const [x,y,w]=await hit('instinct-board')
    const a=angleRound('create',245),r=(a.base+a.target)*Math.PI/180
    await page.touchscreen.tap(Math.round(x+w*(.5+.35*Math.sin(r))),Math.round(y+w*(.5-.35*Math.cos(r))))
    await tap('instinct-submit')
    assert(parseInt(await id('instinct-score').innerText(),10)>=95,'grip-adjacent tap was lost')
    await page.goto(base+'?instinct=create&seed=137&locale='+locale)
    for(const k of scope==='circle'?['circle']:extra?['half','reflection','parallel','circle']:instruments){
     if(k!=='create')await page.goto(base+'?instinct='+k+'&seed=137&locale='+locale)
     const n=await solve(k,137)
     await page.waitForFunction(({key,k,n})=>JSON.parse(localStorage.getItem(key)).save.instinctPractice?.[k]?.[0]?.score===n,{key,k,n})
     if(k==='create'){
       await page.reload()
       await tap('angle-left')
       await tap('instinct-submit')
       await id('instinct-score').waitFor()
       assert.equal((await id('instinct-previous').innerText()).split(' ').at(-1),String(n))
       await wait(340)
       assert.deepEqual((await read()).instinctPractice[k].filter(t=>t.seed===137),[{seed:137,score:n}])
     }
     await tap('instinct-next')
     await id('instinct-submit').or(id('recall-start')).first().waitFor()
     if(k==='create'){
      await tap('instinct-back')
      await id('instinct-studio').waitFor()
      await tap('instinct-today')
      await tap('practice-create')
      await id('angle-request').waitFor()
     }
    }
   }
   if(scope!=='solo'&&!extra){
    now=range?'endless':'daily'
    await page.goto(base+'?locale='+locale)
    await tap('size-plus')
    await tap('drop')
    await id('plotNext').waitFor()
    await page.reload()
    await tap('tab-Play')
    if(connected)await id('play-room').waitFor()
    await tap('pick-perfect')
    await tap('mode-'+now)
    if(range)assert((await id('instinct-entry').innerText()).includes('×16'))
    await shot('lobby')
    await tap('launch')
    const scores=[]
    for(let i=0;i<(range?3:5);i++){
      const k=(await page.locator(instruments.map(t=>'[data-testid="instinct-'+t+'"]').join(',')).first()
       .getAttribute('data-testid')).slice(9)
      scores.push(await solve(k))
      await tap('instinct-next')
      await wait(380)
    }
    await id('instinct-review').waitFor()
    const total=Math.round(scores.reduce((a,b)=>a+b)/scores.length)
    assert.equal(parseInt(await id('instinct-total').innerText(),10),total)
    await shot('summary')
    const card=(await read()).history[0]
    assert.equal(card.edition,'instinct-1')
    assert.equal(card.mode,range?'endless':'daily')
    if(range)assert.equal(card.variant,'range-2')
    if(connected){
      assert.equal(settlements.length,1)
      const verdict=await settlements[0]
      assert.equal(verdict.ok,true)
      assert.equal(verdict.score,total)
      assert.equal(verdict.elapsedMs,card.ms)
      console.log('server-confirmed',tag,total)
    }
    assert.deepEqual(card.skills.map(x=>x.score),scores)
    await tap('instinct-again')
    await id('instinct-board').waitFor()
    assert.deepEqual((await read()).history[0],card)
   }
   assert.deepEqual(errors,[])
 }catch(e){
   console.log(tag,now,errors.slice(-2),(await page.locator('body').innerText()).slice(-260))
   await shot('failure-'+now)
   throw e
 }finally{await page.close()}
}
for(const engine of [chromium,webkit]){
 if(only&&only!=='both'&&engine.name()!==only)continue
 const browser=await engine.launch()
 try{
  for(const v of [['en',390,844],['sr',320,568],['bs',568,250],['hr',640,320]]){
   if(!process.argv[5]||process.argv[5]===v[0])await journey(browser,v)
  }
 }finally{await browser.close()}
}
