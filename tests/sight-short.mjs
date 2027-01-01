// Public guest challenge parameters only. Read the local save after settlement.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {chain} from '../packages/game-core/scale.ts'
import {band,scalePractice,shiftSize,tick} from '../packages/game-core/scalePresentation.ts'
import {scaleStage,projectPair,magnify} from '../packages/game-core/scaleCamera.ts'
import anchors from '../art/scale/anchors.json' with {type:'json'}
import sizes from '../art/benchmarks/sizes.json' with {type:'json'}

const base=process.env.GAME_URL??'http://127.0.0.1:8545/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const dir='.cache/quality/nabke/sight-short/'+new URL(base).port+'-'+(before?'before':'strict')+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const all=[]
function spec({id}){
 const a=anchors[id],s=sizes.find(x=>x.id===id)
 const ppm=a?.real.pxPerMeter??s.pxPerMeter
 return {width:(a?.pxWidth??s.width)/ppm,height:(a?.pxHeight??s.height)/ppm,size:768/ppm}
}

function inspect(){
 const id=k=>document.querySelector('[data-testid="'+k+'"]')
 const field=id('scale')
 const rect=b=>({x:b.x,y:b.y,w:b.width,h:b.height})
 const box=e=>e?rect(e.getBoundingClientRect()):null
 const controls={}
 for(const k of ['size-fine','size-reset','size-minus','size-plus','ruler','drop','reveal-skip','scale-stamp']){
   const el=id(k)
   if(!el)continue
   const b=box(el)
   controls[k]={...b,hit:el.contains(document.elementFromPoint(b.x+b.w/2,b.y+b.h/2)),
     disabled:el.getAttribute('aria-disabled')==='true'}
 }
 const labels=[...field.querySelectorAll('*')].filter(e=>!e.children.length&&e.textContent.trim()).map(e=>{
   const range=document.createRange()
   range.selectNodeContents(e)
   return {text:e.textContent.trim(),...rect(range.getBoundingClientRect()),box:box(e)}
 })
 const image=k=>{
   const img=id(k)?.querySelector('img')
   if(!img)return
   const loaded=img.complete&&img.naturalWidth===768
   let pixels=0
   if(loaded){
     const c=document.createElement('canvas')
     c.width=c.height=24
     const ctx=c.getContext('2d')
     ctx.drawImage(img,0,0,24,24)
     for(const x of ctx.getImageData(0,0,24,24).data)pixels=(Math.imul(pixels,31)+x)>>>0
   }
   return {...box(img),asset:img.src.startsWith('blob:')?null:img.src.split('/').pop().split('.')[0],loaded,pixels}
 }
 return {w:innerWidth,h:innerHeight,scroll:id('playfield').scrollTop,labels,controls,
   scene:box(id('scale-scene')),a:image('scale-reference'),b:image('scale-target'),
   mag:box(id('scale-magnifier')),zoom:id('scale-magnifier')?.textContent,detail:image('scale-magnifier'),
   value:+id('ruler').getAttribute('aria-valuenow'),reading:id('guess').textContent.trim(),
   fine:id('size-fine').getAttribute('aria-pressed'),stamp:id('scale-stamp')?.getAttribute('aria-label'),
   score:id('result-score')?.textContent}
}

async function play(browser,locale,width,height,seed){
 const engine=browser.browserType().name(),sr=locale==='sr',tag=[engine,locale,width,height,seed].join('-')
 const viewport={width,height},round=scalePractice.generate(seed,'easy',locale,'endless')
 const a=chain[round.reference],b=chain[round.piece],A=spec(a),B=spec(b),{lo,hi,step}=band(b.unit)
 const fmt=(n,u)=>String(n).replace('.',sr?',':'.')+' '+(sr?({cm:'см',m:'м',km:'км'})[u]:u)
 const row={tag,issues:[],states:{}}
 all.push(row)
 const check=(ok,issue)=>{if(!ok&&!row.issues.includes(issue))row.issues.push(issue)}
 const ctx=await browser.newContext({viewport,locale:sr?'sr-RS':'en-US',isMobile:true,hasTouch:true,
   colorScheme:sr?'dark':'light',serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>{row.error='socket';s.close()})
 await ctx.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url())
   if(u.origin+'/'!==base){row.error='outside loopback';return r.abort()}
   if(q.method()==='GET')return r.continue()
   if(u.pathname!=='/_play'||q.postDataJSON()?.op!=='hello')row.error='unexpected request'
   return r.abort()
 })
 const p=await ctx.newPage(),cdp=engine==='chromium'?await ctx.newCDPSession(p):null
 p.setDefaultTimeout(5300)
 p.on('pageerror',e=>{row.error=e.message.slice(0,110)})
 const id=k=>p.getByTestId(k),shot=phase=>p.screenshot({path:dir+'/'+tag+'-'+phase+'.png'})
 const frames=async(n=3)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n>0)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),n)
 const save=()=>p.evaluate(()=>{
   const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
   return {rounds:s.rounds,length:s.history.length,score:s.history[0]?.score,game:s.history[0]?.game}
 })
 const rail=id('ruler'),value=async()=>Number(await rail.getAttribute('aria-valuenow'))
 const tap=async k=>{
   const r=await id(k).boundingBox()
   await p.touchscreen.tap(Math.round(r.x+r.width/2),Math.min(height-3,Math.round(r.y+r.height/2)))
   await frames()
 }
 const press=async k=>{await rail.focus();await p.keyboard.press(k);await frames()}
 const down=async(x,y)=>cdp?touch('touchStart',x,y):(await p.mouse.move(x,y),await p.mouse.down())
 const move=async(x,y)=>cdp?touch('touchMove',x,y):p.mouse.move(x,y,{steps:3})
 const up=async()=>cdp?touch('touchEnd'):p.mouse.up()
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y,id:1}]})
 const fits=(r,w,h)=>r&&r.x>=-1&&r.y>=-1&&r.x+r.w<=w+1&&r.y+r.h<=h+1
 const hit=(r,s)=>Math.min(r.x+r.w,s.x+s.w)-Math.max(r.x,s.x)>2&&Math.min(r.y+r.h,s.y+s.h)-Math.max(r.y,s.y)>2
 async function view(phase,n,photo=false){
   await frames()
   const s=await p.evaluate(inspect),reveal=phase==='solution'
   row.states[phase]=s
   if(photo)await shot(phase)
   check(s.w===width&&s.h===height&&s.scroll===0,'viewport')
   for(const [k,r] of Object.entries(s.controls)){
     if(!fits(r,width,height))check(false,k+' cropped')
     if(!r.disabled&&k!=='scale-stamp')check(r.hit&&r.w>=43.9&&r.h>=43.9,k+' hit')
   }
   for(const [i,label] of s.labels.entries()){
     check(fits(label,width,height),'text cropped')
     check(!s.labels.slice(i+1).some(other=>hit(label,other)),'text collision')
   }
   check(s.labels.some(l=>l.text===fmt(a.truth,a.unit)),'reference label')
   check(s.value===n&&s.reading===fmt(n,b.unit),phase+' reading')
   if(!reveal)check(s.controls.drop&&!s.controls.drop.disabled,'lock disabled')
   const stage=scaleStage(s.scene.w,s.scene.h,true),f=projectPair(stage,A,B,n/b.truth)
   const z=magnify(f)
   for(const [r,obj,n,x] of [[s.a,a,f.ref,f.refX],[s.b,b,f.obj,f.objX]]){
     check(r.loaded&&r.asset===obj.id,'incorrect image')
     check(Math.abs(r.w-n)<.25&&Math.abs(r.h-n)<.25&&Math.abs(r.x+r.w/2-(s.scene.x+s.scene.w/2+x))<.3,phase+' camera')
   }
   const slope=src=>src.y+src.h*.94
   check(Math.abs(slope(s.a)-slope(s.b))<1.4,phase+' floor')
   check(!!z===!!s.mag,phase+' magnifier')
   if(s.mag){
     check(fits(s.mag,width,height)&&s.mag.y+s.mag.h<=s.scene.y+s.scene.h+1,'inset clipped')
     check(s.zoom==='×'+Math.abs(z)&&s.detail?.loaded&&s.detail.pixels===(z<0?s.a:s.b).pixels&&
       Math.abs(s.detail.w-Math.abs(z)*Math.min(f.obj,f.ref))<.3,'inset content')
     check(![s.a,s.b].some((r,i)=>{
       const o=i?B:A,w=o.width/o.size*r.w,h=o.height/o.size*r.h
       return hit({x:r.x+(r.w-w)/2,y:slope(r)-h,w,h},s.mag)
     }),'inset covers object')
   }
   return s
 }
 try{
   await p.goto(base+'?game=scale&mode=endless&difficulty=easy&scaleRev=sight-1&locale='+locale+'&seed='+seed+(sr?'&large=1':''))
   await id('size-fine').waitFor()
   await p.waitForFunction(()=>document.querySelector('[data-testid=drop]')?.getAttribute('aria-disabled')!=='true')
   await p.evaluate(async()=>{await document.fonts.ready})
   await p.waitForTimeout(450)
   const initial=await save(),first=await view('first',round.start,true)
   const r=first.controls.ruler,x=Math.round(r.x+r.w*.46),y=Math.round(r.y+20)
   const slide=async()=>{
     await down(x,y);await move(x+26,y);await up();await frames()
     return value()
   }
   await p.evaluate(()=>{
     window.contacts=[]
     for(const type of ['pointerdown','pointerup','touchend','click','resize'])
       addEventListener(type,e=>{if(e.isTrusted)window.contacts.push([type,Math.round(performance.now()),e.target.closest?.('[data-testid]')?.dataset.testid])},true)
   })
   const reset=async()=>{
     await tap('size-reset')
     if(await value()!==round.start){
       check(false,'first reset missed')
       row.missed??=await p.evaluate(()=>window.contacts)
       await tap('size-reset')
     }
     check(await value()===round.start,'reset failed twice')
   }
   row.coarse=await slide()
   await reset()
   await tap('size-fine')
   row.fine=await slide()
   check(row.fine>round.start&&row.fine<row.coarse,'fine travel')
   await reset();await tap('size-fine')
   await tap('size-plus');check(await value()===tick(round.start+step,lo,hi,step),'plus')
   await tap('size-minus');check(await value()===round.start,'minus')
   const scene=first.scene,sx=Math.round(scene.w*.52),sy=Math.round(scene.y+scene.h*.62)
   await down(sx,sy);await move(sx,sy-24);await up()
   const drag=tick(shiftSize(round.start,24/scaleStage(scene.w,scene.h,true).size,false,lo,hi),lo,hi,step)
   await view('drag',drag)
   await reset()
   if(seed===344||seed===15){
     await p.setViewportSize({width:320,height:568})
     await p.waitForFunction(()=>innerWidth===320)
     await frames(7)
     const g=await id('scale-scene').boundingBox(),px=Math.round(g.width*.5),py=Math.round(g.y+g.height*.6)
     await down(px,py);await move(px,py-26);await frames()
     row.held=await id('guess').innerText()
     check(row.held!==first.reading,'no rotation drag')
     await p.setViewportSize(viewport)
     await p.waitForFunction(w=>innerWidth===w,width)
     await frames(6);await up();await frames(4)
     row.turned=await value()
     check([row.held,first.reading].includes(await id('guess').innerText()),'rotation jump')
     await view('rotation',row.turned,true)
     await tap('size-plus')
     check(await value()===tick(row.turned+step,lo,hi,step),'post-rotation input')
   }
   await press('Home');await view('minimum',lo,true)
   await press('End');await press('ArrowLeft')
   const large=tick(hi-step,lo,hi,step)
   await view('long',large,true)
   if(seed===9)await tap('size-reset')
   const chosen=await value(),moves={guess:chosen}
   const input={round,moves,elapsedMs:1000}
   check(scalePractice.validate(input),'illegal estimate')
   const score=scalePractice.score(input)
   await tap('drop')
   if(!await id('scale-stamp').count()){
     check(false,'tap blocked')
     await press('Enter')
   }
   await id('scale-stamp').waitFor()
   await p.waitForTimeout(690)
   const s=await view('solution',b.truth,true)
   check(s.stamp===score+' / 100'&&Number(s.score)===score,'stamp')
   // The shortest layout puts the answer below the chosen value in the true-size column.
   check(s.labels.some(l=>l.text.includes(fmt(chosen,b.unit))&&(height<300||l.text.includes(fmt(b.truth,b.unit))))&&
     s.labels.some(l=>l.text===fmt(b.truth,b.unit)),'comparison')
   await id('result-stats').waitFor()
   const final=await save()
   check(final.game==='scale'&&final.score===score&&final.length===initial.length+1&&final.rounds===initial.rounds+1,'reward')
   row.events=await p.evaluate(()=>window.contacts)
   row.completed=true
 }catch(e){
   row.error=e.message.split('\n')[0].slice(0,125)
   await shot('problem').catch(()=>{})
 }finally{
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.error??'',row.issues.join(', ')||'OK')
 }
}

async function suite(type){
 const browser=await type.launch()
 try{
   for(const [w,h] of [[568,234],[568,320],[844,390]])for(const seed of [344,15,12,9]){
     if(process.env.SEEDS&&!process.env.SEEDS.split(',').includes(String(seed)))continue
     await Promise.all(['en','sr'].map(l=>play(browser,l,w,h,seed)))
   }
 }finally{await browser.close()}
}
await Promise.all([chromium,webkit].filter(t=>!process.env.ENGINE||t.name()===process.env.ENGINE).map(suite))
const issues=all.filter(r=>r.issues.length).length
console.log('complete',all.filter(r=>r.completed).length,'of',all.length,'with observations',issues)
if(!all.length||all.some(r=>r.error||!r.completed)||(!before&&issues))process.exitCode=1
