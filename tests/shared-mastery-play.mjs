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
const base=process.env.GAME_URL??'http://127.0.0.1:8467/'
check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'numeric loopback only')
const dir='.cache/quality/mesa/siege/mastery-'+new URL(base).port+'/'+(before?'before':'strict')+'/'
await mkdir(dir,{recursive:true})
// For a packaged run, use that exact extracted engine with an injected UTC clock.
const host=process.env.SIEGE_ROOT
check(!before||host,'SIEGE_ROOT must name the baseline checkout or extraction')
const {createLocal}=host?await import(pathToFileURL(resolve(host,'server/local.ts')).href):await import('../server/local.ts')
let now=Date.UTC(2027,0,2,10),realm,stage='fixture'
const local=createLocal({now:()=>now,random:rng(7)})
const report={before,profiles:[],errors:[]}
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
import {ids,seedFor,utcDate} from '../packages/game-core/common.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {opponents} from '../packages/game-core/practice.ts'
import {createWorld,joinCrew,finishRound} from '../packages/game-core/world.ts'
import {seasonSku,seasonDates} from '../packages/game-core/seasons.ts'
import {mastery,settleSeason} from '../packages/game-core/achievements.ts'
import {challenges,standing} from '../packages/game-core/mastery.ts'
import {seasonCopy} from '../src/SeasonCopy.ts'
import {translate} from '../src/words.ts'

const key='witlands.journey.2',player='traveller'
const sku=seasonSku(now),flag=challenges(seasonDates(now).start).find(c=>c.kind==='flags')
report.mark=flag.id
async function settle(){
 const join=async(c,bots)=> (await local.as(user(c))({op:'siege.join',size:5,crew:true,opponent:2-c,bots})).match
 const a=await join(0,false),b=await join(2,false)
 check(a.id===b.id&&a.seat===0&&b.seat===5,'paired seats')
 await join(0,true)
 const live=await join(2,true)
 check(live.status==='live'&&live.bots.length===8,'bot consent')
 now=live.startAt+100
 for(const c of [0,2]){
   const move={type:'choose',action:'heavy',seq:live.state.players[c?5:0].seq}
   check((await local.as(user(c))({op:'siege.move',match:a.id,move})).accepted,'choice')
 }
 now=live.startAt+SIEGE_MS+1
 for(const c of [0,2]){
   const {match:m}=await local.as(user(c))({op:'siege.state',match:a.id})
   check(m.status==='done'&&m.outcome===siegeOutcome(m.state,m.seat),'settlement')
   report.hp=m.state.hp
 }
 const w=await world()
 check(w.flags.length===1&&seasonSku(now)===sku,'decided flag')
 const {winner,loser}=w.flags[0]
 check(winner===(report.hp[0]>report.hp[1]?0:2)&&loser===2-winner,'winning crew')
 return report.flag={winner,loser}
}
function journey(locale,tier,crew,climb){
 const map=c=>opponents(joinCrew(createWorld(seedFor('Cloud fleet',1),true,now),player,c,now),player)
 const j={solo:map(0),preview:{},territory:false}
 if(crew!==null)j.realm=map(crew)
 let s=init(locale)
 s.started=true;s.crew=crew
 Object.assign(s.settings,{large:locale==='sr',sound:false,music:false,score:false,reduced:true})
 const active=crew===null?'solo':'realm'
 for(let i=0;i<tier;i++){
   s=reward(s,{game:ids[i%4],day:utcDate(now),seed:101+i,score:climb&&i<6?98:i<3?85:i<6?81:83,mode:'endless',ms:9000})
   j[active]=finishRound(j[active],player,now)
 }
 s.keepsakes=settleSeason(s,j[active],player,now)
 const m=mastery(s,j[active],player,now)
 check(m.open===(tier===40)&&m.xp===tier*60+(climb?54:0)&&!m.list.find(v=>v.challenge.id===flag.id).done,'history')
 check((s.keepsakes.marks?.[sku]?.length??0)===Number(tier===40),'weekly control')
 return {...j,save:s}
}
const marks=j=>j.save.keepsakes?.marks?.[sku]??[]
function stable(j){
 const s=j.save
 return [s.crew,s.xp,s.keepsakes.xp,s.rounds,s.role,s.skin,s.owned,s.heroSkins,s.atlas,s.history,s.stats,
  s.keepsakes.earned,s.keepsakes.kit,j.solo.flags,j.solo.players[player].banners,j.realm?.flags,j.realm?.players[player].banners,
  marks(j).filter(v=>v!==flag.id)]
}
async function profile(browser,label,c,index,tier=40,crew=null,climb=false){
 const small=browser.browserType()===webkit,locale=small?'sr':'en',who=user(c,index)
 const initial=journey(locale,tier,crew,climb),credit=c===report.flag.winner&&tier===40
 const info={label,locale,tier,crew,shared:c,xp:initial.save.xp,weekly:marks(initial),views:[]}
 report.profiles.push(info)
 const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   isMobile:true,hasTouch:true,locale,reducedMotion:'reduce',serviceWorkers:'block'})
 try{
 const p=await ctx.newPage()
 p.setDefaultTimeout(6500)
 await p.clock.setFixedTime(new Date(now))
 await p.addInitScript(([k,j])=>{if(!sessionStorage.getItem(k)){
   localStorage.setItem(k,JSON.stringify(j));sessionStorage.setItem(k,'once')
 }},[key,initial])
 const id=t=>p.getByTestId(t),tap=t=>id(t).tap(),see=t=>id(t).waitFor()
 const button=n=>p.getByRole('button',{name:translate(locale,n),exact:true}).first().tap()
 const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 let observed=0,issued,settled
 p.on('pageerror',()=>report.errors.push('page'))
 await ctx.routeWebSocket('**/*',s=>{report.errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin+'/'!==base){report.errors.push('origin');return r.abort()}
   if(req.method()==='GET'&&u.pathname!=='/_play')return r.continue()
   if(req.url()!==base+'_play'||req.method()!=='POST'){report.errors.push('route');return r.abort()}
   const ask=req.postDataJSON(),{body,status}=await local.call(who,ask)
   if(ask.op==='round.start'){check(!issued&&body.ticket?.id==='scale','one scale ticket');issued=body.ticket}
   if(ask.op==='round.finish'){check(issued?.key&&issued.key===ask.key&&!settled,'settle the same ticket once');settled=body}
   if(!body.ok)report.errors.push(ask.op+' '+body.error)
   if(ask.op==='hello'&&body.user!==who)report.errors.push('identity')
   if(ask.op==='war.state'&&body.world){
     const v=standing(flag,initial.save.history,body.world,player,now,[])
     if(body.me.crew!==c||body.world.flags.length!==1||v.done!==(c===report.flag.winner)||v.solo.done)report.errors.push('masked state')
     observed++
   }
   await r.fulfill({status,json:body})
 })
 const load=async first=>{
   const n=observed
   await Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='war.state'),first?p.goto(base):p.reload()])
   await see('navigation')
   check(observed>n,'shared flag not delivered')
 }
 async function inspect(view){
   stage=label+' '+view
   await tap('tab-Hero');await button('Season rewards');await tap('season-tab-mastery')
   await see('mastery-card')
   const card=id('goal-flags')
   if(!before){
     const selected=view==='shared'||crew===null?c:crew
     const displayed=translate(locale,['Greenfinches','Red Foxes','Kingfishers'][selected])
     for(const kind of ['flags','ground','golden']){
       check(await id('goal-'+kind).getByText(displayed,{exact:true}).count()===1,kind+' names the selected crew')
     }
   }
   await card.evaluate(el=>el.scrollIntoView({block:'center'}))
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
   const copy=seasonCopy[locale]
   const done=!!await card.getByText(copy.done,{exact:true}).count()
   if(!before&&!done)check(await card.getByText(copy.seasonLive,{exact:true}).count()===1,'season goal duration')
   const locked=(await id('mastery-card').innerText()).includes(copy.locked)
   const j=await read(),count=marks(j).filter(v=>v===flag.id).length
   const sameProgress=same(stable(j),stable(initial))
   info.views.push({view,done,locked,count,sameProgress,personal:j.save.crew})
   await p.screenshot({path:dir+label+'-'+view+'.png'})
   check((await id('goal-flags-solo').innerText()).includes('0 / 3'),'solo credit')
   check(locked===(tier<40),'tier gate')
   if(before&&crew!==null&&view!=='shared'){
     check(j.save.crew===null&&same(j.reserves?.['1-91']?.flags,initial.realm.flags),'expected personal crew deselection')
     check(same(stable({...j,realm:j.reserves['1-91'],save:{...j.save,crew}}),stable(initial)),'other progress changed')
   }else check(sameProgress,'personal progress changed')
   check(count===Number(!before&&credit),'saved flag count')
   if(tier===40)check(done===(!before&&credit),'visible flag')
   await button('Back');await see('chest')
 }
 stage=label+' startup'
 await load(true)
 if(climb){
   stage=label+' earning the last six XP'
   const was=await read()
   check(!marks(was).includes(flag.id)&&was.save.keepsakes.xp===2394,'no early credit')
   await tap('tab-Play');await see('play-room');await tap('pick-scale');await tap('mode-daily');await tap('launch')
   await see('ruler')
   const max=Number(await id('ruler').getAttribute('aria-valuemax'))
   const start=Number(await id('ruler').getAttribute('aria-valuenow'))
   await tap(start>=max?'size-minus':'size-plus')
   now+=4000
   await p.clock.setFixedTime(new Date(now))
   await tap('drop');await see('results')
   check(issued?.day===utcDate(now)&&settled?.ok&&!settled.repeat,'daily settlement')
   const xp=2394+10+Math.ceil(settled.score*.6)
   check(xp>=2400,'tier reached')
   for(const view of ['earned','reloaded']){
     stage=label+' '+view
     if(view==='reloaded')await load(false)
     await p.waitForFunction(([k,sku,mark])=>JSON.parse(localStorage.getItem(k))?.save.keepsakes.marks?.[sku]?.includes(mark),[key,sku,flag.id])
     const j=await read()
     check(j.save.keepsakes.xp===xp&&j.save.rounds===40&&j.save.history[0].score===settled.score,'one personal reward')
     check(marks(j).filter(m=>m===flag.id).length===1,'single shared mark on tier change')
     info.views.push({view,xp,count:1,rounds:40})
   }
   await tap('tab-Hero');await button('Season rewards');await tap('season-tab-mastery')
   await see('mastery-card')
   const card=id('goal-flags')
   await card.evaluate(el=>el.scrollIntoView({block:'center'}))
   check(await card.getByText(seasonCopy[locale].done,{exact:true}).count()===1,'tier change visible')
   await p.screenshot({path:dir+label+'-credited.png'})
   info.reads=observed
   return
 }
 await tap('tab-Crew');await tap('crew-live');await see('war-board')
 await inspect('shared')
 stage=label+' exit'
 await tap('tab-Crew');await tap('crew-offline');await see('war-board')
 await inspect('personal')
 await load(false)
 await inspect('reload')
 info.reads=observed
 }finally{await ctx.close()}
}
try{
 await fixture()
 const {winner,loser}=await settle()
 const w=await world()
 for(const engine of [chromium,webkit]){
   const browser=await engine.launch()
   try{
     if(engine===chromium){
       await profile(browser,'winner',winner,0)
       await profile(browser,'loser',loser,0)
       await profile(browser,'under',winner,1,39)
     }else{
       await profile(browser,'compact',winner,2)
       if(!before)await profile(browser,'compact-loser',loser,3)
       await profile(browser,'personal',winner,3,40,1)
     }
   }finally{await browser.close()}
 }
 const end=await world()
 check(same(w.flags,end.flags)&&same(w.players,end.players),'realm drift')
 if(!before){
   const expected=structuredClone(end.players)
   for(const [engine,index] of [[chromium,1],[webkit,4]]){
     const browser=await engine.launch()
     try{await profile(browser,'promoted-'+engine.name(),winner,index,39,null,true)}
     finally{await browser.close()}
     expected[user(winner,index)].scouts++
   }
   const after=await world()
   check(same(w.flags,after.flags)&&same(expected,after.players),'only the two verified scouts added')
 }
 check(!report.errors.length,'route errors')
 report.pass=true
}catch(e){
 report.failure={stage,reason:e.label??e.name,line:e.stack?.match(/shared-mastery-play.mjs:\d+/)?.[0]}
 process.exitCode=1
}finally{
 await writeFile(dir+'summary.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report))
}
