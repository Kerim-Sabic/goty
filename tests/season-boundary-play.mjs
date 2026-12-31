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
const base=process.env.GAME_URL??'http://127.0.0.1:8471/'
check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base,'numeric loopback only')
const dir='.cache/quality/mesa/siege/boundary-'+new URL(base).port+'/'+(before?'before':'strict')+'/'
await mkdir(dir,{recursive:true})
// For a packaged run, use that exact extracted engine with an injected UTC clock.
const host=process.env.SIEGE_ROOT
check(!before||host,'SIEGE_ROOT must name the baseline checkout or extraction')
const {createLocal}=host?await import(pathToFileURL(resolve(host,'server/local.ts')).href):await import('../server/local.ts')
const created=Date.UTC(2026,11,31),saturday=Date.UTC(2027,0,23,10)
const reset=Date.UTC(2027,0,28),passEnd=Date.UTC(2027,1,11)
let now,realm,local,stage='fixture'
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
 const d=await doc()
 now=saturday
 const {step}=await import(pathToFileURL(resolve(host||'.','server/engine.ts')).href)
 const w=d.data.world=step(d.data.world,now)
 check(w.end===reset&&utcDate(w.start)==='2026-12-31','map dates')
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
const {challenges,standing}=await import(pathToFileURL(resolve(host||'.','packages/game-core/mastery.ts')).href)
import {seasonCopy} from '../src/SeasonCopy.ts'
import {translate} from '../src/words.ts'

const key='witlands.journey.2',player='traveller'
const goal=t=>challenges(seasonDates(t).start).find(c=>c.kind==='flags')
const sku=seasonSku(saturday),flag=goal(saturday)
check(seasonDates(saturday).end===passEnd&&seasonSku(reset)===sku,'pass window')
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

// Award XP through the ordinary reducer. No perfect scores or injected marks.
function history(locale,climb,prior){
 const solo=opponents(joinCrew(createWorld(seedFor('Cloud fleet',1),true,now),player,0,now),player)
 const j=prior??{solo,preview:{},territory:false,save:init(locale)}
 let s=j.save
 s.started=true
 Object.assign(s.settings,{large:locale==='sr',sound:false,music:false,score:false,reduced:true})
 for(let i=0;i<(climb?39:40);i++){
   s=reward(s,{game:ids[i%4],day:utcDate(now),seed:(prior?501:101)+i,score:climb&&i<6?98:83,mode:'endless',ms:9000})
   j.solo=finishRound(j.solo,player,now)
 }
 s.keepsakes=settleSeason(s,j.solo,player,now)
 const m=mastery(s,j.solo,player,now)
 check(m.open===!climb&&m.xp===(climb?2394:2400)&&!m.list.find(v=>v.challenge.kind==='flags').done,'XP control')
 return {...j,save:s}
}
const count=(j,t)=>(j.save.keepsakes.marks?.[seasonSku(t)]??[]).filter(m=>m===goal(t).id).length
async function exercise(browser){
 const name=browser.browserType().name(),small=name==='webkit',locale=small?'sr':'en'
 stage=name+' fixture'
 now=created
 realm=undefined
 local=createLocal({now:()=>now,random:rng(7)})
 await fixture()
 now=saturday
 const {winner,loser}=await settle()
 const record=(await world()).flags[0]
 check(utcDate(record.at)==='2027-01-23','Saturday date')
 const info={name,hp:report.hp,winner,views:[]}
 report.profiles.push(info)
 async function open(c,index,label,initial){
   stage=name+' '+label+' startup'
   const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
     isMobile:true,hasTouch:true,locale,reducedMotion:'reduce',serviceWorkers:'block'})
   const p=await ctx.newPage(),who=user(c,index)
   p.setDefaultTimeout(8000)
   await p.clock.setFixedTime(new Date(now))
   await p.addInitScript(([k,j])=>{
     if(!sessionStorage.getItem(k)){localStorage.setItem(k,JSON.stringify(j));sessionStorage.setItem(k,'once')}
   },[key,initial])
   const id=t=>p.getByTestId(t),tap=async t=>{stage=name+' '+label+' '+t;await id(t).tap()},see=t=>id(t).waitFor()
   const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
   const button=n=>p.getByRole('button',{name:translate(locale,n),exact:true}).first().tap()
   const shot=n=>p.screenshot({path:dir+name+'-'+n+'.png'})
   let masked,issued,settled,starts=0,finishes=0
   p.on('pageerror',()=>report.errors.push('page'))
   await ctx.routeWebSocket('**/*',s=>{report.errors.push('socket');s.close()})
   await ctx.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url())
     if(u.origin+'/'!==base){report.errors.push('origin');return r.abort()}
     if(req.method()==='GET'&&u.pathname!=='/_play')return r.continue()
     if(req.url()!==base+'_play'||req.method()!=='POST'){report.errors.push('route');return r.abort()}
     const ask=req.postDataJSON(),{body,status}=await local.call(who,ask)
     if(!body.ok)report.errors.push(ask.op+' '+body.error)
     if(ask.op==='hello'&&body.user!==who)report.errors.push('guest')
     if(ask.op==='round.start'){starts++;issued=body.ticket}
     if(ask.op==='round.finish'){
       finishes++
       if(!issued?.key||issued.key!==ask.key)report.errors.push('ticket')
       settled=body
     }
     if(ask.op==='war.state'&&body.world){
       const w=body.world
       if(body.me.crew!==c||w.players[player]?.crew!==c||body.realm!==realm)report.errors.push('realm membership')
       const eligible=standing(goal(now),[],w,player,now,[]).done
       const receipts=(w.previousFlagWins??[]).filter(f=>f.at===record.at&&f.winner===record.winner).length
       masked={map:utcDate(w.start),flags:w.flags.length,receipts,eligible}
       if(now>=reset&&now<passEnd&&c===winner&&receipts!==Number(!before))report.errors.push('dated win')
       if(w.start!==(now<reset?created:reset)||w.flags.length!==Number(now<reset))report.errors.push('active map')
     }
     await r.fulfill({status,json:body})
   })
   const load=async first=>{
     masked=undefined
     await p.clock.setFixedTime(new Date(now))
     await Promise.all([p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='war.state'),first?p.goto(base):p.reload()])
     await see('navigation')
     check(masked,'missing war.state')
     const close=p.getByRole('button',{name:translate(locale,'Close replay'),exact:true})
     if(await close.isVisible())await close.tap()
   }
   async function inspect(view,expected,prior=expected){
     stage=name+' '+view
     await tap('tab-Hero');await button('Season rewards');await tap('season-tab-mastery')
     await see('mastery-card')
     const card=id('goal-flags')
     await card.evaluate(el=>el.scrollIntoView({block:'center'}))
     await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
     const done=!!await card.getByText(seasonCopy[locale].done,{exact:true}).count()
     const j=await read(),n=count(j,now),old=count(j,saturday)
     const filled=(await card.innerText()).includes('1 / 1')
     info.views.push({view,...masked,done,filled,n,old,xp:j.save.keepsakes.xp})
     await shot(view)
     check((await id('goal-flags-solo').innerText()).includes('0 / 3'),'solo path')
     check(j.save.keepsakes.xp>=2400&&j.save.crew===null&&!j.solo.flags.length,'personal isolation')
     check(n===Number(expected)&&old===Number(prior)&&done===expected,'flag card or saved count')
     check(filled===masked.eligible,'visible crew count')
     check(masked.eligible===(c===winner&&now<passEnd&&(!before||now<reset)),'masked board standing')
     return j
   }
   async function daily(){
     stage=name+' daily'
     const was=await read()
     check(!count(was,now)&&was.save.keepsakes.xp===2394&&was.save.rounds===39,'early credit')
     info.beforeDaily={...masked,xp:was.save.keepsakes.xp}
     await tap('tab-Play');await see('play-room');await tap('pick-scale');await tap('mode-daily');await tap('launch')
     await see('ruler')
     const max=Number(await id('ruler').getAttribute('aria-valuemax'))
     const start=Number(await id('ruler').getAttribute('aria-valuenow'))
     await tap(start>=max?'size-minus':'size-plus')
     now+=4000
     await p.clock.setFixedTime(new Date(now))
     await tap('drop');await see('results')
     check(issued?.mode==='daily'&&issued.id==='scale'&&issued.day===utcDate(now)&&settled?.ok&&!settled.repeat,'daily reply')
     const xp=2394+10+Math.ceil(settled.score*.6)
     info.daily={score:settled.score,xp}
     if(!before)await p.waitForFunction(([k,s,m])=>JSON.parse(localStorage.getItem(k)).save.keepsakes.marks?.[s]?.includes(m),[key,sku,flag.id])
     const assertSave=async()=>{
       const j=await read(),s=j.save
       check(starts===1&&finishes===1&&s.rounds===40&&s.history.length===40&&s.keepsakes.xp===xp&&s.xp===xp&&
         s.history[0].score===settled.score&&s.history[0].mode==='daily'&&s.daily[utcDate(now)+'/scale']===settled.score,'single Daily payout')
       check(count(j,now)===Number(!before),'flag after Daily')
     }
     await assertSave()
     await shot('daily')
     await load(false)
     await assertSave()
     await inspect('late',!before)
   }
   await load(true)
   return {daily,inspect,reload:()=>load(false),close:()=>ctx.close()}
 }
 // A winning participant observes the real flag and reloads the same storage at map reset.
 const early=await open(winner,0,'early',history(locale,false))
 await early.inspect('early',true)
 now=reset+3600000
 await early.reload()
 const stored=await early.inspect('kept',true)
 await early.close()
 // A teammate whose browser did not exist on Saturday first reads the reset map.
 const late=await open(winner,1,'late',history(locale,true))
 await late.daily()
 await late.close()
 const other=await open(loser,1,'loser',history(locale,false))
 await other.inspect('loser',false)
 await other.close()
 const saved=await world()
 check(saved.start===reset&&saved.flags.length===0,'post-Daily active flags')
 check((saved.previousFlagWins??[]).filter(f=>f.at===record.at&&f.winner===winner).length===Number(!before),'post-Daily dated win')
 now=passEnd+3600000
 // Reopen the participant's saved journey with another tier-40 history in the next pass.
 const next=await open(winner,0,'next',history(locale,false,stored))
 await next.inspect('next',false,true)
 await next.close()
}
try{
 for(const engine of [chromium,webkit]){
   const b=await engine.launch()
   try{await exercise(b)}finally{await b.close()}
 }
 check(!report.errors.length,'browser or wire errors')
 report.pass=true
}catch(e){
 report.failure={stage,reason:e.label??e.name,line:e.stack?.match(/season-boundary-play.mjs:\d+/)?.[0]}
 process.exitCode=1
}finally{
 await writeFile(dir+'summary.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report))
}
