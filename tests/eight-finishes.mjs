// Exercise the actual loopback guest host. Never log guest, ticket or answer data.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {isDeepStrictEqual as same} from 'node:util'
import {registry,deal,pluginOf} from '../server/registry.ts'
import {LASSO_RECEIPT,lassoBoard} from '../packages/game-core/lassoReceipt.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {effectiveTests} from '../packages/game-core/perfect.ts'
import {sliceOffset} from '../packages/game-core/slicePresentation.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {reviewedRoster,nobodyResult} from '../packages/game-core/nobody.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8418/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const out='.cache/quality/mesa/eight/'+new URL(base).port+'/'
const storage='witlands.journey.2'
const targets={nobody:'answer',perfect:'perfect-cta',line:'line-board',lasso:'tile-0',top:'top-left',lockpick:'lockpick-try',touchdown:'touchdown-action',scale:'drop'}
const games=process.env.GAMES?.split(',')??Object.keys(targets)
assert.ok(games.every(g=>Object.hasOwn(targets,g)))
const engines=[chromium,webkit].filter(e=>!process.env.ENGINE||process.env.ENGINE===e.name())
assert.ok(engines.length)
const phases=['reply','request'].filter(v=>!process.env.LOSS||process.env.LOSS===v)
assert.ok(phases.length)
async function exercise(browser,game,phase){
 const small=browser.browserType()===webkit,locale=small?'sr':'en'
 const tag=[browser.browserType().name(),game,phase].join('-')
 const c=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
  serviceWorkers:'block',hasTouch:true,isMobile:true,locale,reducedMotion:small?'reduce':'no-preference'})
 const p=await c.newPage(),issues=[],finishes=[],typed=[]
 const id=n=>p.getByTestId(n),click=n=>id(n).click(),see=n=>id(n).waitFor(),key=k=>p.keyboard.press(k)
 const shot=n=>p.screenshot({path:out+tag+'-'+n+'.png'})
 p.setDefaultTimeout(8500)
 let guest,t,hellos=0
 p.on('pageerror',e=>issues.push(e.name))
 await c.routeWebSocket('**/*',s=>{issues.push('socket');s.close()})
 await c.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){issues.push('external');return r.abort()}
   if(req.method()==='GET')return r.continue()
   if(url.pathname!=='/_play'){issues.push('write');return r.abort()}
   const ask=req.postDataJSON()
   if(['daily.status','sync','look.set'].includes(ask.op))return r.continue()
   if(!['hello','round.start','round.finish'].includes(ask.op)){issues.push('unexpected op');return r.abort()}
   if(ask.op==='round.finish'&&!finishes.length&&phase==='request'){
     finishes.push({ask});return r.abort('connectionreset')
   }
   const response=await r.fetch({maxRedirects:0,maxRetries:0}),body=await response.json()
   if(response.status()!==200||!body.ok)issues.push(body.error??'server')
   if(ask.op==='hello'){
     if(!body.user||guest&&guest!==body.user)issues.push('guest changed')
     hellos++;guest=body.user
   }else if(ask.op==='round.start'){
     if(t)issues.push('extra ticket')
     if(game==='lasso'&&ask.supports?.lasso!==LASSO_RECEIPT)issues.push('missing board support')
     t=body.ticket
   }else{
     finishes.push({ask,body})
     if(finishes.length===1&&body.ok&&response.status()===200)return r.abort('connectionreset')
   }
   return r.fulfill({response})
 })
 const boot=reload=>Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),reload?p.reload():p.goto(base)])
 const state=()=>p.evaluate(k=>{
   const j=JSON.parse(localStorage.getItem(k))
   return {save:j.save,scouts:j.solo.players.traveller.scouts,marker:j.lastSettlement,queue:j.unconfirmed??[]}
 },storage)
 const privateCheck=async()=>{
   if(!typed.length)return
   assert.ok(await p.evaluate(words=>[localStorage,sessionStorage].every(store=>
     Object.values(store).every(value=>words.every(word=>!value.includes(word)))),typed),'free text persisted')
 }
 try{
   await p.addInitScript(s=>{
     if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,large:s,reduced:s,calm:s,sound:false,music:false}))
   },small)
   await boot(false)
   await see('navigation')
   if(small){
     await p.evaluate(k=>{
       const j=JSON.parse(localStorage.getItem(k))
       j.save.locale='sr'
       Object.assign(j.save.settings,{large:true,reduced:true,calm:true})
       localStorage.setItem(k,JSON.stringify(j))
     },storage)
     await boot(true)
   }
   await click('tab-Play');await see('play-room')
   await click('pick-'+game);await click('mode-endless')
   const before=await state()
   await click('launch');await see(targets[game])
   assert.ok(t?.key&&t.id===game&&t.mode==='endless'&&t.locale===locale)
   const d={...t,game},entry=registry[game],round=deal(entry,d,t.snapshot)
   if(game==='nobody'){
     for(const prompt of round.ids){
       const name=reviewedRoster(prompt,locale,round.day??'')[0][locale]
       const input=name+'...'
       assert.ok(input!==name&&nobodyResult(round,typed.length,input)?.pick)
       typed.push(input)
       await id('answer').fill(input);await key('Enter');await id('nobody-next').click({delay:275})
     }
   }else if(game==='perfect'){
     for(let i=0;i<3;i++){
       const score=id('perfect-craft-score'),cta='perfect-cta'
       await score.waitFor({state:'hidden'})
       const pad=p.locator('[data-testid=circle-pad],[data-testid=slice-pad]').first()
       if(await pad.count()){
         // The same keyboard stroke works with touch emulation and a mouse.
         await pad.click({trial:true})
         await pad.focus()
         const arc=await id('circle-pad').count()
         if(arc)await pad.press('ArrowRight',{delay:120})
         else {
           // A floating tile need not cross the centre of the slate. Start at
           // its left margin and traverse the midpoint of its visible height.
           const test=effectiveTests(round,small||round.calm||t.variant==='calm')[i]
           assert.equal(test.kind,'slice')
           const ys=test.vertices.map(v=>v.y)
           const y=sliceOffset(test,round).y+(Math.min(...ys)+Math.max(...ys))/2
           const rows=Math.round((y-.5)/.05)
           for(let j=0;j<4;j++)await key('ArrowLeft')
           for(let j=0;j<Math.abs(rows);j++)await key(rows<0?'ArrowUp':'ArrowDown')
         }
         await pad.press('Space',{delay:80})
         if(arc){
           let x=0,y=0
           for(let i=1;i<=32;i++){
             const a=i*Math.PI/16
             const u=Math.round(6-6*Math.cos(a)),v=Math.round(6*Math.sin(a))
             while(x!==u){await key(x<u?'ArrowRight':'ArrowLeft');x+=Math.sign(u-x)}
             while(y!==v){await key(y<v?'ArrowDown':'ArrowUp');y+=Math.sign(v-y)}
           }
         }else for(let j=0;j<20;j++)await key('ArrowRight')
         await pad.press('Space',{delay:80})
       }else{
         const watch=await id('stopwatch-touch').count(),color=await id('color-target').count()
         await click(cta)
         if(watch)await p.waitForFunction(()=>/0[.,][3-9]/.test(document.querySelector('[data-testid=stopwatch-readout]')?.textContent||''))
         if(watch||color)await click(cta)
       }
       await score.waitFor()
       await id(cta).click({delay:350})
     }
   }else if(game==='line'){
     const path=solveLine(round)
     for(let i=1;i<path.length;i++)await p.keyboard.press('Arrow'+({1:'Right','-1':'Left',[round.cols]:'Down',[-round.cols]:'Up'})[path[i]-path[i-1]],{delay:35})
   }else if(game==='lasso'){
     for(const g of round.groups){
       for(const i of g.members){
         const tile=id('tile-'+i)
         await tile.and(p.locator(':not([aria-disabled=true])')).waitFor()
         await tile.click({delay:135})
         await tile.and(p.locator('[aria-pressed=true]')).waitFor()
       }
       await click('lasso-pull')
       await id('lasso-pull').and(p.locator('[aria-disabled=true]')).or(id('retry-finish')).or(id('lasso-continue')).first().waitFor()
     }
     if(!round.timed)await click('lasso-continue')
   }else if(game==='lockpick'){
     for(const ch of round.secrets[0])await click('key-'+ch)
     await id('lockpick-try').click({delay:365});await click('lockpick-continue')
   }else if(game==='top'){
     const turns=topTurns(round)
     for(let i=0;i<2;i++){
       await id((turns[i].winner===i)?'top-left':'top-right').click({delay:180})
       await click('top-next')
     }
   }else if(game==='touchdown'){
     await key('ArrowRight');await click('touchdown-action')
     if(small)await click('touchdown-action')
     await see('distance');await click('touchdown-action')
   }else{
     await click('size-plus');await id('drop').click({delay:280})
   }
   await see('retry-finish')
   assert.deepEqual(issues,[])
   assert.equal(finishes.length,1)
   const first=finishes[0]
   assert.ok(first.ask.key===t.key)
   if(phase==='reply')assert.ok(first.body?.ok&&!first.body.repeat)
   else assert.ok(!first.body)
   const moves=structuredClone(first.ask.moves),entered=structuredClone(moves)
   if(game==='nobody'){
     assert.equal(moves.answers.length,typed.length)
     moves.answers.forEach((a,i)=>{
       const reviewed=nobodyResult(round,i,typed[i]).pick.name
       assert.ok(a.text===reviewed&&a.text!==typed[i],'send only the reviewed answer')
       entered.answers[i].text=typed[i]
     })
   }
   if(game==='lasso'){
     assert.equal(t.lassoBoard,lassoBoard(round))
     assert.equal(moves.board,t.lassoBoard)
   }
   const pending=await state()
   assert.equal(pending.queue.length,1)
   assert.ok(pending.queue[0].ticket.key===t.key&&same(pending.queue[0].moves,moves),'incorrect journal')
   assert.ok(same({...pending,queue:[]},before),'reward before confirmation')
   await privateCheck()
   if(game==='lasso'){
     // A previous client saved a valid-looking receipt for a different board.
     // Do not retry it against this board or remove it. Simulate returning to
     // the original compatible client afterwards and retry the actual request.
     const replace=board=>p.evaluate(({storage,board})=>{
       const j=JSON.parse(localStorage.getItem(storage))
       j.unconfirmed[0].ticket.lassoBoard=j.unconfirmed[0].moves.board=board
       localStorage.setItem(storage,JSON.stringify(j))
     },{storage,board})
     await replace(moves.board.slice(0,-1)+(moves.board.endsWith('0')?'1':'0'))
     const guarded=await state()
     await boot(true)
     await see('navigation')
     await click('tab-Play')
     await see('play-room')
     assert.ok(same(await state(),guarded),'boot discarded an incompatible receipt')
     await see('resume-finish')
     await click('resume-finish')
     assert.equal(await id('retry-finish').count(),0)
     assert.equal(finishes.length,1)
     assert.ok(same(await state(),guarded),'incompatible receipt lost')
     await replace(moves.board)
   }
   await boot(true)
   await see('recover-finish');await see('retry-finish');await see('finish-later')
   await shot('prompt')
   assert.ok(same(await state(),pending),'reload changed pending state')
   assert.equal(finishes.length,1)
   const box=await id('retry-finish').boundingBox()
   assert.ok(box.height>=44&&box.y>=0&&box.y+box.height<=p.viewportSize().height)
   await click('retry-finish')
   await see('results')
   assert.equal(finishes.length,2)
   const {ask,body}=finishes[1]
   assert.ok(ask.key===t.key&&same(ask.moves,moves),'changed retry')
   assert.ok(body.ok&&!!body.repeat===(phase==='reply'))
   const {score,elapsedMs}=body
   if(first.body){
     assert.equal(score,first.body.score)
     assert.equal(elapsedMs,first.body.elapsedMs)
   }
   const plugin=pluginOf(entry,d)
   for(const m of [entered,first.ask.moves,ask.moves]){
     const input={moves:m,round,elapsedMs}
     assert.ok(plugin.validate(input))
     assert.equal(plugin.score(input),score)
   }
   await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.rounds===1,storage)
   const after=await state(),s=after.save,h=s.history[0]
   assert.ok(after.marker===t.key&&!after.queue.length)
   assert.equal(s.history.length,1)
   assert.ok(h.seed===t.seed&&h.game===game&&h.mode==='endless'&&h.ms===elapsedMs&&h.score===score)
   assert.equal(s.stats[game].count,1)
   assert.equal(s.stats[game].total,score)
   assert.equal(s.xp,before.save.xp+10+Math.ceil(score*.6))
   assert.equal(s.scouts,before.save.scouts+1)
   assert.equal(after.scouts,before.scouts+1)
   assert.deepEqual(s.daily,before.save.daily)
   assert.deepEqual(s.owned,before.save.owned)
   await p.waitForFunction(n=>document.querySelector('[data-testid="result-score"]')?.textContent===String(n),score)
   assert.equal(await p.locator('[data-testid^="outfit-earned-"]').count(),0)
   await shot('result')
   await privateCheck()
   await boot(true)
   await click('tab-Play');await see('play-room')
   assert.ok(same(await state(),after),'post-recovery reload changed rewards')
   assert.equal(await id('resume-finish').count(),0)
   assert.equal(finishes.length,2)
   assert.ok(hellos>=3)
   assert.deepEqual(issues,[])
   console.log(tag,'PASS',score,s.xp)
 }catch(e){
   console.error(tag,issues,e.message.split('\n')[0],e.stack.match(/eight-finishes.mjs:\d+/)?.[0])
   if(!typed.length)await shot('failure')
   process.exitCode=1
 }finally{await c.close()}
}
for(const engine of engines){
 const b=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{for(const phase of phases)for(const game of games)await exercise(b,game,phase)}
 finally{await b.close()}
}
