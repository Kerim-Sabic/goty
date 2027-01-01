import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {games,labels} from '../packages/game-core/words.ts'
import {showCopy} from '../src/showCopy.ts'

const centers=process.argv.includes('--centers')
const before=process.argv.includes('--before')
const url=process.env.GAME_URL??'http://127.0.0.1:'+(before?8643:8648)+'/'
assert.match(url,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/)
const {port,origin}=new URL(url)
const out=centers?'.cache/quality/cipher/play-centers/'+port:'.cache/quality/mesa/play-controls/'+port+(before?'/before':'/checked')
await mkdir(out,{recursive:true})
const names={nobody:'Oddsea',lockpick:'Lockpick',scale:'To Scale',touchdown:'Touchdown',lasso:'Lasso',line:'One Line',perfect:'Perfect',top:'Top That'}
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
 const get=k=>k==='variant'?[...id('arcade').querySelectorAll('button,[role=button]')].find(b=>b.getAttribute('aria-label')===variant):id(k)
 const box=e=>e.getBoundingClientRect()
 function sample(k){
   const e=get(k)
   if(!e)return {k,missing:true}
   const {x,y,width:w,height:h}=box(e)
   const hits=[3,h/2,h-3].map(t=>e.contains(document.elementFromPoint(x+w/2,y+t)))
   const clipped=[...e.querySelectorAll('[dir=auto]')].filter(n=>!n.childElementCount&&
     (n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)).map(n=>n.textContent)
   return {k,x,y,w,h,hits,clipped,label:e.getAttribute('aria-label'),text:e.innerText,
     hint:document.getElementById(e.getAttribute('aria-describedby'))?.textContent,
     ok:w>=43.99&&h>=43.99&&x>=-.1&&y>=-.1&&x+w<=innerWidth+.1&&y+h<=innerHeight+.1&&
       hits.every(Boolean)&&!clipped.length&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'}
 }
 const title=id('play-title')??id('game-strip').previousElementSibling.firstElementChild
 const rule=id('play-rule')??title?.parentElement.lastElementChild
 const preview=id('play-preview')
 const img=id('pick-lockpick').querySelector('img')
 const vault=img&&img.complete&&img.naturalWidth>0&&img.src.startsWith('data:image/svg+xml,')&&
   decodeURIComponent(img.src).includes('#8b34c0')&&box(img).width>=30&&box(img).height>=30
 return {game,title:title?.textContent,picker:id('pick-'+game)?.getAttribute('aria-label'),rule:rule?.textContent,ruleH:rule&&box(rule).height,
   previewH:preview&&box(preview).height,strip:box(id('game-strip')).y,vault,
   selected:[...document.querySelectorAll('[data-testid^=pick-][aria-pressed=true]')].map(e=>e.dataset.testid),
   controls:keys.map(sample)}
}

async function run(browser,locale,sizes){
 const lang=['en','bs','hr','sr'].indexOf(locale)
 const word=k=>[...games,...labels].find(a=>a[0]===k)[lang]
 const variant=word('Switch variant')
 const copy=showCopy[locale]
 const title=state=>{
   // The old baseline predates both new titles. Its translated picker is still in the old build.
   if(before&&state.game==='nobody')return state.picker
   if(!before&&state.game==='perfect')return 'Instinct'
   return word(names[state.game])
 }
 const oddsea=(state,quick)=>{
   const control=state.controls.find(c=>c.k==='variant')
   const value=quick?copy.short:copy.dive
   assert.equal(state.title,'Oddsea')
   assert.ok(state.picker==='Oddsea'||state.picker?.startsWith('Oddsea. '),state.picker)
   assert.deepEqual(state.selected,['pick-nobody'])
   assert.equal(state.rule,quick?copy.goal:copy.start)
   assert.ok(control?.ok,JSON.stringify(control))
   assert.equal(control.label,variant)
   assert.equal(control.text.trim(),value)
   assert.equal(control.hint,value)
 }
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
 // Only the GET-only guest pass plays a round. The hosted layout pass never
 // starts a ticket. The complete five-answer journey lives in three-shots-play.
 async function checkEntries(){
   const {discoveryBank,discoveryMatch,dealDiscovery,discoveryResult}=await import('../packages/game-core/rare.ts')
   // Exercise both full-screen entry points after the 568×234 picker measurements.
   await p.setViewportSize({width:568,height:285})
   await p.waitForFunction(()=>document.querySelector('[data-testid=playfield]')?.getBoundingClientRect().height===285)
   await tick()
   const choose=async quick=>{
     await id('pick-nobody').tap()
     await tick()
     if(quick){await touch('variant');await tick()}
     oddsea(await p.evaluate(inspect,{game:'nobody',keys:['variant'],variant}),quick)
     await touch('launch')
     await id('oddsea').waitFor()
     await id('answer').waitFor()
     const frame=await id('oddsea').boundingBox()
     assert.ok(frame&&Math.abs(frame.width-568)<1&&Math.abs(frame.height-285)<1,JSON.stringify(frame))
     assert.equal((await id('nobody-round').innerText()).replace(/\s+/g,''),quick?'1/1':'1/5')
     assert.equal((await id('odd-depth').innerText()).trim(),'0 m')
   }
   await choose(false)
   await id('nobody-exit').tap()
   await choose(true)
   const clean=s=>s.replace(/\s+/gu,' ').trim()
   const question=clean(await id('arena-marquee').innerText())
   const card=discoveryBank.find(c=>clean(c.question[locale])===question)
   assert.ok(card,question)
   const answer=card.answers.find(a=>discoveryMatch(card.id,a[locale],locale)?.qid===a.qid)
   assert.ok(answer,card.id)
   await id('answer').fill(answer[locale])
   await id('answer-submit').tap()
   await id('arena-answer').waitFor()
   assert.equal(clean(await id('arena-answer').innerText()),clean(answer[locale]))
   assert.equal(await id('answer').count(),0)
   const score=Number(await id('rare-points').innerText())
   assert.equal(await id('arena-score').innerText(),String(score))
   await p.waitForFunction(m=>document.querySelector('[data-testid=odd-depth]')?.textContent===m,score+' m')
   await id('nobody-next').tap()
   await id('results').waitFor()
   const h=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
   assert.deepEqual([h.game,h.mode,h.edition,h.variant,h.locale],['nobody','endless','discovery-1','day',locale])
   const round=dealDiscovery({mode:h.mode,difficulty:h.difficulty,seed:h.seed,locale,variant:h.variant})
   assert.deepEqual(round.ids,[card.id])
   assert.equal(h.score,discoveryResult(round,0,answer[locale]).score)
   assert.equal(score,h.score)
   console.log(prefix,'Dive 1/5 and Quick dip 1/1',card.id,score)
 }
 try{
   await p.goto(origin+'/?locale='+locale+(locale==='en'?'':'&large=1')+(centers&&!before?'&solo=1':''))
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
       // Measure the transformed icon and title separately. Gap and Precision
       // now share their row with a second action and have text only.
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
         assert.equal(state.title,title(state))
         if(game==='nobody'&&!before)oddsea(state,false)
         assert.equal(c.label,links[k]?.[lang]??variant)
         assert.ok(c.ok,JSON.stringify(c))
         const offsets=await control.evaluate((button,textOnly)=>{
           const title=[...button.querySelectorAll('[dir=auto]')].find(n=>!n.childElementCount&&n.textContent.trim())
           const arrow=title.parentElement.lastElementChild
           const mid=n=>{const r=n.getBoundingClientRect();return r.top+r.height/2}
           if(textOnly&&arrow===title)return [mid(title)-mid(button)]
           if(arrow===title||!arrow.getBoundingClientRect().width)throw Error('Missing arrow')
           return [mid(title)-mid(button),mid(arrow)-mid(button)]
         },!before&&(k==='gap-entry'||k==='precision-entry'))
         state.offsets=offsets
         row.states.push(state)
         if(Math.max(0,...offsets)-Math.min(0,...offsets)>.5)row.issues.push([game,...offsets])
         if(locale==='sr')await shot(game)
         await touch(k)
         if(exit){
           await id(exit).waitFor()
           await id(exit).tap()
           await control.waitFor()
         }else if(before){
           await tick()
           assert.equal(await control.innerText(),word('Day stadium'))
         }else{
           await tick()
           const quick=await p.evaluate(inspect,{game,keys:[k],variant})
           oddsea(quick,true)
           state.quickDip=quick.controls[0]
           await touch('variant')
           await tick()
           oddsea(await p.evaluate(inspect,{game,keys:[k],variant}),false)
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
       const name=title(state)
       if(state.selected.join()!=='pick-'+game||state.title!==name)issues.push('selection '+state.title)
       if(!before&&game==='nobody'){
         try{oddsea(state,false)}catch(e){issues.push('Oddsea '+e.message.slice(0,140))}
       }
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
   if(centers){
     if(!before)await checkEntries()
     return
   }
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
