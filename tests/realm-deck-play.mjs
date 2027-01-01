import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {PNG} from 'pngjs'

const before=process.argv.includes('--before')
const url=process.env.GAME_URL??(before?'http://127.0.0.1:8692/':'')
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)&&new URL(url).href===url,'Use GAME_URL with a loopback export and trailing slash')
const dir='.cache/quality/mesa/realm-deck-play/'+new URL(url).port+(before?'-before/':'/')
await mkdir(dir,{recursive:true})
const hash=b=>createHash('sha256').update(b).digest('hex')
const failures=[]

// Inspect the painted layer and its ancestors. A decoded, hidden fallback
// in the DOM must not satisfy a visible-deck assertion.
function observe(){
 const sample=()=>{
   const root=document.querySelector('[data-testid="play-preview"]')||document.querySelector('[data-testid="results"]')
   if(!root)return null
   const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*10)/10)}
   const terrace=root.querySelector('[data-testid=terrace]')
   const pieces=root.querySelector('[data-testid=preview-pieces]')
   const visible=[]
   for(const im of (terrace||root).querySelectorAll('img')){
     const id=im.src.match(/\/(deck|valley)-(\d+)\./)
     if(!id||!im.complete||!im.naturalWidth)continue
     // React Native Web paints its Image on a sibling background. Its
     // invisible <img> supplies intrinsic size only. Plain web images paint directly.
     const paint=getComputedStyle(im).opacity==='0'
       ?[...im.parentElement.children].find(e=>getComputedStyle(e).backgroundImage.includes(im.src))
       :im
     if(!paint)continue
     let opacity=1
     for(let e=paint;e;e=e.parentElement){
       const s=getComputedStyle(e)
       opacity*=s.visibility==='hidden'||s.display==='none'?0:Number(s.opacity)
     }
     if(opacity<.01)continue
     const frame=id[1]==='deck'?paint:im.parentElement.parentElement
     const rect=box(frame)
     if(rect[2]>0&&rect[3]>0)visible.push({name:id[1]+'-'+id[2],rect,opacity,natural:im.naturalWidth,
       sheet:id[1]==='valley'?box(paint):undefined})
   }
   return {ms:Math.round(performance.now()),root:box(root),visible,terrace:terrace&&box(terrace),
     pieces:pieces&&getComputedStyle(pieces).opacity==='1'?box(pieces):null}
 }
 window.deckSample=sample
 window.samples=[]
 const tick=()=>{window.samples.push(sample());window.deckRaf=requestAnimationFrame(tick)}
 tick()
}

// Count complete blank rows from the last nontransparent deck row to
// the first bright ivory title pixels in the actual rendered screenshot.
function titleGap(bytes,title,rect,last){
 const {width,data}=PNG.sync.read(bytes)
 const bottom=Math.ceil(rect[1]+last*rect[3]/512)
 for(let y=Math.floor(title.y);y<title.y+title.height;y++){
   for(let x=Math.ceil(title.x);x<title.x+title.width;x++){
     const i=(y*width+x)*4
     if(data[i]>232&&data[i+1]>228&&data[i+2]>214)return {bottom,ink:y,gap:y-bottom}
   }
 }
 throw Error('title ink not found')
}

async function run(browser,world,width,height,mode='normal'){
 const tag=[browser.browserType().name(),world,width,mode].join('-')
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'en',serviceWorkers:'block'})
 const report={tag,requests:[],shots:{},errors:[]}
 const check=(value,why)=>{if(!value)report.errors.push(why)}
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const frames=n=>p.evaluate(async n=>{while(n--)await new Promise(requestAnimationFrame)},n)
 const deck='deck-'+world,atlas='valley-'+Math.floor(world/2)
 const want=before||mode==='fail'?atlas:deck
 let phase='map',release
 const gate=new Promise(resolve=>release=resolve)
 const replies=[]
 const pattern=/\/deck-(\d+)\./
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>report.errors.push(e.message))
 await p.routeWebSocket('**/*',s=>s.close())
 await p.route('**/*',async r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==url)return r.abort()
   const match=req.url().match(pattern)
   if(match){
     const entry={phase,world:Number(match[1])}
     report.requests.push(entry)
     if(mode==='fail')return r.abort('failed')
     if(mode==='delay'){
       const start=Date.now()
       await gate
       entry.delayMs=Date.now()-start
     }
   }
   return r.continue()
 })
 p.on('response',r=>{
   if(pattern.test(r.url()))replies.push(r.body().then(hash,()=>null))
 })
 async function shot(label,expected=want){
   await p.waitForFunction(name=>window.deckSample()?.visible.some(x=>x.name===name),expected)
   if(!before&&label!=='results'){
     await p.waitForFunction(()=>{
       const s=window.deckSample()
       return s?.pieces&&s.terrace&&Math.abs(s.pieces[2]-s.terrace[2])<.2
     })
   }
   await frames(5)
   const state=report.shots[label]=await p.evaluate(()=>window.deckSample())
   const {rect,natural,sheet}=state.visible.find(x=>x.name===expected)
   if(!before){
     const same=(a,b)=>a?.every((v,i)=>Math.abs(v-b[i])<=.6)
     check(same(state.terrace,rect),label+' terrace alignment')
     if(label!=='results')check(same(state.pieces,[...rect.slice(0,3),rect[2]*.914]),label+' pieces alignment')
     if(sheet){
       const [x,y,size]=rect
       check(same(sheet,[x,y-world%2*size,4*size,2*size]),label+' wrong valley cell')
     }
   }
   check(state.visible.length===1,label+' multiple layers')
   check(Math.abs(rect[2]-rect[3])<1&&rect[2]>0,label+' shape')
   if(expected===deck)check(natural===512,label+' resolution')
   const png=await p.screenshot({path:dir+tag+'-'+label+'.png'})
   if(world===3&&width===320&&label==='lockpick'&&expected===deck){
     const end=await p.evaluate(()=>{
       const im=document.querySelector('img[src*="/deck-3."]')
       const c=document.createElement('canvas')
       c.width=c.height=512
       const ctx=c.getContext('2d')
       ctx.drawImage(im,0,0)
       const pixels=ctx.getImageData(0,0,512,512).data
       for(let i=pixels.length-1;i>=0;i-=4)if(pixels[i])return Math.floor(i/2048)+1
     })
     report.clearance=titleGap(png,await id('play-title').boundingBox(),rect,end)
     check(report.clearance.gap>=0,'cliff reaches title')
   }
 }
 try{
   await p.goto(url+'?locale=en')
   await tap('size-plus');await tap('drop');await id('plotNext').waitFor()
   if(await id('network-notice').isVisible())await tap('network-notice')
   await p.locator('[data-testid=attack]:not([aria-disabled=true])').waitFor()
   const direction=world===0||world===5?-1:1
   for(let w=1;w!==world;){
     await tap(direction===1?'next-realm':'previous-realm')
     w=(w+direction+6)%6
     await p.waitForFunction(w=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.world===w,w)
   }
   await frames(8)
   if(mode==='direct'){
     // Plot 4 is Top That. Enter a scored game without opening Play first.
     for(let i=0;i<3;i++)await tap('plotPrevious')
     phase='session'
     await tap('attack')
     await p.evaluate(observe)
   }else{
     await p.evaluate(observe)
     phase='play'
     await tap('tab-Play')
     await id('play-preview').waitFor()
     await tap('pick-lockpick')
     check((await id('pick-lockpick').getAttribute('aria-pressed'))==='true','lockpick selection')
     await frames(25)
     if(mode==='delay'){
       await shot('waiting',atlas)
       check(report.requests.length>0,'missing pending request')
       report.fallbackMs=await p.evaluate(()=>{
         const first=window.samples.find(s=>s?.terrace)
         return window.samples.find(s=>s?.visible.length).ms-first.ms
       })
       release()
     }
     await shot('lockpick')
     if(mode==='delay'){
       const start=report.shots.waiting.terrace
       check(report.shots.lockpick.terrace.every((v,i)=>Math.abs(v-start[i])<.6),'delayed swap moved')
     }
     await p.evaluate(()=>window.samples=[])
     for(const game of ['scale','perfect','nobody','touchdown','line','lasso','top']){
       await tap('pick-'+game)
       await frames(16)
       check((await id('pick-'+game).getAttribute('aria-pressed'))==='true',game+' selection')
       await shot(game)
     }
     const trace=await p.evaluate(()=>{cancelAnimationFrame(window.deckRaf);return window.samples})
     const boxes=trace.map(s=>s?.visible.find(x=>x.name===want)?.rect).filter(Boolean)
     // The old preview changed height when a rule wrapped. Record both absolute
     // movement and drift relative to the middle of the preview.
     const offsets=trace.flatMap(s=>{
       const layer=s?.visible.find(x=>x.name===want)
       if(!layer)return []
       const [,y,,h]=s.root,[,top,,size]=layer.rect
       return [top+.914*size/2-y-h/2]
     })
     const spread=a=>Math.round((Math.max(...a)-Math.min(...a))*10)/10
     report.switches={frames:trace.length,lost:trace.length-boxes.length,
       offsetRange:spread(offsets),centerX:spread(boxes.map(([x,,w])=>x+w/2)),top:spread(boxes.map(b=>b[1])),size:spread(boxes.map(b=>b[2]))}
     await writeFile(dir+tag+'-switches.json',JSON.stringify(trace))
     if(!before){
       check(report.switches.lost===0,'lost deck while switching')
       check(report.switches.centerX<=1,'horizontal jump')
       check(report.switches.offsetRange<=1,'vertical jump relative to preview')
       check(report.switches.size<=1&&report.switches.top<=1,'deck resized or moved')
       check(trace.every(s=>s?.visible.length===1&&s.visible[0].opacity>.99),'faded or multiple layers')
     }
     await tap('mode-endless')
     phase='session'
     await tap('launch')
   }
   for(let i=0;i<10;i++){
     await tap('top-left');await id('top-next').waitFor()
     const correct=(await id('top-feedback').innerText()).includes('+10')
     await tap('top-next')
     if(!correct)break
   }
   await id('results').waitFor()
   phase='results'
   await frames(24)
   await shot('results')
   check(report.requests.every(r=>r.world===world&&r.phase!=='map'),'wrong realm or premature fetch')
   if(!before){
     check(report.requests.length>0,'missing deck request')
     if(mode==='delay')check(report.requests.some(r=>r.delayMs>=100),'request was not held')
     const expected=hash(await readFile('assets/realm/'+deck+'.webp'))
     report.hashes=await Promise.all(replies)
     check(mode==='fail'?replies.length===0:replies.length>0&&report.hashes.every(x=>x===expected),'served bytes')
   }
 }catch(e){
   report.errors.push(e.stack)
   await p.screenshot({path:dir+tag+'-error.png'})
 }
 finally{
   release()
   await p.close()
   await writeFile(dir+tag+'.json',JSON.stringify(report,null,2))
   console.log(tag,report.switches,report.clearance??'',report.errors)
   for(const e of report.errors)failures.push(tag+' '+e)
 }
}

// The legacy plinth has no ID. Locate it by its fill as well so the same
// assertions diagnose displaced paint on older exports.
function waitingState(){
 const id=k=>document.querySelector('[data-testid="'+k+'"]')
 const box=e=>{
   if(!e)return null
   const {x,y,width,height}=e.getBoundingClientRect()
   return [x,y,width,height]
 }
 const base=id('terrace'),plate=id('terrace-wait')||
   [...base.children].find(e=>getComputedStyle(e).backgroundColor==='rgb(39, 82, 103)')
 const controls=[...document.querySelectorAll('[data-testid^="pick-"],[data-testid=mode-endless],[data-testid=launch]')]
 return {base:box(base),plate:box(plate),disks:plate?[...plate.children].map(box):[],symbol:box(id('preview-symbol')),layers:window.deckSample().visible,
   copy:['play-title','play-rule'].map(k=>box(id(k))),
   controls:controls.map(e=>{
     const [x,y,w,h]=box(e)
     // The eight-item picker scrolls horizontally at 320 px.
     const left=Math.max(0,x),right=Math.min(innerWidth,x+w)
     return {id:e.dataset.testid,box:[x,y,w,h],hit:right>left&&e.contains(document.elementFromPoint((left+right)/2,y+h/2))}
   })}
}

function brassPixels(bytes,[x,y,w,h]){
 const {width,height,data}=PNG.sync.read(bytes)
 let left=0,right=0,below=0
 for(let v=Math.floor(y);v<height;v++)for(let u=Math.ceil(x);u<x+w;u++){
   const i=(v*width+u)*4
   const r=data[i],g=data[i+1],b=data[i+2]
   if(v>=y+h&&Math.abs(r-214)<6&&Math.abs(g-197)<6&&Math.abs(b-134)<6)below++
   const side=Math.abs((u-x)/w-.5)
   if(side>.26&&side<.41&&v>=y+.48*h&&v<=y+.72*h&&r>185&&g>140&&r>b+40&&g>b+20){if(u<x+w/2)left++;else right++}
 }
 return {left,right,below}
}

async function waiting(browser,width,height,locale,fail){
 const tag=[browser.browserType().name(),width,'waiting',fail?'failure':'recover'].join('-')
 const p=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'})
 p.setDefaultTimeout(6500)
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const report={requests:[],errors:[]}
 const check=(ok,msg)=>{if(!ok)report.errors.push(msg)}
 p.on('pageerror',e=>report.errors.push(e.message))
 let unlockDeck,unlockValley
 const deck=new Promise(r=>unlockDeck=r),valley=new Promise(r=>unlockValley=r)
 const near=(a,b)=>a&&b&&a.every((v,i)=>Math.abs(v-b[i])<1)
 async function capture(label,plain){
   const state=report[label]=await p.evaluate(waitingState)
   const bytes=await p.screenshot({path:dir+tag+'-'+label+'.png'})
   const [x,y,s]=state.base
   const {left,right,below}=state.pixels=brassPixels(bytes,state.base)
   if(plain){
     check(near(state.plate,[x+.10*s,y+.5*s,.80*s,.25*s])||near(state.plate,[x+.105*s,y+.5*s,.79*s,.18*s]),label+' plate displaced')
     check(state.disks.every(([l,t,w,h])=>l>=x&&t>=y&&l+w<=x+s&&t+h<=y+s),label+' disk exceeds terrace')
     check(Math.min(left,right)>s*.06,label+' missing brass')
     check(!state.layers.length,label+' unexpected terrain')
   }else check(!state.plate,label+' leftover plate')
   check(below<10,label+' brass below terrace')
   check(state.copy.every(Boolean)&&state.controls.length===10&&state.controls.every(c=>c.hit),label+' controls')
   if(report.pending!==state)check(near(report.pending.base,state.base),label+' terrace shifted')
 }
 try{
   await p.routeWebSocket('**/*',s=>s.close())
   await p.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url())
     if(req.method()!=='GET'||u.origin+'/'!==url||u.pathname.includes('_play'))return route.abort()
     const asset=u.pathname.match(/\/(deck-1|valley-0)\./)?.[1]
     if(asset){
       const item={asset,start:Date.now()}
       report.requests.push(item)
       await (asset==='deck-1'?deck:valley)
       item.held=Date.now()-item.start
       if(fail)return route.abort('failed')
     }
     return route.continue()
   })
   await p.goto(url+'?locale='+locale+(locale==='sr'?'&large=1':''))
   await tap('size-plus');await tap('drop');await id('tab-Play').waitFor()
   if(await id('network-notice').isVisible())await tap('network-notice')
   await p.evaluate(observe)
   await tap('tab-Play')
   await tap('pick-lockpick')
   await id('terrace').locator('img[src*="/valley-0."]').waitFor({state:'attached'})
   await id('preview-symbol').waitFor()
   // Hold both network routes past the 220 ms fallback threshold.
   await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,260)))
   await capture('pending',true)
   const [x,y,s]=report.pending.base
   check(near(report.pending.symbol,[x+.305*s,y+.207*s,.39*s,.39*s]),'symbol alignment')
   check(await id('pick-lockpick').getAttribute('aria-pressed')==='true','Lockpick selection')
   await tap('pick-top')
   check(await id('pick-top').getAttribute('aria-pressed')==='true','last picker')
   await tap('pick-lockpick')
   await tap('mode-endless')
   unlockValley()
   if(fail){
     unlockDeck()
     await p.waitForFunction(()=>window.deckSample()?.pieces)
   }else{
     await p.waitForFunction(()=>window.deckSample()?.visible[0]?.name==='valley-0')
     await capture('atlas',false)
     check(report.atlas.layers.length===1,'atlas overlap')
     unlockDeck()
     await p.waitForFunction(()=>window.deckSample()?.visible[0]?.name==='deck-1')
   }
   await p.waitForFunction(()=>{const s=window.deckSample();return s?.pieces&&Math.abs(s.pieces[2]-s.terrace[2])<.3})
   await capture('settled',fail)
   if(!fail)check(report.settled.layers.length===1&&report.settled.layers[0].name==='deck-1','deck recovery')
   check(!report.settled.symbol,'symbol remained')
   for(const name of ['deck-1','valley-0'])check(report.requests.some(r=>r.asset===name&&r.held>220),'missing delay '+name)
   await tap('launch')
   await id('lockpick').waitFor()
   report.launched=true
 }catch(e){report.errors.push(e.message)}
 finally{
   unlockDeck();unlockValley()
   await p.close()
   await writeFile(dir+tag+'.json',JSON.stringify(report,null,2))
   console.log(tag,report.pending?.pixels,report.settled?.pixels,report.errors)
   failures.push(...report.errors.map(e=>tag+' '+e))
 }
}

for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
   if(process.argv.includes('--waiting')){
     for(const fail of [false,true]){
       await waiting(browser,390,844,'en',fail)
       await waiting(browser,320,568,'sr',fail)
     }
     continue
   }
   const cases=before?[[3,320,568],[1,390,844,'direct']]:[
     [3,320,568],[1,390,844],[0,568,234],[2,1280,800],[4,390,844],[5,320,568],
     [1,390,844,'direct'],[1,320,568,'delay'],[3,320,568,'fail']]
   for(const args of cases)await run(browser,...args)
 }finally{await browser.close()}
}
assert.deepEqual(failures,[])
