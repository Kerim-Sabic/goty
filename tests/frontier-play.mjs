// Isolated device campaign. Never send a move to the host.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew,attack,advance,finishRound,scout,build,defense,inspectHex,HOUR,DAY} from '../packages/game-core/world.ts'
import {opponents} from '../packages/game-core/practice.ts'
import {chain} from '../packages/game-core/scale.ts'

assert.ok(!process.env.ENGINE||['chromium','webkit'].includes(process.env.ENGINE))
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'),'Choose --before or --strict')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8449/':'http://127.0.0.1:8452/')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const out='.cache/quality/mesa/frontier/'+new URL(base).port+'/'
const key='witlands.journey.2',me='traveller',them='bot-1',start=Date.UTC(2026,11,29)
const target=15,alt=14
function fixture({wall=false,hours=18,hidden=0,closed=false}){
 let w=opponents(joinCrew(createWorld(2,true,start),me,0,start),me)
 const capture=start+DAY
 const reveal=(user,id)=>{
   if(!w.crews[w.players[user].crew].visible.includes(id))
     w=scout(finishRound(w,user,w.now),user,id,w.now)
 }
 // Use a real five-banner route from the rival's starting ring.
 w=advance(w,capture)
 for(const n of [33,16,5,target,alt]){
   reveal(them,n)
   const value=n===target?100:n===alt?(hidden||99):90
   w=attack(w,them,n,value-(wall&&[target,alt].includes(n)?3:0),capture)
   assert.equal(w.tiles[n].owner,1)
 }
 if(wall)w=build(w,1,'wall','scale',capture)
 if(!hidden)reveal(me,alt)
 else w=build(w,0,'road','scale',capture)
 w=finishRound(w,me,w.now)
 w=advance(w,capture+hours*HOUR)
 if(closed){
   // Isolate the no-alternative branch by closing the rest of the border.
   for(const t of w.tiles){
     if(t.water||t.protected||t.id===target||!w.adj[t.id].some(i=>w.tiles[i].owner===0))continue
     reveal(me,t.id)
     Object.assign(t,{owner:1,capturedAt:w.now,decay:0})
   }
 }
 assert.equal(defense(w,target,w.now),hours===24?94:100)
 if(hidden)assert.equal(inspectHex(w,0,alt).score,null)
 return w
}

async function exercise(browser,locale){
 const small=locale==='sr',width=small?320:390,height=small?568:844
 const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,
   reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),tag=browser.browserType().name()+'-'+locale,errors=[]
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),body=k=>id(k).innerText()
 const state=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 const active=()=>p.locator('[data-testid^=plot-][aria-pressed=true]').getAttribute('data-testid')
 const shot=async name=>{
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
   await p.screenshot({path:out+tag+'-'+name+'.png'})
 }
 p.setDefaultTimeout(10000)
 p.on('pageerror',()=>errors.push('page'))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin+'/'!==base||req.method()!=='GET'){
     if(u.origin+'/'!==base||u.pathname!=='/_play'||req.postDataJSON()?.op!=='hello')errors.push('blocked')
     return r.abort()
   }
   if(req.resourceType()==='document'){
     const response=await r.fetch({maxRedirects:0})
     return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
   }
   return r.continue()
 })
 let w
 async function load(opts){
   w=fixture(opts)
   const save={...init(locale),started:true,chosen:true,scouts:w.players[me].scouts}
   Object.assign(save.settings,{sound:false,music:false,haptics:false,reduced:true,large:small})
   await p.clock.setFixedTime(new Date(w.now))
   await p.evaluate(([k,save,solo])=>localStorage.setItem(k,JSON.stringify({save,solo,territory:true,preview:{}})),[key,save,w])
   await p.reload()
   await id('overview').waitFor()
   await p.locator('[data-testid=attack]:not([aria-disabled=true])').waitFor()
   assert.equal((await state()).solo.seed,w.seed)
   return active()
 }
 async function select(n){
   await tap('overview')
   await id('score-15').waitFor({state:'hidden'})
   await tap('plot-'+n)
   await id('score-15').waitFor()
   assert.equal(await active(),'plot-'+n)
 }
 const normal=async n=>{
   assert.match(await body('map-status'),new RegExp((small?'Премаши ':'Beat ')+n+'$'))
   assert.equal(await body('attack'),small?'Напад · 1 застава':'Attack · 1 banner')
 }
 async function untouched(){
   const j=await state()
   assert.equal(j.solo.players[me].banners,5)
   assert.equal(j.solo.players[me].scouts,w.players[me].scouts)
   assert.equal(j.save.rounds,0)
   assert.equal(j.solo.tiles[target].owner,1)
   assert.equal(await id('scale').count(),0)
 }
 async function finish(n,taken){
   const rail=id('ruler')
   await rail.waitFor()
   const min=Number(await rail.getAttribute('aria-valuemin')),max=Number(await rail.getAttribute('aria-valuemax'))
   const piece=chain.find(o=>o.lo===min&&o.hi===max)
   assert.ok(piece)
   const guess=Number(await rail.getAttribute('aria-valuenow'))
   const steps=Math.round((piece.truth-guess)/piece.step)
   await rail.focus()
   for(let i=0;i<Math.abs(steps);i++)await p.keyboard.press(steps>0?'ArrowRight':'ArrowLeft')
   assert.equal(Number(await rail.getAttribute('aria-valuenow')),piece.truth)
   await p.clock.setFixedTime(new Date(w.now+2500))
   await tap('drop')
   await id('reveal-skip').tap({timeout:1000}).catch(()=>{})
   await id('overview').waitFor()
   await id('score-'+n).waitFor()
   const j=await state()
   assert.equal(j.save.rounds,1)
   assert.equal(j.save.history[0].score,100)
   assert.equal(j.solo.players[me].banners,4)
   assert.equal(j.solo.tiles[n].owner,taken?0:1)
   await shot('after-'+n+'-'+defense(w,n,w.now))
 }
 try{
   await p.goto(base)
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   for(const wall of [false,true]){
     assert.equal(await load({wall}),'plot-14')
     await normal(99)
     await select(target)
     assert.match(await body('score-15'),/100/)
     await shot(wall?'wall':'full')
     if(before){
       await normal(100)
       await tap(wall?'attack':'score-15')
       await finish(target,false)
     }else{
       assert.ok((await body('map-status')).includes(small?'100 · слаби за 6 ч':'100 · drops in 6h'))
       assert.equal(await body('attack'),small?'Нађи границу':'Find the frontier')
       await tap('score-15')
       await tap('plot-15')
       await untouched()
       assert.equal(await active(),'plot-15')
       assert.match(await body('map-banner'),/5\s*\/\s*5/)
       await tap('attack')
       assert.equal(await active(),'plot-14')
       await normal(99)
       await untouched()
       await tap('attack')
       await finish(alt,true)
     }
     console.log(tag,wall?'wall':'plain',before?'lost banner':'protected and took 99')
   }
   if(before)await load({hours:24,wall:true})
   else{
     // Reopen the very same device save across the first decay boundary.
     await load({wall:true})
     await select(target)
     assert.match(await body('map-status'),/100/)
     await p.clock.setFixedTime(new Date(w.now+6*HOUR))
     await p.reload()
     await id('score-15').waitFor()
     await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).solo.tiles[15].decay===6,key)
     w=(await state()).solo
     assert.equal(w.now-w.tiles[target].capturedAt,DAY)
     if(w.events.some(e=>e.at>w.now-6*HOUR&&e.to!==0))
       await p.getByRole('button',{name:small?'Затвори снимак':'Close replay',exact:true}).tap()
     await untouched()
   }
   await select(target)
   await normal(94)
   await shot('decayed')
   await tap('score-15')
   await finish(target,true)
   const hidden=[],roads=[]
   for(const strength of [99,100]){
     const first=await load({hidden:strength})
     await select(alt)
     assert.equal(await id('score-14').count(),0)
     await id('road-attack').waitFor()
     const view=[first,await id('plot-14').getAttribute('aria-label'),await body('map-status'),await body('attack')]
     assert.doesNotMatch(view.slice(1).join(' '),/99|100|Scale|размери/)
     hidden.push(view)
     await untouched()
     await tap('road-attack')
     await id('ruler').waitFor()
     const field=await body('scale')
     roads.push(field)
     const visible=field.split(/\s+/).includes(String(strength))
     if(before)assert.ok(visible,'the old local attack disclosed the hidden defense')
     else assert.ok(!visible,'a blind road must keep the defense hidden during the round')
     await shot('road-'+strength)
   }
   assert.deepEqual(hidden[0],hidden[1])
   if(before)assert.notEqual(roads[0],roads[1])
   else assert.equal(roads[0],roads[1])
   if(!before){
     await load({closed:true})
     await select(target)
     await shot('closed')
     assert.equal(await body('frontier'),small?'Престоница':'Capital')
     await tap('frontier')
     assert.equal(await active(),'plot-'+w.crews[0].capital)
     await select(target)
     assert.equal(await body('attack'),small?'Играј':'Play')
     await tap('attack')
     await id('pick-scale').waitFor()
     await untouched()
   }
   assert.deepEqual(errors,[])
   console.log(tag,'decay, fog',before?'':'and closed')
 }finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
 const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
 try{for(const locale of ['en','sr'])await exercise(browser,locale)}
 finally{await browser.close()}
}
