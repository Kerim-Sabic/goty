// Hold the bitmap requests while answering on a cold local export.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'

const url=process.env.GAME_URL
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.argv.includes('--webkit')?webkit:chromium
const base=process.argv.includes('--before')
const out='.cache/quality/house-lights/'+new URL(url).port+'-'+engine.name()+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const browser=await engine.launch(),report=[]
try{
 for(const [width,height,locale,day,failed] of [[390,844,'en',false,false],[320,568,'sr',true,false],
  [568,234,'hr',true,true],[360,740,'bs',false,true]]){
  const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[],images=[]
  const shot=k=>p.screenshot({path:out+'/'+locale+'-'+k+'.png'})
  p.setDefaultTimeout(12000)
  let release
  const hold=new Promise(resolve=>{release=resolve})
  try{
   p.on('pageerror',e=>errors.push(e.message))
   await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
   await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.origin!==new URL(url).origin){errors.push('external');return r.abort()}
    if(u.pathname==='/_play')return r.abort()
    if(req.method()!=='GET'){errors.push('write');return r.abort()}
    if(/\/(grandstand\/arena|crowd\/stadium)[.]/.test(u.pathname)){
     images.push(u.pathname)
     // Let one day layer arrive early. Neither can be displayed alone.
     if(day&&!failed&&u.pathname.includes('crowd/stadium'))return r.continue()
     if(failed)return r.abort()
     await hold
    }
    return r.continue()
   })
   await p.addInitScript(()=>{
    const stats=window.arenaFrames={total:0,empty:0,illustrated:0,pending:0}
    const by=k=>document.querySelector('[data-testid="'+k+'"]')
    function observe(){
     const title=by('arena-marquee')
     if(title&&title.getBoundingClientRect().height){
      const base=by('arena-house')?.querySelector('img'),stage=by('arena-art')
      const ready=base?.complete&&base.naturalWidth>0
      const seatArt=[...(stage??document).querySelectorAll('[style*="background-image"]')]
        .find(i=>i.style.backgroundImage.includes('/grandstand/arena.'))
      const loaded=[...(stage??document).querySelectorAll('img')].some(i=>i.src.includes('/grandstand/arena.')&&i.complete&&i.naturalWidth>0)
      const painted=!!seatArt&&loaded&&seatArt.getBoundingClientRect().width>60&&(!stage||(
        getComputedStyle(stage).opacity==='1'&&[...stage.querySelectorAll('img')].every(i=>i.complete&&i.naturalWidth>0)))
      stats.total++
      if(ready)stats.illustrated++
      if(!ready&&!painted)stats.empty++
      if(stage&&!painted)stats.pending++
     }
     requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
   })
   const round=nobody.generate(11,'medium',locale,'endless')
   const panel=nobodyPanel(round,0),word=panel.picks.find(v=>v.hands===73).name
   const expected=nobodyResult(round,0,word)
   await p.goto(url+'?game=nobody&mode=endless&seed=11&difficulty=medium&locale='+locale+(day?'&variant=day':'')+(locale==='en'?'':'&large=1'),{waitUntil:'domcontentloaded'})
   await id('answer').waitFor()
   await p.waitForFunction(()=>window.arenaFrames.total>9)
   if(!base){
    await id('arena-house').waitFor()
    assert.equal(await id('arena-art').evaluate(e=>getComputedStyle(e).opacity),'0')
    await id('arena-house').locator('img').evaluate(i=>i.decode())
   }
   await shot('opening')
   const before=await id('answer').boundingBox()
   await id('answer').fill(word)
   await id('answer-submit').tap()
   await id('nobody-next').waitFor()
   await p.waitForFunction(()=>window.arenaFrames.total>25)
   const verify=async()=>{
    assert.equal(await p.locator('[data-testid^="seat-"]').count(),expected.pick.hands)
    assert.equal(await id('arena-score').innerText(),String(expected.score))
   }
   await verify()
   // A compact WebKit keyboard can keep resizing the sign on dismissal.
   // Observe the post-keyboard layout before the independent asset handoff.
   await p.evaluate(async()=>{
     await document.fonts.ready
     const el=document.querySelector('[data-testid="arena-marquee"]')
     const start=performance.now()
     let since=start,previous=''
     do{
       await new Promise(requestAnimationFrame)
       const rect=JSON.stringify(el.getBoundingClientRect())
       if(rect!==previous){since=performance.now();previous=rect}
     }while(performance.now()-since<250&&performance.now()-start<3000)
   })
   await shot('held')
   const settled=await id('arena-marquee').boundingBox()
   assert.ok(images.some(s=>s.includes('/grandstand/arena.')))
   if(day)assert.ok(images.some(s=>s.includes('/crowd/stadium.')))
   release()
   if(!base&&!failed)await id('arena-house').waitFor({state:'detached'})
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   if(failed&&!base)await id('arena-house').waitFor()
   await verify()
   await shot('result')
   assert.deepEqual(await id('arena-marquee').boundingBox(),settled)
   if(!base&&!failed){
    await p.waitForFunction(()=>document.querySelector('[data-testid="arena-art"]')&&
      getComputedStyle(document.querySelector('[data-testid="arena-art"]')).opacity==='1')
    await p.waitForFunction(()=>window.arenaFrames.total>window.arenaFrames.pending)
   }
   const stats=await p.evaluate(()=>window.arenaFrames)
   assert.deepEqual(errors,[])
   const row={locale,width,height,day,failed,before,stats}
   console.log(locale,stats)
   report.push(row)
   if(!base){
    assert.ok(stats.illustrated>=10)
    assert.ok(stats.empty<=1,'At most the initial decode frame may be empty')
   }
  }finally{release();await ctx.close()}
 }
}finally{
 await browser.close()
 await writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n')
}
