// Only real Tab, Shift+Tab, arrow and activation keys. Never move focus or scroll by script.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const base=process.env.GAME_URL??'http://127.0.0.1:8557/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base),'numeric loopback only')
const root=new URL(base),dir='.cache/quality/nabke/keyboard/'+root.port+'-'+Date.now()
console.log(dir)
await mkdir(dir,{recursive:true})

function focusInfo(){
 const e=document.activeElement,b=e.getBoundingClientRect(),style=getComputedStyle(e)
 const id=e.dataset.testid??(e===document.body?'body':e.tagName.toLowerCase())
 const role=e.getAttribute('role')
 const label=e.getAttribute('aria-label')||''
 const pressed=e.getAttribute('aria-pressed')
 const xy=[b.x,b.y,b.width,b.height].map(Math.round)
 const active=e.matches(':focus-visible')
 const center=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
 // A score badge covers part of its own island plot and triggers that same plot.
 const hit=e.contains(center)||id.startsWith('plot-')&&center?.closest('[data-testid]')?.dataset.testid===id.replace('plot-','score-')
 let x=0,y=0,right=innerWidth,bottom=innerHeight
 for(let t=e.parentElement;t;t=t.parentElement){
   const r=t.getBoundingClientRect(),s=getComputedStyle(t)
   if(s.overflowY!=='visible'){y=Math.max(y,r.top);bottom=Math.min(bottom,r.bottom)}
   if(s.overflowX!=='visible'){x=Math.max(x,r.left);right=Math.min(right,r.right)}
 }
 const crop=[x-b.x,y-b.y,b.right-right,b.bottom-bottom].map(v=>Math.max(0,Math.round(v)))
 return {id,role,label,pressed,xy,crop,active,hit,outline:style.outline,offset:style.outlineOffset}
}

async function run(browser,locale){
 const sr=locale==='sr',tag=browser.browserType().name()+'-'+locale
 const viewport=sr?{width:320,height:568}:{width:1366,height:768}
 const ctx=await browser.newContext({viewport,locale:sr?'sr-RS':'en-US',colorScheme:sr?'dark':'light',
   isMobile:sr,hasTouch:sr,serviceWorkers:'block'})
 const row={tag,viewport,steps:[],issues:[],connected:false,starts:0,finishes:0}
 const check=(ok,msg)=>{if(!ok&&!row.issues.includes(msg))row.issues.push(msg)}
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin)return r.abort()
   if(req.method()==='GET')return r.continue()
   if(req.method()!=='POST'||u.pathname!=='/_play')return r.abort()
   const {op,game,mode}=req.postDataJSON()
   if(op==='round.start'&&mode==='endless'&&game==='scale')row.starts++
   else if(op==='round.finish'&&row.starts===1)row.finishes++
   else if(!['hello','daily.status','sync','look.set'].includes(op)){
     check(false,'unexpected operation')
     return r.abort()
   }
   if(op!=='hello')return r.continue()
   const res=await r.fetch({maxRedirects:0,maxRetries:0}),data=await res.json()
   row.connected=!!(res.ok()&&data.ok&&data.user)
   await r.fulfill({response:res})
 })
 const p=await ctx.newPage()
 p.setDefaultTimeout(8000)
 p.on('pageerror',()=>check(false,'page error'))
 const id=k=>p.getByTestId(k)
 const press=k=>p.keyboard.press(k)
 const frames=(count=3)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),count)
 const read=()=>p.evaluate(focusInfo)
 const shot=k=>p.screenshot({clip:sr?undefined:{x:418,y:0,width:530,height:768},path:dir+'/'+tag+'-'+k+'.png'})
 const ready=async()=>{
   await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await frames(14)
 }
 let phase='intro'
 try{
   await p.goto(root.href+(sr?'?locale=sr&large=1':'?locale=en'),{waitUntil:'domcontentloaded'})
   await ready()
   const note=async(key='arrival')=>{
     const step=await read()
     const n=row.steps.length
     row.steps.push(Object.assign(step,{phase,key}))
     if(step.role==='button'||step.role==='slider'){
       check(!!step.label,phase+' '+step.id+' missing name')
       check(step.active&&step.outline&&!step.outline.includes(' none '),phase+' '+step.id+' focus indicator')
       check(!step.crop.some(x=>x>1),phase+' '+step.id+' clipped')
       check(step.hit,phase+' '+step.id+' covered center')
     }
     if(['ruler','drop','plot-0','plot-7','tab-Play','pick-nobody','pick-scale','pick-top','mode-endless','launch','result-return','retry'].includes(step.id)){
       step.ax=await p.locator(':focus').ariaSnapshot()
       check(step.ax.includes(step.label),phase+' '+step.id+' accessibility name')
     }
     if(step.ax||step.crop.some(Boolean)||!step.hit&&step.role)
       await shot(String(n).padStart(2,'0')+'-'+phase+'-'+step.id)
     return step
   }
   const seek=async(target,reverse=false)=>{
     const key=reverse?'Shift+Tab':'Tab'
     for(let i=0;i<50;i++){
       await press(key)
       await frames()
       const s=await note(key)
       if(s.id===target)return s
     }
     throw Error('unreachable')
   }
   const lock=async()=>{
     await seek('ruler')
     const value=()=>id('ruler').getAttribute('aria-valuenow')
     const initial=await value()
     await press('ArrowRight')
     await frames()
     if(await value()===initial){await press('ArrowLeft');await frames()}
     check(initial!==await value(),phase+' arrow missed')
     await seek('drop')
     await press('Enter')
     await id('scale-stamp').waitFor()
   }
   await note()
   await lock()
   phase='map'
   await id('plotNext').waitFor()
   await frames(16)
   const arrival=await note()
   check(arrival.id==='tab-Map'&&arrival.pressed==='true','first island keyboard focus')
   await seek('tab-Play')
   row.toPlay=row.steps.filter(e=>e.phase==='map'&&e.key==='Tab').length
   check(row.toPlay===1,'slow access to Play')
   // The shortcut must leave the action row and all fourteen plots reachable.
   await seek('plot-0',true)
   const plots=new Set(row.steps.filter(e=>e.phase==='map'&&e.id.startsWith('plot-')).map(e=>e.id))
   check(plots.size===14,'unreachable plots')
   await seek('tab-Play')
   await press('Enter')
   phase='play'
   await id('play-room').waitFor()
   await frames(16)
   const dock=await note()
   check(dock.id==='tab-Play'&&dock.pressed==='true','dock handoff')
   // Observe the strip from both ends before selecting. Let any browser scrolling settle.
   await seek('pick-top')
   await frames(34)
   await note('settled')
   check(await id('pick-scale').getAttribute('aria-pressed')==='true','focus changed game')
   await press('Space')
   await frames(12)
   check(await id('pick-top').getAttribute('aria-pressed')==='true','last choice')
   await note('selected')
   await seek('pick-nobody',true)
   await frames(34)
   await note('settled')
   check(await id('pick-top').getAttribute('aria-pressed')==='true','reverse changed game')
   await seek('pick-scale')
   await press('Space')
   await frames()
   await seek('mode-endless')
   await press('Enter')
   await frames()
   check(await id('pick-scale').getAttribute('aria-pressed')==='true'&&
     await id('mode-endless').getAttribute('aria-pressed')==='true','selection')
   await seek('launch')
   await press('Enter')
   phase='endless'
   await ready()
   await note()
   await lock()
   phase='results'
   await id('result-return').waitFor()
   await frames(20)
   await note()
   await seek('result-return')
   await press('Enter')
   phase='return'
   await id('plotNext').waitFor()
   await frames(12)
   const back=await note()
   check(back.id==='tab-Map'&&back.pressed==='true','island return keyboard focus')
   await press('Tab')
   await frames()
   await note('Tab')
   row.rounds=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.rounds)
   check(row.starts===1&&row.finishes===1&&row.rounds===2,'settlement')
 }catch(e){
   row.error=phase+' '+e.name
   await shot('error').catch(()=>{})
 }finally{
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.error??'done',row.issues.join(', '),row.starts,row.finishes)
   if(row.error||row.issues.length||!row.connected)process.exitCode=1
 }
}
await Promise.all([chromium,webkit].map(async type=>{
 const browser=await type.launch()
 try{await Promise.all(['en','sr'].map(l=>run(browser,l)))}finally{await browser.close()}
}))
