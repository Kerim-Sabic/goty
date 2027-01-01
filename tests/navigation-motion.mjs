// Actual touch, layout and pixel checks. Never replace the artwork or the clock.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const before=process.argv.includes('--before')
const url=process.env.GAME_URL??(before?'http://127.0.0.1:8590/':'')
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const root=new URL(url)
const dir='.cache/quality/mesa/navigation-motion/'+root.port
await mkdir(dir,{recursive:true})
const names=['Map','Play','Crew','Hero']
const atlas=/compass[^/]*\.webp/i
const browser=await chromium.launch()
const reports=[]
const round=x=>Math.round(x*10)/10

function observe(){
 const find=k=>document.querySelector('[data-testid="'+k+'"]')
 const rect=e=>{
   const {left,top,width,height}=e.getBoundingClientRect()
   return [left,top,width,height].map(x=>Math.round(x*10)/10)
 }
 const snapshot=()=>{
   const bar=find('navigation')
   if(!bar)return null
   const tabs=['Map','Play','Crew','Hero'].map(k=>find('tab-'+k))
   const pressed=tabs.filter(t=>t?.getAttribute('aria-pressed')==='true')
   if(pressed.length!==1||tabs.includes(null))return null
   const active=pressed[0].dataset.testid.slice(4)
   const beacon=find('nav-beacon'),icon=find('tab-icon-'+active)
   const img=icon?.querySelector('img[draggable=false][alt=""]:last-child')
   const pose=img&&img.naturalWidth===960&&getComputedStyle(img).visibility==='visible'
     ?-new DOMMatrix(getComputedStyle(img).transform).m41/icon.offsetWidth:null
   return {active,pose,bar:rect(bar),tabs:tabs.map(rect),icon:icon&&rect(icon),
      beacon:beacon&&rect(beacon)}
 }
 const log={frames:[],events:[]}
 const start=performance.now()
 const time=()=>Math.round((performance.now()-start)*10)/10
 const pointer=e=>log.events.push([time(),e.target.closest('[role=button]')?.dataset.testid])
 addEventListener('pointerdown',pointer,true)
 let frame
 function tick(){
   log.frames.push({at:time(),...snapshot()})
   frame=requestAnimationFrame(tick)
 }
 tick()
 window.endProbe=()=>{
   cancelAnimationFrame(frame)
   removeEventListener('pointerdown',pointer,true)
   return log
 }
}

function inspect(){
 const rail=document.querySelector('[data-testid=navigation]')
 return ['Map','Play','Crew','Hero'].map(key=>{
   const b=rail.querySelector('[data-testid="tab-'+key+'"]')
   const r=b.getBoundingClientRect()
   const node=[...b.querySelectorAll('*')].find(e=>!e.childElementCount&&e.textContent.trim()&&e.namespaceURI.endsWith('xhtml'))
   const text=node?.getBoundingClientRect()
   let hit=true
   for(const dx of [8,r.width/2,r.width-8])for(const dy of [8,r.height/2,r.height-8])
     hit&&=b.contains(document.elementFromPoint(r.left+dx,r.top+dy))
   const overflow=node?[node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight]:null
   const fits=!!node&&node.scrollWidth<=node.clientWidth+1&&
     text.top>=r.top-1&&text.bottom<=r.bottom+1&&text.left>=r.left-1&&text.right<=r.right+1
   return {key,hit,fits,overflow,label:node?.textContent,name:b.getAttribute('aria-label'),x:r.left+r.width/2,y:r.top+r.height/2,
     w:r.width,h:r.height,active:b.getAttribute('aria-pressed')==='true'}
 })
}

// Contact strips retain actual captured pixels in time order at one CSS pixel per pixel.
async function strip(path,shots,icon){
 const frames=shots.map(b=>PNG.sync.read(b))
 const {width,height}=frames[0]
 const result=new PNG({width,height:height*frames.length})
 const changed=[],ink=[]
 for(const [i,f] of frames.entries()){
   PNG.bitblt(f,result,0,0,width,height,0,i*height)
   let diff=0,lit=0
   for(let y=Math.ceil(icon.y);y<icon.y+icon.height;y++)for(let x=Math.ceil(icon.x);x<icon.x+icon.width;x++){
     const o=4*(y*width+x)
     if(f.data[o]+f.data[o+1]+f.data[o+2]>370)lit++
     if(i&&[0,1,2].some(c=>Math.abs(f.data[o+c]-frames[i-1].data[o+c])>22))diff++
   }
   changed.push(diff)
   ink.push(lit)
 }
 if(path)await writeFile(path,PNG.sync.write(result))
 return {changed,ink}
}

async function run(width,height,mode){
 const key=width+'-'+mode,locale=width===390?'en':'sr'
 const blocked=mode==='blocked',still=mode==='reduced'
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,
   serviceWorkers:'block',locale:locale==='en'?'en-US':'sr-RS',reducedMotion:still?'reduce':'no-preference'})
 const p=await ctx.newPage()
 let hold=false,release
 const gate=new Promise(resolve=>{release=resolve})
 const delay=mode==='delayed'
 const errors=new Set()
 const check=(ok,msg)=>{if(!ok)errors.add(msg)}
 const row={key,requests:0,blocked:0,views:{},motion:{},clips:{},errors:[]}
 reports.push(row)
 const id=k=>p.getByTestId(k)
 const active=()=>id('navigation').locator('[aria-pressed=true]').getAttribute('data-testid')
 const tap=async k=>{
   const r=await id('tab-'+k).boundingBox()
   assert(r)
   await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
 }
 const settled=async k=>{
   const screen={Map:'map',Crew:'crew-content',Hero:'hero-pose',Play:'launch'}[k]
   await id(screen).waitFor()
   check(await active()==='tab-'+k,'wrong page '+k)
   const seats=await p.evaluate(inspect)
   row.views[k]=seats
   for(const t of seats)check(t.hit&&t.fits&&t.w>=44&&t.h>=44&&t.label&&t.name,k+' target '+t.key)
   if(!before){
     const r=await id('nav-beacon').boundingBox()
     const seat=seats.find(t=>t.active)
     check(r&&Math.abs(r.x+r.width/2-seat.x)<2,'misaligned beacon '+k)
   }
 }
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>errors.add('page error '+e.name))
 try{
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==root.origin)return r.abort()
   if(atlas.test(u.pathname)){
    row.requests++
    if(blocked){row.blocked++;return r.abort()}
    if(hold)return gate.then(()=>r.continue())
   }
   return r.continue()
  })
  // Playwright routing disables HTTP caching. Restore it on ordinary runs.
  if(!delay&&!blocked){
   const cdp=await ctx.newCDPSession(p)
   await cdp.send('Network.enable')
   await cdp.send('Network.setCacheDisabled',{cacheDisabled:false})
  }
  await p.goto(root.href+(locale==='sr'?'?large=1':''),{waitUntil:'domcontentloaded'})
  await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor({timeout:30000})
  await id('size-plus').tap()
  await id('drop').tap()
  await id('plot-7').waitFor({timeout:20000})
  await p.waitForTimeout(1250)
  await settled('Map')
  if(delay){
   check(row.requests>0,'no initial atlas')
   const first=row.requests
   hold=true
   await tap('Play')
   await id('launch').waitFor()
   await p.waitForTimeout(160)
   const clip=await id('navigation').boundingBox()
   const held=await p.screenshot({clip})
   row.held=row.requests-first
   release()
   await p.waitForTimeout(400)
   const final=await p.screenshot({clip})
   const counts=[]
   for(const [i,name] of names.entries()){
    const icon=await id('tab-icon-'+name).boundingBox()
    icon.y-=clip.y
    counts.push((await strip(i===0?dir+'/'+key+'.png':null,[held,final],icon)).ink)
   }
   row.ink=counts
   check(counts.every(([a,b])=>a>12&&b>12),'blank on remount')
   console.log('held',row.held,counts)
   return
  }
  const logs={}
  for(const k of ['Play','Crew','Hero','Map']){
    await p.evaluate(observe)
    await tap(k)
    await p.waitForTimeout(620)
    const log=logs[k]=await p.evaluate(()=>window.endProbe())
    await settled(k)
    const frames=log.frames.filter(f=>f.active===k)
    assert(frames.length>=3)
    const gaps=frames.slice(1).map((f,i)=>round(f.at-frames[i].at)).sort((a,b)=>a-b)
    const poses=new Set(frames.map(f=>JSON.stringify(f.icon)))
    const sequence=[...new Set(frames.map(f=>f.pose).filter(x=>x!=null))]
    const stops=new Set(frames.map(f=>JSON.stringify(f.beacon)))
    row.motion[k]={sequence,first:round(frames[0].at-log.events[0][0]),frames:frames.length,
      median:gaps[Math.floor(gaps.length/2)],p95:gaps[Math.floor(.95*gaps.length)],max:gaps.at(-1),
      iconRects:poses.size,beaconRects:stops.size}
    if(!before){
     if(blocked)check(!sequence.length,'failed atlas painted '+k)
     else{
       check(sequence.at(-1)===9&&sequence.every(Number.isInteger),'atlas pose '+k)
       if(still)check(sequence.length===1,'disabled animation '+k)
       else check(sequence.length>=3&&stops.size>=2,'missing travel '+k)
     }
    }
    if(!before)check(frames.every(f=>JSON.stringify(f.tabs)===JSON.stringify(log.frames[0].tabs)),'shift between screens '+k)
    check(log.frames.every(f=>f.active),'missing selection '+k)
    check(new Set(frames.map(f=>JSON.stringify(f.tabs))).size===1,'moving hits '+k)
    if(still)check(poses.size===1&&stops.size===1,'motion '+k)
  }
  const play=row.views.Map[1]
  await p.evaluate(observe)
  for(let i=0;i<2;i++)await p.touchscreen.tap(play.x,play.y)
  await p.waitForTimeout(600)
  row.repeat=(await p.evaluate(()=>window.endProbe())).events
  row.afterRepeat=await active()
  if(!before)check(row.afterRepeat==='tab-Play','double tap changed page')
  await p.evaluate(observe)
  await tap('Hero')
  await id('hero-pose').waitFor()
  await tap('Crew')
  await id('crew-content').waitFor()
  await p.waitForTimeout(620)
  const interrupt=await p.evaluate(()=>window.endProbe())
  logs.interrupt=interrupt
  row.interruptMs=round(interrupt.events[1][0]-interrupt.events[0][0])
  check(row.interruptMs<320&&interrupt.events[1][1]==='tab-Crew','interrupt not exercised')
  await settled('Crew')
  await p.evaluate(observe)
  await tap('Crew')
  await p.waitForTimeout(220)
  logs.reselect=await p.evaluate(()=>window.endProbe())
  check(await active()==='tab-Crew'&&logs.reselect.frames.every(f=>f.active==='Crew'&&(before||blocked||f.pose===9)),'reselection')
  await writeFile(dir+'/'+key+'.json',JSON.stringify(logs))
  await tap('Map')
  await id('map').waitFor()
  await p.waitForTimeout(560)
  for(const k of ['Play','Crew','Hero','Map']){
    const seat=row.views[k].find(t=>t.active)
    const clip={x:0,y:Math.floor(seat.y-seat.h/2),width,height:Math.round(seat.h)}
    const shots=[],at=[]
    await tap(k)
    const start=performance.now()
    do{
      shots.push(await p.screenshot({clip,scale:'css'}))
      at.push(Math.round(performance.now()-start))
    }while(at.at(-1)<510)
    const icon=await id('tab-icon-'+k).boundingBox()
    assert(icon)
    icon.y-=clip.y
    const pixels=await strip(dir+'/'+key+'-'+k+'.png',shots,icon)
    row.clips[k]={at,...pixels}
    check(pixels.ink.at(-1)>12,'empty icon '+k)
    if(!before&&!blocked&&!still)check(pixels.changed.filter(n=>n>10).length>=2,'no visible sequence '+k)
    if(still)check(pixels.changed.slice(2).every(n=>n<=3),'moving pixels '+k)
  }
  if(!before)check(row.requests===1&&(!blocked||row.blocked===1),'expected one atlas attempt')
 }finally{
  release()
  row.bytes=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/compass[^/]*\.webp/i.test(e.name)).map(e=>e.encodedBodySize))
  row.errors=[...errors]
  console.log(key,row.requests,row.afterRepeat,row.errors)
  await ctx.close()
  await writeFile(dir+'/report.json',JSON.stringify(reports,null,2))
 }
}
try{
 if(!before)await run(390,844,'delayed')
 for(const [w,h] of [[568,234],[320,568],[390,844]])await run(w,h,'live')
 await run(320,568,'reduced')
 if(!before)await run(390,844,'blocked')
 if(!before)assert(reports.every(r=>!r.errors.length))
}finally{await browser.close()}
