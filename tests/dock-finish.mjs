// Local guest only. --before records the earlier material with the same interaction checks.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {PNG} from 'pngjs'

const before=process.argv.includes('--before')
const url=process.env.GAME_URL??(before?'http://127.0.0.1:8707/':'')
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)&&new URL(url).href===url)
const dir='.cache/quality/mesa/dock-finish/'+new URL(url).port+'/'
await mkdir(dir,{recursive:true})
const names=['Map','Play','Crew','Hero']
const failures=[]

function inspect(names){
 const find=k=>document.querySelector('[data-testid="'+k+'"]')
 const rect=e=>{
   const {x,y,width,height}=e.getBoundingClientRect()
   return [x,y,width,height]
 }
 const bar=find('navigation'),beacon=find('nav-beacon')
 const face=[...beacon.children].find(e=>getComputedStyle(e).backgroundImage.includes('gradient'))
 const tabs=names.map(key=>{
   const e=find('tab-'+key),icon=find('tab-icon-'+key)
   const text=[...e.querySelectorAll('div')].find(d=>!d.childElementCount&&d.textContent.trim())
   const range=document.createRange()
   range.selectNodeContents(text)
   const [x,y,w,h]=rect(e)
   let hits=0
   for(const dx of [7,w/2,w-7])for(const dy of [7,h/2,h-7])
     if(e.contains(document.elementFromPoint(x+dx,y+dy)))hits++
   const sheet=icon.querySelector('img[src^="blob:"]')
   return {key,box:rect(e),hits,icon:rect(icon),sheet:!!sheet&&sheet.naturalWidth===960&&getComputedStyle(sheet).visibility==='visible',
     label:text.textContent,name:e.getAttribute('aria-label'),ink:rect(range),overflow:text.scrollWidth-text.clientWidth,
     active:e.getAttribute('aria-pressed')==='true'}
 })
 return {bar:rect(bar),beacon:rect(beacon),face:rect(face),tabs}
}

// During the fast sequence avoid screenshots and sample the shared moving beacon.
function record(names){
 const frames=[],downs=[]
 const start=performance.now()
 const pointer=e=>downs.push([Math.round(performance.now()-start),e.target.closest('[role=button]')?.dataset.testid])
 addEventListener('pointerdown',pointer,true)
 let raf
 const tick=()=>{
   const rail=document.querySelector('[data-testid=navigation]')
   const selected=rail?.querySelectorAll('[aria-pressed=true]')
   const active=selected?.length===1?selected[0].dataset.testid.slice(4):null
   const r=rail?.querySelector('[data-testid=nav-beacon]')?.getBoundingClientRect()
   frames.push({ms:Math.round(performance.now()-start),active,x:r?.x,y:r?.y,w:r?.width,h:r?.height,
     icons:[...document.querySelectorAll('[data-testid^=tab-icon-]')].filter(icon=>
       [...icon.children].some(e=>getComputedStyle(e).visibility==='visible')).length})
   raf=requestAnimationFrame(tick)
 }
 tick()
 window.finishDock=()=>{
   cancelAnimationFrame(raf)
   removeEventListener('pointerdown',pointer,true)
   return {frames,downs}
 }
}

function pixels(png,state){
 const {data,width,height}=PNG.sync.read(png)
 const count=(rect,lit)=>{
   const [x,y,w,h]=rect
   let n=0,last=-1
   for(let j=Math.ceil(y);j<Math.min(height,y+h);j++)for(let i=Math.ceil(x);i<x+w;i++){
     const k=4*(j*width+i)
     if(lit(data[k],data[k+1],data[k+2])){n++;last=j}
   }
   return {n,last}
 }
 for(const tab of state.tabs){
   tab.lit=count(tab.icon,(r,g,b)=>r+g+b>400).n
   const text=count(tab.ink,(r,g,b)=>g>150&&b>120)
   tab.bottom=height-1-text.last
   tab.letters=text.n
 }
 const [x,y,w,h]=state.face
 state.teal=count([x+6,y+5,5,h-10],(r,g,b)=>g>r+32&&g>b-16).n
}

async function run(browser,mode){
 const sr=mode!=='normal',calm=mode==='calm',late=mode==='delay',missing=mode==='missing'
 const width=sr?320:390,height=sr?568:844,locale=sr?'sr':'en'
 const key=browser.browserType().name()+'-'+mode
 const p=await browser.newPage({viewport:{width,height},locale,deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'})
 p.setDefaultTimeout(6000)
 const row={key,requests:[],views:{},errors:[]}
 const check=(ok,msg)=>{if(!ok)row.errors.push(msg)}
 const id=k=>p.getByTestId(k)
 const near=(a,b)=>Math.abs(a-b)<.8
 let release
 const gate=new Promise(r=>release=r)
 const waitFrame=()=>p.evaluate(()=>new Promise(requestAnimationFrame))
 async function select(name){
   const {width,height}=p.viewportSize()
   await p.waitForFunction(([w,h])=>{
     const box=document.querySelector('[data-testid=navigation]')?.getBoundingClientRect()
     return box&&Math.abs(box.width-w)<1&&Math.abs(box.bottom-h)<1
   },[width,height])
   const r=await id('tab-'+name).boundingBox()
   await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
   await p.locator('[data-testid="tab-'+name+'"][aria-pressed=true]').waitFor()
 }
 // Capture separately so screenshot work cannot slow the rapid input trace.
 async function film(label){
   const clip=await id('navigation').boundingBox()
   const {width:w,height:h}=clip
   const strip=new PNG({width:w,height:6*h})
   row.strips??={}
   const samples=row.strips[label]=[]
   for(let j=0;j<6;j++){
     const frame=PNG.sync.read(await p.screenshot({clip}))
     PNG.bitblt(frame,strip,0,0,w,h,0,j*h)
     const lip=[]
     for(let x=0;x<w;x++)if(frame.data[(2*w+x)*4+1]>196)lip.push(x)
     const ink=names.map((_,i)=>{
       let n=0
       const cx=(i+.5)*w/4
       for(let x=cx-11;x<=cx+11;x++)for(let y=4;y<25;y++){
         const k=(y*w+x)*4
         if(frame.data[k]+frame.data[k+1]+frame.data[k+2]>400)n++
       }
       return n
     })
     samples.push({lip:lip.length,center:(lip[0]+lip.at(-1))/2,ink})
     check(lip.length>28&&ink.every(x=>x>10),'strip '+j)
   }
   if(label==='strip')check(samples.every((s,i)=>calm?near(s.center,70.5):!i||s.center<=samples[i-1].center+1),'lip reversed')
   await writeFile(dir+key+'-'+label+'.png',PNG.sync.write(strip))
 }
 async function shot(tag,name,sheet){
   const index=names.indexOf(name)
   await id(['map','launch','crew-content','hero-pose'][index]).waitFor()
   await p.waitForFunction(([index,sheet])=>{
     const rail=document.querySelector('[data-testid=navigation]')
     const box=rail?.querySelector('[data-testid=nav-beacon]')?.getBoundingClientRect()
     const images=[...rail.querySelectorAll('img[src^="blob:"]')]
     return box&&Math.abs(box.x-index*innerWidth/4)<.6&&Math.abs(box.bottom-innerHeight)<1&&
       (!sheet||images.filter(im=>im.naturalWidth===960&&getComputedStyle(im).visibility==='visible').length===4)
   },[index,sheet])
   await p.evaluate(()=>document.fonts.ready)
   await waitFrame()
   const state=row.views[tag]=await p.evaluate(inspect,names)
   const png=await p.screenshot({path:dir+key+'-'+tag+'.png'})
   pixels(png,state)
   const {width:w,height:h}=p.viewportSize()
   const compact=h===234
   const [fx,fy,fw,fh]=state.face
   const [bx,by,bw,bh]=state.beacon
   check(near(bx,w*index/4)&&near(bw,w/4)&&near(by+bh,h),tag+' beacon')
   if(!before){
     const side=compact?5:4
     check(near(fx,bx+side)&&near(fw,bw-2*side)&&near(fy,by+(compact?2:4))&&
       near(fy+fh,h-(compact?0:4))&&state.teal>fh,tag+' enamel')
   }
   for(const [i,t] of state.tabs.entries()){
     const [x,y,tw,th]=t.box,[l,top,iw,ih]=t.ink
     const prefix=tag+' '+t.key
     check(t.hits===9&&tw>=44&&th>=44&&near(x,i*w/4)&&near(tw,w/4)&&near(y+th,h),prefix+' hit area')
     check(t.name&&t.active===(i===index)&&t.overflow<=1&&l>=x&&l+iw<=x+tw&&top>=y&&top+ih<=h+2,prefix+' label')
     check(t.sheet===sheet&&t.lit>10&&t.letters>15&&t.bottom>=1,prefix+' pixels')
   }
 }
 try{
   p.on('pageerror',e=>row.errors.push(e.message))
   await p.routeWebSocket('**/*',s=>s.close())
   await p.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url())
     if(req.method()!=='GET'||u.origin+'/'!==url||u.pathname.includes('_play'))return route.abort()
     if(/\/compass[^/]*\.webp/.test(u.pathname)){
       const item={start:Date.now()}
       row.requests.push(item)
       if(missing)return route.abort('failed')
       if(late){await gate;item.held=Date.now()-item.start}
     }
     return route.continue()
   })
   await p.goto(url+'?locale='+locale+(sr?'&large=1':''))
   if(calm){
     await p.waitForFunction(()=>localStorage.getItem('witlands.journey.2'))
     await p.evaluate(()=>{
       const key='witlands.journey.2',j=JSON.parse(localStorage.getItem(key))
       j.save.settings.calm=true
       localStorage.setItem(key,JSON.stringify(j))
     })
     await p.reload()
   }
   await id('size-plus').tap();await id('drop').tap()
   await id('plotNext').waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await shot('start','Map',!missing&&!late)
   await p.evaluate(record,names)
   for(const next of ['Play','Hero','Crew','Map']){
     await select(next)
     await waitFrame()
   }
   await shot('back','Map',!missing&&!late)
   const {frames,downs}=row.rapid=await p.evaluate(()=>window.finishDock())
   check(downs.map(d=>d[1]).join()==='tab-Play,tab-Hero,tab-Crew,tab-Map'&&frames.length>0&&frames.every(f=>names.includes(f.active)&&f.icons===4&&near(f.w,width/4)&&
     near(f.y+f.h,height)&&f.x>=-.5&&f.x<=width*.75+.5),'rapid geometry')
   const moving=frames.filter(f=>Math.abs(f.x-names.indexOf(f.active)*width/4)>1)
   check(calm?!moving.length:moving.length>0,'travel')
   await select('Play')
   await p.setViewportSize({width:568,height:234})
   await shot('wide','Play',!missing&&!late)
   if(late){
     release()
     await film('decode')
     await shot('loaded','Play',true)
     check(row.requests.some(x=>x.held>215),'short delay')
   }
   for(const name of ['Crew','Hero','Map']){
     await select(name)
     if(name==='Map')await film('strip')
     await shot('wide-'+name,name,!missing)
   }
   await p.setViewportSize({width,height})
   await shot('rotated','Map',!missing)
   await select('Play')
   await shot('portrait','Play',!missing)
   check(row.requests.length>0,'atlas untested')
 }catch(e){
   row.errors.push(e.message)
   await p.screenshot({path:dir+key+'-error.png'})
 }finally{
   release()
   await p.close()
   await writeFile(dir+key+'.json',JSON.stringify(row,null,2))
   console.log(key,row.rapid?.downs,row.errors)
   if(row.errors.length)failures.push(key)
 }
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
   for(const mode of ['normal','delay','missing','calm'])await run(browser,mode)
 }finally{await browser.close()}
}
assert.deepEqual(failures,[])
