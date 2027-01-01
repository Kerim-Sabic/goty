import {chromium,webkit} from 'playwright'
import {PNG} from 'pngjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {translate} from '../src/words.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??'http://127.0.0.1:8596/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const root=new URL(base),engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/mesa/chest-light/'+root.port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const rows=[]
const lum=rgb=>rgb.reduce((sum,v,i)=>{
 const n=v/255
 return sum+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
},0)
function contrast(bg,box){
 const ink=lum(box.color)
 let min=Infinity,worst
 for(const r of box.rects)for(let y=Math.ceil(r.top);y<Math.floor(r.bottom);y++)for(let x=Math.ceil(r.left);x<Math.floor(r.right);x++){
  const i=(y*bg.width+x)*4
  const rgb=Array.from(bg.data.subarray(i,i+3))
  const l=lum(rgb)
  const ratio=(Math.max(ink,l)+.05)/(Math.min(ink,l)+.05)
  if(ratio<min){min=ratio;worst={x,y,rgb}}
 }
 assert(Number.isFinite(min))
 return {min:+min.toFixed(3),worst}
}
async function flight(b,locale,hour,phase){
 const width=locale==='sr'?320:390,height=width===320?568:844
 // The timezone only controls the local sky. The guest and host clocks keep running.
 const delta=(hour-new Date().getUTCHours()+36)%24-12
 const ctx=await b.newContext({locale,viewport:{width,height},isMobile:true,hasTouch:true,
  timezoneId:delta?'Etc/GMT'+(delta<0?'+':'-')+Math.abs(delta):'UTC',
  serviceWorkers:'block',deviceScaleFactor:1,reducedMotion:phase==='dawn'?'reduce':'no-preference'})
 try{
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin)return r.abort()
   if(req.method()==='GET')return r.continue()
   if(u.pathname!=='/_play')return r.abort()
   const q=req.postDataJSON()
   if(q.op==='round.start'&&q.mode==='endless'&&q.game==='scale')return r.continue()
   return ['hello','sync','daily.status','look.set','round.finish'].includes(q.op)?r.continue():r.abort()
  })
  const p=await ctx.newPage(),id=k=>p.getByTestId(k),tr=k=>translate(locale,k)
  const btn=k=>p.getByRole('button',{name:tr(k),exact:true})
  const tap=async k=>{await id(k).tap()}
  const save=()=>p.evaluate(()=>{
   const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
   return [s.rounds,s.opened,s.heroSkins.filter(x=>x==='knight-1').length]
  })
  p.setDefaultTimeout(10000)
  let readyY,chevron
  async function measureChevron(){
   const png=PNG.sync.read(await id('chest').screenshot({path:dir+'/'+locale+'-'+phase+'-link.png'}))
   // Compare the strongest arrow pixel to adjacent gold on the same row.
   const pixel=(x,y)=>Array.from(png.data.subarray((png.width*y+x)*4,(png.width*y+x)*4+3))
   let ratio=1
   for(let y=Math.floor(png.height/2)-9;y<=png.height/2+9;y++){
    const gold=pixel(png.width-12,y)
    for(let x=png.width-33;x<png.width-16;x++){
     const ink=pixel(x,y),relative=(lum(gold)+.05)/(lum(ink)+.05)
     const c=Math.max(relative,1/relative)
     if(c>ratio){ratio=c;chevron={ratio:+ratio.toFixed(2),ink,gold}}
    }
   }
  }
  async function inspect(state){
   const locked=state==='locked',held=state==='held'
   const action=btn(held?'Wear it':locked?'Play a round':'Open chest')
   await action.waitFor()
   await id('horizon-'+phase).waitFor({state:'attached'})
   await p.waitForFunction(held=>[...document.images].some(i=>i.src.includes(held?'/treasure/open.':'/treasure/closed.')&&i.naturalWidth>0),held)
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await action.and(p.locator(':not([aria-disabled=true])')).waitFor()
   await p.waitForTimeout(150)
   const artY=await p.evaluate(held=>[...document.images].find(i=>i.src.includes(held?'/treasure/open.':'/treasure/closed.')).getBoundingClientRect().y,held)
   if(state==='ready')readyY=artY
   const shift=held&&p.viewportSize().width===width?Math.abs(artY-readyY):undefined
   const keys=['Outfit chest',held?'YOURS TO KEEP':'FREE REWARD',locked?'Win a new outfit':'Emberfall Knight',
    held?'Added to your wardrobe':locked?'Play 2 more to unlock it.':'This exact outfit is inside.']
   const boxes=[]
   for(const key of keys){
    boxes.push(await p.getByText(tr(key),{exact:true}).evaluate(el=>{
     el.setAttribute('data-contrast','')
     const range=document.createRange()
     range.selectNodeContents(el)
     const rects=[...range.getClientRects()].map(r=>r.toJSON())
     return {rects,color:getComputedStyle(el).color.match(/\d+/g).slice(0,3).map(Number)}
    }))
   }
   const tag=[locale,phase,p.viewportSize().width,state].join('-')
   await p.screenshot({path:dir+'/'+tag+'.png'})
   // Preserve layout and lighting, suppress only glyphs and their shadows.
   const bg=PNG.sync.read(await p.screenshot({style:'[data-contrast]{color:transparent!important;text-shadow:none!important}'}))
   const values=boxes.map(box=>contrast(bg,box))
   for(const box of boxes)for(const r of box.rects)
    assert(r.left>=0&&r.right<=bg.width+1&&r.top>=0&&r.bottom<=bg.height+1,tag+' cut')
   assert(await action.evaluate(e=>{
    const r=e.getBoundingClientRect()
    return r.height>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   }))
   rows.push({tag,values,boxes,artY,shift,chevron:state==='ready'?chevron:undefined})
   await writeFile(dir+'/report.json',JSON.stringify(rows,null,2))
   console.log(tag,values.map(v=>v.min))
  }
  const round=async intro=>{
   await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   if(intro)await tap('size-plus')
   await tap('drop')
   await id(intro?'plotNext':'result-return').waitFor()
  }
  await p.goto(root.href+(locale==='sr'?'?large=1':''))
  await round(true)
  await tap('tab-Hero')
  await tap('chest')
  await inspect('locked')
  await btn('Play a round').tap()
  await tap('launch')
  await round(false)
  await tap('retry')
  await round(false)
  await tap('result-return')
  await tap('tab-Hero')
  if(width===320)await measureChevron()
  await tap('chest')
  await inspect('ready')
  assert.deepEqual(await save(),[3,0,0])
  await btn('Open chest').tap()
  await id('chest-try').waitFor()
  await inspect('held')
  assert.deepEqual(await save(),[3,1,1])
  if(locale==='sr'&&phase==='night'){
   await p.setViewportSize({width:568,height:234})
   await inspect('held')
  }
 }finally{await ctx.close()}
}
const b=await engine.launch()
try{
 for(const args of [['sr',23,'night'],['sr',12,'noon'],['en',6,'dawn'],['en',18,'golden']])await flight(b,...args)
}finally{await b.close()}
assert.equal(rows.length,13)
if(!before)assert(rows.every(r=>r.values.every(v=>v.min>=4.5)),'text backing below 4.5')
if(!before){
 assert.equal(rows.filter(r=>r.shift<=1).length,4,'chest shifted at reveal')
 assert.equal(rows.filter(r=>r.chevron?.ratio>=3).length,2,'ready chevron below 3')
}
