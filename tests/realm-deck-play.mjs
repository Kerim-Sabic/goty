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

for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
   const cases=before?[[3,320,568],[1,390,844,'direct']]:[
     [3,320,568],[1,390,844],[0,568,234],[2,1280,800],[4,390,844],[5,320,568],
     [1,390,844,'direct'],[1,320,568,'delay'],[3,320,568,'fail']]
   for(const args of cases)await run(browser,...args)
 }finally{await browser.close()}
}
assert.deepEqual(failures,[])
