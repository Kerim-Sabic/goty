// Local unranked challenge. No writes to the play service, no injected DOM events.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {lockpick,lockpickKeys,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
if(!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/.test(base)||new URL(base).href!==base)throw Error('Use a local loopback export')
const dir='.cache/quality/mesa/lockpick/'+new URL(base).port
await mkdir(dir,{recursive:true})
const before=process.argv.includes('--before')
if(before&&process.argv.includes('--strict'))throw Error('Choose one mode')
const reports=[]
async function run(engine,browser,locale,desktop){
 const sr=locale==='sr',mobile=!desktop
 const viewport=desktop?{width:1280,height:800}:sr?{width:320,height:568}:{width:390,height:844}
 const tag=[engine.name(),locale,viewport.width].join('-')
 const row={tag,failures:[],checks:0}
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,locale:sr?'sr-RS':'en-US',serviceWorkers:'block'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),letter=l=>'key-'+l
 p.setDefaultTimeout(6000)
 p.on('pageerror',()=>row.failures.push('page error'))
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>{
   const req=r.request()
   return req.method()==='GET'&&new URL(req.url()).origin+'/'===base?r.continue():r.abort()
 })
 const round=lockpick.generate(25,'easy',locale,'endless'),answer=round.secrets[0]
 const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 const shot=async name=>{
   await frame()
   await p.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
 }
 const check=(ok,msg)=>{row.checks++;if(!ok)row.failures.push(msg)}
 const read=()=>p.locator('[data-testid^="dial-0-"]').evaluateAll(ds=>ds.map(d=>{
   const glyph=d.getAttribute('aria-label').split(': ')[1].split(',')[0]
   return glyph.length===1?glyph.toLowerCase():'_'
 }).join(''))
 async function expect(word,label){
   await frame()
   const got=await read()
   check(got===word.padEnd(5,'_'),label+' '+got)
 }
 async function point(k){
   const b=await id(k).boundingBox()
   return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}
 }
 const tap=async k=>{
   const {x,y}=await point(k)
   await p.touchscreen.tap(x,y)
 }
 const clear=async()=>{
   for(let i=0;i<5;i++)await p.keyboard.press('Backspace')
 }
 async function layout(){
   await frame()
   return p.evaluate(()=>{
     const keys=[...document.querySelectorAll('[data-testid^="key-"]')]
     const rect=el=>el.getBoundingClientRect()
     const hit=el=>{
       const {x,y,width:w,height:h}=rect(el)
       return el.contains(document.elementFromPoint(x+w/2,y+h/2))
     }
     const erase=document.querySelector('[data-testid=lockpick-erase]')
     const go=document.querySelector('[data-testid=lockpick-try]')
     const dials=[...document.querySelectorAll('[data-testid^="dial-0-"]')]
     return {keys:keys.length,minW:Math.min(...keys.map(k=>rect(k).width)),minH:Math.min(...keys.map(k=>rect(k).height)),
       missed:keys.filter(k=>!hit(k)).length,erase:hit(erase),bottom:Math.max(rect(go).bottom,rect(erase).bottom),
       eraseH:rect(erase).height,goH:rect(go).height,top:Math.min(...keys.map(k=>rect(k).top)),
       dials:dials.filter(d=>rect(d).top>=0&&rect(d).bottom<=innerHeight).length,
       inputs:document.querySelectorAll('input,textarea').length}
   })
 }
 let stage='start'
 try{
   await p.goto(base+'?game=lockpick&mode=endless&difficulty=easy&seed=25&locale='+locale+(sr?'&large=1':''),{waitUntil:'domcontentloaded'})
   await id('lockpick-erase').waitFor({timeout:18000})
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   row.start=await layout()
   const s=row.start
   check(s.keys===lockpickKeys(locale).flat().length&&!s.missed&&s.erase&&s.dials===5&&s.bottom<=viewport.height+1,'initial layout')
   if(desktop){
     stage='repeat'
     const down=async k=>{for(let i=0;i<4;i++)await p.keyboard.down(k);await p.keyboard.up(k)}
     await down('a')
     await expect(sr?'а':'a','held letter')
     await p.keyboard.press('Enter')
     await expect(sr?'а':'a','partial Enter')
     await p.keyboard.type(sr?'ljnjk':'bcd')
     await expect(sr?'аљњк':'abcd','sequence')
     await down('Backspace')
     await expect('','repeat erase')
     await clear()
   }else{
     stage='tap'
     const seq=sr?'љжљжж':'qpqpp'
     const points=await Promise.all([...seq].map(l=>point(letter(l))))
     const t=performance.now()
     for(const {x,y} of points)await p.touchscreen.tap(x,y)
     row.burstMs=Math.round(performance.now()-t)
     await expect(seq,'rapid taps')
     await tap('lockpick-erase')
     await expect(seq.slice(0,4),'erase')
     await clear()
     if(engine===chromium){
       stage='overlap'
       await p.evaluate(()=>{
         window.contacts=[]
         for(const type of ['touchstart','touchend','touchcancel']){
           document.addEventListener(type,e=>window.contacts.push({
             type, trusted:e.isTrusted,active:e.touches.length,time:Math.round(e.timeStamp),
             changed:[...e.changedTouches].map(t=>t.target.closest('[data-testid]')?.dataset.testid)
           }),true)
         }
       })
       const c=await ctx.newCDPSession(p)
       const send=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints})
       const a={...points[0],id:1},b={...points[1],id:2},erase={...await point('lockpick-erase'),id:3}
       // Land and lift a second thumb repeatedly without lifting the first.
       await send('touchStart',[a])
       for(let i=0;i<3;i++){
         await send('touchStart',[a,b])
         await send('touchEnd',[b])
       }
       await send('touchEnd',[])
       await expect(seq[0]+seq[1].repeat(3),'held first')
       await clear()
       await send('touchStart',[a])
       await frame()
       await send('touchStart',[a,erase])
       await frame()
       await send('touchEnd',[erase])
       await send('touchEnd',[])
       await frame()
       row.afterOverlapErase=await read()
       check(row.afterOverlapErase===(before?seq[0]+'____':'_____'),'overlap erase')
       await shot('overlap')
       await clear()
       // Start with erase already enabled. The first thumb adds a second letter.
       await tap(letter(seq[1]))
       await send('touchStart',[a])
       await frame()
       await send('touchStart',[a,erase])
       await frame()
       await send('touchEnd',[erase])
       await send('touchEnd',[])
       await frame()
       row.preEnabled=await read()
       check(row.preEnabled===(before?seq[1]+seq[0]+'___':seq[1]+'____'),'pre-enabled erase')
       await clear()
       await tap(letter(seq[0]))
       await tap(letter(seq[1]))
       await tap(letter(seq[0]))
       await tap('lockpick-erase')
       await tap('lockpick-erase')
       await expect(seq[0],'rapid second erase')
       await send('touchStart',[erase])
       await frame()
       await send('touchCancel',[])
       await frame()
       row.cancel=await read()
       check(row.cancel===seq[0]+'____','cancel erased')
       await tap('lockpick-erase')
       await expect('','erase after cancellation')
       // Cancel an overlap, slide off the target, then release the first thumb
       // before the second. The latter must still erase exactly one letter.
       await send('touchStart',[a])
       await frame()
       await send('touchStart',[a,erase])
       await send('touchCancel',[])
       await expect(seq[0],'overlap cancel')
       await clear()
       await send('touchStart',[a])
       await frame()
       await send('touchStart',[a,erase])
       await send('touchMove',[a,{...erase,x:erase.x-90}])
       await send('touchEnd',[{...erase,x:erase.x-90}])
       await send('touchEnd',[])
       await expect(seq[0],'overlap slide away')
       await send('touchStart',[b])
       await frame()
       await send('touchStart',[b,erase])
       await send('touchEnd',[b])
       await frame()
       await send('touchEnd',[])
       if(!before)await expect(seq[0],'release letter first')
       await clear()
       for(const {x,y} of points)await p.touchscreen.tap(x,y)
       const submit={...await point('lockpick-try'),id:4}
       await send('touchStart',[submit])
       await frame()
       await send('touchCancel',[])
       await frame()
       check(await id('lockpick-try').isEnabled(),'cancel submitted')
       await expect(seq,'cancel changed dials')
       await clear()
       await c.detach()
     }
     stage='resize'
     await tap(letter(seq[0]))
     await p.setViewportSize({width:568,height:320})
     // WebKit can resize the viewport before React Native recomputes the keypad.
     await p.waitForFunction(()=>innerWidth===568&&document.querySelector('[data-testid^=key-]').getBoundingClientRect().left>250)
     row.landscape=await layout()
     check(row.landscape.keys===s.keys&&!row.landscape.missed&&row.landscape.erase&&row.landscape.bottom<=321,'landscape controls')
     await expect(seq[0],'rotate')
     await shot('landscape')
     await p.setViewportSize({width:568,height:234})
     await p.waitForFunction(old=>innerHeight===234&&(old||document.querySelector('[data-testid=lockpick-erase]').getBoundingClientRect().bottom<=234),before)
     row.short=await layout()
     await shot('short')
     const sh=row.short
     if(before)await id('lockpick-erase').tap()
     else{
       check(sh.keys===s.keys&&!sh.missed&&sh.erase&&sh.bottom<=234&&sh.top>=0&&sh.dials===5,'short controls on screen')
       check(sh.minH>=44&&sh.goH>=44&&sh.eraseH>=44,'short touch heights')
       await tap('lockpick-erase')
     }
     await expect('','short erase')
     await p.setViewportSize(viewport)
     await p.waitForFunction(v=>{
       const first=document.querySelector('[data-testid^=key-]').getBoundingClientRect()
       const erase=document.querySelector('[data-testid=lockpick-erase]').getBoundingClientRect()
       return innerWidth===v.width&&innerHeight===v.height&&first.left<30&&erase.bottom>v.height-30&&erase.bottom<=v.height
     },viewport)
     await frame()
     await clear()
   }
   stage='miss'
   const miss=answer[0]+(sr?'љљљљ':'zzzz')
   const type=async word=>{
     for(const l of word){
       if(mobile)await tap(letter(l))
       else if(l==='љ')await p.keyboard.type('lj')
       else await p.keyboard.press(sr?({'к':'k','р':'r','е':'e','д':'d','а':'a','љ':'l'})[l]:l)
     }
   }
   if(mobile&&engine===chromium){
     await type(miss.slice(0,4))
     const c=await ctx.newCDPSession(p)
     const send=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints})
     const last={...await point(letter(miss[4])),id:1}
     const submit={...await point('lockpick-try'),id:2}
     await send('touchStart',[last])
     await expect(miss,'held fifth letter')
     check(await id('lockpick-try').isEnabled(),'try disabled')
     await send('touchStart',[last,submit])
     await frame()
     await send('touchEnd',[submit])
     await send('touchEnd',[])
     await frame()
     row.tryAccepted=await id('lockpick-try').isDisabled()
     row.contacts=await p.evaluate(()=>window.contacts)
     check(row.contacts.every(e=>e.trusted),'untrusted input')
     for(const target of ['lockpick-erase','lockpick-try']){
       const events=row.contacts.filter(e=>e.changed.includes(target))
       check(events.some(e=>e.type==='touchstart'&&e.active===2)&&events.some(e=>e.type==='touchend'&&e.active===1)&&events.some(e=>e.type==='touchcancel'),'incomplete trace '+target)
     }
     check(row.tryAccepted!==before,'held submit')
     await shot('overlap-try')
     if(!row.tryAccepted)await tap('lockpick-try')
     await c.detach()
   }else{
     await type(miss)
     await expect(miss,'first attempt')
     if(desktop)await p.keyboard.press('Enter')
     else await tap('lockpick-try')
   }
   await p.waitForFunction(()=>document.querySelector('[data-testid=dial-0-0]')?.getAttribute('aria-label')?.includes(',')&&
     !document.querySelector('[data-testid^=key-]')?.hasAttribute('aria-disabled'))
   await shot('miss')
   check((await id('lockpick-tries').getAttribute('aria-label')).includes('2'),'attempt number')
   stage='correction'
   await type(answer[1])
   if(mobile)await tap('lockpick-erase')
   else await p.keyboard.press('Backspace')
   await expect(answer[0],'locked erase')
   await type(answer.slice(1))
   await expect(answer,'correction')
   if(desktop){
     await p.keyboard.down('Enter')
     await p.keyboard.down('Enter')
     await p.keyboard.up('Enter')
   }else await tap('lockpick-try')
   await id('lockpick-score').waitFor()
   row.score=Number(await id('lockpick-score').innerText())
   check(row.score===lockpickView(round,[[...miss],[...answer]]).score,'score')
   await shot('solved')
   await id('lockpick-continue').click()
   await id('results').waitFor()
 }catch(e){
   row.failures.push(stage+' '+e.name+' '+(e.stack?.match(/ergonomics.mjs:\d+/)?.[0]??''))
   await shot('failure').catch(()=>{})
 }finally{
   await ctx.close()
   reports.push(row)
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.checks,row.failures.join('; ')||'PASS')
 }
}
async function shortRun(engine,browser,locale,four){
 const tag=engine.name()+'-'+locale+'-234-'+(four?'four':'one')
 const row={tag,checks:0,failures:[]}
 const ctx=await browser.newContext({viewport:{width:568,height:234},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const p=await ctx.newPage(),id=k=>p.getByTestId(k)
 p.on('pageerror',()=>row.failures.push('page error'))
 p.setDefaultTimeout(8000)
 const capture=async stage=>{
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
   const obs=await p.evaluate(()=>{
     const field=document.querySelector('[data-testid=playfield]')
     const rect=el=>el.getBoundingClientRect()
     const group=sel=>[...document.querySelectorAll(sel)]
     const dials=group('[data-testid^=dial-]')
     const visible=el=>{
       const r=rect(el)
       return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1
     }
     const buttons=group('[data-testid^=key-],[data-testid=lockpick-try],[data-testid=lockpick-erase],[data-testid=lockpick-continue]')
     const label=document.querySelector('[data-testid=lockpick-status]')
     return {missed:buttons.filter(el=>{
       const r=rect(el)
       return !visible(el)||r.height<44||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
     }).length,scroll:field.scrollTop,dials:dials.filter(visible).length,clipped:label.scrollHeight>label.clientHeight+1}
   })
   row[stage]=obs
   row.checks++
   if(obs.missed||obs.scroll||obs.dials!==(four?20:5)||obs.clipped)row.failures.push(stage+' bounds')
   await p.screenshot({path:dir+'/'+tag+'-'+stage+'.png'})
 }
 try{
   const round=lockpick.generate(25,'easy',locale,'endless',four?'four':undefined)
   await p.goto(base+'?game=lockpick&mode=endless&difficulty=easy&seed=25&locale='+locale+'&large=1'+(four?'&variant=four':''),{waitUntil:'domcontentloaded'})
   await id('lockpick-erase').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await capture('start')
   const attempts=[]
   for(const word of round.secrets){
     const letters=lockpickLetters(word,locale)
     for(const l of letters)await id('key-'+l).tap()
     if(!attempts.length)await capture('ready')
     await id('lockpick-try').tap()
     attempts.push(letters)
     if(lockpickView(round,attempts).solved)break
     await p.waitForFunction(()=>!document.querySelector('[data-testid^=key-]').hasAttribute('aria-disabled'))
     if(attempts.length===1)await capture('feedback')
   }
   await id('lockpick-score').waitFor()
   await capture('solved')
   row.checks++
   if(Number(await id('lockpick-score').innerText())!==lockpickView(round,attempts).score)row.failures.push('wrong score')
   await id('lockpick-continue').tap()
   await id('results').waitFor()
 }catch(e){
   row.failures.push(e.name+' '+(e.stack?.match(/ergonomics.mjs:\d+/)?.[0]??''))
   await p.screenshot({path:dir+'/'+tag+'-failure.png'}).catch(()=>{})
 }finally{
   await ctx.close()
   reports.push(row)
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.checks,row.failures.join('; ')||'PASS')
 }
}
for(const engine of [chromium,webkit]){
 if(process.env.OVERLAP&&engine!==chromium)continue
 const browser=await engine.launch()
 try{
   if(process.argv.includes('--short')){
     for(const locale of ['sr','bs','hr','en'])for(const four of [true,false])await shortRun(engine,browser,locale,four)
   }else for(const [locale,desktop] of [['sr',false],['en',false],['en',true],['sr',true]])if(!process.env.OVERLAP||!desktop)await run(engine,browser,locale,desktop)
 }finally{await browser.close()}
}
if(reports.some(r=>r.failures.length))process.exitCode=1
