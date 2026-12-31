// Private in-process engine. No game POSTs reach the static host.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as same} from 'node:util'
import {translate} from '../src/words.ts'

const hostOnly=process.argv.includes('--host-only')
const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
const root=process.env.SIEGE_ROOT??'.'
function check(ok,label){if(!ok)throw Object.assign(Error(label),{label})}
check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'numeric loopback only')
const source=file=>import(pathToFileURL(resolve(root,file+'.ts')).href)
const {createLocal}=await source('server/local')
const {rng}=await source('packages/game-core/common')
const {costs,income,HOUR,DAY,SEASON,targets}=await source('packages/game-core/world')
const {lightOffer,fairGoal}=await source('packages/game-core/lanterns')
const dir='.cache/quality/mesa/fair-play/'+(hostOnly?'host':new URL(base).port)+'/'
await mkdir(dir,{recursive:true})
const epoch=Date.UTC(2026,11,31),key='witlands.journey.2',alias='traveller'
const users=[1,2].map(n=>'00000000-0000-4000-8000-00000000000'+n)
const join={op:'war.join',crew:0,as:alias}
const state={op:'war.state',as:alias}
const plan=['watchtower','road','harbor']
const stages=[0,1,2,2,3,4,4,5] // Two players in twenty seats.
const report={hostOnly,host:[],ui:[],errors:[]}
let step='fixture'
function fixture(){
 let now=epoch
 const local=createLocal({now:()=>now,random:rng(7)})
 const ask=(i,body)=>local.as(users[i])(body)
 const read=i=>ask(i,state)
 const pair=()=>Promise.all([read(0),read(1)])
 const time=t=>{check(t>=now,'clock reversed');now=t}
 return {ask,read,pair,time,local,get now(){return now}}
}
function masked(r){
 return r?.world&&!('lanterns' in r.world)&&Object.values(r.world.players).every(p=>!('litDay' in p))
   &&same(Object.keys(r.fair??{}).sort(),['lit','stage'])&&typeof r.fair.lit==='boolean'
}
const charge=(r,i)=>({op:'war.light',owner:users[i],realm:r.realm,as:alias,...lightOffer(r.world,0)})
const gold=r=>r.world.crews[0].gold
// A light may alter the crew's gold, the viewer's daily status and the stage only.
function unchanged(a,b,spent){
 const w=structuredClone(a.world)
 w.crews[0].gold-=spent
 check(same(w,b.world)&&same(a.me,b.me)&&same(targets(w,alias),targets(b.world,alias))&&income(w,0)===income(b.world,0),'world or combat drift')
}
function views(pair,count,lit){
 for(const [i,r] of pair.entries()){
   check(r.ok&&masked(r)&&r.me.id===alias&&r.me.crew===0,'private view')
   check(same(r.fair,{stage:stages[count],lit:lit[i]}),'wrong stage or daily status')
 }
 check(pair[0].realm===pair[1].realm&&gold(pair[0])===gold(pair[1]),'different ledger')
}
async function enter(f){
 for(const i of [0,1]){
   const hello=await f.ask(i,{op:'hello'})
   check(hello.ok&&hello.user===users[i],'guest mismatch')
   const r=await f.ask(i,join)
   check(r.ok&&r.me.crew===0,'join')
 }
 const rs=await f.pair()
 views(rs,0,[false,false])
 const w=rs[0].world
 check(fairGoal(2,w.crews.length*w.limit)===7&&w.crews[0].members.length===2,'two seats')
}
async function host(){
 const f=fixture()
 await enter(f)
 const deny=async(i,cmd,why)=>{
   const prior=await f.read(i),r=await f.ask(i,cmd),after=await f.read(i)
   check(!r.ok&&(!why||r.reason===why)&&prior.v===after.v&&same(prior.fair,after.fair),'rejection')
   if(r.current)check(masked(r.current)&&same(r.current.fair,prior.fair),'refusal leak')
   unchanged(prior,after,0)
 }
 f.time(epoch+DAY)
 for(const [i,building] of plan.entries()){
   step='host '+building
   const r=await f.read(0)
   await deny(0,charge(r,0),'Build three first')
   const built=await f.ask(0,{op:'war.build',as:alias,building,region:'scale'})
   check(built.ok&&gold(built)===gold(r)-costs[building]&&built.world.crews[0].buildings.length===i+1,'construction')
 }
 const low=await f.read(0)
 check(gold(low)===24,'low balance')
 await deny(0,charge(low,0),'Insufficient gold')
 f.time(epoch+36*HOUR)
 const first=charge(await f.read(0),0)
 step='offer guards'
 await deny(1,first)
 await deny(0,{...first,cost:49})
 await deny(0,{...first,crew:1},'Offer expired')
 await deny(0,{...first,realm:'different'},'Offer expired')
 for(let k=1;k<=7;k++){
   step='host light '+k
   const seat=(k-1)%2
   if(k%2===1&&k>1)f.time(epoch+Math.ceil(k/2)*DAY+12*HOUR)
   if(k===3)await deny(0,first,'Offer expired')
   const prior=await f.pair()
   views(prior,k-1,[seat===1,false])
   const cmd=charge(prior[seat],seat)
   if(k===1){
     const race=await Promise.all([f.ask(0,cmd),f.ask(0,cmd)])
     check(race.some(r=>r.ok)&&race.every(r=>r.ok||r.error==='conflict'),'concurrent light')
     report.race=race.map(r=>r.ok?'ok':r.error)
   }else check((await f.ask(seat,cmd)).ok,'charge')
   const after=await f.pair()
   views(after,k,[true,seat===1])
   for(const i of [0,1])unchanged(prior[i],after[i],50)
   const retry=await f.ask(seat,cmd)
   check(retry.ok&&retry.v===after[seat].v&&retry.fair.lit,'same-day repeat')
   unchanged(after[seat],retry,0)
   if(k===1){
     check((await f.ask(0,{op:'war.leave'})).ok,'leave')
     const back=await f.ask(0,join)
     check(back.ok&&back.realm===first.realm&&back.fair.lit,'rejoin lost turn')
     const replay=await f.ask(0,cmd)
     check(replay.ok&&replay.v===back.v&&gold(replay)===gold(after[0]),'rejoin recharged')
     views(await f.pair(),1,[true,false])
   }
   report.host.push([k,after[0].fair.stage,gold(prior[0]),gold(after[0])])
 }
 step='complete and reset'
 await deny(1,charge(await f.read(1),1),'Fair complete')
 f.time(epoch+5*DAY)
 views(await f.pair(),7,[false,false])
 await deny(0,charge(await f.read(0),0),'Fair complete')
 f.time(epoch+SEASON)
 const reset=await f.pair()
 views(reset,0,[false,false])
 check(gold(reset[0])===0&&!reset[0].world.crews[0].buildings.length,'reset')
 await deny(0,first,'Offer expired')
 report.hostDebit=350
 // Both players can afford the same last light when they review. Only one debit fits.
 step='competing confirmations'
 const race=fixture()
 await enter(race)
 race.time(epoch+28*HOUR)
 for(const building of plan)check((await race.ask(0,{op:'war.build',as:alias,building,region:'scale'})).ok,'race setup')
 const prior=await race.pair()
 check(gold(prior[0])===52,'race funds')
 const replies=await Promise.all(prior.map((r,i)=>race.ask(i,charge(r,i))))
 const final=await race.pair()
 check(replies.filter(r=>r.ok).length===1,'competing confirmations charged twice')
 const blocked=replies.findIndex(r=>!r.ok)
 check(replies[blocked].error==='conflict'||replies[blocked].reason==='Insufficient gold','unexpected refusal')
 views(final,1,replies.map(r=>r.ok))

 {
   const r=await race.ask(blocked,charge(prior[blocked],blocked))
   check(!r.ok&&r.reason==='Insufficient gold'&&masked(r.current)&&gold(r.current)===2&&!r.current.fair.lit,'losing offer receipt')
 }
 for(const i of [0,1])unchanged(prior[i],final[i],50)
 report.lastPurse={before:52,after:gold(final[0]),accepted:1}
 report.hostChecks=['three buildings','low gold','owner','crew','realm','cost','day','duplicate','leave and rejoin','masked teammate','complete','season reset','competing confirmations']
}
async function guest(f,engine,i,clients){
 const name=engine.name(),small=engine===webkit,locale=small?'sr':'en'
 const browser=await engine.launch()
 const x={name,browser,i,joins:0,lights:0,builds:0,armed:false,seen:false}
 clients.push(x)
 const ctx=await browser.newContext({locale,viewport:small?{width:320,height:568}:{width:390,height:844},
   hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(8500)
 await p.clock.setFixedTime(new Date(f.now))
 await p.addInitScript(()=>{
   if(!localStorage.getItem('witlands.journey.2'))
     localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,sound:false,music:false,reduced:true}))
 })
 p.on('pageerror',()=>report.errors.push(name+' page error'))
 await ctx.routeWebSocket('**/*',s=>{report.errors.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){report.errors.push('outside origin');return route.abort()}
   if(req.method()==='GET'&&url.pathname!=='/_play')return route.continue()
   if(req.url()!==base+'_play'||req.method()!=='POST'){report.errors.push('route');return route.abort()}
   const cmd=req.postDataJSON()
   if(cmd.op==='war.light'){
     if(!x.armed||cmd.realm!==x.realm||cmd.owner!==users[i]||cmd.crew!==0||
       cmd.day!==Math.floor(f.now/DAY)||cmd.cost!==50)report.errors.push(name+' unapproved light')
     x.armed=false
     x.lights++
   }
   const {body,status}=await f.local.call(users[i],cmd)
   if(!body.ok)report.errors.push(name+' '+cmd.op+' '+body.error)
   if(cmd.op==='hello'){
     if(body.user!==users[i])report.errors.push('identity changed')
     x.seen=true
   }
   if(cmd.op==='war.join'){
     if(!x.seen||body.me?.crew!==0)report.errors.push('guest join')
     x.realm=body.realm
     x.joins++
   }
   if(cmd.op==='war.build')x.builds++
   if(body.world&&body.realm){
     if(!masked(body)||body.realm!==x.realm)report.errors.push('realm view')
   }
   if(cmd.op==='war.light'&&x.drop){
     x.drop=false
     if(!body.ok||status!==200||!body.fair?.lit)report.errors.push('missing host acceptance')
     await route.abort('connectionreset')
     x.lost.resolve()
     return
   }
   await route.fulfill({status,json:body})
 })
 const id=t=>p.getByTestId(t)
 async function action(t,run){
   try{return await run()}catch(e){
     await p.screenshot({path:dir+name+'-stalled.png'}).catch(()=>{})
     throw Object.assign(e,{label:name+' '+t+' '+e.name})
   }
 }
 const tap=t=>action('tap '+t,()=>id(t).tap()),see=t=>action('see '+t,()=>id(t).waitFor())
 const button=s=>p.getByRole('button',{name:translate(locale,s),exact:true})
 const actionable=async t=>await id(t).isVisible()&&await id(t).isEnabled()
 const shot=async tag=>{
   await p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(im=>im.decode().catch(()=>null)))
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   })
   await p.screenshot({path:dir+name+'-'+tag+'.png'})
 }
 const progress=()=>p.evaluate(k=>{
   const j=JSON.parse(localStorage.getItem(k)),s=j.save
   return [s.crew,s.xp,s.rounds,s.history,s.stats,s.owned,s.role,s.skin,s.scouts,j.unconfirmed,
     j.solo.crews[0].buildings,j.solo.lanterns,j.solo.players.traveller.litDay]
 },key)
 const load=async first=>{
   const op=x.joins?'war.state':'daily.status'
   await Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op===op),first?p.goto(base):p.reload()])
   await see('navigation')
   const close=button('Close replay')
   if(await close.isVisible())await close.tap()
 }
 async function enterCapital(reload=false){
   if(reload)await load(false)
   await tap('tab-Crew');await tap('crew-live');await see('war-board')
   await tap('tab-Crew');await see('crew-members');await tap('capital');await see('building-market')
 }
 async function open(){
   await tap('fair-open')
   await see('fair-back')
 }
 async function scene(count,lit,tag){
   const stage='fair-stage-'+stages[count]
   await see(stage)
   if(count<7)await id('fair-lit').waitFor({state:lit?'visible':'hidden'})
   if(lit||count>=7)check(!await actionable('fair-review'),'repeat offered')
   else {
     await see('fair-review')
     await p.waitForFunction(()=>!document.querySelector('[data-testid=fair-review]')?.closest('[aria-disabled=true]'))
   }
   const box=await id(stage).boundingBox()
   check(box&&box.width>0&&box.height>0&&box.x>=-1&&box.x+box.width<=p.viewportSize().width+1,'stage clipped horizontally')
   if(tag)await shot(tag)
 }
 async function review(){
   await tap('fair-review')
   await see('fair-cancel');await see('fair-confirm')
   await p.waitForFunction(()=>document.querySelector('[data-testid=fair-confirm]')?.getAttribute('aria-disabled')!=='true')
   check((await p.locator('body').innerText()).includes('50'),'missing cost')
 }
 async function confirm(drop){
   if(drop){x.drop=true;x.lost=Promise.withResolvers()}
   x.armed=true
   const response=drop?null:p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='war.light')
   await tap('fair-confirm')
   if(drop){
     const timeout=AbortSignal.timeout(8500)
     await Promise.race([x.lost.promise,new Promise((_,fail)=>timeout.addEventListener('abort',()=>fail(Error('delivery'))))])
     await enterCapital(true)
     await open()
   }else await response
   check(!x.armed,'missing confirmation')
 }
 Object.assign(x,{p,id,tap,see,shot,progress,button,enterCapital,open,review,confirm,scene,actionable})
 step=name+' join'
 await load(true)
 if(small){
   await p.evaluate(k=>{
     const j=JSON.parse(localStorage.getItem(k))
     j.save.locale='sr';j.save.settings.large=true
     localStorage.setItem(k,JSON.stringify(j))
   },key)
   await load(false)
 }
 x.initial=await progress()
 await enterCapital()
 return x
}

async function browserRun(){
 const f=fixture(),clients=[]
 const time=async t=>{
   f.time(t)
   for(const x of clients)await x.p.clock.setFixedTime(new Date(t))
 }
 try{
   step='two guests'
   const a=await guest(f,chromium,0,clients),b=await guest(f,webkit,1,clients)
   check(a.realm===b.realm,'different realms')
   views(await f.pair(),0,[false,false])
   step='construction'
   await time(epoch+DAY)
   for(const k of plan){
     if(await a.actionable('fair-open')){
       await a.open()
       check(!await a.actionable('fair-review')&&!await a.actionable('fair-confirm'),'premature offer')
       await a.tap('fair-back')
     }
     await a.tap('building-'+k)
     await a.button('Build · '+costs[k]+' gold').tap({timeout:16000})
     await a.button('Built').waitFor()
   }
   check(a.builds===3&&gold(await f.read(0))===24,'construction ledger')
   step='insufficient funds'
   await a.id('fair-open').scrollIntoViewIfNeeded()
   await a.shot('capital')
   if(await a.actionable('fair-open')){
     await a.open()
     await a.see('fair-stage-0')
     check(!await a.actionable('fair-review')&&!await a.actionable('fair-confirm'),'underfunded offer')
     await a.shot('low')
     await a.tap('fair-back')
   }
   await time(epoch+36*HOUR)
   for(const x of clients){
     step=x.name+' detail'
     await x.enterCapital(true)
     await x.open()
     await x.scene(0,false,'stage-0')
     await x.review()
     await x.shot('review')
     await x.tap('fair-cancel')
     await x.see('fair-review')
     await x.tap('fair-back')
     await x.open()
     check(!x.lights&&gold(await f.read(x.i))===108,'charged on review or cancel')
   }
   for(let k=1;k<=7;k++){
     const i=(k-1)%2,x=clients[i]
     step=x.name+' contribution '+k
     if(k>1&&i===0){
       await time(epoch+Math.ceil(k/2)*DAY+12*HOUR)
       for(const y of clients)await y.scene(k-1,false)
     }
     const prior=await f.pair()
     views(prior,k-1,[i===1,false])
     await x.review()
     check(a.lights+b.lights===k-1,'charged before confirm')
     await x.confirm(k===1)
     const after=await f.pair()
     views(after,k,[true,i===1])
     for(const y of clients){
       unchanged(prior[y.i],after[y.i],50)
       await y.scene(k,after[y.i].fair.lit,'light-'+k)
       check(same(await y.progress(),y.initial),'practice or XP drift')
     }
     check(a.lights+b.lights===k,'extra client submission')
     report.ui.push([k,stages[k],gold(after[0])])
   }
   step='next day completed fair'
   await time(epoch+5*DAY)
   for(const x of clients){
     await x.enterCapital(true)
     await x.open()
     await x.scene(7,false,'complete')
     await x.tap('fair-back')
   }
   step='personal separation'
   await a.tap('tab-Crew');await a.tap('crew-offline');await a.see('war-board')
   await a.tap('tab-Crew');await a.tap('capital');await a.see('building-market')
   check(same(await a.progress(),a.initial),'shared light copied to personal map')
   await a.shot('personal')
   step='season reset'
   await time(epoch+SEASON)
   for(const x of clients){
     await x.enterCapital(true)
     await x.see('building-market')
     check(!await x.actionable('fair-confirm')&&!await x.actionable('fair-review'),'reset offer')
     await x.shot('reset')
     check(x.joins===1&&same(x.initial,await x.progress()),'unexpected rejoin or reward')
   }
   views(await f.pair(),0,[false,false])
   check(a.lights===4&&b.lights===3&&!a.drop,'browser debit count')
   report.uiDebit=350
 }finally{
   for(const x of clients)await x.browser.close()
 }
}
try{
 await host()
 if(!hostOnly)await browserRun()
 check(!report.errors.length,'page or transport errors')
 report.pass=true
}catch(e){
 report.failure={step,reason:e.label??e.name,line:e.stack?.match(/lantern-fair-play.mjs:\d+/)?.[0]}
 process.exitCode=1
}finally{
 await writeFile(dir+'summary.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report))
}
