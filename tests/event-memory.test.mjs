import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {utcDate,ids} from '../packages/game-core/common.ts'
import {init,reward,roles as progressRoles} from '../packages/game-core/progress.ts'
import {roles} from '../packages/game-core/roles.ts'
import {defaultSchedule,evaluateEventsCalendar,claimEventDistinction,evaluateObjective} from '../packages/game-core/events.ts'
import {readEventMemory,rememberEvicted,windowsAt,MEMORY_LIVE_LIMIT} from '../packages/game-core/eventMemory.ts'
import {evaluateCycle} from '../packages/game-core/eventCycle.ts'
import {publicBackup,restoreBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

const DAY=86400000,at=iso=>Date.parse(iso)
let seed=0
// Every round goes through the shipped reward(), stamped with the UTC day as the app does.
const play=(s,when,game,score,rounds=1,step=60000)=>{
 for(let i=0;i<rounds;i++)s=reward(s,{game,mode:'endless',score,day:utcDate(when+i*step),seed:seed++,ms:1500})
 return s
}
const filler=(s,from,n,game='scale',score=40)=>play(s,at(from),game,score,n,20*60000)
const strip=s=>{const x={...s};delete x.eventMemory;return x}
const week=(snap,id)=>[snap.activeWeek,...snap.endedWeeks,...snap.upcomingWeeks].find(w=>w?.def.id===id)
const dist=(snap,id)=>snap.distinctions.find(d=>d.def.id===id).state
// Every game at 100 on each of the first `days` days of a window: completes every authored goal of it.
const complete=(s,startDay,days)=>{for(let d=0;d<days;d++)for(const g of ids)s=play(s,at(startDay+'T08:00:00Z')+d*DAY,g,100,1);return s}

test('roles moved to a leaf module; every module loads first in a fresh process (no runtime import cycle)',()=>{
 assert.equal(progressRoles,roles)
 for(const m of ['progress','events','eventMemory','eventCycle','catalog','backup','receipts','monthly','achievements']){
  const r=spawnSync(process.execPath,['--no-warnings','--input-type=module','-e',`await import('./packages/game-core/${m}.ts')`],{encoding:'utf8',timeout:60000})
  assert.equal(r.status,0,m+': '+r.stderr.slice(0,400))
 }
})

test('LOSS FIXED: a weekly stamp earned early survives 512 later rounds; without memory it is lost',()=>{
 // week-2027-01-04 features Top That and Touchdown: 3 Top That rounds at 70 complete two of three goals.
 let s=play(init(),at('2027-01-05T10:00:00Z'),'top',70,3)
 const now=at('2027-03-01T12:00:00Z')
 assert.equal(week(evaluateEventsCalendar(s,now),'week-2027-01-04').stampEarned,true)
 s=filler(s,'2027-02-01T00:00:00Z',512)
 assert.equal(s.history.length,512)
 assert.ok(!s.history.some(e=>e.day==='2027-01-05'))
 assert.equal(week(evaluateEventsCalendar(s,now),'week-2027-01-04').stampEarned,true)
 assert.equal(week(evaluateEventsCalendar(strip(s),now),'week-2027-01-04').stampEarned,false,'the shipped loss without memory')
 assert.equal(s.eventMemory.done['week-2027-01-04'],3)
})

test('LOSS FIXED: an unclaimed seal and sovereign stay claimable after their rounds leave history, and claim once',()=>{
 const camp=defaultSchedule.campaigns[0],season=defaultSchedule.seasons[0]
 let s=complete(init(),camp.startDay,14)                          // 112 rounds inside both windows
 const later=at('2027-03-01T12:00:00Z')
 assert.equal(dist(evaluateEventsCalendar(s,later),camp.distinctionId),'claimable')
 assert.equal(dist(evaluateEventsCalendar(s,later),season.distinctionId),'claimable')
 s=filler(s,'2027-01-20T00:00:00Z',512,'lasso',30)
 assert.ok(!s.history.some(e=>e.day<season.endDay&&e.day>=season.startDay&&e.score===100))
 for(const id of [camp.distinctionId,season.distinctionId]){
  assert.equal(dist(evaluateEventsCalendar(s,later),id),'claimable',id)
  assert.equal(dist(evaluateEventsCalendar(strip(s),later),id),'locked','shipped loss '+id)
 }
 const claimed=claimEventDistinction(s,camp.distinctionId,later)
 assert.deepEqual(claimed.events,{unlocked:[camp.distinctionId],equipped:camp.distinctionId})
 const after={...s,...claimed}
 assert.equal(dist(evaluateEventsCalendar(after,later),camp.distinctionId),'equipped')
 assert.equal(claimEventDistinction(after,'dist-frost-2027-01-14',later),null,'no extra claims')
})

test('exact while a window is live: a heavy player evicting inside the window sees the same progress as unlimited history',()=>{
 // 700 rounds inside season-2026-12-17 and its first campaign: history turns over while both are live.
 let s=init(),all=[]
 const games=['nobody','scale','lasso','top','line','perfect','lockpick','touchdown']
 for(let i=0;i<700;i++){
  const when=at('2026-12-17T06:00:00Z')+Math.floor(i/50)*DAY+(i%50)*60000
  const score=(i*37)%101
  const e={game:games[i%8],mode:'endless',score,day:utcDate(when),seed:seed++,ms:1000}
  s=reward(s,e);all.unshift(e)
 }
 assert.equal(s.history.length,512)
 const unlimited={...strip(s),history:all}
 // Checkpoints after the last round (2026-12-30): earlier ones would be a clock set back (see the time-rules test).
 for(const iso of ['2026-12-30T23:00:00Z','2027-01-05T00:00:00Z']){
  const a=evaluateEventsCalendar(s,at(iso)),b=evaluateEventsCalendar(unlimited,at(iso))
  const pick=x=>JSON.stringify([x.activeSeason&&[x.activeSeason.seasonXp,x.activeSeason.distinctGames,x.activeSeason.goals.map(g=>[g.current,g.complete]),x.activeSeason.postCapGoals.map(g=>[g.current,g.gamesCurrent,g.complete])],
   x.activeCampaign&&x.activeCampaign.objectives.map(o=>[o.current,o.complete]),x.activeWeek&&x.activeWeek.objectives.map(o=>[o.current,o.complete]),
   x.distinctions.map(d=>d.state)])
  assert.equal(pick(a),pick(b),iso)
 }
 assert.ok(Object.keys(s.eventMemory.live).length<=MEMORY_LIVE_LIMIT)
})

test('settled results match unlimited history for every authored window, over 3000 seeded rounds',()=>{
 let s=init(),all=[],x=7
 const rnd=()=>(x=(x*1103515245+12345)%2147483648)/2147483648
 let t=at('2026-12-14T00:00:00Z')
 for(let i=0;i<3000;i++){
  t+=Math.floor(rnd()*rnd()*6*3600000)+60000
  const e={game:ids[Math.floor(rnd()*8)],mode:'endless',score:Math.floor(rnd()*101),day:utcDate(t),seed:seed++,ms:900}
  s=reward(s,e);all.unshift(e)
 }
 const unlimited={...strip(s),history:all}
 const now=t+DAY
 const a=evaluateEventsCalendar(s,now),b=evaluateEventsCalendar(unlimited,now)
 const flags=x=>JSON.stringify([x.endedWeeks.map(w=>[w.def.id,w.stampEarned,w.objectives.map(o=>o.complete)]),
  x.endedCampaigns.map(c=>[c.def.id,c.objectives.map(o=>o.complete)]),x.endedSeasons.map(c=>[c.def.id,c.goals.map(o=>o.complete),c.postCapGoals.map(o=>o.complete)]),
  x.distinctions.map(d=>[d.def.id,d.state])])
 assert.equal(flags(a),flags(b))
 assert.ok(a.endedWeeks.some(w=>w.stampEarned),'the script earns stamps')
 assert.notEqual(flags(evaluateEventsCalendar(strip(s),now)),flags(b),'without memory the shipped code loses some')
 const size=JSON.stringify(s.eventMemory).length
 assert.ok(size<4000,'memory '+size+' bytes')
})

test('dormant cycle weeks are remembered too, read through evaluateCycle',()=>{
 let s=play(init(),at('2027-04-13T10:00:00Z'),'scale',70,3)        // cycle-week-2027-04-12: To Scale + Nobody
 s=filler(s,'2027-04-20T00:00:00Z',512,'top',30)
 const c=evaluateCycle(s,at('2027-04-26T12:00:00Z'))
 const w=c.priorWeeks.find(x=>x.def.id==='cycle-week-2027-04-12')
 assert.equal(w.stampEarned,true)
 assert.equal(evaluateCycle(strip(s),at('2027-04-26T12:00:00Z')).priorWeeks.find(x=>x.def.id==='cycle-week-2027-04-12').stampEarned,false)
})

test('old save already at 512 entries: from its first eviction nothing more is lost',()=>{
 let s=play(init(),at('2027-01-05T10:00:00Z'),'top',70,3)
 s=filler(s,'2027-01-20T00:00:00Z',509)                           // exactly 512, no eviction yet
 assert.equal(s.history.length,512);assert.equal(s.eventMemory,undefined)
 s=filler(s,'2027-02-10T00:00:00Z',3)                             // the three completing rounds leave now
 assert.equal(week(evaluateEventsCalendar(s,at('2027-03-01T00:00:00Z')),'week-2027-01-04').stampEarned,true)
})

test('time rules: future-dated rounds stay hidden until their day, a clock set back sees live progress only',()=>{
 // A round dated 2027-02-02 played, then the clock is set back to January and history turns over.
 let s=play(init(),at('2027-02-02T10:00:00Z'),'touchdown',80,2)   // week-2027-02-01: Touchdown + Top That
 s=filler(s,'2027-01-10T00:00:00Z',512,'line',20)
 const mem=readEventMemory(s)
 assert.ok(mem.live&&Object.values(mem.live).some(days=>days['2027-02-02']),'kept, not dropped')
 assert.equal(week(evaluateEventsCalendar(s,at('2027-01-20T00:00:00Z')),'week-2027-02-01').objectives[0].current,0)
 assert.equal(week(evaluateEventsCalendar(s,at('2027-02-03T00:00:00Z')),'week-2027-02-01').objectives.find(o=>o.def.games?.length===1).current,2)
 // A settled week shows its result only from its end: set back inside it, only live data counts.
 let t=play(init(),at('2027-01-05T10:00:00Z'),'top',70,3)
 t=filler(t,'2027-02-01T00:00:00Z',512)
 assert.equal(week(evaluateEventsCalendar(t,at('2027-01-06T00:00:00Z')),'week-2027-01-04').stampEarned,false)
 assert.equal(week(evaluateEventsCalendar(t,at('2027-01-11T00:00:00Z')),'week-2027-01-04').stampEarned,true)
 // Deterministic and pure.
 const before=JSON.stringify(t)
 assert.deepEqual(evaluateEventsCalendar(t,at('2027-03-01T00:00:00Z')),evaluateEventsCalendar(structuredClone(t),at('2027-03-01T00:00:00Z')))
 assert.equal(JSON.stringify(t),before)
})

test('malformed or forged memory is dropped, never throws, and cannot exceed what the shape allows',()=>{
 const good=filler(play(init(),at('2027-01-05T10:00:00Z'),'top',70,3),'2027-02-01T00:00:00Z',512)
 const junk=[null,7,'x',[],{v:2},{v:1,done:[]},{v:1,done:{'week-2027-01-04':8}},{v:1,done:{'week-2027-01-04':-1}},{v:1,done:{'week-2027-01-04':1.5}},
  {v:1,done:{'week-2099-01-05':1,'cycle-week-2027-04-13':1,'__proto__':1}},
  {v:1,live:{'week-2027-01-04':{'2027-01-05':{top:[0,0,0,0,0]}}}},
  {v:1,live:{'week-2027-01-04':{'2027-01-05':{top:[3,210,141,3]}}}},
  {v:1,live:{'week-2027-01-04':{'2027-01-05':{top:[3,400,141,3,3]}}}},
  {v:1,live:{'week-2027-01-04':{'2027-01-05':{top:[3,210,141,4,3]}}}},
  {v:1,live:{'week-2027-01-04':{'2027-01-05':{chess:[3,210,141,3,3]}}}},
  {v:1,live:{'week-2027-01-04':{'2027-01-12':{top:[3,210,141,3,3]}}}},
  {v:1,live:{'week-2027-01-04':{'2027-01-05':{top:[3,210,141,3,'3']}}}}]
 for(const eventMemory of junk){
  const s={...init(),eventMemory}
  assert.equal(readEventMemory(s),undefined,JSON.stringify(eventMemory))
  const snap=evaluateEventsCalendar(s,at('2027-03-01T00:00:00Z'))
  assert.equal(week(snap,'week-2027-01-04').completedObjectives,0,JSON.stringify(eventMemory))
  assert.doesNotThrow(()=>filler({...good,eventMemory},'2027-03-01T00:00:00Z',2))
 }
 // A well-formed cell counts like a history entry: the save is device-trusted either way (no ranked use).
 const shaped={...init(),eventMemory:{v:1,live:{'week-2027-01-04':{'2027-01-05':{top:[3,210,141,3,3]}}}}}
 assert.equal(week(evaluateEventsCalendar(shaped,at('2027-03-01T00:00:00Z')),'week-2027-01-04').stampEarned,true)
 assert.equal(readEventMemory(shaped).live['week-2027-01-04']['2027-01-05'].top.length,5)
 // Reward output is identical apart from the memory: no XP, stats, scouts or rank from it.
 seed=900000;const a=filler(good,'2027-03-02T00:00:00Z',1);seed=900000;const b=filler(strip(good),'2027-03-02T00:00:00Z',1)
 assert.deepEqual(strip(a),strip(b))
 assert.equal(evaluateObjective(defaultSchedule.weeks[3].objectives[0],[],0,0).current,0)
})

test('backup: publicBackup and restoreBackup keep the sanitized memory and drop the rest',()=>{
 const solo=joinCrew(createWorld(14,true,520000),'traveller',0,520000)
 const s=filler(play(init(),at('2027-01-05T10:00:00Z'),'top',70,3),'2027-02-01T00:00:00Z',512)
 const copy=publicBackup({save:s,territory:false,solo,preview:{}})
 assert.deepEqual(copy.save.eventMemory,readEventMemory(s))
 const restored=restoreBackup(copy,[]).save
 assert.equal(week(evaluateEventsCalendar(restored,at('2027-03-01T00:00:00Z')),'week-2027-01-04').stampEarned,true)
 const forged=publicBackup({save:{...s,eventMemory:{v:1,done:{'week-2027-01-04':99,'dist-x':1},live:{nope:{}}}},territory:false,solo,preview:{}})
 assert.equal(forged.save.eventMemory,undefined)
 assert.equal(publicBackup({save:strip(s),territory:false,solo,preview:{}}).save.eventMemory,undefined)
})

test('bounded: windows per day, live windows, memory size and the cost inside reward',()=>{
 for(let t=at('2026-12-14T00:00:00Z');t<at('2032-01-10T00:00:00Z');t+=DAY)assert.ok(windowsAt(utcDate(t)).length<=3)
 let s=filler(init(),'2027-01-01T00:00:00Z',512)
 const cost=n=>{const t0=performance.now();let x=s;for(let i=0;i<n;i++)x=reward(x,{game:'top',mode:'endless',score:55,day:'2027-06-0'+(1+i%9),seed:seed++,ms:1});return [(performance.now()-t0)/n,x]}
 const [withEviction,x]=cost(1500)
 const small=init();const t0=performance.now();let y=small;for(let i=0;i<1500;i++)y=reward(y,{game:'top',mode:'endless',score:55,day:'2027-06-01',seed:seed++,ms:1});if(y.history.length>512)throw Error()
 const noEviction=(performance.now()-t0)/1500
 console.log(`reward(): ${withEviction.toFixed(3)} ms with eviction, ${noEviction.toFixed(3)} ms below 512 (mean of 1500)`)
 assert.ok(withEviction<2,'per round '+withEviction)
 const m=x.eventMemory
 assert.ok(!m.live||Object.keys(m.live).length<=MEMORY_LIVE_LIMIT)
 assert.ok(Object.keys(m.done).length<=4+8+17+247)
 assert.equal(rememberEvicted(x,[],'2027-06-01'),x.eventMemory)
 assert.equal(rememberEvicted(x,[x.history[0]],'not-a-day'),x.eventMemory)
})


test('a stray future date does not settle a live week before the third featured round',()=>{
 for(const [jump,points] of [[1,70],[7,55]]){
  let s=play(init(),at('2027-01-05T10:00:00Z'),'top',points,2)
  s=play(s,at('2027-01-06T09:00:00Z'),'scale',40,512,1000)
  s=play(s,at('2027-02-10T09:00:00Z'),'lasso',10,jump)
  const live=(s,when)=>week(evaluateEventsCalendar(s,at(when)),'week-2027-01-04')
  const before=live(s,'2027-01-08T09:00:00Z')
  assert.equal(before.objectives[1].current,2)
  assert.equal(before.stampEarned,points>=60) // the second active day already counts
  s=play(s,at('2027-01-08T10:00:00Z'),'top',points)
  for(const when of ['2027-01-08T12:00:00Z','2027-01-12T12:00:00Z']){
   const after=live(s,when)
   assert.equal(after.objectives[1].current,3)
   assert.equal(after.stampEarned,true)
  }
  s=play(s,at('2027-01-12T10:00:00Z'),'scale',40,8)
  assert.equal(s.eventMemory.done['week-2027-01-04'],points>=60?7:6)
 }
})

test('claiming a season does not reduce earned totals or stop the post-cap goals',()=>{
 const season=defaultSchedule.seasons[0],start=at(season.startDay+'T08:00:00Z')
 let s=complete(init(),season.startDay,14)
 const patch=claimEventDistinction(s,season.distinctionId,start+14*DAY)
 assert.ok(patch)
 s={...s,...patch}
 const history=[...s.history],now=start+16*DAY
 for(let i=0;i<600;i++){
  const e={game:ids[i%8],mode:'endless',score:(37*i)%101,day:utcDate(start+(14+Math.floor(i/300))*DAY),seed:seed++,ms:1500}
  history.unshift(e)
  s=reward(s,e)
 }
 const current=copy=>evaluateEventsCalendar(copy,now).activeSeason
 const active=current(s),reference=current({...strip(s),history})
 assert.equal(active.distinctionState,'equipped')
 assert.deepEqual(active.goals,reference.goals)
 assert.deepEqual(active.postCapGoals,reference.postCapGoals)
 assert.notDeepEqual(current(strip(s)).postCapGoals,reference.postCapGoals)
})
