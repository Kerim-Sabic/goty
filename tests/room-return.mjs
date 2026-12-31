// Only browser-generated payloads. The per-case journal and route trace stay in memory.
import assert from 'node:assert/strict'
import {isDeepStrictEqual as same} from 'node:util'
import {chromium,webkit} from 'playwright'
import {createRooms} from '../server/rooms.ts'
import {nobody,reviewedRoster} from '../packages/game-core/nobody.ts'
import {replayScale} from '../packages/game-core/scaleRevision.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8434/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'),'Specify --before or --strict')
const output='.cache/quality/mesa/return/'+new URL(base).port+(before?'-before/':'-strict/')
const cases=['recent-request','invite-request','recent-reply','invite-reply','invite-expiry','spelling-request']
const selected=process.env.CASES?.split(',')??cases
assert.ok(selected.every(name=>cases.includes(name)))
const engines=[chromium,webkit].filter(e=>!process.env.ENGINE||process.env.ENGINE===e.name())
assert.ok(engines.length)

async function run(browser,name){
 const compact=browser.browserType()===webkit
 const tag=browser.browserType().name()+'-'+name
 const spelling=name==='spelling-request',game=spelling?'nobody':'scale'
 const [via,loss]=(spelling?'invite-request':name).split('-'),expired=loss==='expiry',failedSeat=via==='recent'?1:2
 const errors=[],contexts=[],scores=new Map()
 let code,now=Date.now(),stage='setup'
 // Only the 24-hour expiry case routes room calls to an isolated, clocked engine.
 const local=expired?createRooms({now:()=>now}):null
 const invite=()=>base+'?room='+code+(compact?'&large=1':'')
 const view={viewport:compact?{width:320,height:568}:{width:390,height:844},
   serviceWorkers:'block',locale:compact?'sr-RS':'en-US',reducedMotion:'reduce',hasTouch:true,isMobile:true}
 async function profile(seat,storageState){
   const c=await browser.newContext({...view,storageState})
   contexts.push(c)
   const p=await c.newPage()
   p.setDefaultTimeout(10500)
   const id=n=>p.getByTestId(n),click=n=>id(n).click(),see=n=>id(n).waitFor()
   const x={c,p,seat,id,click,see,events:[],drop:false}
   x.shot=async label=>{
     await p.evaluate(()=>document.fonts.ready.then(()=>{}))
     await p.screenshot({path:output+tag+'-'+label+'.png',mask:[
       id('room-code'),id('room-code-input'),p.locator('[data-testid^=room-recent-]'),
       p.getByText(code,{exact:false})]})
   }
   x.personal=()=>p.evaluate(()=>{
     const j=JSON.parse(localStorage.getItem('witlands.journey.2'))
     return [j?.save.rounds,j?.save.xp,j?.save.scouts,j?.save.history,j?.lastSettlement,j?.unconfirmed]
   })
   x.journal=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.rooms.waiting.1')??'[]'))
   x.ops=op=>x.events.filter(e=>e.ask.op===op)
   x.latest=()=>x.events.findLast(e=>e.body?.room)?.body.room
   p.on('pageerror',()=>errors.push('page error'))
   await c.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
   await c.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.origin+'/'!==base){errors.push('external');return r.abort()}
     if(req.method()==='GET')return r.continue()
     if(!['/_rooms','/_play'].includes(url.pathname)){errors.push('write');return r.abort()}
     const ask=req.postDataJSON()
     if(url.pathname==='/_play'){
       if(['sync','daily.status','look.set'].includes(ask.op))return r.continue()
       if(ask.op!=='hello'){errors.push('unexpected play action');return r.abort()}
       const response=await r.fetch({maxRedirects:0,maxRetries:0})
       const {user}=await response.json()
       if(!user||x.guest&&x.guest!==user)errors.push('identity change')
       x.guest=user
       return r.fulfill({response})
     }
     const e={ask}
     x.events.push(e)
     const interrupt=ask.op==='finish'&&x.drop
     if(ask.op==='finish'){
       const retry=x.ops('finish').length>1
       const checked=retry&&x.events.slice(x.reopen).some(({ask,body})=>
         ['join','state'].includes(ask.op)&&body?.room?.code===code&&body.room.me===seat&&
         body.room.standings.some(s=>s.seat===seat&&s.started&&s.score===null))
       if(x.readOnly||retry&&(!checked||!same(ask,x.ops('finish')[0].ask))){
         errors.push('foreign or changed answer');return r.abort()
       }
       x.drop=false
       if(interrupt&&loss!=='reply')return r.abort('connectionreset')
     }
     const response=local?null:await r.fetch({maxRedirects:0,maxRetries:0})
     const body=e.body=local?await local.call('seat-'+seat,ask):await response.json()
     if(!body.ok&&!(expired&&body.error==='expired'))errors.push('room '+body.error)
     if(body.room){
       const room=body.room
       if(room.capacity!==5||room.game!==game||room.me!==seat||code&&room.code!==code)errors.push('wrong room')
       for(const s of room.standings)if(s.score!==null){
         const verdict=[s.score,s.ms]
         if(scores.has(s.seat)&&!same(scores.get(s.seat),verdict))errors.push('changed verdict')
         scores.set(s.seat,verdict)
       }
     }
     if(interrupt&&body.ok&&response.status()===200)return r.abort('connectionreset')
     return local?r.fulfill({json:body}):r.fulfill({response})
   })
   return x
 }
 async function friends(x){
   await x.click('tab-Play')
   await x.click('pick-'+game)
   await x.click('play-room')
   await x.see('rooms')
 }
 async function join(x){
   await x.see('room-code-input')
   assert.ok(await x.id('room-code-input').inputValue()===code,'invite was not populated')
   await x.click('room-join')
 }
 async function load(x,url){
   const handshake=x.p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='hello')
   await Promise.all([handshake,url?x.p.goto(url):x.p.reload()])
 }
 async function enter(x,path){
   if(path==='invite'){
     await load(x,invite())
     await join(x)
   }else{
     // Someone who arrived via an invite may not have completed onboarding.
     await x.click('room-back')
     await x.click('play-room')
     await x.click('room-recent-'+code)
   }
 }
 async function result(x){
   await x.see('room-winner')
   const room=x.latest()
   assert.equal(room.phase,'done')
   assert.equal(room.standings.length,2)
   for(const n of [1,2]){
     const score=x.id('room-score-'+n)
     assert.equal(await score.count(),1)
     assert.equal(await score.innerText(),String(scores.get(n)[0]))
   }
   for(const k of ['room-retry','room-resume','room-play','drop'])assert.equal(await x.id(k).count(),0)
 }
 try{
   const a=await profile(1),b=await profile(2)
   const lost=failedSeat===1?a:b,peer=lost===a?b:a
   await load(a,base+(compact?'?large=1':''))
   await a.id('drop').click({timeout:20000})
   await a.see('map')
   await friends(a)
   await a.click('room-cap-5')
   await a.click('room-create')
   code=await a.id('room-code').innerText()
   assert.ok(/^[A-Z2-9]{8}$/.test(code))
   await enter(b,'invite')
   await a.see('room-name-2')
   assert.ok(a.guest&&b.guest&&a.guest!==b.guest,'separate guests required')
   await a.click('room-start')
   stage='deal'
   await Promise.all([a,b].map(async x=>{
     await x.click('room-play')
     await x.see(spelling?'answer':'guess')
     x.ticket=x.ops('play')[0].body.ticket
     x.before=await x.personal()
   }))
   assert.ok(same(a.ticket,b.ticket)&&a.ticket.id===game)
   let initial,locked
   const t=a.ticket,round=spelling?nobody.generate(t.seed,t.difficulty,t.locale,t.mode):null
   async function submit(x){
     if(!spelling)return x.id('drop').click({delay:280})
     x.words=[]
     for(const prompt of round.ids){
       const word=reviewedRoster(prompt,t.locale,round.day??'')[x.seat-1][t.locale]
       x.words.push(word)
       await x.id('answer').fill(word+'...')
       await x.p.keyboard.press('Enter')
       await x.id('nobody-next').click({delay:270})
     }
   }
   if(!spelling){
     assert.equal(await a.id('guess').innerText(),await b.id('guess').innerText())
     initial=await lost.id('guess').innerText()
     const rail=lost.id('ruler')
     const direction=Number(await rail.getAttribute('aria-valuenow'))>=Number(await rail.getAttribute('aria-valuemax'))?'minus':'plus'
     await lost.click('size-'+direction)
     await lost.p.waitForFunction(v=>document.querySelector('[data-testid=guess]').textContent!==v,initial)
     locked=await lost.id('guess').innerText()
   }
   stage='loss'
   lost.drop=true
   await submit(lost)
   await lost.see('room-retry')
   await lost.shot('interrupted')
   const first=lost.ops('finish')[0]
   assert.ok(first&&first.ask.code===code&&!!first.body===(loss==='reply'))
   if(!spelling){
     assert.deepEqual(Object.keys(first.ask.moves),['guess'])
     assert.ok(Number.isFinite(first.ask.moves.guess))
   }else{
     assert.ok(same(first.ask.moves.answers.map(v=>v.text),lost.words.map(w=>before?w+'...':w)),
       'unexpected spelling on wire')
     assert.ok(await lost.p.evaluate(words=>[localStorage,sessionStorage].every(store=>
       Object.values(store).every(value=>words.every(word=>!value.includes(word+'...')))),lost.words),'typed spelling persisted')
   }
   if(!before){
     const records=await lost.journal(),r=records[0]
     assert.ok(records.length===1&&r.seat===lost.seat&&r.game===game&&r.expires===lost.latest().expires)
     assert.ok(same(r.moves,first.ask.moves))
     assert.equal(first.ask.expectedSeat,lost.latest().checksSeat?lost.seat:undefined)
     assert.ok(![code,lost.guest,peer.guest].some(s=>JSON.stringify(records).includes(s)))
     assert.ok(!('ticket' in r)&&!('score' in r))
   }
   if(loss==='request'){
     stage='isolation'
     // Reopen the device's local records as the other already joined player.
     // Both states are disposable and remain in memory. Never send a finish here.
     const {origins}=await lost.c.storageState()
     const {cookies}=await peer.c.storageState()
     const other=await profile(peer.seat,{origins,cookies})
     other.readOnly=true
     await enter(other,'invite')
     await other.see('room-play')
     assert.ok(other.guest===peer.guest&&other.guest!==lost.guest)
     assert.equal(other.ops('finish').length,0)
     for(const control of ['room-resume','room-retry'])assert.equal(await other.id(control).count(),0)
     await other.c.close()
   }
   if(expired)now+=1100
   await submit(peer)
   await peer.see('room-score-'+peer.seat)
   assert.equal(peer.ops('finish').length,1)
   assert.ok(!same(first.ask.moves,peer.ops('finish')[0].ask.moves),'need distinct answers')
   assert.equal(scores.size,loss==='reply'?2:1)
   assert.equal(peer.latest().phase,loss==='reply'?'done':'playing')
   assert.equal(await lost.id('room-score-'+lost.seat).count(),0)
   stage='reload'
   const offset=lost.events.length
   lost.reopen=offset
   if(expired)now=lost.latest().expires+1
   await load(lost)
   if(via==='invite')await join(lost)
   else{
     await friends(lost)
     const recent=lost.id('room-recent-'+code)
     await recent.waitFor()
     if(!before){
       const label=await recent.getAttribute('aria-label')
       assert.ok(label&&label.includes(code)&&label!==code,'no pending cue on recent room')
     }
     await recent.click()
   }
   if(expired){
     await lost.see('room-error')
     assert.ok(lost.events.slice(offset).some(e=>e.ask.op==='join'&&e.body?.error==='expired'))
     await lost.shot('expired')
     assert.equal(lost.ops('finish').length,1)
     assert.equal(await lost.id('room-retry').count(),0)
     await lost.click('room-back')
     await lost.see('play-room')
     await lost.click('play-room')
     await lost.see('room-create')
     assert.equal(await lost.id('room-resume').count(),0)
   }else{
     await lost.see('room-name-1')
     const reads=lost.events.slice(offset).filter(e=>['state','join'].includes(e.ask.op)&&e.body?.room)
     assert.ok(reads.length>0,'room must be read before retry')
     const own=reads[0].body.room.standings.find(s=>s.seat===lost.seat)
     assert.ok(own.started)
     assert.equal(own.score===null,loss==='request')
     if(loss==='request'&&before){
       await lost.see('room-play')
       assert.equal(await lost.id('room-retry').count(),0)
       await lost.click('room-play')
       if(spelling){
         await lost.see('answer')
         assert.equal(await lost.id('answer').inputValue(),'')
       }else{
         await lost.see('guess')
         assert.ok(await lost.id('guess').innerText()===initial&&initial!==locked,'baseline did not reset')
       }
       assert.equal(lost.ops('finish').length,1)
       await lost.shot('reset')
       for(const x of [a,b])assert.ok(same(x.before,await x.personal()),'friendly changed campaign')
       assert.deepEqual(errors,[])
       console.log(tag,'GAP original answers lost, fresh input available')
       return
     }
     if(loss==='request'){
       stage='resume'
       const action=lost.id('room-resume').or(lost.id('room-retry')).or(lost.id('room-play')).or(lost.id('room-winner'))
       await action.first().waitFor()
       assert.equal(await lost.id('room-play').count(),0,'original answer replaced with a fresh play')
       await lost.shot('reopened')
       if(await lost.id('room-held').count())assert.ok((await lost.id('room-held').innerText()).length>0)
       if(await lost.id('room-resume').count())await lost.click('room-resume')
       await lost.id('room-retry').or(lost.id('room-winner')).first().waitFor()
       if(await lost.id('room-retry').count()){
         await lost.shot('retry')
         await lost.click('room-retry')
       }
     }
     stage='standings'
     await Promise.all([lost,peer].map(result))
     assert.equal(scores.size,2)
     assert.equal(lost.ops('finish').length,loss==='reply'?1:2)
     for(const x of [a,b]){
       assert.equal(x.ops('play').length,1)
       const [score,ms]=scores.get(x.seat)
       const moves=x.ops('finish')[0].ask.moves
       if(spelling){
         assert.ok(same(moves.answers.map(v=>v.text),x.words),'not canonical')
         assert.equal(nobody.score({round,moves,elapsedMs:ms}),score)
       }else{
         const replay=replayScale(x.ticket,moves,ms)
         assert.ok(replay.ok&&replay.score===score,'verdict disagrees with answer')
       }
     }
     await lost.shot('final')
     stage='revisit'
     await enter(lost,via==='recent'?'invite':'recent')
     await result(lost)
     await enter(peer,via)
     await result(peer)
     await lost.click('room-back')
     await lost.see('play-room')
     assert.equal(lost.ops('finish').length,loss==='reply'?1:2)
   }
   assert.equal(peer.ops('finish').length,1)
   for(const x of [a,b]){
     assert.ok(same(x.before,await x.personal()),'friendly changed campaign')
     assert.equal((await x.journal()).length,0,'stale waiting moves')
   }
   assert.deepEqual(errors,[])
   console.log(tag,'PASS',scores.size,'verdicts')
 }catch(e){
   // Playwright diagnostics may include the room code in selectors or URLs.
   console.error(tag,stage,e.name,e.stack?.match(/room-return.mjs:\d+/)?.[0],errors.length)
   process.exitCode=1
 }finally{await Promise.all(contexts.map(c=>c.close()))}
}
for(const engine of engines){
 const b=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 try{for(const name of selected)await run(b,name)}
 finally{await b.close()}
}
