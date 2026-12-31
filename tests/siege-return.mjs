// Public local Siege only. Real guest cookies stay inside disposable Playwright contexts.
import {chromium,webkit,request} from 'playwright'
import {isDeepStrictEqual as same} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFile,mkdir} from 'node:fs/promises'
import {gradeFlash,neighbors,siegeOutcome} from '../packages/game-core/siege.ts'
const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
const check=(ok,label)=>{if(!ok)throw Object.assign(Error(label),{safe:label})}
check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'numeric loopback only')
const twice=process.argv.includes('--retry-result')
const lost=twice||process.argv.includes('--lost-result'),strict=process.argv.includes('--strict')
const dir='.cache/quality/mesa/siege/'+new URL(base).port+'/'+(twice?'retry':lost?'lost':'normal')+'/'
await mkdir(dir,{recursive:true})
let stage='startup',mid,latest,closed=false
const browsers=[],peers=[],ui=[],events=new Map(),errors=[]
const report={seats:0,accepted:0,duplicateRejected:0,uiMoves:0,late:0}
function track(x,m){
 if(!m)return
 mid??=m.id
 x.seat??=m.seat
 if(m.id!==mid||m.seat!==x.seat||m.size!==5||m.state.seed!==0||m.bots.length||m.crews)errors.push('seat, match or queue changed')
 for(const e of m.state.events){
   if(events.has(e.id)&&!same(events.get(e.id),e))errors.push('changed event')
   events.set(e.id,e)
 }
 if(!latest||m.v>latest.v||m.v===latest.v&&m.state.at>=latest.state.at)latest=m
 x.m=m
}
async function call(x,op,args={}){
 const res=await x.api.post(base+'_play',{headers:{Origin:base.slice(0,-1)},data:{op,...args},maxRedirects:0,timeout:8000})
 const r=await res.json()
 await res.dispose()
 check(r.ok,'local '+op+' failed')
 track(x,r.match)
 return r
}
async function scripted(){
 const api=await request.newContext()
 const x={api}
 peers.push(x)
 const res=await api.get(base,{maxRedirects:0})
 check(res.ok(),'local page')
 await res.dispose()
 const hello=await call(x,'hello')
 check(!hello.siege,'new guest')
 x.user=hello.user
 await call(x,'siege.join',{size:5,bots:false,crew:false})
 return x
}
async function page(engine,small){
 const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader']}:{})
 browsers.push(browser)
 const ctx=await browser.newContext({locale:small?'sr-RS':'en-US',viewport:small?{width:320,height:568}:{width:390,height:844},
   serviceWorkers:'block',hasTouch:true,isMobile:true,reducedMotion:'reduce'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(10000)
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),see=k=>id(k).waitFor()
 const x={p,id,tap,see,api:ctx.request,moves:[],joins:0,ack:0,small}
 ui.push(x)
 x.shot=async name=>p.screenshot({path:dir+engine.name()+'-'+name+'.png'})
 x.progress=()=>p.evaluate(()=>{
   const j=JSON.parse(localStorage.getItem('witlands.journey.2')),s=j.save
   return [s.xp,s.rounds,s.history,s.stats,s.scouts,j.solo.players.traveller.scouts,s.owned,s.heroSkins,s.role,s.skin,
     s.crew,s.bridge,s.realmOutfit,s.stationOutfit,s.ridgeOutfit,s.keepsakes,j.lastSettlement,j.unconfirmed,j.solo.flags]
 })
 await ctx.addInitScript(compact=>localStorage.setItem('witlands.save.1',JSON.stringify({
   captured:true,large:compact,reduced:true,sound:false,music:false,calm:false
 })),small)
 p.on('pageerror',()=>errors.push('page error'))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin+'/'!==base){errors.push('external');return route.abort()}
   if(req.method()==='GET')return route.continue()
   if(u.pathname!=='/_play'){errors.push('unexpected endpoint');return route.abort()}
   const op=req.postDataJSON().op
   if(!['hello','look.set','daily.status','sync','siege.join','siege.move','siege.state','siege.leave'].includes(op)){
     errors.push('unexpected action');return route.abort()
   }
   try{
     const response=await route.fetch({maxRedirects:0,maxRetries:0})
     const r=await response.json()
     if(!r.ok)errors.push('host error '+op)
     if(op==='hello'){
       if(x.user&&x.user!==r.user)errors.push('identity drift')
       x.user=r.user;x.resume=r.siege;x.review=r.siegeResult
     }
     if(op==='siege.join')x.joins++
     if(op==='siege.leave'){
       if(!x.continued||!x.m?.state.ended||req.postDataJSON().match!==x.m.id)errors.push('premature or unrelated acknowledgement')
       x.ack++
     }
     track(x,r.match)
     if(op==='siege.move'){
       x.moves.push(r.accepted)
       if(x.drop&&r.accepted){x.drop=false;x.dropped=true;return route.abort('connectionreset')}
     }
     if(op==='siege.state'&&r.match){
       if(x.dropEnd&&r.match.status==='done'){
         x.endedLost=true
         if(x.reopening)x.reviewLost=true
         return route.abort('connectionreset')
       }
       if(x.hold&&r.match.status==='live'){
         const gate=x.hold
         x.hold=null
         gate.ready(r.match)
         await gate.wait
         report.late++
       }
     }
     await route.fulfill({response})
   }catch{
     if(!closed&&!x.navigating)errors.push('interception')
     await route.abort().catch(()=>{})
   }
 })
 x.lobby=async initial=>{
   x.navigating=true
   await (initial?p.goto(base):p.reload())
   x.navigating=false
   await tap('tab-Crew')
   await see('crew-live')
   await p.getByRole('button',{name:small?/Опсада/:/Siege/i}).first().tap()
   await see('siege-lobby')
 }
 await x.lobby(true)
 await see('live-5')
 x.initial=await x.progress()
 check(await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings.large)===small,'text size')
 await tap('live-5')
 await tap('live-join')
 await see('live-cast')
 return x
}
function line(path){
 if(path.length===9)return []
 for(let i=0;i<9;i++)if(!path.includes(i)&&neighbors(path.at(-1),i)){
   const rest=line([...path,i])
   if(rest)return [i,...rest]
 }
}
function solution(f){
 if(f.kind==='line')return line(f.path)
 if(f.kind==='perfect')return 0
 if(f.kind==='touchdown'||f.kind==='lockpick')return f.target
 const opts=f.kind==='scale'?f.cm:Array.from({length:f.words?.length??2},(_,i)=>i)
 return opts.find(n=>gradeFlash(f,n,500))
}
async function playUI(x){
 const r=x.m.state.players[x.seat].round
 check(r,'missing active flash')
 const f=r.flash,n=solution(f)
 await x.see('flash-'+f.kind)
 await delay(190)
 if(f.kind==='line'){for(const i of n)await x.tap('cell-'+i)}
 else if(f.words)await x.tap('word-'+n)
 else if(f.kind==='top')await x.tap('bigger-'+n)
 else await x.tap('submit')
 await x.see('choice-light')
}
async function wave(turn){
 const current=await Promise.all(peers.map(x=>call(x,'siege.state',{match:mid})))
 if(latest.status==='done')return
 const wait=Math.max(...current.map(r=>r.match.state.players[r.match.seat].readyAt-r.match.state.at))
 if(wait>0)await delay(wait+40)
 const moves=peers.map(x=>({type:'choose',action:x.seat<5?'heavy':'light',seq:turn*2}))
 const send=(x,move)=>call(x,'siege.move',{match:mid,move})
 const chosen=await Promise.all(peers.map((x,i)=>send(x,moves[i])))
 for(const r of chosen)check(r.accepted,'choose rejected')
 report.accepted+=chosen.length
 const dup=await send(peers[0],moves[0])
 check(!dup.accepted,'duplicate choose')
 report.duplicateRejected++
 const flashes=chosen.map(r=>r.match.state.players[r.match.seat].round.flash)
 await delay(flashes.some(f=>f.kind==='perfect')?1970:400)
 const answers=flashes.map((f,i)=>({type:'answer',seq:moves[i].seq+1,value:solution(f)}))
 const done=await Promise.all(peers.map((x,i)=>send(x,answers[i])))
 for(const r of done){
   if(r.accepted)report.accepted++
   else check(r.match.status==='done','answer rejected')
 }
 const repeat=await send(peers[0],answers[0])
 check(!repeat.accepted,'duplicate answer')
 report.duplicateRejected++
}
async function exercise(){
 stage='join'
 const a=await page(chromium,false)
 check(a.m.humans===1,'queue already occupied')
 const b=await page(webkit,true)
 await b.shot('lobby')
 check(a.m.id===b.m.id&&b.m.humans===2,'different lobby')
 const firstPeer=await scripted()
 const firstCount=firstPeer.m.humans,firstSeat=firstPeer.seat
 const again=await call(firstPeer,'siege.join',{size:5,bots:false,crew:false})
 check(again.match.humans===firstCount&&again.match.seat===firstSeat,'duplicate seat')
 for(let i=1;i<8;i++)await scripted()
 const all=[...ui,...peers]
 check(new Set(all.map(x=>x.user)).size===10,'guest separation')
 report.seats=new Set(all.map(x=>x.seat)).size
 check(report.seats===10&&latest.humans===10&&latest.status==='live','seating')
 check(a.seat===0&&b.seat===5,'opposing sides')
 stage='start'
 await Promise.all(ui.map(x=>x.see('choice-heavy')))
 for(const x of ui){
   const box=await x.id('choice-heavy').boundingBox()
   check(box.height>=44&&box.y+box.height<=x.p.viewportSize().height+1,'clipped action')
   const team=x.seat===0?0:1
   check((await x.id('team-'+team).innerText())===(x.small?'Ти':'You'),'wrong side')
   check((await x.id('live-roster').innerText()).includes('10'),'wrong player count')
   await x.shot('start')
 }
 stage='reload and dropped move'
 b.drop=true
 await Promise.all(ui.map(x=>x.tap('choice-heavy')))
 await b.see('live-retry')
 check(b.dropped,'no dropped move')
 const reload=async()=>{
   await a.p.locator('[data-testid^=flash-]').waitFor()
   const first=a.m.state.players[a.seat].round
   const start=performance.now()
   await a.lobby(false)
   await a.see('live-resume')
   check(a.resume===mid,'missing live seat')
   await a.tap('live-resume')
   await a.see('siege')
   report.reloadMs=Math.round(performance.now()-start)
   const restored=a.m.state.players[a.seat]
   if(restored.round){
     check(same(first,restored.round),'changed prompt')
     report.sameFlash=true
     await a.shot('resume')
     await playUI(a)
   }else{
     report.sameFlash=false
     check(restored.seq===2&&a.m.state.at>=first.expires,'lost live prompt')
   }
 }
 const recover=async()=>{
   await b.shot('offline')
   await b.tap('live-retry')
   await b.p.locator('[data-testid^=flash-]').waitFor()
   await b.shot('resume')
   await playUI(b)
 }
 await Promise.all([reload(),recover(),wave(0)])
 check(b.moves.length===2&&b.moves.every(Boolean),'move replayed')
 stage='delayed state'
 // Withhold an actual poll response while the seat makes a newer choice.
 await a.p.locator('[data-testid="choice-heavy"]:not([aria-disabled="true"])').waitFor()
 const gate = Promise.withResolvers(),pending=Promise.withResolvers()
 a.hold={ready:pending.resolve,wait:gate.promise}
 const timeout=AbortSignal.timeout(7500)
 const old=await Promise.race([pending.promise,new Promise((_,reject)=>timeout.addEventListener('abort',()=>reject(Error('poll'))))])
 try{
   await a.tap('choice-heavy')
   await a.p.locator('[data-testid^=flash-]').waitFor()
   check(a.m.v>old.v,'newer snapshot')
 }finally{gate.resolve()}
 await delay(240)
 check(report.late===1,'missing delayed poll')
 check(same(await b.progress(),b.initial)&&same(await a.progress(),a.initial),'mid-game progress drift')
 check(a.moves.length===(report.sameFlash?3:2),'unexpected choice count')
 await a.shot('late')
 await playUI(a)
 if(lost)b.dropEnd=true
 stage='volley'
 for(let turn=1;turn<16&&latest.status!=='done';turn++)await wave(turn)
 check(latest.status==='done'&&latest.state.ended,'no verdict')
 stage='result'
 const end=latest.state
 report.hp=end.hp
 report.matchMs=end.at
 report.events=events.size
 const hp=[100,100],counts=Array(10).fill(0)
 for(let i=1;i<=events.size;i++){
   const e=events.get(i)
   check(e,'event gap')
   hp[e.target]-=e.damage
   counts[e.seat]++
 }
 check(same(hp,end.hp)&&counts.every(n=>n>0),'event accounting')
 check(latest.state.events.at(-1)?.id===counts.reduce((n,c)=>n+c,0),'missing last event')
 report.turns=counts
 async function result(x){
   await x.see('live-result')
   if(x.reopening)report.recoveryMs=Date.now()-x.requested
   const title=await x.id('live-result-title').innerText()
   const verdict=siegeOutcome(end,x.seat)
   const phrases=x===a?['Victory','Draw','Wall fell']:['Победа','Нерешено','Зид је пао']
   check(await x.p.locator('[data-testid^=live-face-]').count()===10,'missing player face')
   check(title===phrases[{win:0,draw:1,loss:2}[verdict]],'title')
   const score=x===a?hp:[...hp].reverse()
   check((await x.id('live-result').innerText()).includes(score.join(' : ')),'wall score')
   await x.shot('result')
   x.continued=true
   await x.tap('live-continue')
   await x.see('live-5')
 }
 async function lose(){
   await b.see('live-retry')
   check(b.endedLost,'lost final response')
   await b.shot('lost-final')
   await b.lobby(false)
   await b.id('live-resume').or(b.id('live-5')).first().waitFor()
   report.canRecoverResult=!!await b.id('live-resume').count()
   await b.shot('after-loss')
   report.lobbyShowsVerdict=/Победа|Зид је пао|Нерешено/.test(await b.id('siege-lobby').innerText())
   if(report.canRecoverResult){
     check(/Резултат битке/.test(await b.id('live-resume').innerText()),'review label')
     await b.see('live-5')
     b.reopening=true
     check(b.review===mid&&b.resume===null,'receipt was not a completed seat')
     b.dropEnd=twice
     b.requested=Date.now()
     await b.tap('live-resume')
     if(twice){
       await b.see('live-retry')
       check(b.reviewLost&&!b.ack,'failed to exercise a second outage before Continue')
       b.dropEnd=false
       b.requested=Date.now()
       await b.tap('live-retry')
     }
     await result(b)
   }
   // Use the original guest context to distinguish lost UI access from lost server state.
   const read=await call(b,'siege.state',{match:mid})
   report.serverVerdict=read.match.outcome
   check(read.match.status==='done'&&read.match.outcome===siegeOutcome(end,b.seat),'missing retained result')
 }
 await Promise.all([result(a),lost?lose():result(b)])
 stage='verdict replay'
 for(let i=0;i<2;i++)for(const x of all){
   const {match}=await call(x,'siege.state',{match:mid})
   check(match.status==='done'&&same(match.state,end)&&match.outcome===siegeOutcome(end,x.seat),'inconsistent verdict')
 }
 for(const x of ui){
   check(same(await x.progress(),x.initial),'progress drift')
   await x.lobby(false)
   await x.see('live-5')
   check(!x.resume&&x.joins===1&&same(await x.progress(),x.initial),'reload drift')
   if(strict)check(x.ack===1&&!x.review&&await x.id('live-resume').count()===0,'acknowledgement missing or not cleared')
   check(x.moves.every(Boolean),'rejected UI action')
   report.uiMoves+=x.moves.length
 }
 check(errors.length===0,errors[0])
 check(report.late===1,'late response missing')
 report.progressStable=true
 if(lost&&strict)check(report.canRecoverResult,'no result after reload')
}
try{await exercise();report.pass=true}
catch(e){
 report.failure={stage,reason:e.safe??e.name,line:e.stack?.match(/siege-return.mjs:\d+/)?.[0],errors}
 process.exitCode=1
}finally{
 closed=true
 await Promise.allSettled([...browsers.map(b=>b.close()),...peers.map(x=>x.api.dispose())])
 console.log(report)
 await writeFile(dir+'summary.json',JSON.stringify(report,null,2))
}
