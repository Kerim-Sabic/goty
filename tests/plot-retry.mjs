// GAME_URL=http://127.0.0.1:8627/ node --no-warnings tests/plot-retry.mjs --before
// Omit --before on the fixed export. No ticket injection or progress fixtures.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import bank from '../content/lasso/groups.json' with {type:'json'}
import {nobody,nobodyPanel} from '../packages/game-core/nobody.ts'
import {goals} from '../packages/game-core/achievements.ts'
import {heldTiles} from '../packages/game-core/postcard.ts'
import {reward} from '../packages/game-core/progress.ts'
import {translate} from '../src/words.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8627/':'')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'Set GAME_URL to a numeric loopback export')
if(before)assert.equal(new URL(base).port,'8627')
const key='witlands.journey.2'
const clean=s=>s.replace(/\s+/g,' ').trim()
const browser=await chromium.launch()
try{
 for(const [plot,locale] of [[5,'en'],[8,'en'],[8,'hr']])await journey(plot,locale)
}finally{await browser.close()}

async function journey(plot,locale){
 const narrow=locale==='hr',game=plot===5?'lasso':'nobody',target=goals[plot]
 const ctx=await browser.newContext({viewport:narrow?{width:320,height:568}:{width:390,height:844},
   locale,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[],events=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(8000)
 const t=s=>translate(locale,s)
 const read=()=>p.evaluate(k=>{
   const {save,solo,preview,territory}=JSON.parse(localStorage.getItem(k))
   const me=solo.players.traveller
   return {preview,territory,save,scouts:me.scouts,banners:me.banners,gold:solo.crews[me.crew].gold}
 },key)
 async function tap(k){
   await id(k).waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await id(k).tap()
 }
 async function selected(n){
   await id('map').waitFor()
   assert.equal(await id('plot-'+plot).getAttribute('aria-pressed'),'true')
   assert.ok((await id('map-status').innerText()).includes(String(n)))
 }
 async function retry(){
   const prior=await read()
   await tap('retry')
   await id(game==='lasso'?'tile-0':'answer').waitFor()
   assert.deepEqual(await read(),prior,'retry launch changed progress')
 }
 async function lasso(win){
   await id('tile-0').waitFor()
   const words=await Promise.all(Array.from({length:16},(_,i)=>id('tile-'+i).getAttribute('aria-label')))
   const groups=bank.en.map(g=>words.flatMap((w,i)=>g.words.some(v=>v.toLowerCase()===w.toLowerCase())?[i]:[])).filter(g=>g.length===4)
   assert.equal(groups.length,4)
   assert.equal(new Set(groups.flat()).size,16)
   for(let i=0;i<4;i++){
     for(const n of win?groups[i]:groups.map(g=>g[i]))await tap('tile-'+n)
     await tap('lasso-pull')
   }
   if(!win)await tap('lasso-continue')
 }
 async function answer(win){
   await id('answer').waitFor()
   const q=clean(await id('arena-marquee').innerText())
   const panel=Array.from({length:12},(_,i)=>nobodyPanel(nobody.generate(i,'easy',locale),0)).find(x=>clean(x.question)===q)
   assert.ok(panel,q)
   await id('answer').fill(panel.picks.at(win?0:-1).name)
   await tap('answer-submit')
   await tap('nobody-next')
 }
 async function finish(win,kind){
   const start=await read()
   if(game==='lasso')await lasso(win)
   else await answer(win)
   await id('retry').waitFor()
   const end=await read(),[entry,...prior]=end.save.history
   assert.deepEqual(prior,start.save.history)
   assert.equal(end.save.rounds,start.save.rounds+1)
   assert.equal(entry.game,game)
   assert.equal(entry.mode,'endless')
   assert.equal(entry.score>target,win)
   assert.ok(Number.isInteger(entry.seed))
   assert.notEqual(entry.seed,start.save.history[0]?.seed)
   const expectedSave=reward(start.save,entry)
   for(const field of ['xp','stats','scouts','owned','opened','heroSkins','daily']){
     assert.deepEqual(end.save[field],expectedSave[field],field+' must reflect exactly one ordinary reward')
   }
   assert.equal(end.scouts,start.scouts+1)
   assert.equal(end.banners,start.banners)
   assert.ok(end.gold>=start.gold) // passive hourly income may land mid-round
   assert.equal(end.territory,false)
   const label=await id('retry').getAttribute('aria-label')
   const text=clean(await id('results').innerText())
   const improved=kind==='capture'
   const owned=j=>heldTiles(j.save.stats.scale?.best??0,j.preview)
   const captured=improved&&!(owned(start)&(1<<plot))
   assert.equal(owned(end),captured?owned(start)|(1<<plot):owned(start))
   assert.equal(text.includes(t('New plot best')),improved&&!captured,text)
   assert.deepEqual(end.preview,improved?{[plot]:entry.score}:start.preview)
   assert.equal(text.includes(t('Hex captured')),captured,text)
   if(kind==='loss')assert.ok(text.includes(t('Target')+' '+target),text)
   if(kind==='free')assert.ok(text.includes(t('Endless')+' ·'),text)
   const expected=before||kind==='free'?'Play again':improved||kind==='max'?'Play endless':'Retry plot'
   assert.equal(label,t(expected),text)
   assert.equal(clean(await id('retry').innerText()),label)
   if(narrow)assert.notEqual(label,expected)
   for(const k of ['retry','result-return']){
     const fits=await id(k).evaluate(el=>{
       const r=el.getBoundingClientRect()
       return r.left>=-.5&&r.top>=-.5&&r.bottom<=innerHeight+.5&&r.right<=innerWidth+.5&&
        r.height>=44&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&
        [...el.querySelectorAll('*')].filter(x=>!x.childElementCount&&x.textContent.trim()).every(x=>x.scrollWidth<=x.clientWidth+1&&x.scrollHeight<=x.clientHeight+1)
     })
     assert.ok(fits,k+' clipped or obscured')
   }
   events.push(entry.score+' '+label)
   return entry.score
 }
 try{
   await p.goto(base)
   await id('drop').waitFor()
   if(narrow){
     await p.waitForFunction(k=>!!localStorage.getItem(k),key)
     await p.evaluate(([k,l])=>{
       const j=JSON.parse(localStorage.getItem(k))
       j.save.locale=l
       Object.assign(j.save.settings,{large:true,reduced:true})
       localStorage.setItem(k,JSON.stringify(j))
     },[key,locale])
     await p.reload()
   }
   for(const k of ['size-plus','drop','plot-'+plot])await tap(k)
   await selected(target)
   await tap('attack')
   await finish(false,'loss')
   await retry()
   if(!before&&narrow){
     const prior=await read()
     await tap('nobody-exit')
     await selected(target)
     assert.deepEqual(await read(),prior)
     await tap('attack')
     await finish(false,'loss')
     await retry()
     await finish(false,'loss')
     await retry()
   }
   const win=await finish(true,before?'free':'capture')
   if(!before&&game==='nobody'){
     await retry()
     await finish(false,'free')
     await retry()
     await finish(true,'free')
   }
   await tap('result-return')
   await selected(before?target:win)
   const prior=await read()
   await p.reload()
   await tap('plot-'+plot)
   await selected(before?target:win)
   assert.deepEqual(await read(),prior)
   if(!before&&game==='lasso'){
     assert.equal(win,100)
     await tap('attack')
     await finish(false,'max')
     await tap('result-return')
     await selected(100)
   }
   if(game==='nobody'&&!narrow){
     for(const k of ['tab-Play','pick-nobody','mode-endless','launch'])await tap(k)
     await finish(false,'free')
     await retry()
     await finish(true,'free')
   }
   assert.deepEqual(errors,[])
   console.log(game,locale,events.join(' -> '),'reloaded',JSON.stringify(prior.preview))
 }catch(e){
   console.error(game,locale,events,(await p.locator('body').innerText()).slice(-320))
   throw e
 }finally{await ctx.close()}
}
