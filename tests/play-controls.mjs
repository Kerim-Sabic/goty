import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {games,labels} from '../packages/game-core/words.ts'

const centers=process.argv.includes('--centers')
const before=process.argv.includes('--before')
const url=process.env.GAME_URL??'http://127.0.0.1:'+(before?8643:8648)+'/'
assert.match(url,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/)
const {port,origin}=new URL(url)
const out=centers?'.cache/quality/cipher/play-centers/'+port:'.cache/quality/mesa/play-controls/'+port+(before?'/before':'/checked')
await mkdir(out,{recursive:true})
const names={nobody:'Nobody Said That',lockpick:'Lockpick',scale:'To Scale',touchdown:'Touchdown',lasso:'Lasso',line:'One Line',perfect:'Perfect',top:'Top That'}
const links={
 'flight-entry':['Next flight · Practice','Sljedeći let · Vježba','Sljedeći let · Vježba','Следећи лет · Вежба'],
 'gap-entry':['Find the gap · Practice','Nađi mjesto · Vježba','Nađi mjesto · Vježba','Нађи место · Вежба'],
 'play-openings':['First move','Prvi potez','Prvi potez','Први потез'],
 'staff-practice':['Metre challenge','Metarski izazov','Metarski izazov','Метарски изазов'],
 'discovery-start':['Discovery','Otkriće','Otkriće','Откриће'],
 'workshop-start':['Workshop · Practice','Radionica · Vježba','Radionica · Vježba','Радионица · Вежба'],
 'precision-entry':['Precision practice','Vježba preciznosti','Vježba preciznosti','Вежба прецизности']
}
const expectedLabels={launch:'Play endless','play-room':'Play with friends','mode-endless':'Endless',
 'mode-daily':'Daily','mode-duel':'Duel','mode-war':'War',variant:'Switch variant'}
const actions={lockpick:['variant','play-openings'],scale:['staff-practice','discovery-start'],perfect:['precision-entry'],lasso:['workshop-start'],nobody:['variant']}
if(process.argv.includes('--all'))Object.assign(actions,{touchdown:['flight-entry'],top:['gap-entry']})
const matrix=[[320,568],[568,234],[375,667],[390,844],[1280,800],[1280,720],[375,670],[375,740],[375,810]]
const errors=[],results=[]
const spread=xs=>Math.round(10*(Math.max(...xs)-Math.min(...xs)))/10

// Sample the top, middle and bottom before any scroll or locator action.
function inspect({game,keys,variant}){
 const id=k=>document.querySelector('[data-testid="'+k+'"]')
 const get=k=>k==='variant'?[...id('arcade').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===variant):id(k)
 const box=e=>e.getBoundingClientRect()
 function sample(k){
   const e=get(k)
   if(!e)return {k,missing:true}
   const {x,y,width:w,height:h}=box(e)
   const hits=[3,h/2,h-3].map(t=>e.contains(document.elementFromPoint(x+w/2,y+t)))
   const clipped=[...e.querySelectorAll('[dir=auto]')].filter(n=>!n.childElementCount&&
     (n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)).map(n=>n.textContent)
   return {k,x,y,w,h,hits,clipped,label:e.getAttribute('aria-label'),text:e.innerText,
     ok:w>=43.99&&h>=43.99&&x>=-.1&&y>=-.1&&x+w<=innerWidth+.1&&y+h<=innerHeight+.1&&
       hits.every(Boolean)&&!clipped.length&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'}
 }
 const title=id('play-title')??id('game-strip').previousElementSibling.firstElementChild
 const rule=id('play-rule')??title?.parentElement.lastElementChild
 const preview=id('play-preview')
 const img=id('pick-lockpick').querySelector('img')
 const vault=img&&img.complete&&img.naturalWidth>0&&img.src.startsWith('data:image/svg+xml,')&&
   decodeURIComponent(img.src).includes('#8b34c0')&&box(img).width>=30&&box(img).height>=30
 return {game,title:title?.textContent,rule:rule?.textContent,ruleH:rule&&box(rule).height,
   previewH:preview&&box(preview).height,strip:box(id('game-strip')).y,vault,
   selected:[...document.querySelectorAll('[data-testid^=pick-][aria-pressed=true]')].map(e=>e.dataset.testid),
   controls:keys.map(sample)}
}

async function run(browser,locale,sizes){
 const lang=['en','bs','hr','sr'].indexOf(locale)
 const word=k=>[...games,...labels].find(a=>a[0]===k)[lang]
 const variant=word('Switch variant')
 const [width,height]=sizes[0]
 const p=await browser.newPage({locale,viewport:{width,height},hasTouch:true,serviceWorkers:'block'})
 p.setDefaultTimeout(6500)
 p.on('pageerror',e=>errors.push(e.message))
 await p.routeWebSocket('**/*',s=>s.close())
 await p.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url())
   if(u.origin!==origin)return route.abort()
   if(r.method()==='GET'||(!centers&&u.pathname==='/_play'&&r.method()==='POST'&&r.postDataJSON().op==='hello'))return route.continue()
   return route.abort()
 })
 const id=k=>p.getByTestId(k),tick=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 const prefix=browser.browserType().name()+'-'+locale
 let tag=prefix
 const shot=s=>p.screenshot({path:out+'/'+tag+'-'+s+'.png'})
 async function touch(k){
   const el=k==='variant'?p.getByRole('button',{name:variant,exact:true}):id(k)
   const rect=await el.boundingBox()
   assert(rect,k)
   await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
 }
 try{
   await p.goto(origin+'/?locale='+locale+(locale==='en'?'':'&large=1'))
   for(const k of ['size-plus','drop','tab-Play']){
     await id(k).waitFor()
     if(await id('network-notice').isVisible())await id('network-notice').tap()
     await id(k).tap()
   }
   await id(centers?'game-strip':'play-room').waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await p.evaluate(()=>document.fonts.ready)
   // Hosted guests retry hello every 12 s. With only hello allowed, the
   // blocked status read can put a dismissible warning over the top rail.
   const dismiss=async()=>{
     if(await id('network-notice').isVisible()){
       await id('network-notice').tap()
       await id('network-notice').waitFor({state:'hidden'})
     }
   }
   for(const [w,h] of sizes){
     tag=prefix+'-'+w+'x'+h
     const row={tag,states:[],issues:[]}
     results.push(row)
     await p.setViewportSize({width:w,height:h})
     await p.waitForFunction(wide=>{
       const r=document.querySelector('[data-testid=game-strip]').getBoundingClientRect()
       return wide?r.y===0:r.y>44
     },w===568)
     await p.waitForTimeout(240)
     await dismiss()
     if(centers){
       // Measure the transformed arrow and the title separately. Agreement
       // with each other alone missed a whole row sitting at the top.
       for(const [game,k,exit] of [
         ['top','gap-entry','gap-back'],['touchdown','flight-entry','flight-back'],
         ['lasso','workshop-start','workshop-close'],['nobody','variant'],
         ['perfect','precision-entry','precision-exit']
       ]){
         await id('pick-'+game).tap()
         const control=k==='variant'?p.getByRole('button',{name:variant,exact:true}):id(k)
         await control.waitFor()
         await tick()
         const state=await p.evaluate(inspect,{game,keys:[k],variant})
         const c=state.controls[0]
         assert.equal(state.title,word(names[game]))
         assert.equal(c.label,links[k]?.[lang]??variant)
         assert.ok(c.ok,JSON.stringify(c))
         const offsets=await control.evaluate(button=>{
           const title=[...button.querySelectorAll('[dir=auto]')].find(n=>!n.childElementCount&&n.textContent.trim())
           const arrow=title.parentElement.lastElementChild
           const mid=n=>{const r=n.getBoundingClientRect();return r.top+r.height/2}
           if(arrow===title||!arrow.getBoundingClientRect().width)throw Error('Missing arrow')
           return [mid(title)-mid(button),mid(arrow)-mid(button)]
         })
         const [label,arrow]=offsets
         state.offsets=offsets
         row.states.push(state)
         if(Math.max(Math.abs(label),Math.abs(arrow),Math.abs(label-arrow))>.5)
           row.issues.push([game,label,arrow])
         if(locale==='sr')await shot(game)
         await touch(k)
         if(exit){
           await id(exit).waitFor()
           await id(exit).tap()
           await control.waitFor()
         }else{
           await tick()
           assert.equal(await control.innerText(),word('Day stadium'))
         }
         await tick()
       }
       console.log(tag,JSON.stringify(row.states.map(s=>s.offsets)))
       await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
       continue
     }
     await p.evaluate(()=>{
       window.points=[]
       if(!window.measuring){
         window.measuring=true
         for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{
           window.points.push([type,e.target.closest('[data-testid]')?.dataset.testid,e.clientX,e.clientY,Math.round(performance.now())])
         },true)
       }
     })
     async function probe(game,four=false,settled=false){
       const keys=['pick-'+game,'launch','play-room','mode-endless','mode-daily','mode-duel','mode-war',...actions[game]??[]]
       const state=await p.evaluate(inspect,{game,keys,variant})
       state.settled=settled
       row.states.push(state)
       const issues=[]
       const name=word(names[game])
       if(state.selected.join()!=='pick-'+game||state.title!==name)issues.push('selection '+state.title)
       if(!state.rule||!state.rule.trim())issues.push('rule')
       if(!before&&game==='lockpick'&&!state.vault)issues.push('vault')
       for(const c of state.controls){
         if(!c.ok)issues.push(c.k)
         const expected=links[c.k]?.[lang]??(expectedLabels[c.k]?word(expectedLabels[c.k]):null)
         if(!c.label||expected&&c.label!==expected)issues.push(c.k+' label')
         if(c.k==='variant'&&game==='lockpick'&&!c.text?.includes(word(four?'Four locks':'Single lock')))issues.push('variant text')
       }
       if(issues.length){
         if(!row.issues.length)await shot('issue-'+game)
         row.issues.push(game+' '+issues.join(','))
       }
       return state
     }
     for(const game of ['scale','nobody','lockpick','touchdown','lasso','line','perfect','top']){
       if(w===568)await dismiss()
       await touch('pick-'+game)
       await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done())))
       await probe(game)
       await p.waitForTimeout(before?110:220)
       await probe(game,false,true)
       if(game==='lockpick'&&w!==375)await shot('vault')
     }
     await dismiss()
     await touch('pick-perfect');await tick()
     await touch('pick-scale');await tick()
     await touch('pick-lockpick');await tick()
     const lock=row.states.find(s=>s.game==='lockpick'&&s.settled)
     if(lock.controls.find(c=>c.k==='variant').ok){
       await touch('variant')
       await tick()
       await probe('lockpick',true)
       await p.waitForTimeout(before?110:220)
       await probe('lockpick',true,true)
     }
     row.shift={strip:spread(row.states.map(s=>s.strip)),launch:spread(row.states.map(s=>s.controls[1].y))}
     row.points=await p.evaluate(()=>window.points)
     if(row.shift.strip>1||row.shift.launch>1)row.issues.push('shift')
     console.log(tag,row.shift,row.issues.slice(0,2))
     await writeFile(out+'/'+tag+'.json',JSON.stringify(row,null,2))
   }
   if(centers)return
   // Finish on a phone where the practice action can be reached on both builds.
   await p.setViewportSize({width:320,height:568})
   await p.waitForTimeout(450)
   await dismiss()
   await touch('pick-scale');await tick()
   await p.evaluate(()=>{window.taps=[];document.addEventListener('pointerdown',()=>window.taps.push(performance.now()),true)})
   await touch('pick-lockpick')
   await touch('variant')
   await tick()
   const switcher=p.getByRole('button',{name:variant,exact:true})
   assert((await switcher.innerText()).includes(word('Four locks')))
   await touch('play-openings')
   await id('opening-pick-0').waitFor()
   const times=await p.evaluate(()=>window.taps)
   assert.equal(times.length,3)
   const intervals=times.slice(1).map((t,i)=>Math.round(t-times[i]))
   console.log(prefix,'First move',intervals)
   await writeFile(out+'/'+prefix+'-speed.json',JSON.stringify(intervals))
 }catch(e){
   await shot('error')
   errors.push(tag+' '+e.message.slice(0,180))
   console.error(errors.at(-1))
 }finally{await p.close()}
}
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{
   for(const locale of centers?['en','sr','bs','hr']:engine===chromium?['sr','en','bs','hr']:['sr','en']){
     await run(b,locale,centers?[[390,844],[320,568],[568,234]]:engine===webkit?locale==='sr'?[[320,568],[568,234]]:[[1280,800],[390,844]]:
       locale==='sr'||locale==='en'?matrix:[[320,568]])
     if(errors.length)break
   }
 }finally{await b.close()}
 if(errors.length)break
}
console.log(results.length,'profiles',results.filter(x=>x.issues.length).length,'with findings')
assert.deepEqual(errors,[])
assert.equal(results.length,24)
if(centers&&before)assert.ok(results.every(row=>row.issues.length),'expected off-center legacy rows')
if(!before)assert.equal(results.filter(x=>x.issues.length).length,0,'See profile reports in '+out)
