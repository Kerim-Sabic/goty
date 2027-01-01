import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=process.env.GAME_URL??'http://127.0.0.1:8592/'
assert.match(root,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const url=new URL(root)
const before=process.argv.includes('--before')
const dir='.cache/quality/mesa/terrace/'+url.port
await mkdir(dir,{recursive:true})

// Read the actual canvas after the draw batch, before the browser discards it.
// Never change WebGL state or request preserveDrawingBuffer.
function probe(){
 const proto=WebGL2RenderingContext.prototype,draw=proto.drawElements
 const pending=new WeakSet()
 proto.drawElements=function(...args){
   const result=draw.apply(this,args)
   if(!pending.has(this)&&this.canvas.closest('[data-testid=map]')){
     pending.add(this)
     queueMicrotask(()=>{
       pending.delete(this)
       const w=this.drawingBufferWidth,h=this.drawingBufferHeight
       const data=new Uint8Array(w*h*4)
       this.readPixels(0,0,w,h,this.RGBA,this.UNSIGNED_BYTE,data)
       window.lastBoard={canvas:this.canvas,w,h,data}
     })
   }
   return result
 }
}

function hero(){
 const img=[...document.images].find(i=>i.src.includes('knight-idle'))
 if(!img?.naturalWidth)return null
 const cell=img.parentElement.parentElement.getBoundingClientRect()
 const sheet=img.getBoundingClientRect()
 const column=Math.round((cell.left-sheet.left)/cell.width)
 const row=Math.round((cell.top-sheet.top)/cell.height)
 return {frame:row*4+column,x:cell.left,y:cell.top,size:cell.width}
}

function feet(){
 const img=[...document.images].find(i=>i.src.includes('knight-idle'))
 const c=document.createElement('canvas')
 c.width=img.naturalWidth;c.height=img.naturalHeight
 const g=c.getContext('2d')
 g.drawImage(img,0,0)
 const side=c.width/4
 return Array.from({length:12},(_,i)=>{
  const data=g.getImageData((i%4)*side,Math.floor(i/4)*side,side,side).data
  let top=side,bottom=0
  for(let j=3;j<data.length;j+=4)if(data[j]>=128){
    const y=Math.floor(j/4/side)
    top=Math.min(top,y);bottom=Math.max(bottom,y+1)
  }
  return {side,top,bottom}
 })
}

function samples(pose){
 const {canvas,w,h,data}=window.lastBoard
 const r=canvas.getBoundingClientRect()
 if(!canvas.isConnected||Math.abs(w-r.width)>.1||Math.abs(h-r.height)>.1)throw Error('unsettled canvas')
 const x0=pose.x+pose.size/2
 const plot=document.querySelector('[data-testid=plot-0]').getBoundingClientRect()
 const side=plot.width/.887
 const out=[]
 // Sample both shoulders of the top terrace, excluding the entire hero cell.
 for(let y=Math.floor(pose.y);y<pose.y+pose.size*1.6;y++)for(let x=Math.floor(x0-side/2);x<x0+side/2;x++){
   if(Math.abs(x+.5-x0)<pose.size/2+1)continue
   const i=4*((h-1-y)*w+x)
   if(data[i+3]===255)out.push([x,y,data[i],data[i+1],data[i+2]])
 }
 return {w,h,out}
}

const results=[]
const b=await chromium.launch()
try{
 for(const [width,height,locale] of [[568,234,'sr'],[320,568,'sr'],[390,844,'en']]){
  const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:1,locale,hasTouch:true,isMobile:true,serviceWorkers:'block'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  const id=k=>p.getByTestId(k)
  await p.addInitScript(probe)
  await p.goto(url.href+(locale==='sr'?'?large=1':''))
  await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
  await id('size-plus').tap()
  await id('drop').tap()
  await id('plot-0').waitFor()
  const start=performance.now(),capture=[]
  while(performance.now()-start<1150){
    const pose=await p.evaluate(hero)
    await p.screenshot({path:dir+'/'+width+'-arrival-'+capture.length+'.png'})
    capture.push(pose)
  }
  await p.waitForFunction(hero)
  const alpha=await p.evaluate(feet)
  assert(alpha.every(v=>v.top>0&&v.bottom<v.side&&v.bottom>v.top))
  const poses={}
  const sampleStart=performance.now()
  while(performance.now()-sampleStart<2400&&Object.keys(poses).length<12){
    const a=await p.evaluate(hero)
    poses[a.frame]=a
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())))
  }
  const worlds=[]
  for(let i=0;i<6;i++){
    const name=await id('realm-title').innerText()
    const pose=await p.evaluate(hero)
    const {w,h,out}=await p.evaluate(samples,pose)
    const image=PNG.sync.read(await p.screenshot({path:dir+'/'+width+'-realm-'+i+'.png'}))
    const matches=out.filter(([x,y,...rgb])=>rgb.every((v,j)=>Math.abs(image.data[4*(width*y+x)+j]-v)<=4))
    const feetY=pose.y+pose.size*alpha[pose.frame].bottom/alpha[pose.frame].side
    const fraction=matches.length/out.length
    const item={name,w,h,pose,feetY,reference:out.length,matched:matches.length,fraction,
       top:out[0]?.[1],visible:matches[0]?.[1]}
    console.log(width,i,item.top,item.visible,Math.round(fraction*100)+'%',feetY.toFixed(1))
    worlds.push(item)
    if(i<5){
     await id('next-realm').tap()
     await p.waitForFunction(t=>document.querySelector('[data-testid=realm-title]').innerText!==t,name)
     await id('plot-0').waitFor()
     await p.waitForTimeout(420)
    }
  }
  results.push({width,alpha,poses,capture,worlds})
  await writeFile(dir+'/report.json',JSON.stringify(results,null,2))
  await ctx.close()
 }
}finally{await b.close()}
for(const r of results){
 assert.equal(Object.keys(r.poses).length,12)
 assert.equal(new Set(r.worlds.map(w=>w.name)).size,6)
 for(const item of r.worlds){
   assert(item.reference>10)
   if(before&&r.width===568)assert.equal(item.visible,48)
   else assert(item.fraction>.9&&item.visible<item.feetY)
 }
}
