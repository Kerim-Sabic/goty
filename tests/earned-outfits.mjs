// Local Play → Endless. Only historical progress and the launch clock are fixtures.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {ids,seedFor} from '../packages/game-core/common.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
import {chain} from '../packages/game-core/scale.ts'
import {scalePractice} from '../packages/game-core/scalePresentation.ts'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {ridgeEarned,stationProgress,kilnEarned,surveyProgress,harborProgress} from '../packages/game-core/expedition.ts'

const baseline=process.argv.includes('--baseline')
const base=process.env.GAME_URL??'http://127.0.0.1:'+(baseline?8409:8415)+'/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const root='.cache/quality/mesa/earned/'+new URL(base).port+'/'
const key='witlands.journey.2'
const worlds=[0,2,3,4,5]
const award=n=>'outfit-earned-'+n
const eligible=s=>worlds.filter(i=>({
 0:ridgeEarned(s.stats),2:stationProgress(s.stats).earned,3:kilnEarned(s.rounds),
 4:surveyProgress(s.stats)>=3,5:harborProgress(s.atlas)>=24
})[i])
const scenarios={
 combined:{expected:[2,3,4,5],clock:1798700000128,score:70,abandon:true},
 harbor:{expected:[5],clock:1798700000093,score:69},
 duplicate:{expected:[],clock:1798700000093,score:69},
 ridge:{expected:[0],clock:1798700000093,score:69},
 eighth:{expected:[2],clock:1798700000093,score:69},
 below:{expected:[],clock:1798700000093,score:69}
}
function history(locale,scenario){
 let s={...init(locale),started:true,chosen:true}
 Object.assign(s.settings,{large:locale==='sr',reduced:locale==='sr',music:false,sound:false,haptics:false})
 const add=(game,score,seed=s.rounds+1,cards=[])=>{
   s=reward(s,{game,score,seed,day:'2026-12-30',ms:5000,mode:'endless'},cards)
 }
 if(['combined','harbor','duplicate'].includes(scenario)){
   const combined=scenario==='combined',duplicate=scenario==='duplicate'
   // Five four-lock boards, plus a single lock for 21-card histories.
   let seed=0
   for(let j=0;j<(duplicate?5:6);j++){
     let round
     do{
       assert.ok(++seed<1000)
       round=lockpick.generate(seed,'easy',locale,'endless',j===5?undefined:'four')
     }while(round.secrets.some(w=>s.atlas.some(c=>c.name===w)))
     const guesses=round.secrets.map(w=>lockpickLetters(w,locale))
     const input={round,moves:{guesses},elapsedMs:5000}
     assert.ok(lockpick.validate(input))
     add('lockpick',lockpick.score(input),seed,round.secrets.map(name=>({id:'dial-'+locale+'-'+name,name,art:'games/dial',description:'Lockpick'})))
   }
   for(let j=0;j<(duplicate?4:3);j++)add('perfect',80)
   const cards=[chain[0],chain[21]].map(o=>({id:o.qid,name:o.name,art:'scale/'+o.id}))
   for(const k of combined?[45,79]:[45,79,86]){
     const round=scalePractice.generate(k,'easy',locale,'endless')
     assert.deepEqual([round.piece,round.reference],[0,21])
     add('scale',scalePractice.score({round,moves:{guess:round.start},elapsedMs:5000}),k,cards)
   }
   // Recreate pre-migration storage, with one duplicate under the new spelling.
   s.atlas=s.atlas.map(c=>c.art.startsWith('scale/')?{...c,id:c.id.slice(6)}:c)
   s.atlas.push({...cards[0],id:'scale:'+cards[0].id})
   assert.equal(s.atlas.length,duplicate?23:24)
   assert.equal(harborProgress(s.atlas),duplicate?22:23)
   assert.equal(s.rounds,combined?11:12)
   assert.equal(stationProgress(s.stats).high,2)
   assert.equal(surveyProgress(s.stats),combined?2:3)
 }else if(scenario==='eighth'){
   for(const game of ids)if(game!=='scale')add(game,0)
 }else{
   add('perfect',80)
   add('line',75)
   if(scenario==='ridge')add('touchdown',0)
 }
 return s
}
async function run(browser,locale){
 const small=locale==='sr',width=small?320:390,height=small?568:844
 const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,serviceWorkers:'block',
   reducedMotion:small?'reduce':'no-preference'})
 const p=await ctx.newPage(),errors=[]
 const tag=browser.browserType().name()+'-'+locale
 const id=x=>p.getByTestId(x),tap=x=>id(x).tap()
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async name=>{
   await p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   })
   await p.screenshot({path:root+tag+'-'+name+'.png'})
 }
 p.setDefaultTimeout(8500)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('unexpected socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin+'/'!==base||/checkout|purchase|signup|auth\//.test(u.pathname)){errors.push('external or restricted');return r.abort()}
   // Strip the host's opt-in multiplayer marker from this isolated profile.
   if(req.resourceType()==='document'){
     const response=await r.fetch({maxRedirects:0})
     return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
   }
   if(u.pathname==='/_play'){
     if(req.postDataJSON().op!=='hello')errors.push(req.postDataJSON().op)
     return r.abort()
   }
   if(req.method()!=='GET'){errors.push(u.pathname);return r.abort()}
   return r.continue()
 })
 const ready=()=>p.waitForFunction(()=>document.querySelector('[data-testid="size-fine"]')&&
   document.querySelector('[data-testid="drop"]:not([aria-disabled="true"])'))
 const awards=()=>p.locator('[data-testid^="outfit-earned-"]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.testid.split('-').pop())).sort())
 try{
   await p.goto(base)
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   for(const [name,scenario] of Object.entries(scenarios)){
     if((baseline&&name!=='combined')||(process.env.CASE&&process.env.CASE!==name))continue
     const fixture=history(locale,name)
     await p.evaluate(([k,s])=>{
       const j=JSON.parse(localStorage.getItem(k))
       j.save=s
       localStorage.setItem(k,JSON.stringify(j))
     },[key,fixture])
     await p.reload()
     await tap('tab-Play')
     await tap('pick-scale')
     await tap('mode-endless')
     const before=await save()
     assert.equal(before.rounds,fixture.rounds)
     assert.deepEqual(eligible(before),eligible(fixture))
     if(scenario.abandon){
       await tap('launch')
       await ready()
       await p.getByRole('button').first().tap()
       await id('launch').waitFor()
       assert.deepEqual(await save(),before)
       assert.deepEqual(await awards(),[])
     }
     const nonce=scenario.abandon?1:0
     const seed=seedFor(scenario.clock,nonce,'scale')
     await p.clock.setFixedTime(new Date(scenario.clock))
     await tap('launch')
     await ready()
     const finish=async()=>{
       await tap('drop')
       await id('reveal-skip').tap({timeout:800}).catch(()=>{})
       await id('results').waitFor()
     }
     await p.clock.setFixedTime(new Date(scenario.clock+1500))
     await finish()
     await shot(name)
     const after=await save()
     assert.equal(after.history[0].ms,1500)
     assert.equal(after.history[0].seed,seed)
     assert.equal(after.history[0].score,scenario.score)
     assert.deepEqual(eligible(after).filter(n=>!eligible(before).includes(n)),scenario.expected)
     assert.deepEqual(await awards(),baseline?[]:scenario.expected)
     const revealed=baseline?[]:scenario.expected
     if(revealed.length>1){
       assert.match(await id('outfit-total').innerText(),/4\s*↓/)
       const marker=await id('outfit-total').boundingBox(),footerTop=await id('share').boundingBox()
       assert.ok(marker.y+marker.height<=footerTop.y,'unlock count clipped')
     }else assert.equal(await id('outfit-total').count(),0)
     const progress=s=>({rounds:s.rounds,xp:s.xp,history:s.history,stats:s.stats,atlas:s.atlas,scouts:s.scouts,
       owned:s.owned,heroSkins:s.heroSkins,opened:s.opened,keepsakeXP:s.keepsakes?.xp})
     const game=scalePractice.generate(seed,'easy',locale,'endless')
     const cards=[game.piece,game.reference].map(i=>chain[i]).map(o=>({
       id:'scale:'+o.qid,name:o.name,description:o.truth+' '+o.unit+' · '+o.axis,art:'scale/'+o.id}))
     assert.equal(scalePractice.score({round:game,moves:{guess:game.start},elapsedMs:1000}),scenario.score)
     assert.deepEqual(progress(after),progress(reward(before,after.history[0],cards)))
     assert.equal(after.history[0].mode,'endless')
     if(name==='combined'||name==='harbor')assert.equal(harborProgress(after.atlas),24)
     if(name==='duplicate')assert.equal(harborProgress(after.atlas),23)
     if(name==='duplicate'||name==='harbor')assert.match(await id('result-atlas').innerText(),/\+1\b/)
     const hit=async x=>{
       const rect=await id(x).evaluate(b=>{
         const {x,y,width,height}=b.getBoundingClientRect()
         return {x,y,width,height,hit:b.contains(document.elementFromPoint(x+width/2,y+height/2)),
           overflow:[...b.querySelectorAll('div')].some(e=>!!e.innerText?.trim()&&!e.childElementCount&&e.scrollWidth>e.clientWidth+1)}
       })
       const {x:left,y,width:w,height:h}=rect
       assert.ok(rect.hit&&!rect.overflow&&w>=43.5&&h>=43.5&&left>=-.5&&y>=-.5&&left+w<=width+.5&&y+h<=height+.5,
         tag+' '+x+' '+JSON.stringify(rect))
       return [left,y,w,h].map(Math.round)
     }
     const footer=()=>Promise.all(['share','retry','result-return','result-atlas'].map(hit))
     const fixed=await footer()
     async function returned(){
       await id('results').waitFor()
       assert.deepEqual(await awards(),revealed)
       assert.equal(await id('result-score').innerText(),String(scenario.score))
       assert.deepEqual(await footer(),fixed)
       const saved=await save()
       assert.deepEqual(progress(saved),progress(after))
       assert.deepEqual(saved.keepsakes,after.keepsakes)
     }
     await returned()
     console.log(tag,name,scenario.score,revealed,fixed[1])
     if(baseline)continue
     for(const world of revealed){
       const keyName=award(world),family=collections[world]
       const keyboard=world!==3
       await id(keyName).scrollIntoViewIfNeeded()
       await hit(keyName)
       assert.ok((await id(keyName).getAttribute('aria-label')).includes(family.title))
       if(world===5)await shot(name+'-scrolled')
       if(keyboard){
         await id(keyName).focus()
         await p.keyboard.press('Enter')
       }else await tap(keyName)
       await id('petal-wardrobe').waitFor()
       assert.equal(await id(family.id).getAttribute('aria-pressed'),'true')
       await id('petal-equip').waitFor()
       await tap('petal-1')
       assert.equal(await id('petal-title').innerText(),family.looks[1].name[locale])
       await shot(name+'-wardrobe-'+world)
       if(world===5||world===0){
         await tap('petal-equip')
         await p.waitForFunction(([k,look])=>{
           const s=JSON.parse(localStorage.getItem(k)).save
           return (s.realmOutfit??s.ridgeOutfit)===look&&s.role==='mage'
         },[key,family.looks[1].id])
       }
       if(keyboard){
         await id('petal-back').focus()
         await p.keyboard.press('Enter')
       }else await tap('petal-back')
       await returned()
       if(keyboard){
         assert.equal(await p.evaluate(()=>document.activeElement?.dataset.testid),keyName)
         await hit(keyName)
       }
       if(world===5||world===0)await shot(name+'-return-'+world)
     }
     if(name==='combined'){
       await tap('share')
       await id('moment-card').waitFor()
       assert.match(await id('moment-score').innerText(),/\b70\b/)
       await shot('share')
       const expectedHero=collections[5].looks[1]
       const src=await id('moment-card').locator('img').evaluateAll(images=>images.filter(img=>img.complete&&img.naturalWidth>0).map(img=>new URL(img.src).pathname))
       assert.ok(src.some(path=>path.includes('/'+(small?expectedHero.art:expectedHero.cheer)+'.')),
         'Share should show the earned mage: '+JSON.stringify(src.filter(path=>/wear|wardrobe/.test(path))))
       await tap('moment-exit')
       await returned()
       await tap('retry')
       await ready()
       await p.clock.setFixedTime(new Date(scenario.clock+3500))
       await finish()
       const again=await save()
       assert.deepEqual(await awards(),[])
       assert.equal(again.rounds,after.rounds+1)
       assert.equal(again.scouts,after.scouts+1)
       assert.equal(again.history[0].seed,seedFor(scenario.clock+1500,nonce+1,'scale'))
       assert.deepEqual(again.history.slice(1),after.history)
       assert.equal(again.realmOutfit,collections[5].looks[1].id)
       await shot('retry')
     }
   }
   assert.deepEqual(errors,[])
 }catch(e){
   console.error(tag,errors,await p.locator('body').innerText())
   await shot('failure')
   throw e
 }finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{
   for(const l of ['sr','en'])if(!process.env.PROFILE||l===process.env.PROFILE)await run(browser,l)
 }finally{await browser.close()}
}
