// Two fresh guests, static export only, no calls to the running host's game store.
import {chromium,webkit} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import {isDeepStrictEqual as same} from 'node:util'
import {translate} from '../src/words.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
const root=process.env.SIEGE_ROOT??'.'
function check(ok,label){if(!ok)throw Object.assign(Error(label),{label})}
check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'numeric loopback only')
const source=file=>import(pathToFileURL(resolve(root,file+'.ts')).href)
const {createLocal}=await source('server/local')
const {rng}=await source('packages/game-core/common')
const {chain}=await source('packages/game-core/scale')
const {dealScale}=await source('packages/game-core/scaleRevision')
const {costs,buildings,income,HOUR,DAY,SEASON,targets,inspectHex}=await source('packages/game-core/world')
const dir='.cache/quality/mesa/economy/'+new URL(base).port+(before?'-before/':'/')
await mkdir(dir,{recursive:true})
const epoch=Date.UTC(2026,11,31),key='witlands.journey.2'
let now=epoch,stage='startup',realm
const local=createLocal({now:()=>now,random:rng(7)})
const report={snapshots:[],builds:[],errors:[]},clients=[]
const team=w=>w.crews[0]
async function snapshot(label,x){
 const r=await local.as(x.user)({op:'war.state',as:'traveller'})
 check(r.ok&&r.realm===realm&&r.me.crew===0,label+' membership')
 const w=r.world,c=team(w)
 report.snapshots.push({label,gold:c.gold,fifths:c.fifths,rate:income(w,0),slots:c.buildings,banners:r.me.banners,scouts:r.me.scouts})
 return w
}
async function time(t){
 now=t
 for(const x of clients)await x.p.clock.setFixedTime(new Date(t))
}
async function guest(engine,n){
 const small=n===2,locale=small?'sr':'en',name=engine.name()
 const browser=await engine.launch(),ctx=await browser.newContext({locale,viewport:small?{width:320,height:568}:{width:390,height:844},
   isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),user='00000000-0000-4000-8000-00000000000'+n
 p.setDefaultTimeout(7500)
 const id=t=>p.getByTestId(t),tap=t=>id(t).tap(),see=t=>id(t).waitFor()
 const tr=s=>translate(locale,s),btn=s=>p.getByRole('button',{name:tr(s),exact:true})
 const txt=s=>p.getByText(tr(s),{exact:true}).first()
 const shot=async tag=>{
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
   await p.screenshot({path:dir+name+'-'+tag+'.png'})
 }
 const progress=()=>p.evaluate(k=>{
   const j=JSON.parse(localStorage.getItem(k)),s=j.save
   return {crew:s.crew,xp:s.xp,rounds:s.rounds,role:s.role,owned:s.owned,history:s.history,scouts:j.solo.players.traveller.scouts,
     solo:j.solo.crews[0].buildings,pending:j.unconfirmed?.length??0}
 },key)
 const x={name,browser,p,user,id,tap,see,btn,txt,tr,shot,progress,joins:0,polls:0,finishes:0,scouted:0}
 clients.push(x)
 await p.clock.setFixedTime(new Date(now))
 await p.addInitScript(()=>{if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,sound:false,music:false,reduced:true}))})
 p.on('pageerror',()=>report.errors.push('page'))
 await ctx.routeWebSocket('**/*',s=>{report.errors.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){report.errors.push('origin');return route.abort()}
   if(req.method()==='GET'&&url.pathname!=='/_play')return route.continue()
   if(req.url()!==base+'_play'||req.method()!=='POST'){report.errors.push('route');return route.abort()}
   const ask=req.postDataJSON()
   // Anchor the measurement to the host clock at dispatch. A previous poll
   // can finish after a jump, and a new one can arrive while either browser
   // is still applying setFixedTime. Neither should change which call is first.
   const watch=ask.op==='war.state'&&ask.v!==undefined&&x.hourWatch?.start===now?x.hourWatch:null
   if(watch)x.hourWatch=null
   const {body,status}=await local.call(user,ask)
   if(watch)watch.resolve({body,previous:ask.hour,name})
   if(ask.op==='war.state'&&x.delay)await x.delay.promise
   if(ask.op==='war.build'){
     report.builds.push({name,building:ask.building,ok:body.ok,reason:body.reason,current:body.current?.v})
     if(x.hold)await x.hold.promise
   }else if(!body.ok)report.errors.push(ask.op+' '+body.error)
   if(ask.op==='hello'&&body.user!==user)report.errors.push('guest')
   if(ask.op==='war.join'){
     realm??=body.realm
     if(body.realm!==realm||body.me?.crew!==0)report.errors.push('join')
     x.joins++
   }
   if(ask.op==='war.state'&&body.same)x.polls++
   if(ask.op==='war.attack')x.ticket=body.ticket
   if(ask.op==='round.finish'){x.finish=body;x.finishes++}
   if(ask.op==='war.scout'&&body.ok)x.scouted++
   if(body.world)x.last=body.world
   await route.fulfill({status,json:body})
 })
 x.response=op=>p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op===op)
 const load=async first=>{
   await Promise.all([x.response(x.joins?'war.state':'daily.status'),first?p.goto(base):p.reload()])
   await see('navigation')
   const close=btn('Close replay')
   if(await close.isVisible())await close.tap()
 }
 x.enter=async reload=>{
   if(reload)await load(false)
   await tap('tab-Crew');await tap('crew-live');await see('war-board')
 }
 x.capital=async()=>{
   await tap('tab-Crew');await see('crew-members');await tap('capital');await see('building-market')
 }
 x.choose=k=>tap('building-'+k)
 x.offer=k=>btn('Build · '+costs[k]+' gold')
 x.rate=(gold,rate)=>txt(gold+' gold · +'+rate+' / hour').waitFor()
 stage=name+' join'
 await load(true)
 if(small){
   await p.evaluate(k=>{
     const j=JSON.parse(localStorage.getItem(k))
     j.save.locale='sr';j.save.settings.large=true
     localStorage.setItem(k,JSON.stringify(j))
   },key)
   await load(false)
 }
 await x.enter(false)
 x.initial=await progress()
 return x
}
async function exercise(){
 const a=await guest(chromium,1),b=await guest(webkit,2)
 const start=await snapshot('join',a)
 check(team(start).members.length===2&&team(start).gold===0,'shared guests')
 for(const x of clients){
   stage=x.name+' low funds'
   await x.capital()
   await x.choose('market')
   await x.rate(0,income(start,0))
   const low=x.btn('Costs 84 gold')
   await low.scrollIntoViewIfNeeded()
   check(await low.isDisabled(),'low funds')
   await x.shot('empty')
 }
 stage='attack'
 await a.tap('tab-Map');await a.see('war-board')
 await a.tap('attack');await a.see('drop')
 const t=a.ticket
 check(t?.id==='scale'&&t.kind==='war','opening board')
 const r=dealScale(t),piece=chain[r.piece],steps=(piece.truth-r.start)/piece.step
 for(let i=0;i<Math.min(24,Math.abs(steps));i++)await a.p.keyboard.press(steps>0?'ArrowRight':'ArrowLeft')
 await time(now+4000)
 await a.tap('drop');await a.see('share-war')
 check(a.finish?.war?.captured&&a.finish.war.me.banners===4&&a.finish.war.me.scouts===1,'capture')
 report.capture={score:a.finish.score,target:t.target}
 await a.shot('capture')
 const captured=await snapshot('capture',a)
 stage='scouting'
 await a.tap('overview')
 const hex=captured.tiles.find(v=>!team(captured).visible.includes(v.id)&&!v.water&&!v.protected&&v.owner===null)
 check(hex,'fog target')
 await a.tap('plot-'+hex.id)
 await a.p.locator('[data-testid=plot-'+hex.id+'][aria-pressed=true]').waitFor()
 await a.tap('attack')
 await a.see('score-'+hex.id)
 const scouted=await snapshot('scout',a)
 check(a.scouted===1&&team(scouted).visible.includes(hex.id),'scout')
 await a.shot('scouted')
 await a.capital()
 const rate=income(scouted,0),gold=team(scouted).gold
 await b.rate(gold,rate)
 for(let i=0;i<3&&!team(b.last).visible.includes(hex.id);i++)await b.response('war.state')
 check(team(b.last).visible.includes(hex.id),'scout visibility')
 stage='teammate scout on map'
 await b.tap('tab-Map');await b.see('war-board')
 await b.tap('overview');await b.tap('plot-'+hex.id)
 await b.see('score-'+hex.id)
 check(/5\s*\/\s*5/.test(await b.id('map-banner').innerText()),'teammate banner')
 await b.shot('scouted')
 await b.capital();await b.choose('market')
 await a.choose('market')
 const hours=Math.ceil((costs.market-gold)/rate)
 stage='hourly accrual'
 const measured=performance.now(),polls=clients.map(x=>x.polls)
 const watches=clients.map(x=>x.hourWatch={...Promise.withResolvers(),start:epoch+hours*HOUR})
 await time(epoch+hours*HOUR)
 const timeout=AbortSignal.timeout(15500)
 const balances=await Promise.race([Promise.all(watches.map(w=>w.promise)),new Promise((_,reject)=>
   timeout.addEventListener('abort',()=>reject(Object.assign(Error(),{label:'first hourly poll missing'}))))])
 report.firstPoll=balances.map(({body,previous,name})=>({name,previous,at:body.world?.now,balance:body.world?.crews[0].gold,same:!!body.same}))
 if(!before)for(const {body,previous} of balances){
   check(previous===Math.floor(epoch/HOUR),'first poll uses prior hour')
   check(body.world?.now===now&&body.world.crews[0].gold===gold+hours*rate,'first hourly poll contains the balance')
 }
 const funded=await snapshot('funded',a)
 report.hourly={hours,display:await Promise.all(clients.map(async x=>(await x.id('crew-content').innerText()).split('\n').find(v=>v.includes('/ hour')||v.includes('на сат'))))}
 check(team(funded).gold===gold+hours*rate,'elapsed gold')
 for(const x of clients)await x.shot('elapsed')
 await Promise.all(clients.map(async(x,i)=>{
   await x.offer('market').waitFor({timeout:15500})
   report.hourly[x.name]={ms:Math.round(performance.now()-measured),unchanged:x.polls-polls[i]}
 }))
 await construction(a,b,funded)
}
async function construction(a,b,funded){
 const built=x=>x.btn('Built').waitFor()
 const funds=team(funded).gold
 const saved=await Promise.all(clients.map(x=>x.progress()))
 check(saved[0].rounds===1&&saved[0].history[0].mode==='war'&&saved[0].scouts===1&&same(saved[1],b.initial),'capture ownership')
 check(a.finishes===1&&!b.finishes&&saved[0].xp===70&&saved[0].pending===0,'single reward')
 stage='market contention'
 for(const x of clients)await x.shot('funded')
 // Freeze only the delivery of the first success and the second player's board polls.
 // Both clients continue to use the original offer. The real engine decides both requests.
 b.delay=Promise.withResolvers()
 a.hold=Promise.withResolvers()
 const first=a.p.waitForRequest(r=>r.url()===base+'_play'&&r.postDataJSON().op==='war.build')
 const send=a.offer('market')
 const box=await send.boundingBox()
 await send.tap()
 await first
 await a.p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
 const second=b.response('war.build')
 await b.offer('market').tap()
 await second
 a.hold.resolve()
 await built(a)
 const notice=before?'network-notice':'build-notice'
 await b.see(notice)
 const oldOffer=b.offer('market')
 report.stale={message:(await b.id(notice).innerText()).trim(),offer:await oldOffer.isVisible()&&await oldOffer.isEnabled()}
 if(before)check(report.stale.offer&&report.stale.message.includes('Invalid slot'),'reproduce stale offer')
 else{
   check(report.builds[1]?.current!==undefined,'rejection carries a board')
   check(!report.stale.offer&&report.stale.message.includes(b.tr('Your crew already built this.')),'localized built notice')
   await built(b)
   await b.rate(funds-costs.market,income(funded,0)*1.2)
   check(await b.btn('Built').isDisabled(),'no repeat purchase while polls are blocked')
   const nav=await b.btn('Back').boundingBox(), msg=await b.id(notice).boundingBox()
   check(nav&&msg&&msg.y>=nav.y+nav.height&&msg.y+msg.height<=568-60,'notice leaves back and tabs clear')
   await b.btn('Back').tap({trial:true})
   await b.id(notice).tap({trial:true})
 }
 await b.shot('rejected')
 b.delay.resolve()
 if(!before)await b.id(notice).tap()
 b.delay=null
 await built(b)
 const market=await snapshot('market',b)
 check(report.builds.length===2&&report.builds[0].ok&&!report.builds[1].ok,'duplicate debit')
 check(same(team(market).buildings,['market'])&&team(market).gold===funds-costs.market,'market ledger')
 const rate=income(market,0)
 check(rate===income(funded,0)*1.2,'market bonus')
 for(const x of clients){
   await x.rate(funds-costs.market,rate)
   if(await x.id('network-notice').isVisible())await x.tap('network-notice')
   await x.shot('market')
 }
 stage='overnight income'
 await time(epoch+DAY)
 const day=await snapshot('next day',b)
 const fifths=5*team(market).gold+Math.round(5*rate)*(24-report.hourly.hours)
 check(team(day).gold*5+team(day).fifths===fifths,'market carry')
 for(const x of clients)await x.rate(team(day).gold,rate)
 stage='watchtower'
 const buy=async(x,k)=>{
   await x.choose(k)
   await x.offer(k).tap()
   await built(x)
 }
 await buy(b,'watchtower')
 await a.choose('watchtower');await built(a)
 const tower=await snapshot('watchtower',a)
 check(team(tower).gold===team(day).gold-costs.watchtower,'tower price')
 const previews=w=>w.tiles.filter(t=>!team(w).visible.includes(t.id)&&inspectHex(w,0,t.id).score!==null)
 report.previews=[previews(day).length,previews(tower).length]
 check(report.previews[0]===0&&report.previews[1]>0,'tower effect')
 stage='road'
 await buy(a,'road')
 await b.choose('road');await built(b)
 const road=await snapshot('road',b)
 check(team(road).gold===team(tower).gold-costs.road,'road price')
 const unlocked=targets(road,'traveller').filter(i=>!targets(tower,'traveller').includes(i))
 report.newTargets=unlocked.length
 check(unlocked.length>0,'road effect')
 const hex=unlocked.find(i=>previews(tower).some(t=>t.id===i))
 check(hex!==undefined,'overlap')
 const score=inspectHex(road,0,hex).score
 report.roadPreview=score
 for(const x of clients){
   await x.tap('tab-Map')
   await x.tap('overview');await x.tap('plot-'+hex)
   await x.see(before?'road-attack':'earn-scout')
   await x.p.getByText('> '+score,{exact:true}).waitFor()
   if(!before){
     await x.btn('Road attack · 1 banner').tap({trial:true})
     await x.btn('Earn a scout').tap({trial:true})
   }
   await x.shot('road')
 }
 if(!before){
   stage='road ticket'
   const response=a.response('war.attack')
   await a.tap('attack')
   await response
   check(a.ticket?.kind==='war'&&a.ticket.hex===hex&&a.ticket.target===score&&a.ticket.id===inspectHex(road,0,hex).game,'road ticket')
   const after=await snapshot('issued road',a)
   check(after.players.traveller.banners===5&&after.players.traveller.scouts===0,'opening a road offer does not settle')
   check(same(await a.progress(),saved[0]),'unsubmitted road round has no personal reward')
   report.roadTicket={game:a.ticket.id,target:a.ticket.target}
 }
 stage='slot limit and reload'
 await time(epoch+2*DAY)
 const full=await snapshot('full',a)
 check(team(full).gold>Math.max(...Object.values(costs)),'full capacity funds')
 for(const x of clients){
   stage=x.name+' cap'
   await x.enter(true);await x.capital()
   await x.rate(team(full).gold,rate)
   for(const k of buildings){
     await x.choose(k)
     const button=x.btn(team(full).buildings.includes(k)?'Built':'All slots full')
     await button.waitFor()
     check(await button.isDisabled(),'slot disabled')
   }
   await x.shot('full')
 }
 check(report.builds.length===4&&report.builds.filter(v=>v.ok).length===3,'writes')
 stage='realm rollover'
 await time(epoch+SEASON)
 const reset=await snapshot('reset',a)
 check(reset.start===now&&!team(reset).gold&&!team(reset).buildings.length&&team(reset).members.length===2,'reset state')
 for(const [i,x] of clients.entries()){
   stage=x.name+' reset'
   await x.rate(0,income(reset,0))
   await x.btn('Costs 96 gold').waitFor()
   await x.shot('reset')
   const j=await x.progress()
   check(x.joins===1&&same(j,saved[i]),'local save or membership drift')
 }
 report.progressStable=true
 report.personal=clients.map((x,i)=>({name:x.name,rounds:saved[i].rounds,xp:saved[i].xp,scouts:saved[i].scouts}))
}
try{await exercise();check(!report.errors.length,'wire or UI errors');report.pass=true}
catch(e){
 report.failure={stage,reason:e.label??e.name,line:e.stack?.match(/crew-economy-play.mjs:\d+/)?.[0]}
 for(const x of clients)await x.shot('failure').catch(()=>{})
 process.exitCode=1
}finally{
 for(const x of clients){x.delay?.resolve();x.hold?.resolve();await x.browser.close()}
 const data=JSON.stringify(report)
 await writeFile(dir+'summary.json',JSON.stringify(report,null,2))
 console.log(data)
}
