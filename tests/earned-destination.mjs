import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {line,solveLine} from '../packages/game-core/line.ts'
import {seedFor} from '../packages/game-core/common.ts'
import {earnedCollections,keepersEarned,wornKeeper} from '../packages/game-core/expedition.ts'
import {nobody,nobodyPanel} from '../packages/game-core/nobody.ts'
import bank from '../content/lasso/groups.json' with {type:'json'}
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {canal} from '../packages/game-core/garden.ts'
import {bridgeGuide} from '../src/bridgeGuide.ts'
import {wordsFor} from '../src/bridgeCopy.ts'

const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
if(before)assert.equal(new URL(base).port,'8643')
const clean=s=>s.replace(/\s+/g,' ').trim()
const key='witlands.journey.2'
const browser=await chromium.launch()
try{
for(const locale of ['hr','en','sr','bs']){
 const t=wordsFor(locale),errors=[]
 const done={en:'Equipped. Done',hr:'Na junaku. Gotovo',bs:'Na junaku. Gotovo',sr:'На јунаку. Готово'}[locale]
 const ctx=await browser.newContext({viewport:{width:320,height:568},hasTouch:true,isMobile:true,locale,serviceWorkers:'block',reducedMotion:'reduce'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=async k=>{await id(k).waitFor();if(await id('network-notice').isVisible())await id('network-notice').tap();await id(k).tap()}
 const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 const label=k=>id(k).getAttribute('aria-label')
 const progress=s=>[s.rounds,s.xp,s.scouts,s.stats,s.history,earnedCollections(s),keepersEarned(s.bridge)]
 async function map(){
   await p.reload()
   await id('plotPrevious').waitFor()
 }
 async function hero(){
   await map()
   await tap('tab-Hero')
   await tap('hero-keepers')
   await id('petal-wardrobe').waitFor()
 }
 async function realm(n,locked=false){
   assert.equal(await id('wardrobe-realm').innerText(),collections[n].title)
   await id(locked?'petal-return':'petal-equip').waitFor()
   if(locked)assert.equal(await id('petal-equip').count(),0)
 }
 async function keeperGoal(next){
   await realm(1,true)
   const g=bridgeGuide(await read())
   assert.equal(g.next,next)
   const expected=before?t('festival'):g.label
   assert.ok((await label('petal-0')).endsWith(', '+expected),await label('petal-0'))
   assert.ok(clean(await id('petal-wardrobe').innerText()).includes(expected),expected)
   console.log(locale,'bridge',g.label,'wardrobe',expected)
 }
 async function wear(n){
   const initial=await read()
   await tap(collections[n].id)
   await realm(n)
   await tap('petal-0')
   const look=collections[n].looks[0]
   assert.ok((await label('petal-equip')).endsWith(', '+look.name[locale]))
   await tap('petal-equip')
   await tap('petal-back')
   await id('hero-keepers').waitFor()
   assert.equal(wornKeeper(await read())?.id,look.id)
   await hero()
   await realm(n)
   assert.equal(await label('petal-equip'),done)
   const saved=await read()
   assert.equal(wornKeeper(saved)?.id,look.id)
   assert.deepEqual(progress(saved),progress(initial))
   console.log(locale,'earned',earnedCollections(saved),'Keepers',keepersEarned(saved.bridge),'worn',look.id,done)
 }
 async function finishGarden(){
   await map();await tap('map-expedition');await tap('route-next')
   await id('garden-board').waitFor()
   for(const n of solveLine(canal).slice(1))await tap('pool-'+n)
   await id('garden-market').waitFor()
   if(locale==='sr'){await hero();await keeperGoal('festival')}
   await map();await tap('map-expedition');await tap('route-next')
   await tap('gift-koi');await tap('market-place');await tap('market-done')
   await id('route-next').waitFor()
 }
 async function lasso(){
   await id('tile-0').waitFor()
   const words=await Promise.all(Array.from({length:16},(_,i)=>id('tile-'+i).getAttribute('aria-label')))
   const groups=bank[locale].map(g=>words.flatMap((w,i)=>g.words.some(v=>v.toLowerCase()===w.toLowerCase())?[i]:[])).filter(g=>g.length===4)
   assert.equal(groups.length,4)
   assert.equal(new Set(groups.flat()).size,16)
   for(let i=0;i<4;i++){
     for(const n of groups[i])await tap('tile-'+n)
     await tap('lasso-pull')
   }
 }
 async function answer(){
   await id('answer').waitFor()
   const q=clean(await id('arena-marquee').innerText())
   const panel=Array.from({length:12},(_,i)=>nobodyPanel(nobody.generate(i,'easy',locale),0)).find(x=>clean(x.question)===q)
   assert.ok(panel,q)
   await id('answer').fill(panel.picks[0].name)
   await tap('answer-submit')
   await tap('nobody-next')
 }
 // Recover the generated board from its six visible checkpoints within the launch window.
 async function solve(){
   const start=await p.evaluate(()=>Date.now())
   await tap('attack')
   await id('line-board').waitFor()
   const end=await p.evaluate(()=>Date.now())
   const cells=await id('line-board').evaluate(board=>[...board.querySelectorAll('*')]
     .filter(n=>!n.childElementCount&&/^[1-6]$/.test(n.textContent))
     .map(n=>{
       const d=n.parentElement,r=d.parentElement.getBoundingClientRect(),b=d.getBoundingClientRect()
       return Math.floor((b.x+b.width/2-r.x)*5/r.width)+5*Math.floor((b.y+b.height/2-r.y)*5/r.height)
     }))
   assert.equal(cells.length,6)
   let r
   for(let ms=start;ms<=end;ms++){
     const candidate=line.generate(seedFor(ms,6),'easy',locale,'endless')
     if(candidate.waypoints.join()===cells.join()){r=candidate;break}
   }
   assert.ok(r,JSON.stringify(cells))
   const path=solveLine(r)
   for(let i=1;i<path.length;i++)await p.keyboard.press('Arrow'+({1:'Right','-1':'Left',5:'Down','-5':'Up'})[path[i]-path[i-1]])
   await id('results').waitFor()
}
 try{
   await p.goto(base)
   await id('drop').waitFor()
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   await p.evaluate(([key,locale])=>{
     const j=JSON.parse(localStorage.getItem(key))
     j.save.locale=locale
     Object.assign(j.save.settings,{large:true,reduced:true})
     localStorage.setItem(key,JSON.stringify(j))
   },[key,locale])
   await p.reload()
   await tap('size-plus');await tap('drop');await id('map-canal').waitFor()
   const first=await read()
   assert.equal(first.rounds,1)
   assert.deepEqual(earnedCollections(first),[])
   if(locale==='hr'||locale==='sr'){
     await tap('map-canal');await tap('survey-lock');await id('survey-garden').waitFor()
     await map()
     assert.equal(await label('attack'),t('garden'))
     assert.deepEqual(progress(await read()),progress(first))
   }
   if(locale==='hr'||locale==='en'){
     await tap('plot-8');await tap('attack');await answer();await tap('result-return')
     await tap('plot-5');await tap('attack');await lasso();await id('results').waitFor()
     const awards=p.locator('[data-testid^="outfit-earned-"]')
     assert.equal(await awards.count(),0)
     assert.deepEqual(earnedCollections(await read()),[])
     await tap('result-return');await tap('plot-6');await solve()
     await id('outfit-earned-0').waitFor()
     const fourth=await read()
     assert.equal(fourth.rounds,4)
     assert.deepEqual(earnedCollections(fourth),[0,2])
     assert.ok(!keepersEarned(fourth.bridge))
     assert.equal(await awards.count(),2)
     for(const n of [0,2]){
       const k='outfit-earned-'+n
       assert.equal(await label(k),collections[n].title+', '+(locale==='hr'?'4 nove odore':'4 outfits earned'))
       await tap(k);await realm(n);await tap('petal-back')
     }
     await tap('result-return');await id('map').waitFor()
     await hero()
     assert.deepEqual(progress(await read()),progress(fourth))
     const locked=before&&locale==='hr'
     await realm(locked?1:0,locked)
     console.log(locale,'Hero after two awards',await id('wardrobe-realm').innerText())
     if(locale==='hr'){
       if(!locked)await tap('petal-canal')
       await keeperGoal('garden')
     }
     await wear(2)
     if(locale==='hr'){
       // Finish the garden with Meridian on. The hub has an explicit destination.
       await finishGarden()
       assert.ok(keepersEarned((await read()).bridge))
       await tap('route-outfits');await realm(1)
       await hero();await realm(2)
       assert.equal(await label('petal-equip'),done)
       console.log(locale,'with Keepers and Meridian equipped: hub Petalreach, Hero Meridian')
     }
   }else{
     if(locale==='sr'){
       await hero();await keeperGoal('garden')
       await finishGarden()
       const s=await read()
       assert.equal(s.bridge.steps.length,0)
       assert.deepEqual([s.rounds,s.xp,s.scouts],[first.rounds,first.xp,first.scouts])
     }else{
       await hero();await realm(0,true)
       await map();await tap('map-expedition')
       for(let i=1;i<=3;i++){
         await tap('route-next');await tap('size-plus');await tap('drop')
         await id('route-next').waitFor()
         const s=await read()
         assert.equal(s.rounds,i+1)
         assert.equal(s.bridge.steps.length,i)
         assert.equal(!!keepersEarned(s.bridge),i===3)
         assert.ok(!s.bridge.last)
       }
     }
     await hero()
     const s=await read()
     assert.deepEqual(earnedCollections(s),[])
     assert.ok(keepersEarned(s.bridge))
     await realm(1);await wear(1)
   }
   assert.deepEqual(errors,[])
 }catch(e){console.error(locale,(await p.locator('body').innerText()).slice(-350));throw e}
 finally{await ctx.close()}
}
}finally{await browser.close()}
