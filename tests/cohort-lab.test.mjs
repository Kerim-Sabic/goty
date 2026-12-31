import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate,realms,calibrate,player,seasonMarks,ASSUMPTIONS,LAUNCH} from '../tools/cohort-lab.mjs'
import {init,reward,consumeDaily,earned,collect} from '../packages/game-core/progress.ts'
import {settleSeason,seasonXP,ledger,mayWear,HISTORY_ROUNDS} from '../packages/game-core/achievements.ts'
import {masteryMarks,MASTERY_XP} from '../packages/game-core/mastery.ts'
import {seasonDates,seasonSku,DAY_MS} from '../packages/game-core/seasons.ts'
import {tiers,products} from '../packages/game-core/catalog.ts'
import {ids} from '../packages/game-core/common.ts'

const cal=calibrate(64)
const DAYS=63

// Replay every traced player's rounds through the shipped save code, settling the
// season after each day as the app does, and compare with the lab's own counts.
test('lab progression equals game-core reward, chests, season XP, tiers and mastery marks',()=>{
 const r=simulate({players:120,days:DAYS,seed:7,cal,trace:120,horizons:[DAYS]})
 let checked=0,marks=0,premium=0
 for(const st of r.traces){
  if(!st.entries.length||st.rounds>=HISTORY_ROUNDS)continue
  checked++
  let s={...init(),keepsakes:{start:seasonDates(LAUNCH).start,xp:0,earned:[],goldDays:[]}}
  let day=null
  const settle=now=>{s={...s,keepsakes:settleSeason(s,{awards:[],start:seasonDates(now).start},'p',now)}}
  for(const e of st.entries){
   if(day&&e.day!==day)settle(Date.parse(day)+DAY_MS-1)
   day=e.day
   if(e.mode==='daily')s=consumeDaily(s,e.game,e.day)
   s=reward(s,e)
  }
  settle(Date.parse(day)+DAY_MS-1)
  assert.equal(s.xp,st.xp);assert.equal(s.rounds,st.rounds);assert.equal(s.streak,st.streak)
  for(const [g,id] of ids.entries()){
   const stat=s.stats[id]??{count:0,best:0,xp:0}
   assert.deepEqual([stat.count,stat.best,stat.xp],[st.count[g],st.best[g],st.scoreSum[g]],id)
  }
  let c=s;for(let k=0;k<20;k++)c=collect(c)
  assert.equal(c.opened,Math.min(12,Math.floor(st.rounds/3)));assert.equal(earned(s),c.opened)
  const owned=st.payments.filter(p=>p.sku.startsWith('season-')).map(p=>p.sku)
  const pages=ledger({...s,owned},LAUNCH+DAYS*DAY_MS-1)
  for(const season of Object.values(st.seasons)){
   assert.equal(seasonXP(s,season.sku),season.xp,season.sku)
   const end=Math.min(seasonDates(season.start).end,LAUNCH+DAYS*DAY_MS)-1
   assert.equal(masteryMarks(s.history,undefined,'p',end,season.xp).length,seasonMarks(season),st.cohort+' '+season.sku)
   marks+=seasonMarks(season)
   const page=pages.find(p=>p.sku===season.sku)
   const reached=tiers.filter(t=>season.xp>=t.xp)
   assert.equal(page.tier,reached.length)
   assert.equal(page.paid.length,season.pass?reached.filter(t=>!t.free).length:0)
   premium+=page.paid.length
   for(const t of reached.filter(t=>t.free))assert.ok(mayWear(s,t.id))
  }
 }
 assert.ok(checked>=60,'checked '+checked)
 assert.ok(marks>0&&premium>0,'mastery marks and paid tiers were exercised: '+marks+' '+premium)
})

test('purchases never change play, prices come from the catalog',()=>{
 const o={days:40,seed:2,cal,arrivals:'launch',assumptions:ASSUMPTIONS}
 const price=id=>+products.find(p=>p.id===id).price.match(/[\d.]+/)[0]
 let paid=0
 for(let i=0;i<200;i++){
  const a=player(i,{...o,trace:true,mult:{conversion:0}},cal,()=>{})
  const b=player(i,{...o,trace:true,mult:{conversion:3}},cal,()=>{})
  assert.deepEqual(a.entries,b.entries)
  assert.equal(a.payments.length,0)
  for(const p of b.payments){
   paid++
   assert.equal(p.eur,price(p.sku.startsWith('season-')?'season':p.sku))
   if(p.sku.startsWith('season-'))assert.equal(p.sku,seasonSku(LAUNCH+p.d*DAY_MS))
  }
 }
 assert.ok(paid>20)
})

test('horizons are snapshots of one causal run and players keep their identity across sizes',()=>{
 const long=simulate({players:300,days:90,seed:5,cal,horizons:[7,28,90]})
 const short=simulate({players:300,days:28,seed:5,cal,horizons:[7,28]})
 assert.deepEqual(short.horizons,long.horizons.slice(0,2))
 const small=simulate({players:50,days:30,seed:5,cal,trace:50,horizons:[30]})
 const big=simulate({players:500,days:30,seed:5,cal,trace:50,horizons:[30]})
 assert.deepEqual(small.traces.map(t=>t.entries),big.traces.map(t=>t.entries))
 assert.deepEqual(simulate({players:300,days:28,seed:5,cal,horizons:[28]}).horizons,simulate({players:300,days:28,seed:5,cal,horizons:[28]}).horizons)
})

test('score model matches skill-lab study means and the launch season is half length',()=>{
 for(const [g,v] of Object.entries(cal.error))for(const [k,x] of Object.entries(v))
  assert.ok(Math.abs(x.study-x.model)<1.5,g+' '+k+' '+x.study+' '+x.model)
 const r=simulate({players:200,days:1,seed:1,cal,horizons:[1]})
 assert.equal(r.firstSeason.sku,'season-2026-12-17')
 assert.equal(r.firstSeason.daysLeftAtLaunch,14)
 assert.equal(r.load.dau,200)
 assert.equal(MASTERY_XP,tiers.at(-1).xp)
})

test('real realms conserve gold, cap buildings and report the realm and pass calendars',()=>{
 const c=realms({realms:2,days:35,seed:4,cal})
 assert.equal(c.realmStart,'2026-12-31');assert.equal(c.realmEnd,'2027-01-28');assert.equal(c.passSeasonEnd,'2027-01-14')
 for(const s of c.seasons){
  assert.equal(s.goldCreated-s.goldSpent,s.idleGold,JSON.stringify(s))
  assert.ok(s.buildings<=3*s.crews)
 }
 assert.equal(c.gold.created-c.gold.spent,c.gold.heldAtEnd)
 assert.ok(c.banners.spent<=c.banners.offeredOnVisits&&c.war.attempts===c.banners.spent)
})
