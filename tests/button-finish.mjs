import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {PNG} from 'pngjs'
import {translate} from '../src/words.ts'

const before=process.argv.includes('--before')
const url=process.env.GAME_URL??(before?'http://127.0.0.1:8689/':'')
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)&&new URL(url).href===url,'Set GAME_URL to a loopback export with trailing slash')
const dir='.cache/quality/mesa/button-finish/'+new URL(url).port+(before?'-before/':'/')
await mkdir(dir,{recursive:true})
const errors=[]
const round=n=>Math.round(n*100)/100
const light=rgb=>rgb.reduce((sum,v,i)=>{
 const s=v/255
 return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4)
},0)

// Browser geometry is measured in CSS px. Intersect the hit rectangle with clipping
// ancestors, then check actual text ranges independently of the animated background.
function inspect(el){
 const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height].map(v=>Math.round(v*100)/100)}
 const box=rect(el),[x,y,w,h]=box
 const inside=(r,p,t)=>r[0]>=p[0]-t&&r[1]>=p[1]-t&&r[0]+r[2]<=p[0]+p[2]+t&&r[1]+r[3]<=p[1]+p[3]+t
 const issues=[]
 if(w<43.9||h<43.9||!inside(box,[0,0,innerWidth,innerHeight],.6))issues.push('target')
 if(!el.contains(document.elementFromPoint(x+w/2,y+h/2)))issues.push('center')
 for(let a=el.parentElement;a;a=a.parentElement){
   const s=getComputedStyle(a),[l,t,u,v]=rect(a)
   if((s.overflowX!=='visible'&&(x<l-1||x+w>l+u+1))||(s.overflowY!=='visible'&&(y<t-1||y+h>t+v+1)))issues.push('clip')
 }
 const labels=[]
 for(const e of el.querySelectorAll('*')){
   if(e.hidden||e.closest('[hidden]')||e.childElementCount||!e.innerText?.trim()||!e.getClientRects().length)continue
   const r=document.createRange()
   r.selectNodeContents(e)
   const text=rect(r)
   if(!inside(text,box,2)||e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+3)issues.push('text '+e.innerText)
   labels.push({text:e.innerText,rect:text,ink:getComputedStyle(e).color.match(/\d+/g).slice(0,3).map(Number)})
 }
 for(const [i,l] of labels.entries())for(const a of labels.slice(0,i)){
   const [x,y,w,h]=l.rect,[u,v,p,q]=a.rect
   if(Math.min(x+w,u+p)-Math.max(x,u)>1&&Math.min(y+h,v+q)-Math.max(y,v)>3)issues.push('overlap')
 }
 let spacing
 if(['size-plus','drop'].includes(el.dataset.testid)){
   const bounds=k=>document.querySelector('[data-testid="'+k+'"]').getBoundingClientRect()
   const bottom=Math.max(bounds('size-plus').bottom,bounds('size-minus').bottom)
   const top=bounds('drop').top
   spacing={bottom,top,scrollY,offsetTop:visualViewport.offsetTop,scrollHeight:document.documentElement.scrollHeight}
   if(top<bottom)issues.push('adjusters overlap confirm')
 }
 const face=el.querySelector('[data-testid="button-face"]')
 if(face&&!inside(rect(face),box,1))issues.push('overhang')
 return {box,spacing,labels,face:face&&rect(face),gradient:face?.firstElementChild&&rect(face.firstElementChild),issues,disabled:el.getAttribute('aria-disabled')==='true',opacity:getComputedStyle(el).opacity}
}

// Median backing near the right edge at each line's height. Find solid ink
// within the actual label pixels, including the effect of held opacity.
function sample(bytes,state,icon){
 const {data,width}=PNG.sync.read(bytes)
 const [x,top,w,height]=state.box
 const pixel=(u,v)=>{const i=4*(width*Math.floor(v)+Math.floor(u));return Array.from(data.subarray(i,i+3))}
 if(icon){
   // The plus has an ivory cross on an ink key. Follow its rendered bounds.
   const cx=x+w/2,cy=top+height/2,ys=[]
   for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++)if(light(pixel(cx+i,cy+j))>.32)ys.push(j)
   const fg=pixel(cx,cy),bg=pixel(cx+10,cy-6)
   const min=Math.min(...ys),max=Math.max(...ys)
   return [{bg,fg,contrast:round((light(fg)+.05)/(light(bg)+.05)),min,max}]
 }
 return state.labels.map(({rect:[left,y,span,h],ink})=>{
   const patch=Array.from({length:7},(_,i)=>pixel(x+.88*w+i-3,y+h/2))
   const bg=patch.sort((a,b)=>light(a)-light(b))[3]
   let distance=Infinity,fg
   for(let u=left;u<left+span;u++)for(let v=y;v<y+h;v++){
     const rgb=pixel(u,v)
     const d=ink.reduce((a,c,i)=>a+(rgb[i]-c)**2,0)
     if(d<distance){distance=d;fg=rgb}
   }
   const [lo,hi]=[light(bg),light(fg)].sort((a,b)=>a-b)
   return {bg,fg,contrast:round((hi+.05)/(lo+.05))}
 })
}
async function run(browser,width,height,locale,calm){
 const tag=browser.browserType().name()+'-'+width+(calm?'-calm':'')
 const p=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'})
 const report={},id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const named=k=>p.getByRole('button',{name:translate(locale,k),exact:true}).first()
 const frames=n=>p.evaluate(async n=>{while(n--)await new Promise(requestAnimationFrame)},n)
 const check=(ok,msg)=>{if(!ok)errors.push(tag+' '+msg)}
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>errors.push(tag+' '+e.message))
 await p.routeWebSocket('**/*',s=>s.close())
 await p.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===url?r.continue():r.abort())
 async function measure(k,type='amber',el=id(k)){
   const row=report[k]={type}
   await el.waitFor()
   if(k!=='drop'&&k!=='size-plus')await el.scrollIntoViewIfNeeded()
   await frames(4)
   async function read(phase){
     const state=row[phase]=await el.evaluate(inspect)
     const bytes=await p.screenshot({path:dir+tag+'-'+k+'-'+phase+'.png'})
     check(!state.issues.length,k+' '+phase+' '+state.issues.join(','))
     state.samples=sample(bytes,state,type==='icon')
     if(type==='icon'){
       const {contrast,min,max}=state.samples[0]
       check(contrast>=3&&min>-12&&max<12&&max-min>=14,k+' cross')
     }else{
       check(state.samples.length&&state.samples.every(s=>s.contrast>=4.5),k+' '+phase+' contrast')
       const [r,,b]=state.samples[0].bg
       check(type==='amber'?r>b+65:b>r,k+' '+phase+' tone')
     }
     if(type==='amber'||type==='disabled')check(!!state.face&&state.disabled===(type==='disabled'),k+' face/state')
     return state
   }
   const rest=await read('rest'),[x,y,w,h]=rest.box
   await p.mouse.move(x+w/2,y+h/2)
   await p.mouse.down()
   // A held reading must be past press-in delay even on high-refresh displays.
   await p.evaluate(()=>new Promise(resolve=>{
     const start=performance.now()
     function sample(){if(performance.now()-start>=190)resolve();else requestAnimationFrame(sample)}
     requestAnimationFrame(sample)
   }))
   const down=await read('held')
   // End away from the target. Positive navigation uses a separate touchscreen tap.
   await p.mouse.move(x+w/2,y>height/2?1:height-1)
   await p.mouse.up()
   await frames(14)
   const end=await read('released')
   for(const s of [down,end]){
     check(s.box.every((v,i)=>Math.abs(v-rest.box[i])<.6),k+' moved')
     check(s.labels.map(x=>x.text).join()===rest.labels.map(x=>x.text).join(),k+' label')
   }
   if(!before&&rest.face){
     const lip=round(h-rest.face[3])
     const distance=round(down.face[1]-rest.face[1])
     check(lip>=2.9&&lip<=5.1&&Math.abs(rest.face[2]-w)<.5,k+' lip '+lip)
     check(Math.abs(distance-(calm||rest.disabled?0:lip-1))<.6,k+' crown '+distance)
     check(Math.abs(end.face[1]-rest.face[1])<.5,k+' crown return')
     for(const s of [rest,down,end])check(s.gradient?.every((v,i)=>Math.abs(v-s.face[i])<.6),k+' gradient')
   }
   const labelY=s=>type==='icon'?s.samples[0].min:s.labels[0].rect[1]
   row.travel=round(labelY(down)-labelY(rest))
   check(Math.abs(labelY(end)-labelY(rest))<=.6,k+' return')
   if(calm||rest.disabled)check(Math.abs(row.travel)<=.5,k+' still')
   else if(type==='amber')check(row.travel>=.8&&row.travel<=5,k+' travel '+row.travel)
   else check(row.travel>=.5&&row.travel<=1.5,k+' travel '+row.travel)
 }
 try{
   await p.goto(url+'?locale='+locale+(locale==='sr'?'&large=1':''))
   await id('drop').waitFor()
   if(calm){
     await p.waitForFunction(()=>!!localStorage.getItem('witlands.journey.2'))
     await p.evaluate(()=>{
       const k='witlands.journey.2',j=JSON.parse(localStorage.getItem(k))
       j.save.settings.calm=true
       localStorage.setItem(k,JSON.stringify(j))
     })
     await p.reload()
   }
   await id('drop').waitFor()
   await p.waitForFunction(()=>document.querySelector('[data-testid=drop]')?.getAttribute('aria-disabled')!=='true')
   await measure('size-plus','icon')
   await measure('drop')
   await tap('size-plus');await tap('drop');await id('plotNext').waitFor()
   if(await id('network-notice').isVisible())await tap('network-notice')
   await measure('attack')
   await measure('resource-gold','resource')
   await tap('resource-gold');await tap('resource-close')
   await named('Settings').tap()
   check((await id('toggle-calm').getAttribute('aria-checked'))===String(calm),'Calm switch')
   const language=locale==='sr'?'Српски':'English'
   await measure('language','blue',p.getByRole('button',{name:language,exact:true}).first())
   await measure('back-map');await tap('back-map')
   await tap('tab-Hero');await named('Next outfit').tap()
   await measure('choose-hero','disabled')
   await named('Season rewards').tap();await tap('season-tab-mastery')
   await measure('mastery-play')
   await named('Back').tap()
   await tap('tab-Play');await tap('pick-lockpick');await tap('mode-endless')
   await measure('launch');await tap('launch');await id('lockpick').waitFor()
   report.launched=true
   console.log(tag,'launched',errors.filter(x=>x.startsWith(tag)))
 }catch(e){errors.push(tag+' '+e.message);console.error(tag,e.message)}
 finally{await writeFile(dir+tag+'.json',JSON.stringify(report,null,2));await p.close()}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
   for(const args of [[390,844,'en',false],[320,568,'sr',false],[568,234,'sr',false],[390,844,'en',true]])await run(browser,...args)
 }finally{await browser.close()}
}
assert.deepEqual(errors,[])
