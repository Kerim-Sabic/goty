// Ordinary private Perfect links only. All input is through the rendered controls.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {generate,evaluateAngle,evaluateColor} from '../packages/game-core/perfect.ts'

const builds={before:process.env.BEFORE??'http://127.0.0.1:8453/',after:process.env.AFTER??'http://127.0.0.1:8455/'}
for(const url of Object.values(builds))assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)&&new URL(url).href===url)
const out='.cache/quality/mesa/perfect-controls'
await mkdir(out,{recursive:true})
const rows=[]
const tracks=['slider-hue','slider-sat','slider-light']
const channels=['h','s','l']
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
function bounds(el){
 const r=el.getBoundingClientRect()
 let top=0,bottom=innerHeight,left=0,right=innerWidth
 for(let a=el.parentElement;a;a=a.parentElement){
   const s=getComputedStyle(a),b=a.getBoundingClientRect()
   if(s.overflowY!=='visible'){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)}
   if(s.overflowX!=='visible'){left=Math.max(left,b.left);right=Math.min(right,b.right)}
 }
 const round=x=>Math.round(x*10)/10
 return {x:round(r.left),y:round(r.top),w:round(r.width),h:round(r.height),
   clipped:round(Math.max(0,top-r.top,r.bottom-bottom,left-r.left,r.right-right)),
   center:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
   label:el.getAttribute('aria-label'),role:el.getAttribute('role')??el.tagName,tab:el.tabIndex}
}
async function trial(browser,build,locale,kind,pinned){
 const small=locale==='sr',width=small?320:390,height=small?568:844
 const mode=pinned?'endless':'duel',seed=pinned?25:kind==='angle'?21:7
 const variant=pinned?kind:undefined,base=builds[build]
 const url=base+'?game=perfect&mode='+mode+'&seed='+seed+'&locale='+locale+'&difficulty=medium'+(variant?'&variant='+variant:'')
 const t=generate(seed,'medium',locale,mode,variant).tests[0]
 assert.equal(t.kind,kind)
 const tag=[build,browser.browserType().name(),locale,kind,mode].join('-')
 const row={tag,problems:[],boxes:{},taps:[]}
 rows.push(row)
 const expect=(ok,label)=>{if(!ok)row.problems.push(label)}
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale,
   serviceWorkers:'block',reducedMotion:small?'reduce':'no-preference',colorScheme:small?'dark':'light'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(8500)
 p.on('pageerror',()=>row.problems.push('page error'))
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const value=async k=>Number(await id(k).getAttribute('aria-valuenow'))
 const shot=async suffix=>{await frame(p);await p.screenshot({path:out+'/'+tag+'-'+suffix+'.png'})}
 const checkBox=async(k,control=true,storeAs=k)=>{
   const b=row.boxes[storeAs]=await id(k).evaluate(bounds)
   expect(b.clipped<=.5,k+' clipped')
   if(control)expect(b.center&&b.h>=43.9&&b.w>=43.9,k+' hit area')
   return b
 }
 async function keys(k,step){
   const start=await value(k)
   await id(k).press('ArrowRight')
   expect(await value(k)===start+step,k+' right')
   await id(k).press('ArrowLeft')
   expect(await value(k)===start,k+' left')
 }
 async function buttons(k,plus,minus,step){
   const start=await value(k)
   await tap(plus)
   expect(await value(k)===start+step,k+' touch +')
   await tap(minus)
   expect(await value(k)===start,k+' touch -')
   await id(plus).press('Enter')
   expect(await value(k)===start+step,k+' enter +')
   await id(minus).press('Space')
   expect(await value(k)===start,k+' space -')
 }
 await ctx.routeWebSocket('**/*',s=>{row.problems.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin+'/'!==base||req.method()!=='GET'){
     if(u.origin+'/'!==base||u.pathname!=='/_play'||req.postDataJSON()?.op!=='hello')row.problems.push('unexpected request')
     return r.abort()
   }
   if(req.resourceType()==='document'){
     const response=await r.fetch({maxRedirects:0})
     return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
   }
   return r.continue()
 })
 await p.addInitScript(small=>{
   localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,large:small,reduced:small,calm:small,sound:false,music:false}))
   const hue=()=>document.querySelector('[data-testid="slider-hue"]')
   const watch=new MutationObserver(()=>{if(hue()){window.mixed=performance.now();watch.disconnect()}})
   watch.observe(document,{subtree:true,childList:true})
   window.contacts=[]
   addEventListener('touchstart',e=>{
     const rail=e.target.closest('[data-testid^="slider-"]')
     if(!rail||!window.mixed)return
     const b=rail.getBoundingClientRect(),px=e.touches[0].clientX-b.left
     window.contacts.push({k:rail.dataset.testid,ms:Math.round(performance.now()-window.mixed),px,width:b.width,real:e.isTrusted})
   },true)
 },small)
 try{
   await p.goto(url,{waitUntil:'domcontentloaded'})
   await id(kind==='angle'?'angle-pad':'color-target').waitFor()
   assert.equal(await id('precision-rule').count(),0)
   const settings=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings)
   assert.equal(settings.large,small)
   assert.equal(settings.calm,small)
   let ev
   if(kind==='color'){
     await tap('perfect-cta')
     const hue=id(tracks[0])
     await hue.waitFor()
     const point=async(k,f)=>{
       const b=await id(k).boundingBox()
       return [b.x+b.width*f,b.y+b.height/2]
     }
     const hit=async(k,xy)=>{
       await p.touchscreen.tap(...xy)
       await frame(p)
       const contact=await p.evaluate(()=>window.contacts.at(-1))
       assert.ok(contact?.real&&contact.k===k)
       const min=Number(await id(k).getAttribute('aria-valuemin')),max=Number(await id(k).getAttribute('aria-valuemax'))
       const expected=Math.round(min+contact.px/contact.width*(max-min)),actual=await value(k)
       const thumb=await id(k).evaluate(el=>{
         const b=el.getBoundingClientRect(),r=el.lastElementChild.getBoundingClientRect()
         return r.x+r.width/2-b.x
       })
       row.taps.push({...contact,expected,actual,thumb})
       expect(Math.abs(thumb-contact.px)<1.5,k+' thumb '+row.taps.length)
       expect(Math.abs(actual-expected)<=1,k+' mapping '+row.taps.length)
     }
     const xy=await point(tracks[0],.82)
     await hit(tracks[0],xy)
     await shot('first')
     await p.evaluate(()=>new Promise(resolve=>{
       const tick=()=>performance.now()-window.mixed-window.contacts[0].ms>=1400?resolve():requestAnimationFrame(tick)
       tick()
     }))
     await hit(tracks[0],xy)
     expect(row.taps[0].ms<300,'late first touch')
     expect(row.taps[1].ms-row.taps[0].ms>=1399,'late sample timing')
     expect(row.taps[0].actual===row.taps[1].actual,'hue drift')
     await hit(tracks[1],await point(tracks[1],.31))
     await hit(tracks[2],await point(tracks[2],.71))
     for(const k of tracks){
       for(const key of [k,k+'-minus',k+'-plus'])await checkBox(key)
       const step=k===tracks[0]?3:2
       await keys(k,step)
       await buttons(k,k+'-plus',k+'-minus',step)
     }
     const guess={}
     for(const [i,k] of tracks.entries())guess[channels[i]]=await value(k)
     row.guess=guess
     expect(channels.every(c=>guess[c]!==t.start[c]),'default channel')
     ev=evaluateColor(t,{kind,guess},'medium')
   }else{
     await p.evaluate(()=>document.fonts.ready.then(()=>{}))
     await shot('start')
     const ref=await checkBox('angle-ref',false)
     const board=await checkBox('angle-board',false)
     await checkBox('angle-pad')
     for(const k of ['angle-dec','angle-inc'])await checkBox(k)
     expect(ref.y+ref.h<=board.y+.5,'reference overlap')
     assert.equal(await value('angle-pad'),t.startDeg)
     await keys('angle-pad',1)
     await buttons('angle-pad','angle-inc','angle-dec',1)
     const wanted=pinned?34:114
     const b=await id('angle-pad').boundingBox(),rad=(t.playerBaseDeg+wanted)*Math.PI/180
     await p.touchscreen.tap(b.x+b.width*(.5+.38*Math.cos(rad)),b.y+b.height*(.5-.38*Math.sin(rad)))
     await frame(p)
     const angleDeg=await value('angle-pad')
     expect(Math.abs(angleDeg-wanted)<=2,'angle mapping')
     row.guess=angleDeg
     ev=evaluateAngle(t,{kind,angleDeg},'medium')
   }
   await checkBox('perfect-cta')
   await shot('input')
   await tap('perfect-cta')
   row.score=Number(await id('perfect-craft-score').innerText())
   row.expected=ev.score
   row.feedback=await id('perfect-feedback').innerText()
   expect(row.score===ev.score,'score')
   if(kind==='angle'){
     expect([t.targetDeg,row.guess].every(v=>row.feedback.includes(v+'°')),'angle feedback')
     const box=await checkBox('angle-ref',false,'revealed-ref')
     const slate=await checkBox('angle-board',false,'revealed-board')
     row.shift={reference:box.y-row.boxes['angle-ref'].y,board:slate.y-row.boxes['angle-board'].y}
     expect(Math.abs(row.shift.reference)<=1&&Math.abs(row.shift.board)<=1,'reference jump')
   }else{
     const colors=await p.evaluate(([guess,target])=>[guess,target].map(({h,s,l},i)=>{
       const el=document.querySelector('[data-testid="color-'+(i?'target':'mix')+'"]')
       const test=document.createElement('div')
       test.style.backgroundColor='hsl('+h+','+s+'%,'+l+'%)'
       return [getComputedStyle(el).backgroundColor,test.style.backgroundColor]
     }),[row.guess,t.target])
     row.colors=colors
     expect(colors.every(([a,b])=>a===b),'revealed colors')
   }
   await shot('reveal')
 }catch(e){
   row.failure=e.name+' '+e.message.split('\n')[0].slice(0,110)+' '+e.stack?.match(/perfect-controls.mjs:\d+/)?.[0]
   await shot('error').catch(()=>{})
 }finally{
   await ctx.close()
   console.log(tag,row.taps.map(t=>t.actual).join('/'),row.score,row.failure??row.problems.join(','))
   await writeFile(out+'/report.json',JSON.stringify(rows,null,2))
 }
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{
   for(const pinned of [true,false])for(const locale of ['sr','en'])for(const build of Object.keys(builds))
     for(const kind of ['color','angle'])await trial(browser,build,locale,kind,pinned)
 }finally{await browser.close()}
}
assert.ok(rows.length&&rows.every(r=>!r.failure&&(!r.tag.startsWith('after')||!r.problems.length)),'See local report')
