// Browser calls stay in process. Only static assets come from the loopback export.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as same} from 'node:util'
import {rng} from '../packages/game-core/common.ts'
import {siegePairs} from '../packages/game-core/world.ts'
import {SIEGE_MS,siegeOutcome} from '../packages/game-core/siege.ts'

const before=process.argv.includes('--before')
function check(ok,label){if(!ok)throw Object.assign(new Error(label),{label})}
check(before!==process.argv.includes('--strict'),'choose --before or --strict')
const base=process.env.GAME_URL??'http://127.0.0.1:8463/'
check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'numeric loopback only')
const dir='.cache/quality/mesa/siege/crew-'+new URL(base).port+'/'+(before?'before':'strict')+'/'
await mkdir(dir,{recursive:true})
// For a packaged run, use that exact extracted engine with an injected UTC clock.
const host=process.env.SIEGE_ROOT
check(!before||host,'SIEGE_ROOT must name the baseline checkout or extraction')
const {createLocal}=host?await import(pathToFileURL(resolve(host,'server/local.ts')).href):await import('../server/local.ts')
let now=Date.UTC(2027,0,2,10),realm,stage='fixture'
const local=createLocal({now:()=>now,random:rng(7)})
const report={before,profiles:[],errors:[]},browsers=[]
const user=(c,i=0)=>'00000000-0000-4000-8000-'+String(100+c*10+i).padStart(12,'0')
const doc=()=>local.store.doc('realm',realm)
const world=async()=>(await doc()).data.world
async function fixture(){
 for(let i=0;i<5;i++)for(let c=0;c<3;c++){
   const r=await local.as(user(c,i))({op:'war.join',crew:c})
   realm??=r.realm
   check(r.ok&&r.realm===realm&&r.me.crew===c,'realm membership')
 }
 const d=await doc(),w=d.data.world
 report.members=w.crews.slice(0,3).map(c=>c.members.length)
 for(const rival of [1,2]){
   const tile=w.tiles.find(t=>!t.water&&t.owner===null&&w.adj[t.id].some(k=>w.tiles[k].owner===0)&&
     !w.adj[t.id].some(k=>[1,2].includes(w.tiles[k].owner)))
   check(tile,'border fixture')
   tile.owner=rival
 }
 report.pairs=siegePairs(w)
 check(same(report.pairs,[[0,1],[0,2]])&&!w.flags.length,'fixture rivalries')
 check(await local.store.commit({docs:[d]})==='ok','fixture commit')
}
async function profile(engine,c){
 const small=c===2,lang=small?'sr':'en',name=engine.name()
 stage=name+' startup'
 const browser=await engine.launch()
 browsers.push(browser)
 const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   isMobile:true,hasTouch:true,locale:lang,reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),joins=[],info={name,crew:c,joins:[]}
 report.profiles.push(info)
 p.setDefaultTimeout(9000)
 const id=n=>p.getByTestId(n),tap=n=>id(n).tap(),see=n=>id(n).waitFor()
 const shot=n=>p.screenshot({path:dir+name+'-'+n+'.png'})
 const progress=()=>p.evaluate(()=>{
   const j=JSON.parse(localStorage.getItem('witlands.journey.2')),s=j.save
   return [s.xp,s.rounds,s.stats,s.history,s.owned,s.skin,s.role,j.solo.players.traveller.scouts,j.solo.flags,j.unconfirmed,j.lastSettlement]
 })
 p.on('pageerror',()=>report.errors.push('page'))
 await ctx.routeWebSocket('**/*',s=>{report.errors.push('socket');s.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin+'/'!==base){report.errors.push('origin');return route.abort()}
   if(url.pathname!=='/_play'&&req.method()==='GET')return route.continue()
   if(req.url()!==base+'_play'||req.method()!=='POST'){report.errors.push('route');return route.abort()}
   const ask=req.postDataJSON(),{status,body}=await local.call(user(c),ask)
   if(!body.ok)report.errors.push(ask.op+' '+body.error)
   if(ask.op==='hello'&&body.user!==user(c))report.errors.push('guest')
   if(ask.op==='siege.join'){
     joins.push({ask,m:body.match})
     info.joins.push({opponent:ask.opponent??null,bots:!!ask.bots,pair:body.match?.crews,humans:body.match?.humans})
   }
   await route.fulfill({status,json:body})
 })
 await p.addInitScript(()=>{if(!localStorage.getItem('witlands.journey.2'))
   localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,sound:false,music:false,reduced:true}))})
 const load=async first=>{
   await Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='war.state'),first?p.goto(base):p.reload()])
   await see('navigation')
 }
 await load(true)
 if(small){
   await p.evaluate(()=>{
     const k='witlands.journey.2',j=JSON.parse(localStorage.getItem(k))
     j.save.locale='sr';Object.assign(j.save.settings,{large:true,reduced:true})
     localStorage.setItem(k,JSON.stringify(j))
   })
   await load(false)
 }
 const initial=await progress()
 stage=name+' shared map'
 await tap('tab-Crew');await tap('crew-live');await see('war-board')
 await tap('tab-Crew')
 await p.getByRole('button',{name:small?/Опсада/:/Siege/i}).first().tap()
 await see('siege-lobby')
 const opponent=small?0:2
 stage=name+' opponent'
 if(before){
   const old=p.getByRole('button',{name:small?'Битка екипа':'Crew battle',exact:true})
   await old.waitFor()
   check(!await id('crew-siege-'+opponent).count(),'unexpected selector')
   await shot('options');await old.tap()
 }else{
   const options=small?[0]:[1,2]
   info.targets=[]
   for(const n of options){
     const button=id('crew-siege-'+n)
     await button.scrollIntoViewIfNeeded()
     const box=await button.boundingBox()
     check(box&&box.x>=-1&&box.x+box.width<=p.viewportSize().width+1&&box.height>=44&&box.width>=44,'opponent bounds')
     info.targets.push([n,box.width,box.height])
   }
   await shot('options');await tap('crew-siege-'+opponent)
 }
 stage=name+' join'
 await tap('live-join');await see('live-consent-button')
 const {ask,m}=joins[0]
 check(joins.length===1&&ask.crew===true&&ask.size===5&&!ask.bots&&ask.opponent===(before?undefined:opponent),'initial join')
 check(m.status==='lobby'&&m.seat===(small?5:0)&&same(m.crews,[0,before&&!small?1:2]),'crew seating')
 if(!before){
   const own=small?'Водомари':'Greenfinches',other=small?'Зелене зебе':'Kingfishers'
   const text=await id('live-cast').innerText()
   check(text.includes(own)&&text.includes(other),'lobby contains both crew names')
 }
 await shot('waiting')
 return {p,id,tap,see,shot,progress,initial,load,joins,c,m,info}
}
async function exercise(){
 await fixture()
 const a=await profile(chromium,0),b=await profile(webkit,2)
 report.matched=a.m.id===b.m.id
 check(report.matched===!before,'match identity')
 if(before){
   for(const x of [a,b]){
     await x.tap('live-consent-button');await x.see('live-consent')
     const m=x.joins[1].m
     check(m.id===x.m.id&&m.humans===1&&m.status==='lobby'&&!m.bots.length,'separate lobby')
     await x.shot('split')
   }
   check(!(await world()).flags.length,'unexpected flag')
   return
 }
 await finish(a,b)
}
async function finish(a,b){
 stage='consent'
 const owners=(await world()).tiles.map(t=>t.owner)
 check(b.m.humans===2&&b.m.consent===0,'both humans')
 const vote=async x=>{
   const [response]=await Promise.all([x.p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='siege.join'),x.tap('live-consent-button')])
   await response.finished()
   const {ask,m}=x.joins[1]
   check(ask.bots&&ask.opponent===(x===a?2:0)&&ask.size===5&&ask.crew&&m.id===x.m.id&&m.seat===x.m.seat&&same(m.crews,[0,2]),'vote changed match')
   return m
 }
 const one=await vote(a)
 check(one.status==='lobby'&&one.consent===1&&!one.bots.length,'early fill')
 const live=await vote(b)
 check(live.status==='live'&&live.humans===2&&live.consent===2&&same(live.bots,[1,2,3,4,6,7,8,9]),'fill after consent')
 report.bots=live.bots.length
 stage='live choices'
 now=live.startAt+100
 for(const x of [a,b]){
   await x.tap('choice-heavy')
   await x.see('siege-prompt')
   await x.shot('playing')
 }
 // Leave both human challenges unanswered. The real engine resolves timeouts and bot turns.
 stage='settlement'
 now=live.startAt+SIEGE_MS+1
 for(const x of [a,b])await x.see('live-result')
 const read=async x=>{
   const r=await local.as(user(x.c))({op:'siege.state',match:x.m.id})
   check(r.ok&&r.match.status==='done'&&r.match.state.ended&&r.match.seat===x.m.seat,'missing verdict')
   return r.match
 }
 const end=(await read(a)).state
 report.hp=end.hp
 report.draw=end.hp[0]===end.hp[1]
 const flags=report.draw?[]:end.hp[0]>end.hp[1]?[[0,2]]:[[2,0]]
 async function verify(){
   const w=await world()
   report.flags=w.flags.map(f=>[f.winner,f.loser])
   check(same(w.tiles.map(t=>t.owner),owners),'a flag changed territorial ownership')
   report.remaining=siegePairs(w)
   check(same(report.flags,flags),'wrong flag count or winner')
   check(same(report.remaining,report.draw?report.pairs:[[0,1]]),'wrong remaining rivalry')
 }
 await verify()
 for(const x of [a,b]){
   const verdict=siegeOutcome(end,x.m.seat)
   const words=x===a?['Victory','Draw','Wall fell']:['Победа','Нерешено','Зид је пао']
   const hp=x===a?end.hp:[...end.hp].reverse()
   check(await x.id('live-result-title').innerText()===words[{win:0,draw:1,loss:2}[verdict]],'localized result')
   check((await x.id('live-result').innerText()).includes(hp.join(' : ')),'wall scores')
   const flag=x.id('live-flag')
   if(report.draw)check(!await flag.count(),'no draw flag')
   else {
     const name=x===a?['Greenfinches','Red Foxes','Kingfishers']:['Зелене зебе','Црвене лисице','Водомари']
     const winningName=name[flags[0][0]]
     check((await flag.innerText()).includes(winningName),'flag shows actual winning crew')
     x.info.winningName=winningName
   }
   x.info.verdict=verdict
   await x.shot('result')
   await x.tap('live-continue')
   await x.see('siege-lobby')
   check(same(await x.progress(),x.initial),'local progress changed')
 }
 stage='idle realm rollover'
 const v=(await doc()).v
 await a.see('crew-siege-1')
 if(!report.draw)await a.id('crew-siege-2').waitFor({state:'detached'})
 now=Date.UTC(2027,0,3)
 await a.id('crew-siege-1').waitFor({state:'detached'})
 await a.shot('sunday')
 now=Date.UTC(2027,0,9)
 await a.see('crew-siege-1')
 await a.see('crew-siege-2')
 await b.see('crew-siege-0')
 check((await doc()).v===v,'refresh wrote to the realm')
 report.weekendRefresh=true
 stage='repeated reads'
 for(const x of [a,b]){
   await x.load(false)
   for(let n=0;n<2;n++){
     const m=await read(x)
     check(same(m.state,end)&&m.outcome===x.info.verdict,'result drift')
   }
   check(x.joins.length===2&&same(await x.progress(),x.initial),'duplicate join or progress')
 }
 await verify()
 report.progressStable=true
}
try{
 await exercise()
 check(!report.errors.length,'browser or engine errors')
 report.pass=true
}catch(e){
 report.failure={stage,reason:e.label??e.name}
 process.exitCode=1
}finally{
 for(const b of browsers)await b.close()
 const data=JSON.stringify(report,null,2)
 await writeFile(dir+'summary.json',data)
 console.log(data)
}
