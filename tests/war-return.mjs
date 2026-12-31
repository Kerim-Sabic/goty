// One fresh local host per run. Each profile starts on a different frontier.
// Use only the public game UI for joins, choices, moves and resubmissions.
import assert from 'node:assert/strict'
import {isDeepStrictEqual as same} from 'node:util'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'
import {chain} from '../packages/game-core/scale.ts'
import {dealScale,replayScale} from '../packages/game-core/scaleRevision.ts'

const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const base=process.env.GAME_URL
assert.ok(base&&/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const out='.cache/quality/lead/war-'+new URL(base).port+'/'
const names=['Greenfinches','Red Foxes','Kingfishers','Night Owls']
const key='witlands.journey.2'
async function exercise(browser,phase,crew){
 const small=browser.browserType()===webkit,locale=small?'sr':'en'
 const tag=(small?'webkit':'chromium')+'-'+phase
 const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   serviceWorkers:'block',isMobile:true,hasTouch:true,locale,reducedMotion:'reduce'})
 const page=await ctx.newPage(),issues=[],finishes=[],deals=[]
 const id=n=>page.getByTestId(n),click=n=>id(n).click(),see=n=>id(n).waitFor()
 const shot=name=>page.screenshot({path:out+tag+'-'+name+'.png'})
 const read=()=>page.evaluate(k=>{
   const j=JSON.parse(localStorage.getItem(k))
   return {save:j.save,solo:j.solo.players.traveller.scouts,queue:j.unconfirmed??[],last:j.lastSettlement,territory:j.territory}
 },key)
 const load=async(first=false)=>Promise.all([
   page.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),
   first?page.goto(base):page.reload(),
 ])
 page.setDefaultTimeout(12000)
 let user,board,denyRefresh=false,blocked=0,step='load'
 page.on('pageerror',e=>issues.push(e.name))
 await ctx.routeWebSocket('**/*',s=>{issues.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){issues.push('external');return route.abort()}
   if(req.method()==='GET')return route.continue()
   if(url.pathname!=='/_play'){issues.push('write');return route.abort()}
   const ask=req.postDataJSON()
   if(['sync','look.set','daily.status'].includes(ask.op))return route.continue()
   if(ask.op==='war.state'){
     if(denyRefresh){blocked++;return route.abort()}
     return route.continue()
   }
   if(!['hello','war.join','war.attack','round.finish'].includes(ask.op)){
     issues.push(ask.op);return route.abort()
   }
   if(ask.op==='round.finish'&&!finishes.length&&phase==='request'){
     finishes.push({ask});return route.abort('connectionreset')
   }
   const response=await route.fetch({maxRetries:0,maxRedirects:0})
   const body=await response.json()
   if(!body.ok)issues.push(ask.op+' '+body.error)
   if(ask.op==='hello'){
     if(!body.user||user&&user!==body.user)issues.push('guest changed')
     user=body.user
   }
   if(ask.op==='war.join')board=body
   if(ask.op==='war.attack')deals.push(body.ticket)
   if(ask.op==='round.finish'){
     finishes.push({ask,body})
     if(finishes.length===1&&phase==='reply'&&body.ok)return route.abort('connectionreset')
   }
   return route.fulfill({response})
 })
 try{
   await page.addInitScript(()=>{if(!localStorage.getItem('witlands.journey.2'))
     localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,sound:false,reduced:true}))})
   await load(true);await see('navigation')
   if(small){
     await page.evaluate(k=>{
       const j=JSON.parse(localStorage.getItem(k))
       j.save.locale='sr'
       Object.assign(j.save.settings,{large:true,calm:true,reduced:true})
       localStorage.setItem(k,JSON.stringify(j))
     },key)
     await load();await see('navigation')
   }
   step='crew'
   await click('tab-Crew');await see('crew-live')
   if(crew)await page.getByRole('button',{name:translate(locale,names[crew]),exact:true}).click()
   await click('crew-live');await see('war-board')
   assert.equal(board.me.crew,crew)
   step='attack'
   await click('attack');await see('drop')
   const t=deals[0]
   assert.ok(t.id==='scale'&&t.kind==='war'&&t.target===42,'fresh host required')
   const start=await read()
   const round=dealScale(t),piece=chain[round.piece]
   const change=(piece.truth-round.start)/piece.step
   for(let i=0;i<Math.min(24,Math.abs(change));i++)
     await page.keyboard.press(change>0?'ArrowRight':'ArrowLeft')
   await id('drop').click({delay:300})
   step='interruption'
   await see('retry-finish')
   assert.equal(finishes.length,1)
   const first=finishes[0]
   assert.ok(first.ask.key===t.key&&!!first.body===(phase==='reply'))
   assert.ok(replayScale(t,first.ask.moves,10000).score>42)
   const pending=await read()
   assert.ok(same(pending.save,start.save))
   if(!before)assert.ok(pending.queue.length===1&&pending.queue[0].ticket.key===t.key&&same(pending.queue[0].moves,first.ask.moves))
   step='reload'
   denyRefresh=!before
   await load()
   if(before){
     await see('navigation')
     assert.equal(await id('recover-finish').count(),0)
     assert.equal(pending.queue.length,0)
     assert.ok(same((await read()).save,start.save))
     await shot('missing')
     if(first.body)assert.ok(first.body.war.captured&&first.body.war.me.banners===4)
     console.log(tag,'baseline lost local progress')
     return
   }
   await see('recover-finish')
   assert.equal(finishes.length,1)
   await shot('prompt')
   step='recover'
   await click('retry-finish')
   await see('war-board');await see('land-owner')
   const {ask,body}=finishes[1]
   assert.ok(same(first.ask,ask)&&ask.as==='traveller')
   const {war,score,elapsedMs}=body
   assert.ok(!!body.repeat===(phase==='reply')&&war.captured&&!war.stale)
   if(first.body)assert.ok(score===first.body.score&&elapsedMs===first.body.elapsedMs)
   assert.equal(replayScale(t,ask.moves,elapsedMs).score,score)
   assert.deepEqual(war.me,{id:'traveller',crew,scouts:1,banners:4})
   assert.equal(war.world.tiles[t.hex].owner,crew)
   assert.equal(war.world.players.traveller.scouts,1)
   assert.ok(!JSON.stringify(war).includes(user))
   const actual=(await id('land-owner').innerText()).replace(/\s+/g,' ')
   assert.ok(actual.includes(translate(locale,'Your land')),actual)
   const saved=await read(),s=saved.save
   assert.ok(saved.territory&&!saved.queue.length&&saved.last===t.key)
   assert.equal(s.xp,start.save.xp+10+Math.ceil(score*.6))
   assert.equal(s.scouts,start.save.scouts+1)
   assert.equal(saved.solo,start.solo+1)
   assert.equal(s.rounds,start.save.rounds+1)
   assert.equal(s.history[0].score,score)
   assert.equal(s.history[0].ms,elapsedMs)
   assert.equal(s.history[0].mode,'war')
   assert.ok(blocked>0,'fresh state fetch must have been blocked')
   await see('network-notice')
   const alert=id('network-notice'),box=await alert.boundingBox()
   assert.ok(box.width>=44&&box.height>=44&&await alert.isEnabled())
   assert.ok((await alert.innerText()).includes(translate(locale,'Connection interrupted')))
   const controls=['previous-realm','next-realm','map-banner','map-scout','map-gold','share-war','overview','islands','attack']
   for(const name of controls){
     const r=await id(name).boundingBox()
     assert.ok(r&&!(r.x<box.x+box.width-.01&&r.y<box.y+box.height-.01&&box.x<r.x+r.width-.01&&box.y<r.y+r.height-.01),name)
   }
   assert.match(await id('map-banner').innerText(),/4\s*\/\s*5/)
   assert.equal((await id('map-scout').innerText()).trim(),'1')
   await shot('won-without-refresh')
   denyRefresh=false
   await click('network-notice')
   await see('realm-title')
   const title=await id('realm-title').innerText()
   await click('next-realm')
   await page.waitForFunction(name=>document.querySelector('[data-testid=realm-title]')?.textContent!==name,title)
   await click('previous-realm')
   assert.equal(await id('realm-title').innerText(),title)
   step='recheck'
   await load();await see('navigation')
   assert.equal(await id('recover-finish').count(),0)
   assert.ok(same((await read()).save,s))
   await click('tab-Crew');await click('crew-live');await see('war-board')
   const state=await page.evaluate(async()=>await (await fetch('/_play',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({op:'war.state',as:'traveller'})})).json())
   assert.equal(state.realm,war.realm)
   assert.deepEqual(state.me,war.me)
   assert.equal(state.world.tiles[t.hex].owner,crew)
   assert.equal(deals.length,1)
   assert.equal(finishes.length,2)
   assert.deepEqual(issues,[])
   console.log(tag,'PASS',score,'points, one banner, one scout,',blocked,'blocked refreshes')
 }catch(e){
   await shot('problem').catch(()=>{})
   console.error(tag,step,e.name,e.stack?.match(/war-return.mjs:\d+/)?.[0],issues)
   process.exitCode=1
 }finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{
  for(const [i,phase] of ['request','reply'].entries()){
    if(process.env.LOSS&&phase!==process.env.LOSS)continue
    await exercise(browser,phase,(engine===chromium?0:2)+i)
  }
 }finally{await browser.close()}
}
