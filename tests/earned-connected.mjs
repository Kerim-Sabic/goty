// Disposable local guests. Observe the real host reply before dropping delivery.
// Do not print ticket keys, host cookies or raw save documents.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {init,reward} from '../packages/game-core/progress.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {chain} from '../packages/game-core/scale.ts'
import {dealScale,replayScale} from '../packages/game-core/scaleRevision.ts'

const baseline=process.argv.includes('--baseline')
const base=process.env.GAME_URL??`http://127.0.0.1:${baseline?8417:8421}/`
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const storage='witlands.journey.2',out='.cache/quality/mesa/connected/'+new URL(base).port+'/'
function fixture(locale){
 let s={...init(locale),started:true,chosen:true}
 Object.assign(s.settings,{large:locale==='sr',reduced:locale==='sr',sound:false,haptics:false,music:false})
 const add=(game,score,seed,cards=[])=>{
   s=reward(s,{game,seed,score,mode:'endless',ms:2500,day:'2026-12-30'},cards)
 }
 for(let k=1;k<=5;k++){
   add('perfect',50,k)
   add('line',40,k)
 }
 add('scale',30,45,[chain[0],chain[21]].map(o=>({id:'scale:'+o.qid,name:o.name,art:'scale/'+o.id})))
 assert.equal(s.rounds,11)
 assert.deepEqual(earnedCollections(s),[])
 return s
}
async function run(browser,scenario){
 const sr=browser.browserType()===webkit,locale=sr?'sr':'en'
 const ctx=await browser.newContext({viewport:sr?{width:320,height:568}:{width:390,height:844},
   hasTouch:true,isMobile:true,locale,reducedMotion:sr?'reduce':'no-preference',serviceWorkers:'block'})
 const p=await ctx.newPage(),tag=browser.browserType().name()+'-'+scenario
 const id=n=>p.getByTestId(n),tap=n=>id(n).tap()
 p.setDefaultTimeout(10000)
 const errors=[],starts=[],finishes=[]
 let drop=false,guest,hellos=0
 p.on('pageerror',e=>errors.push(e.name))
 await ctx.routeWebSocket('**/*',s=>{errors.push('unexpected socket');s.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){errors.push('external request');return route.abort()}
   if(req.method()==='GET')return route.continue()
   if(url.pathname!=='/_play'){errors.push('unexpected write');return route.abort()}
   const ask=req.postDataJSON()
   if(ask.op==='hello'){
     const response=await route.fetch({maxRedirects:0,maxRetries:0})
     const {user}=await response.json()
     if(!user||guest&&user!==guest)errors.push('guest identity mismatch')
     guest=user
     hellos++
     return route.fulfill({response})
   }
   if(['daily.status','look.set','sync'].includes(ask.op))return route.continue()
   if(!['round.start','round.finish'].includes(ask.op)){errors.push('unexpected '+ask.op);return route.abort()}
   if(ask.op==='round.finish'&&drop&&scenario==='prewrite'){
     drop=false
     finishes.push({ask,lost:true})
     return route.abort('connectionreset')
   }
   const response=await route.fetch({maxRedirects:0,maxRetries:0})
   const body=await response.json()
   if(ask.op==='round.start')starts.push({ask,body})
   else{
     const lost=drop&&body.ok===true&&response.status()===200
     finishes.push({ask,body,lost})
     if(lost){
       drop=false
       return route.abort('connectionreset')
     }
   }
   return route.fulfill({response})
 })
 const state=()=>p.evaluate(k=>{
   const j=JSON.parse(localStorage.getItem(k))
   return {save:j.save,scouts:j.solo.players.traveller.scouts,settled:j.lastSettlement}
 },storage)
 // Inspect the primary save only. The app's backup slot is a previous revision.
 const pending=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).unconfirmed?.length??0,storage)
 const reachable=async n=>{
   await id(n).waitFor()
   const hit=await id(n).evaluate(el=>{
     const {x,y,width:w,height:h}=el.getBoundingClientRect()
     const top=document.elementFromPoint(x+w/2,y+h/2)
     return w>=43.5&&h>=43.5&&x>=-.5&&y>=-.5&&x+w<=innerWidth+.5&&y+h<=innerHeight+.5&&el.contains(top)
   })
   assert.ok(hit,'inaccessible '+n)
 }
 async function otherGuest(){
   // One guest's synthetic pending fixture, another guest cookie. Block all
   // attempts to consume it. Neither pending content nor identifiers are logged.
   const record=await p.evaluate(k=>localStorage.getItem(k),storage)
   const other=await browser.newContext({serviceWorkers:'block'})
   try{
     const q=await other.newPage(),unexpected=[]
     q.setDefaultTimeout(10000)
     await other.routeWebSocket('**/*',s=>{unexpected.push('socket');s.close()})
     await other.route('**/*',r=>{
       const req=r.request(),u=new URL(req.url())
       if(u.origin+'/'!==base){unexpected.push('external');return r.abort()}
       if(req.method()==='GET')return r.continue()
       if(u.pathname==='/_play'&&['hello','daily.status','look.set','sync'].includes(req.postDataJSON().op))return r.continue()
       unexpected.push('unexpected write')
       return r.abort()
     })
     await q.addInitScript(([k,v])=>localStorage.setItem(k,v),[storage,record])
     const [welcome]=await Promise.all([
       q.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='hello'),
       q.goto(base)
     ])
     const owner=(await welcome.json()).user
     assert.ok(owner&&owner!==guest,'second guest not isolated')
     await q.getByTestId('tab-Play').click()
     await q.getByTestId('play-room').waitFor()
     for(const test of ['recover-finish','retry-finish','resume-finish'])
       assert.equal(await q.getByTestId(test).count(),0,'other guest could see pending result')
     assert.equal(await q.evaluate(k=>JSON.parse(localStorage.getItem(k)).save.rounds,storage),11)
     assert.deepEqual(unexpected,[])
   }finally{await other.close()}
 }
 const shot=async label=>{
   await p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   })
   await p.screenshot({path:out+tag+'-'+label+'.png'})
 }
 async function boot(reload){
   const [response]=await Promise.all([
     p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),
     reload?p.reload():p.goto(base)
   ])
   const status=await response.json()
   assert.equal(status.ok,true)
   return status.games.scale
 }
 async function lobby(){
   await tap('tab-Play')
   await id('play-room').waitFor()
   await tap('pick-scale')
   await tap('mode-daily')
 }
 const awards=()=>p.locator('[data-testid^="outfit-earned-"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.testid))
 async function issue(mode,button){
   const count=starts.length
   await tap(button)
   await id('drop').waitFor()
   assert.equal(starts.length,count+1)
   const {ask,body}=starts[count]
   assert.equal(body.ok,true)
   assert.equal(ask.mode,mode)
   const t=body.ticket
   assert.ok(t.key&&t.id==='scale'&&t.mode===mode&&t.locale===locale)
   await id('ruler').waitFor()
   const start=dealScale(t).start
   const max=Number(await id('ruler').getAttribute('aria-valuemax'))
   await tap(start>=max?'size-minus':'size-plus')
   await p.waitForFunction(v=>Number(document.querySelector('[data-testid="ruler"]')?.getAttribute('aria-valuenow'))!==v,start)
   return t
 }
 async function submit(mode,t,lose){
   const count=finishes.length
   drop=lose
   await tap('drop')
   await id(lose?'retry-finish':'results').waitFor()
   assert.equal(finishes.length,count+1)
   const {ask,body,lost}=finishes[count]
   assert.ok(ask.key===t.key)
   assert.equal(lost,lose)
   if(!body&&lose&&scenario==='prewrite')return finishes[count]
   assert.equal(body.ok,true)
   assert.ok(!body.repeat)
   const replay=replayScale(t,ask.moves,body.elapsedMs)
   assert.ok(replay.ok)
   assert.equal(replay.score,body.score)
   assert.equal(body.daily?.day,t.day)
   return finishes[count]
 }
 try{
   await boot(false)
   await p.waitForFunction(k=>!!localStorage.getItem(k),storage)
   await p.evaluate(([k,save])=>{
     const j=JSON.parse(localStorage.getItem(k))
     j.save=save
     j.solo.players.traveller.scouts=save.scouts
     localStorage.setItem(k,JSON.stringify(j))
   },[storage,fixture(locale)])
   const fresh=await boot(true)
   assert.ok(!fresh||fresh.state==='open')
   await lobby()
   assert.equal((await state()).save.rounds,11)
   async function snapshotUnpaid(before,t){
     const after=await state()
     assert.ok(after.settled===before.settled&&after.settled!==t.key,'lost response advanced settlement marker')
     assert.equal(after.scouts,before.scouts)
     assert.deepEqual(after.save,before.save)
     assert.deepEqual(await awards(),[])
   }
   async function recover(t,first){
     await reachable('retry-finish')
     const count=finishes.length,issued=starts.length
     await id('retry-finish').waitFor()
     if(scenario==='retry'){
       // Invoke twice in one turn to exercise the transaction lock.
       await id('retry-finish').evaluate(el=>{el.click();el.click()})
     }else await tap('retry-finish')
     await id('results').waitFor()
     assert.equal(starts.length,issued)
     assert.equal(finishes.length,count+1)
     const second=finishes[count]
     assert.ok(second.ask.key===t.key,'retry changed ticket')
     assert.deepEqual(second.ask.moves,first.ask.moves)
     assert.equal(second.body.ok,true)
     if(!first.body){
       assert.ok(!second.body.repeat)
       const replay=replayScale(t,second.ask.moves,second.body.elapsedMs)
       assert.ok(replay.ok)
       assert.equal(replay.score,second.body.score)
       return second.body
     }
     assert.equal(second.body.repeat,true)
     for(const k of ['elapsedMs','score','daily'])assert.deepEqual(second.body[k],first.body[k])
     return second.body
   }
   async function verify(before,t,body,world){
     await id('results').waitFor()
     await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n,[storage,before.save.rounds+1])
     assert.equal(await pending(),0,'successful settlement still queued')
     const after=await state(),s=after.save,b=before.save
     assert.ok(after.settled===t.key,'wrong settlement marker')
     assert.equal(s.rounds,b.rounds+1)
     assert.equal(s.history.length,b.history.length+1)
     assert.deepEqual(s.history.slice(1),b.history)
     const h=s.history[0]
     assert.equal(h.game,'scale')
     assert.equal(h.mode,t.mode)
     assert.equal(h.seed,t.seed)
     assert.equal(h.score,body.score)
     assert.equal(h.ms,body.elapsedMs)
     assert.equal(h.scaleRev,t.scaleRev)
     assert.equal(s.xp,b.xp+10+Math.ceil(body.score*.6))
     assert.equal(s.scouts,b.scouts+1)
     assert.equal(after.scouts,before.scouts+1)
     assert.equal(after.scouts,s.scouts)
     assert.equal(s.stats.scale.count,b.stats.scale.count+1)
     assert.equal(s.stats.scale.total,b.stats.scale.total+body.score)
     assert.equal(s.stats.scale.xp,b.stats.scale.xp+body.score)
     assert.deepEqual(s.owned,b.owned)
     if(t.mode==='daily'){
       assert.equal(h.day,body.daily.day)
       assert.equal(s.streak,body.daily.streak)
       assert.deepEqual(s.daily,{...b.daily,[h.day+'/scale']:body.score})
     }else assert.deepEqual(s.daily,b.daily)
     const round=dealScale(t)
     const want=new Set(b.atlas.map(x=>x.id))
     for(const i of [round.piece,round.reference])want.add('scale:'+chain[i].qid)
     assert.equal(s.atlas.length,want.size)
     assert.deepEqual(new Set(s.atlas.map(x=>x.id)),want)
     const expected=world===undefined?[]:['outfit-earned-'+world]
     assert.deepEqual(await awards(),expected)
     assert.equal(await id('result-score').innerText(),String(body.score))
     if(world!==undefined){
       assert.deepEqual(earnedCollections(s).filter(w=>!earnedCollections(b).includes(w)),[world])
       const family=collections[world],trigger=id(expected[0])
       const footer=await id('retry').boundingBox()
       await trigger.scrollIntoViewIfNeeded()
       await shot(t.mode+'-result')
       if(sr)await trigger.tap()
       else{await trigger.focus();await p.keyboard.press('Enter')}
       await id('petal-wardrobe').waitFor()
       assert.equal(await id(family.id).getAttribute('aria-pressed'),'true')
       await id('petal-equip').waitFor()
       await shot(t.mode+'-outfit')
       if(sr)await tap('petal-back')
       else{await id('petal-back').focus();await p.keyboard.press('Enter')}
       await id('results').waitFor()
       if(!sr)assert.equal(await p.evaluate(()=>document.activeElement?.dataset.testid),expected[0])
       assert.equal(await id('result-score').innerText(),String(body.score))
       assert.deepEqual(await awards(),expected)
       assert.deepEqual(await id('retry').boundingBox(),footer)
       assert.equal(await id('share').isEnabled(),true)
       assert.deepEqual((await state()).save,s)
     }
     return after
   }
   const summary=[]
   let final
   for(const [mode,world] of [['daily',3],['endless',4],['endless',undefined]]){
     const lose=world!==undefined&&(scenario==='retry'||scenario==='reload-'+mode||scenario==='prewrite'&&mode==='endless')
     const before=await state(),t=await issue(mode,mode==='daily'?'launch':'retry')
     const first=await submit(mode,t,lose)
     let confirmed=first.body
     if(lose){
       await shot(mode+'-lost')
       await snapshotUnpaid(before,t)
       assert.equal(await pending(),baseline?0:1)
       if(scenario!=='retry'){
         if(!baseline&&mode==='daily')await otherGuest()
         const count=finishes.length
         const status=await boot(true)
         assert.ok(hellos>=3)
         assert.equal(status?.state,'done')
         assert.equal(status.score,mode==='daily'?first.body.score:before.save.daily[Object.keys(before.save.daily)[0]])
         if(baseline){
           await lobby()
           await shot(mode+'-gap')
           await snapshotUnpaid(before,t)
           assert.equal(await id('retry-finish').count(),0)
           const saved=await p.evaluate(k=>Object.values(localStorage).some(v=>v.includes(k)),t.key)
           assert.equal(saved,false)
           assert.equal(finishes.length,count)
           const replacement=await issue('endless','launch')
           assert.ok(replacement.key!==t.key,'lost attempt is still resumable')
           await snapshotUnpaid(before,t)
           assert.deepEqual(errors,[])
           console.log(tag,'GAP: committed',first.body.score,'local rounds',before.save.rounds,'only a fresh Endless ticket available')
           return
         }
         await id('recover-finish').waitFor()
         await reachable('retry-finish')
         await reachable('finish-later')
         assert.equal(await pending(),1)
         await shot(mode+'-recovered')
         if(mode==='daily'){
           await tap('finish-later')
           await reachable('resume-finish')
           await shot('later')
           await reachable('staff-practice')
           const staff=await id('staff-practice').boundingBox(),launch=await id('launch').boundingBox()
           assert.ok(staff.y+staff.height<=launch.y+0.5,'practice below footer')
           await snapshotUnpaid(before,t)
           assert.equal(await pending(),1)
           await tap('resume-finish')
           await id('retry-finish').waitFor()
           await shot('resumed')
         }
         assert.equal(finishes.length,count,'reload submitted without confirmation')
         await snapshotUnpaid(before,t)
       }
       confirmed=await recover(t,first)
     }
     final=await verify(before,t,confirmed,world)
     summary.push([mode,confirmed.score,final.save.xp-before.save.xp,!first.body?'first write':lose?'repeat':'normal'])
   }
   assert.equal(starts.length,3)
   assert.equal(finishes.length,scenario==='retry'?5:scenario==='normal'?3:4)
   const status=await boot(true)
   await id('tab-Play').waitFor()
   assert.deepEqual((await state()).save,final.save)
   assert.equal(status.state,'done')
   assert.equal(status.score,summary[0][1])
   assert.equal(await id('retry-finish').count(),0)
   assert.equal(await pending(),0)
   assert.deepEqual(await awards(),[])
   await tap('tab-Play')
   await id('play-room').waitFor()
   assert.equal(await id('resume-finish').count(),0)
   assert.equal(starts.length,3)
   assert.equal(finishes.length,scenario==='retry'?5:scenario==='normal'?3:4)
   assert.ok(hellos>=3)
   assert.deepEqual(errors,[])
   console.log(tag,'PASS',summary,'rounds',final.save.rounds,'scouts',final.scouts)
 }catch(e){
   console.error(tag,errors,(await p.locator('body').innerText()).slice(0,220))
   await shot('failure')
   throw e
 }finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{
   for(const scenario of ['normal','retry','reload-daily','reload-endless',...baseline?[]:['prewrite']]){
     if(!process.env.CASE||process.env.CASE===scenario)await run(browser,scenario)
   }
 }finally{await browser.close()}
}
