import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import cities from '../content/touchdown/places.json' with {type:'json'}
import {project,touchdown,touchdownPlace,wrap,greatCircleKm,DEG} from '../packages/game-core/touchdown.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before'),resultsOnly=before||process.argv.includes('--results-only')
if(before)assert.equal(new URL(base).port,'8671')
const cases=[['en',1000,800],['sr',320,568],['hr',568,234],['bs',390,844]]
const hiddenWind={en:'The wind changed',sr:'Ветар се окренуо',hr:'Vjetar se okrenuo',bs:'Vjetar se okrenuo'}
const clean=s=>s.replace(/\s+/g,' ').trim()
function continuation(origin,seen){
 const choices=cities.filter(c=>!seen.has(c)).map(c=>{
   const v=project(origin,c)
   return {...v,km:greatCircleKm(origin,c),angle:Math.atan2(v.x,-v.y)/DEG}
 }).filter(v=>v.z>=.5&&Math.hypot(v.x,v.y)>=.28)
 return choices.some(a=>choices.some(b=>Math.abs(wrap(a.angle-b.angle))>=50&&
   Math.hypot(a.x-b.x,a.y-b.y)>=.32&&Math.max(a.km,b.km)<=1.35*Math.min(a.km,b.km)))
}
async function journey(browser,[locale,width,height]){
 const tag=browser.browserType().name()+' '+locale
 const ctx=await browser.newContext({locale,viewport:{width,height},hasTouch:true,isMobile:width<600,
   reducedMotion:'reduce',serviceWorkers:'block'})
 const errors=[],p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const txt=async k=>clean(await id(k).innerText())
 const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const city=name=>cities.find(c=>c.names[locale]===name)
 const unit=locale==='sr'?' км':' km'
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==base){errors.push(req.method());return r.abort()}
   if(req.resourceType()!=='document')return r.continue()
   const response=await r.fetch({maxRedirects:0})
   return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const pick=async()=>{for(const k of ['tab-Play','pick-touchdown','mode-endless'])await tap(k)}
 const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 function coords(start){
   const [a,z]=start.replaceAll(',','.').match(/[\d.]+/g).map(Number),dir=start.match(/°\s*(\S)/gu).map(x=>x.at(-1))
   const lat=a*(dir[0]===({en:'S',sr:'Ј',bs:'J',hr:'J'})[locale]?-1:1),lon=z*(/[WZЗ]/.test(dir[1])?-1:1)
   return {lat,lon}
 }
 async function results(rounds=2){
   await tap('launch')
   const go='touchdown-action',ready=()=>p.locator('[data-testid=touchdown-action]:not([aria-disabled=true])').waitFor()
   await ready()
   const target=await txt('touchdown-city'),dest=city(target),start=await txt('coordinates')
   assert.ok(dest,target)
   const {lat,lon}=coords(start)
   await id('zoom-in').focus()
   await frame()
   // Aim near the antipode even for a high-latitude start. No injected moves or save.
   const up=Math.round((-dest.lat-lat)/6),right=Math.round(wrap(dest.lon+180-lon)/6)
   for(let i=0;i<Math.abs(up);i++)await p.keyboard.press(up>0?'ArrowUp':'ArrowDown')
   for(let i=0;i<Math.abs(right);i++)await p.keyboard.press(right>0?'ArrowRight':'ArrowLeft')
   await frame()
   // Count applied 6° moves from the visible coordinates, including longitude wrap.
   const end=coords(await txt('coordinates'))
   const dy=Math.round((end.lat-lat)/6),dx=Math.round(wrap(end.lon-lon)/6)
   if(dy!==up||wrap(6*(dx-right))!==0)console.log(tag,'keys requested/applied',up,right,dy,dx,start,end)
   await tap(go);await id('landing-practice').waitFor();await ready()
   const first=parseInt(await txt('distance')),score=await txt('touchdown-score')
   assert.equal(parseInt(score),0)
   await tap('landing-practice')
   assert.equal(await txt('coordinates'),start)
   const v=project({lat,lon},dest),g=await id('globe').boundingBox()
   const top=height<300?0:height<655?107:height<750?122:151,r=Math.min(.453*g.width,(g.height-top)*.455,280)
   await p.touchscreen.tap(g.x+g.width/2+r*v.x,g.y+(g.height+top)/2+r*v.y)
   await tap(go);await id('landing-delta').waitFor();await ready()
   const improved=parseInt(await txt('distance'))
   assert.ok(improved<150&&improved<first,String(improved))
   assert.equal(parseInt(await txt('landing-delta')),first-improved)
   assert.equal(await txt('touchdown-score'),score)
   await tap(go);await id('result-score').waitFor()
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0]?.game==='touchdown')
   const {save}=await read(),h=save.history[0]
   assert.equal(save.rounds,rounds)
   assert.equal(h.score,0);assert.equal(await txt('result-score'),'0')
   const round=touchdown.generate(h.seed,dest.level,locale,'endless')
   assert.equal(touchdownPlace(round).qid,dest.qid)
   const moves={lat:round.start.lat+6*dy,lon:wrap(round.start.lon+6*dx)}
   assert.equal(Math.round(greatCircleKm(moves,dest)),first)
   assert.equal(touchdown.score({round,moves,elapsedMs:h.ms}),0)
   const body=clean(await p.locator('body').innerText())
   const title=({en:'Endless',sr:'Без краја',hr:'Bez kraja',bs:'Bez kraja'})[locale]+' · '
   if(before)assert.ok(body.includes(title+hiddenWind[locale]),body)
   else {
     assert.equal(await txt('result-verdict'),title+first+unit)
     assert.ok(!body.includes(hiddenWind[locale]))
   }
   console.log(tag,target,h.seed,first,'→',improved,before?hiddenWind[locale]:await txt('result-verdict'))
   assert.ok(save.atlas.some(c=>c.id==='touchdown:'+dest.qid))
   return dest
 }
 async function fit(k,interactive=false){
   const issue=await id(k).evaluate((e,button)=>{
     const r=e.getBoundingClientRect()
     if(r.left<-.6||r.top<-.6||r.right>innerWidth+.6||r.bottom>innerHeight+.6)return r.toJSON()
     if(button&&(r.width<43.9||r.height<43.9||!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))))return 'hit'
     if(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)return ['crop',e.innerText,r.toJSON()]
   },interactive)
   assert.ok(!issue,k+' '+JSON.stringify(issue))
 }
 async function drill(dest){
   const [from,yes,answer,next,restart,chosen,heading]={
     en:['From','Correct','Answer','Fly on','New trip','Your choice','Initial bearing'],
     sr:['Полазак','Тачно','Одговор','Даље','Нови пут','Твој избор','Почетни смер'],
     hr:['Polazak','Točno','Odgovor','Dalje','Novi put','Tvoj izbor','Početni smjer'],
     bs:['Polazak','Tačno','Odgovor','Dalje','Novi put','Tvoj izbor','Početni smjer']
   }[locale]
   const letters=locale==='sr'?'АБ':'AB',keys=['a','b'],keyboard=locale==='en'
   const enter=k=>id(k).press('Enter')
   // Allow the UI's 200 / 290 ms double-activation guards to expire after each transition.
   const guard=ms=>p.evaluate(ms=>new Promise(resolve=>{
     const t=performance.now()
     function tick(){if(performance.now()-t>=ms)resolve(true);else requestAnimationFrame(tick)}
     requestAnimationFrame(tick)
   }),ms)
   async function rotate(){
     const portrait=p.viewportSize().width<500
     await p.setViewportSize(portrait?{width:568,height:234}:{width:320,height:568})
     await p.waitForFunction(w=>{
       const box=document.querySelector('[data-testid=next-flight]')?.getBoundingClientRect()
       return box&&box.width===w&&box.height===innerHeight
     },p.viewportSize().width)
     await frame()
   }
   const saved=await read()
   await (keyboard?enter('flight-entry'):tap('flight-entry'))
   await id('next-flight').waitFor()
   const seen=new Set([dest])
   const log=[]
   let origin=dest
   for(let i=0;i<3;i++){
     let target,arrivals
     for(const choice of [0,1]){
       await id('flight-pin-a').waitFor()
       await guard(205)
       if(i===0&&choice===0&&locale==='sr')await rotate()
       assert.equal(await txt('flight-origin'),from+' · '+origin.names[locale])
       const name=await txt('flight-target')
       if(!choice)target=city(name)
       assert.ok(target&&!seen.has(target),name)
       assert.equal(name,target.names[locale])
       assert.equal(await id('flight-review').count(),0)
       assert.doesNotMatch(await id('next-flight').ariaSnapshot(),/°|\d+ (km|км)|\d{6}/)
       for(const k of ['flight-back','flight-a','flight-b','flight-pin-a','flight-pin-b'])await fit(k,true)
       for(const k of ['flight-origin','flight-target','flight-caption'])await fit(k)
       const g=await id('flight-globe').boundingBox(),rad=Math.floor(Math.min(g.width/2-13,g.height/2-10,285))
       const pins=[]
       for(const [j,k] of keys.entries()){
         assert.equal(await id('flight-'+k).getAttribute('aria-label'),letters[j]+' · '+name)
         const b=await id('flight-pin-'+k).locator(':scope > *').first().boundingBox()
         pins.push({x:b.x+b.width/2-g.x-g.width/2,y:b.y+b.height/2-g.y-g.height/2})
       }
       if(keyboard)await p.keyboard.press(i===0?keys[choice]:String(choice+1))
       else if(choice)await tap('flight-b')
       else await p.touchscreen.tap(g.x+g.width/2+pins[0].x,g.y+g.height/2+pins[0].y)
       await id('flight-review').waitFor()
       await guard(295)
       assert.deepEqual(await id('flight-globe').boundingBox(),g,'globe moved on review')
       if(i===0&&choice===0&&(locale==='sr'||locale==='hr'))await rotate()
       if(locale==='hr'&&i===0&&choice===1)await rotate()
       if(keyboard)assert.ok(await id('flight-next').evaluate(e=>document.activeElement===e))
       const places=[]
       for(const [j,k] of keys.entries()){
         const row='flight-arrival-'+k
         await fit(row)
         const label=await id(row).getAttribute('aria-label')
         const place=city(label.split(', ')[1])
         assert.ok(place&&!seen.has(place),label)
         const km=Math.round(greatCircleKm(origin,place))+unit
         const v=project(origin,place)
         assert.ok(Math.hypot(v.x*rad-pins[j].x,v.y*rad-pins[j].y)<2,row+' position')
         const degrees=String(Math.round(Math.atan2(v.x,-v.y)/DEG+360)%360).padStart(3,'0')+'°'
         const fields=[letters[j],place.names[locale],choice===j?chosen:'',place===target?answer:'',km,heading+' '+degrees]
         assert.equal(label,fields.filter(Boolean).join(', '))
         const text=await txt(row)
         for(const part of [letters[j],place.names[locale],km,degrees])assert.ok(text.includes(part),text)
         assert.equal(await id(row).getByTestId('flight-picked-'+k).count(),Number(j===choice))
         places.push(place)
       }
       assert.notEqual(places[0],places[1])
       const correct=places.indexOf(target)
       assert.ok(correct>=0)
       assert.equal(await txt('flight-caption'),(correct===choice?yes:answer)+' · '+letters[correct])
       await fit('flight-retry',true);await fit('flight-next',true)
       assert.deepEqual(await read(),saved)
       if(!choice){
         arrivals=places
         await (keyboard?enter('flight-retry'):tap('flight-retry'))
       }else assert.deepEqual(places,arrivals)
     }
     for(const c of arrivals)seen.add(c)
     log.push(target.names[locale])
     const label=await txt('flight-next')
     assert.equal(label,i<2&&continuation(target,seen)?next:restart)
     await (keyboard?enter('flight-next'):tap('flight-next'))
     await id('flight-target').waitFor()
     if(label===restart)break
     origin=target
   }
   await id('flight-pin-a').waitFor()
   assert.ok(city(await txt('flight-target')))
   if(keyboard)await p.keyboard.press('Escape')
   else await tap('flight-back')
   await id('flight-entry').waitFor()
   assert.deepEqual(await read(),saved)
   console.log(tag,log.join(' / '),'unchanged')
 }
 try{
   await p.goto(base+'?locale='+locale+(locale==='en'?'':'&large=1'))
   await tap('size-plus');await tap('drop');await pick()
   if(!resultsOnly){
     const empty=await read()
     assert.ok(!empty.save.atlas.some(c=>c.id.startsWith('touchdown:')))
     await tap('flight-entry')
     await id('flight-pin-b').waitFor()
     assert.ok(city((await txt('flight-origin')).split(' · ')[1]))
     assert.ok(city(await txt('flight-target')))
     await id('flight-b').press('Enter')
     await id('flight-picked-b').waitFor()
     await tap('flight-back');await id('flight-entry').waitFor()
     assert.deepEqual(await read(),empty)
   }
   let dest=await results()
   if(!resultsOnly&&locale==='en'){
     await tap('result-return');await pick()
     dest=await results(3)
     assert.equal((await read()).save.atlas.filter(c=>c.id.startsWith('touchdown:')).at(-1).id,'touchdown:'+dest.qid)
   }
   if(!resultsOnly){
     await tap('result-return');await pick()
     await drill(dest)
   }
   assert.deepEqual(errors,[])
 }catch(e){console.log(tag,(await p.locator('body').innerText()).slice(-500));throw e}
 finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{for(const row of cases)await journey(browser,row)}
 finally{await browser.close()}
}
