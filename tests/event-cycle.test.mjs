import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {ids,utcDate} from '../packages/game-core/common.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {seasonDates} from '../packages/game-core/seasons.ts'
import {defaultSchedule,evaluateEventsCalendar,validateEventSchedule,claimEventDistinction,readEventRecord} from '../packages/game-core/events.ts'
import {CYCLE_START,CYCLE_END,SERIES_START,PRIOR_WEEKS,UPCOMING_WEEKS,ROTATION,GAME_NAMES,ARC_NAMES,
 cycleWeekAt,cycleSeasonAt,evaluateCycle,allCycleWeeks,weekLabels,mondayOf,isCycleWeek} from '../packages/game-core/eventCycle.ts'

const file='content/events/schedule.json'
const hash=()=>createHash('sha256').update(readFileSync(file)).digest('hex')
const HASH=hash(),OFFICIAL=JSON.stringify(defaultSchedule)
const at=iso=>Date.parse(iso)
let seed=0
// A real save: every round goes through progress.reward, with the UTC day the app stamps (utcDate).
const play=(s,when,game,score,rounds=1)=>{
 for(let i=0;i<rounds;i++)s=reward(s,{game,mode:'endless',score,day:utcDate(when),seed:seed++,ms:1500})
 return s
}
const weeks=allCycleWeeks()
const LOC=['en','bs','hr','sr']

test('official data, ids and output stay exactly as shipped',()=>{
 const save=play(init(),at('2027-01-20T10:00:00Z'),'scale',80,3)
 const times=['2026-12-20T12:00:00Z','2027-02-01T00:00:00Z','2027-04-07T23:59:59Z','2027-06-01T00:00:00Z'].map(at)
 const before=times.map(t=>JSON.stringify(evaluateEventsCalendar(save,t)))
 for(const t of times)evaluateCycle(save,t)
 allCycleWeeks();cycleSeasonAt('2030-01-01')
 assert.deepEqual(times.map(t=>JSON.stringify(evaluateEventsCalendar(save,t))),before)
 assert.equal(JSON.stringify(defaultSchedule),OFFICIAL);assert.equal(hash(),HASH)
 // Before the cycle the official week is returned as the official calendar computes it.
 for(const t of times.slice(0,3)){
  const c=evaluateCycle(save,t),o=evaluateEventsCalendar(save,t)
  assert.equal(c.source,'official');assert.deepEqual(c.activeWeek,o.activeWeek)
  assert.deepEqual(c.priorWeeks.map(w=>w.def.id),o.endedWeeks.slice(0,PRIOR_WEEKS).map(w=>w.def.id))
 }
 // The seam starts where the authored weeks stop, with no gap and no overlap.
 assert.equal(defaultSchedule.weeks.at(-1).endDay,CYCLE_START)
 assert.equal(defaultSchedule.seasons.at(-1).endDay,SERIES_START)
})

test('calendar: 247 contiguous UTC Monday weeks through the week containing 2031-12-31, then nothing',()=>{
 assert.equal(weeks.length,247)
 assert.equal(weeks[0].startDay,CYCLE_START);assert.equal(weeks.at(-1).endDay,CYCLE_END)
 assert.ok(weeks.at(-1).startDay<='2031-12-31'&&'2031-12-31'<weeks.at(-1).endDay)
 weeks.forEach((w,i)=>{
  assert.equal(new Date(w.startDay+'T00:00:00Z').getUTCDay(),1)
  if(i)assert.equal(weeks[i-1].endDay,w.startDay)
  for(let d=0;d<7;d++)assert.deepEqual(cycleWeekAt(utcDate(at(w.startDay+'T00:00:00Z')+d*86400000)),w)
 })
 assert.equal(cycleWeekAt('2027-04-11'),null);assert.equal(cycleWeekAt(CYCLE_END),null);assert.equal(cycleWeekAt('2040-01-01'),null)
 // The shipped validator accepts the official schedule with every generated week appended, with no new warnings.
 const official=validateEventSchedule(defaultSchedule),merged=validateEventSchedule({...defaultSchedule,weeks:[...defaultSchedule.weeks,...weeks]})
 assert.deepEqual(merged.errors,[]);assert.equal(merged.valid,true)
 assert.deepEqual(merged.warnings,official.warnings)
 const taken=new Set([...defaultSchedule.weeks.map(w=>w.id),...defaultSchedule.distinctions.map(d=>d.id),
  ...defaultSchedule.weeks.flatMap(w=>w.objectives.map(o=>o.id))])
 for(const w of weeks){assert.ok(!taken.has(w.id));for(const o of w.objectives)assert.ok(!taken.has(o.id))}
})

test('variety: each game leads once per 8 weeks, never partners itself, and a pair returns only after 17 weeks or more',()=>{
 const last=new Map()
 weeks.forEach((w,k)=>{
  const [a,b]=w.games
  assert.notEqual(a,b);assert.equal(w.objectives[0].games[0],a)
  if(k%8===0)assert.deepEqual(new Set(weeks.slice(k,k+8).map(x=>x.games[0])).size,Math.min(8,weeks.length-k))
  const pair=[a,b].sort().join('+')
  if(last.has(pair))assert.ok(k-last.get(pair)>=17,pair+' at '+k)
  last.set(pair,k)
  assert.equal(w.objectives[2].kind,['active_days','total_points','distinct_games'][k%3])
  if(k)assert.notEqual(weeks[k-1].games[0],a)
 })
 for(const g of ids)assert.ok(weeks.slice(0,8).some(w=>w.games.includes(g)))
 assert.notDeepEqual(weeks[0].games,defaultSchedule.weeks.at(-1).games)
 assert.deepEqual([...ROTATION].sort(),[...ids].sort())
})

test('four languages: names match the official strings, Serbian is Cyrillic, labels are short and spoken',()=>{
 const titles=defaultSchedule.weeks.flatMap(w=>w.objectives.filter(o=>o.kind==='rounds_score'&&o.games?.length===1))
 for(const g of ids){
  const o=titles.find(x=>x.games[0]===g)
  for(const l of LOC)assert.ok(o.title[l].startsWith(GAME_NAMES[g][l]+':'),g+' '+l)
 }
 for(const c of defaultSchedule.campaigns)for(const l of LOC)assert.ok(c.title[l].startsWith(ARC_NAMES[c.arc][l]+':'),c.id+l)
 for(const w of weeks){
  const lab=weekLabels(w)
  for(const l of LOC){
   for(const text of [w.title[l],lab.mark[l],lab.spoken[l],...w.objectives.map(o=>o.title[l])])assert.ok(text.trim().length>0)
   assert.ok(w.title[l].length<=32);assert.ok(lab.spoken[l].length<=90,lab.spoken[l])
  }
  for(const text of [w.title.sr,lab.mark.sr,lab.spoken.sr,...w.objectives.map(o=>o.title.sr)])assert.match(text,/[Ѐ-ӿ]/)
 }
 assert.equal(weekLabels(weeks[0]).spoken.hr,'Tjedni ciljevi: U mjerilu i Nitko. Završi 2 od 3 za pečat.')
 assert.equal(weekLabels(weeks[0]).spoken.sr,'Недељни циљеви: У размери и Нико. Заврши 2 од 3 за печат.')
})

test('stamps only: no distinctions, claims, spotlights, products or new art',()=>{
 for(const w of weeks){
  assert.deepEqual(Object.keys(w).sort(),['endDay','games','id','objectives','requiredObjectives','startDay','title'])
  for(const o of w.objectives)assert.ok(['rounds_score','total_points','distinct_games','active_days'].includes(o.kind))
  const keys=JSON.stringify(w).match(/"[A-Za-z]+":/g).map(k=>k.slice(1,-2))
  for(const k of keys)assert.ok(!['spotlights','productId','route','art','skyArt','tileArt','distinctionId','sku','price'].includes(k),k)
 }
 const s=play(init(),at('2027-04-13T09:00:00Z'),'scale',90,3)
 const c=evaluateCycle(s,at('2027-04-14T09:00:00Z'))
 assert.equal(c.activeWeek.stampEarned,true)
 assert.equal(c.claimableCount,evaluateEventsCalendar(s,at('2027-04-14T09:00:00Z')).claimableCount)
 // A cycle id can never enter the saved record, even if written there.
 assert.deepEqual(readEventRecord({...s,events:{unlocked:[c.activeWeek.def.id],equipped:c.activeWeek.def.id}}),{unlocked:[]})
 assert.equal(claimEventDistinction(s,c.activeWeek.def.id,at('2027-04-14T09:00:00Z')),null)
})

test('season series: UTC season boundaries, the official d/f/c rotation, reused realm, never while an official season runs',()=>{
 const arcs=['dragonfall','frost','clockwork']
 defaultSchedule.seasons.forEach((s,k)=>assert.equal(s.arc,arcs[k%3]))
 assert.equal(cycleSeasonAt('2027-04-07'),null)
 const seen=[]
 for(let t=at(SERIES_START+'T00:00:00Z');t<at(CYCLE_END+'T00:00:00Z');t+=28*86400000){
  const s=cycleSeasonAt(utcDate(t))
  assert.deepEqual({start:at(s.startDay+'T00:00:00Z'),end:at(s.endDay+'T00:00:00Z')},seasonDates(t))
  assert.equal(s.sku,'season-'+s.startDay)
  const src=defaultSchedule.seasons.find(x=>x.id===s.sourceSeasonId)
  assert.equal(src.arc,s.arc);assert.equal(src.realmIndex,s.realmIndex)
  for(const l of LOC)assert.ok(s.title[l].startsWith(ARC_NAMES[s.arc][l]+' · '))
  assert.match(s.spoken.sr,/^Сезона: /)
  seen.push(s)
 }
 assert.equal(seen[0].arc,'frost');assert.equal(seen[0].cycle,2);assert.equal(seen[0].title.en,'Frost · II')
 seen.forEach((s,i)=>{if(i)assert.equal(s.arc,arcs[(arcs.indexOf(seen[i-1].arc)+1)%3])})
 assert.ok(seen.at(-1).startDay<='2031-12-31'&&seen.at(-1).endDay>'2031-12-31')
 assert.equal(cycleSeasonAt(seen.at(-1).endDay),null)
 assert.equal(evaluateCycle(init(),at('2027-03-20T00:00:00Z')).series,null)
})

test('stamp from a real save, prior week kept, UTC day boundary decides the week whatever the device timezone',()=>{
 // Week 1 is To Scale + Nobody. 23:30 UTC Sunday is already Monday 01:30 on a UTC+2 phone: it still counts for week 1.
 let s=play(init(),at('2027-04-14T18:00:00Z'),'scale',70,2)
 s=play(s,at('2027-04-18T23:30:00Z'),'nobody',55)
 let c=evaluateCycle(s,at('2027-04-18T23:59:59Z'))
 assert.equal(c.source,'cycle');assert.equal(c.activeWeek.def.id,'cycle-week-2027-04-12')
 assert.equal(c.activeWeek.completedObjectives,3);assert.equal(c.activeWeek.stampEarned,true);assert.equal(c.activeWeek.daysLeft,1)
 assert.ok(c.labels['cycle-week-2027-04-12'])
 // One second later (UTC Monday) the week is prior, still stamped.
 c=evaluateCycle(s,at('2027-04-19T00:00:00Z'))
 assert.equal(c.activeWeek.def.id,'cycle-week-2027-04-19')
 assert.equal(c.priorWeeks[0].def.id,'cycle-week-2027-04-12');assert.equal(c.priorWeeks[0].stampEarned,true)
 // 00:30 UTC Monday is still Sunday evening in UTC-5: it counts for the new week, not the old.
 const t=play(play(init(),at('2027-04-14T18:00:00Z'),'scale',70,2),at('2027-04-19T00:30:00Z'),'nobody',55)
 const d=evaluateCycle(t,at('2027-04-19T01:00:00Z'))
 assert.equal(d.priorWeeks[0].completedObjectives,1);assert.equal(d.priorWeeks[0].stampEarned,false)
})

test('event memory keeps both completed goals and the stamp after the first qualifying round leaves history',()=>{
 const base=play(init(),at('2027-04-13T10:00:00Z'),'scale',70,3)        // o1 (2 at 60+) and o2 (3 at 50+)
 const after=n=>{let s=base;for(let i=0;i<n;i++)s=play(s,at('2027-04-26T00:00:00Z')+i*100000,'top',40);return s}
 const now=at('2027-04-28T12:00:00Z'),week=s=>evaluateCycle(s,now).priorWeeks.find(w=>w.def.id==='cycle-week-2027-04-12')
 const s509=after(509),s510=play(s509,at('2027-04-27T23:00:00Z'),'top',40)
 assert.equal(s509.history.length,512);assert.equal(s510.history.length,512)
 assert.equal(week(s509).stampEarned,true)
 assert.equal(week(s510).stampEarned,true);assert.equal(week(s510).completedObjectives,2)
 const without={...s510};delete without.eventMemory
 assert.equal(week(without).stampEarned,false);assert.equal(week(without).completedObjectives,1)
})

test('return after a long gap, the end boundary and clock rollback',()=>{
 const s=play(init(),at('2027-04-13T10:00:00Z'),'scale',70,3)
 const gap=evaluateCycle(s,at('2029-06-13T08:00:00Z'))
 assert.equal(gap.source,'cycle');assert.equal(gap.activeWeek.def.startDay,'2029-06-11')
 assert.equal(gap.activeWeek.completedObjectives,0);assert.equal(gap.priorWeeks.length,2);assert.equal(gap.upcomingWeeks.length,3)
 assert.ok(gap.priorWeeks.every(w=>!w.stampEarned))
 assert.ok(gap.series&&gap.series.startDay<='2029-06-13')
 const lastWeek=evaluateCycle(s,at('2032-01-04T23:59:59Z'))
 assert.equal(lastWeek.activeWeek.def.id,'cycle-week-2031-12-29');assert.equal(lastWeek.upcomingWeeks.length,0)
 const beyond=evaluateCycle(s,at('2032-01-05T00:00:00Z'))
 assert.equal(beyond.source,'beyond');assert.equal(beyond.activeWeek,null);assert.equal(beyond.priorWeeks[0].def.id,'cycle-week-2031-12-29')
 assert.equal(evaluateCycle(s,at('2033-03-01T00:00:00Z')).priorWeeks.length,0)
 // Rollback: back before the cycle the official calendar shows, the future-dated rounds do not count; forward again restores.
 const future=at('2027-04-14T10:00:00Z'),back=at('2027-04-10T10:00:00Z')
 const x=evaluateCycle(s,future)
 const y=evaluateCycle(s,back)
 assert.equal(y.source,'official');assert.equal(y.activeWeek.def.id,'week-2027-04-05');assert.equal(y.upcomingWeeks[0].def.id,'cycle-week-2027-04-12')
 assert.equal(y.upcomingWeeks[0].completedObjectives,0)
 assert.deepEqual(evaluateCycle(s,future),x);assert.equal(x.activeWeek.stampEarned,true)
})

test('bounded output at every week of the cycle, and errors for invalid time',()=>{
 const s=init()
 for(let t=at('2027-03-01T00:00:00Z');t<at('2032-03-01T00:00:00Z');t+=7*86400000+3600000){
  const c=evaluateCycle(s,t)
  assert.ok(c.priorWeeks.length<=PRIOR_WEEKS&&c.upcomingWeeks.length<=UPCOMING_WEEKS)
  assert.equal(c.base.activeWeek,c.activeWeek);assert.ok(c.base.endedWeeks.length+c.base.upcomingWeeks.length+(c.base.activeWeek?1:0)<=PRIOR_WEEKS+1+UPCOMING_WEEKS)
  assert.equal(c.base.claimableCount,c.claimableCount);assert.equal(c.base.todayUtc,c.todayUtc)
  assert.ok(c.priorWeeks.every((w,i)=>!i||w.def.startDay<c.priorWeeks[i-1].def.startDay))
  for(const w of [c.activeWeek,...c.priorWeeks,...c.upcomingWeeks].filter(Boolean))assert.equal(!!c.labels[w.def.id],isCycleWeek(w.def))
 }
 for(const bad of [NaN,Infinity,-Infinity,undefined,'1767225600000',null])assert.throws(()=>evaluateCycle(s,bad),RangeError)
 for(const bad of ['2027-02-30','2027-4-12','',null,20270412])assert.throws(()=>cycleWeekAt(bad),RangeError)
 assert.throws(()=>cycleSeasonAt('tomorrow'),RangeError)
 assert.equal(mondayOf(at('2027-04-18T23:59:59Z')),at('2027-04-12T00:00:00Z'))
 // Invalid or future rounds never count: the shipped history filter applies to cycle weeks too.
 const odd={...init(),history:[{game:'scale',mode:'practice',score:90,day:'2027-04-13',ms:1},{game:'scale',mode:'endless',score:101,day:'2027-04-13',ms:1},
  {game:'scale',mode:'endless',score:90,day:'2027-04-16',ms:1},{game:'chess',mode:'endless',score:90,day:'2027-04-13',ms:1}]}
 assert.equal(evaluateCycle(odd,at('2027-04-14T00:00:00Z')).activeWeek.objectives[0].current,0)
})
