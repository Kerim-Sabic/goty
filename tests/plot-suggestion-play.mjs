// GAME_URL=http://127.0.0.1:8691/ node --no-warnings tests/plot-suggestion-play.mjs
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {line,solveLine,stepDirection,isPathComplete,nextWaypointIndex} from '../packages/game-core/line.ts'
import {seedFor} from '../packages/game-core/common.ts'
import {reward} from '../packages/game-core/progress.ts'
import {earnedCollections,ridgeProgress,surveyProgress} from '../packages/game-core/expedition.ts'
import {goals} from '../packages/game-core/achievements.ts'
import {translate} from '../src/words.ts'
import {plotSuggestion} from '../src/plotSuggestion.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const baseline=process.argv.includes('--before')
if(baseline)assert.equal(new URL(base).port,'8636')
const capture=async (p,name)=>{
 if(!process.env.CAPTURE)return
 await p.screenshot({path:'.cache/quality/cipher/plot-suggestion/'+new URL(base).port+'/'+name+'.png'})
}
const key='witlands.journey.2'
const clean=s=>s.replace(/\s+/g,' ').trim()
// Two real deals eight milliseconds apart. All 24 arrows from the earlier
// solution reach the later board but leave the exact reported progress.
function collision(){
 const deal=ms=>line.generate(seedFor(ms,6),'easy','bs','endless')
 const first=deal(1798761604622),actual=deal(1798761604630)
 assert.deepEqual(first.waypoints,actual.waypoints)
 assert.notDeepEqual(first.walls,actual.walls)
 const replay=path=>path.slice(1).reduce((cells,to,i)=>{
   const delta=to-path[i]
   return stepDirection(actual,cells,Math.trunc(delta/5),delta%5).path
 },[actual.waypoints[0]])
 const stuck=replay(solveLine(first))
 assert.deepEqual(stuck,[16,17,18])
 assert.equal(nextWaypointIndex(actual,stuck),1)
 assert.ok(isPathComplete(actual,replay(solveLine(actual))))
}
collision()
const browser=await chromium.launch()
try{
 for(const locale of ['en','sr','bs','hr'])await exercise(locale)
}finally{await browser.close()}

async function exercise(locale){
 const keyboard=locale==='en'
 const compact={width:320,height:568}
 const ctx=await browser.newContext({viewport:keyboard?{width:1152,height:800}:compact,
   locale,hasTouch:true,isMobile:!keyboard,serviceWorkers:'block',reducedMotion:'reduce'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(7000)
 const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 const press=async k=>{
   await id(k).waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   if(!keyboard)return id(k).tap()
   await id(k).focus()
   await p.keyboard.press('Enter')
 }
 const ready=async()=>{
   await id('plotPrevious').waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))})
 }
 const state=async()=>{
   const {save,preview}=await read()
   return {save,preview}
 }
 const selected=async n=>assert.equal(await id('plot-'+n).getAttribute('aria-pressed'),'true')
 const expected=({save,preview})=>plotSuggestion(save,[2,6,3,1,7,4,5,2,0,3,6,4,7,1].map((land,id)=>({
   land,id,score:goals[id],owner:id===7||id===8||preview[id]>goals[id]?0:undefined
 })))
 async function inspect(n,name,active,current=7){
   const tip=expected(await state())
   assert.equal(tip.id,n)
   const title=translate(locale,name)
   await id('score-'+n).getByTestId('map-suggestion').waitFor()
   const label=await id('plot-'+n).getAttribute('aria-label')
   assert.ok(label.startsWith(title)&&label.endsWith(tip.hint),label)
   assert.equal(await id('map-suggestion').count(),1)
   assert.equal(await id('score-'+n).getByTestId('map-suggestion').count(),1)
   assert.equal(clean(await id('score-'+n).innerText()),String(goals[n]))
   if(!active){
     await selected(current)
     assert.equal(await id('map-progress').count(),0)
     return
   }
   await selected(n)
   assert.equal(clean(await id('map-progress').innerText()),tip.details)
   assert.ok(clean(await id('map-status').innerText()).includes(title))
   assert.ok((await id('attack').getAttribute('aria-label')).includes(title))
   const layout=await id('map-progress').evaluate(el=>{
     const b=el.getBoundingClientRect()
     return {height:b.height,ok:b.left>=0&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1}
   })
   assert.ok(layout.ok,JSON.stringify(layout))
 }
 async function install(original,games,preview={}){
   // Only these rows are synthetic. Fold real progress rules into an
   // isolated guest snapshot. Never edit an already completed result.
   const j=structuredClone(original)
   for(const game of games){
     j.save=reward(j.save,{game,mode:'endless',score:55,seed:j.save.rounds,day:j.save.history[0].day,ms:3000})
   }
   j.solo.players.traveller.scouts=j.save.scouts
   j.preview=preview
   await p.evaluate(([k,data])=>localStorage.setItem(k,JSON.stringify(data)),[key,j])
   await p.reload()
   await ready()
   await selected(7)
   const restored=await state()
   assert.deepEqual(restored.save.stats,j.save.stats)
   assert.deepEqual(restored.preview,preview)
   return restored
 }
 async function empty(){
   assert.equal(expected(await state()),undefined)
   assert.equal(await id('map-suggestion').count(),0)
   assert.equal(await id('map-progress').count(),0)
   assert.equal(await p.locator('[data-testid^=plot-]').count(),14)
   await press('map-scores')
   assert.equal(await id('map-suggestion').count(),0)
   await press('map-scores')
 }
 async function solve(award){
   // playPlot calls seedFor(Date.now(),6). Observe its exact input at the
   // common.ts join boundary, without changing the clock, event or ticket.
   const probe=await p.evaluateHandle(()=>{
     const start=Date.now(),join=Array.prototype.join,launches=[]
     Array.prototype.join=function(...args){
       const value=Reflect.apply(join,this,args)
       if(args[0]==='|'&&/^\d{13}\|6$/.test(value))launches.push(Number(value.split('|')[0]))
       return value
     }
     return ()=>{
       Array.prototype.join=join
       return {start,end:Date.now(),launches}
     }
   })
   let observed
   try{
     await press('attack')
     await id('line-board').waitFor()
   }finally{
     observed=await probe.evaluate(stop=>stop())
     await probe.dispose()
   }
   const {start,end,launches}=observed
   assert.equal(launches.length,1,JSON.stringify(observed))
   assert.ok(start<=launches[0]&&launches[0]<=end)
   const r=line.generate(seedFor(launches[0],6),'easy',locale,'endless')
   const cells=await id('line-board').evaluate(board=>[...board.querySelectorAll('*')]
     .filter(n=>!n.childElementCount&&/^[1-6]$/.test(n.textContent))
     .map(n=>{
       const d=n.parentElement,r=d.parentElement.getBoundingClientRect(),b=d.getBoundingClientRect()
       return Math.floor((b.x+b.width/2-r.x)*5/r.width)+5*Math.floor((b.y+b.height/2-r.y)*5/r.height)
     }))
   assert.equal(cells.length,6)
   assert.deepEqual(cells,r.waypoints)
   const path=solveLine(r)
   assert.ok(isPathComplete(r,path))
   console.log(locale,'plot 6',r.seed,'waypoints',cells.join(),'walls',JSON.stringify(r.walls))
   const directions={1:'Right','-1':'Left',5:'Down','-5':'Up'}
   const keys=path.slice(1).map((cell,i)=>'Arrow'+directions[cell-path[i]])
   assert.equal(keys.length,24)
   const recorder=await p.evaluateHandle(()=>{
     const seen=[]
     const record=e=>{if(e.isTrusted&&e.key.startsWith('Arrow'))seen.push(e.key)}
     window.addEventListener('keydown',record,true)
     return ()=>{
       window.removeEventListener('keydown',record,true)
       return seen
     }
   })
   for(const key of keys)await p.keyboard.press(key)
   const seen=await recorder.evaluate(stop=>stop())
   await recorder.dispose()
   assert.deepEqual(seen,keys,'trusted arrow keydown sequence')
   await id('results').waitFor()
   const {save,preview}=await state()
   const entry=save.history[0]
   assert.equal(entry.seed,r.seed)
   assert.equal(entry.game,'line')
   assert.ok(entry.score>61)
   assert.equal(preview[6],entry.score)
   if(award!=null)await id('outfit-earned-'+award).waitFor()
   await press('result-return')
   await ready()
   await selected(6)
   return save
 }
 try{
   await p.goto(base)
   await id('drop').waitFor()
   assert.equal(await id('map-suggestion').count(),0)
   if(!keyboard){
     await p.waitForFunction(k=>!!localStorage.getItem(k),key)
     await p.evaluate(([k,l])=>{
       const j=JSON.parse(localStorage.getItem(k))
       j.save.locale=l
       Object.assign(j.save.settings,{large:true,reduced:true})
       localStorage.setItem(k,JSON.stringify(j))
     },[key,locale])
     await p.reload()
   }
   await press('size-plus')
   await press('drop')
   await ready()
   const source=await read()
   const original=await state()
   assert.equal(original.save.locale,locale)
   assert.equal(original.save.rounds,1)
   await inspect(6,'One Line',false)
   await press('plotPrevious')
   await inspect(6,'One Line',true)
   await press('attack')
   await press('line-exit')
   await ready()
   await inspect(6,'One Line',true)
   assert.deepEqual(await state(),original)
   const saved=await solve()
   assert.equal(ridgeProgress(saved.stats),2)
   assert.equal(saved.rounds,2)
   assert.equal(await id('map-progress').count(),0)
   const bead=id('map-suggestion')
   assert.equal(await bead.count(),baseline?0:1)
   assert.equal(await id('score-3').count(),0)
   assert.equal(await p.locator('[data-testid^=score-]').count(),2)
   const standalone=await bead.count()?await bead.boundingBox():null
   if(standalone){
     const cover=await bead.evaluate(e=>{
       const r=e.getBoundingClientRect()
       return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-testid]')?.dataset.testid
     })
     assert.equal(cover,'plot-3','suggestion center must hit the suggested plot')
   }
   if(locale==='sr')await capture(p,'return')
   console.log(locale,'guest',saved.history[0].score,'bead on return',await bead.count())
   await press('map-scores')
   await inspect(3,'Lockpick',false,6)
   if(standalone){
     const box=await id('score-3').boundingBox()
     const x=standalone.x+standalone.width/2,y=standalone.y+standalone.height/2
     assert.ok(x>=box.x&&x<=box.x+box.width&&y>=box.y&&y<=box.y+box.height,'standalone dot over wrong plot')
   }
   await p.reload()
   await ready()
   await inspect(3,'Lockpick',false)
   await press('plot-3')
   await inspect(3,'Lockpick',true)
   assert.deepEqual((await state()).save.stats,saved.stats)
   if(keyboard)await p.setViewportSize(compact)
   const survey=await install(source,['scale','scale','perfect','perfect','perfect','lockpick','line','line'])
   assert.equal(surveyProgress(survey.save.stats),2)
   assert.deepEqual(earnedCollections(survey.save),[0])
   await inspect(6,'One Line',false)
   await press('plotPrevious')
   await inspect(6,'One Line',true)
   if(locale==='sr')await capture(p,'third')
   await p.setViewportSize({width:568,height:234})
   await ready()
   await inspect(6,'One Line',true)
   if(locale==='sr')await capture(p,'landscape')
   await p.setViewportSize(compact)
   await ready()
   await inspect(6,'One Line',true)
   const third=await solve(4)
   assert.equal(third.stats.line.count,3)
   assert.equal(third.rounds,survey.save.rounds+1)
   assert.equal(third.scouts,survey.save.scouts+1)
   assert.deepEqual(earnedCollections(third),[0,4])
   await empty()
   await p.reload()
   await ready()
   await empty()
   const full=Object.fromEntries(goals.map((goal,i)=>[i,goal+1]).filter(([i])=>i!==7&&i!==8))
   const exhausted=await install(source,[],full)
   assert.deepEqual(earnedCollections(exhausted.save),[])
   await empty()
   console.log(locale,'seeded third round, Winter Survey, reload, exhausted OK')
   assert.deepEqual(errors,[])
 }catch(e){
   console.error(locale,(await p.locator('body').innerText()).slice(-330),errors)
   throw e
 }finally{await ctx.close()}
}
