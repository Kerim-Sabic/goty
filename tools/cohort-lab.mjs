// Cohort lab. Synthetic players only: no player records, accounts, services or
// network. Every behaviour number below is an ASSUMPTION, labelled as such and
// listed in ASSUMPTIONS so a report always carries what produced it. The rules
// (XP, tiers, chests, ranks, mastery weeks, season dates, prices, realms) are
// the shipped game-core code or a replica that tests/cohort-lab.test.mjs checks
// against that code player by player.
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {ids,rng,seedFor,utcDate,dailySeed} from '../packages/game-core/common.ts'
import {rankCosts,ranks} from '../packages/game-core/progress.ts'
import {tiers,products} from '../packages/game-core/catalog.ts'
import {DAY_MS,seasonDates,seasonSku,seasonIndex} from '../packages/game-core/seasons.ts'
import {MASTERY_XP,challenges,prestige} from '../packages/game-core/mastery.ts'
import {createWorld,advance,nextSeason,joinCrew,finishRound,scout,attack,raid,build,targets,defense,
 costs,BANNERS,BOSS,siegePairs} from '../packages/game-core/world.ts'
import {study} from './skill-lab.mjs'

export const LAUNCH=Date.UTC(2026,11,31)
export const HORIZONS=[1,7,28,90,180,365]
export const SIZES=[1000,10000,100000]
const digits=(n,p=2)=>Number.isFinite(n)?+n.toFixed(p):null
const pct=(a,b)=>b?digits(100*a/b):0
const roundXP=score=>10+Math.ceil(.6*score)
const price=id=>+products.find(p=>p.id===id).price.match(/[\d.]+/)[0]

// ASSUMPTIONS. Synthetic, not observed. Retention context: GameAnalytics 2026
// benchmarks as summarised by third parties (median D1 ≈22%, D7 ≈4%; top 10%
// ≈40% and ≈12%). Store fees: Apple Small Business Program and Google Play
// 15% tier (official pages, checked 2026-12-31). Everything else is a guess
// meant to be varied, see sensitivity().
export const ASSUMPTIONS={
 label:'SYNTHETIC ASSUMPTIONS, not real player evidence',
 // share: of installs. active: chance to open the game on a day while still a
 // player. tau,k: lifetime survival S(n)=(1+n/tau)^-k in days since install.
 // rounds: base + Poisson(extra) per active day. dailyShare: chance a round is
 // a Daily while one is open. head,learn: effective practice rounds in a game
 // = head + learn*rounds played there, mapped onto skill-lab's 4/16/64/512
 // practice policies. crew: chance to join a realm. Shop odds are per decision.
 cohorts:{
  casual:    {share:.45,active:.4,tau:.5,k:.8,base:1,extra:1.5,dailyShare:.8,head:0,learn:.4,crew:.15,starter:.005,plus:.003,plusYear:.2,pass:.01},
  free:      {share:.25,active:.6,tau:.8,k:.75,base:1,extra:3,dailyShare:.6,head:0,learn:.7,crew:.35,starter:.015,plus:.01,plusYear:.25,pass:.03},
  skilled:   {share:.08,active:.8,tau:2,k:.65,base:2,extra:8,dailyShare:.5,head:32,learn:1,crew:.6,starter:.03,plus:.03,plusYear:.35,pass:.08},
  subscriber:{share:.04,active:.75,tau:3,k:.55,base:2,extra:5,dailyShare:.6,head:4,learn:.8,crew:.6,starter:.3,plus:1,plusYear:.3,pass:.25},
  invited:   {share:.18,active:.6,tau:1.2,k:.7,base:1,extra:3,dailyShare:.6,head:0,learn:.7,crew:.9,starter:.02,plus:.01,plusYear:.25,pass:.04}
 },
 arrivalsDays:28,            // 'steady': installs uniform over the first 28 days
 passAfterXP:180,            // pass decision once per season, at tier 3
 plusOnActiveDay:3,          // subscription decision on the third active day
 plusRenew:.85,graceDays:7,  // monthly renewal odds; lapsed players stop paying after a week
 vat:.2,fee:.15,             // price/(1+vat)*(1-fee); EU/Balkan VAT 17–25%, store fee 15% (30% above $1M)
 roundSeconds:75,            // for session length only
 load:{perRound:2,perActive:3,perCrewActive:6,peakHourShare:.1,burst:3},
 sources:[
  'GameAnalytics mobile benchmarks 2026, summary https://gamedevreports.substack.com/p/gameanalytics-mobile-and-pc-game (read 2026-12-31, secondary)',
  'Apple Small Business Program https://developer.apple.com/app-store/small-business-program/ (2026-12-31)',
  'Google Play service fees https://support.google.com/googleplay/android-developer/answer/112622 (2026-12-31; newer 2026 fee model for EEA/UK/US installs not modelled)'
 ]
}

// SCORES. study() replays every plugin's validate and score on Daily deals for
// scripted policies. Only its summaries are public, so each policy becomes a
// piecewise-linear quantile function through p10, median, p90 and the share at 100.
const POLICIES=[[4,'novice'],[16,'improving'],[64,'informed'],[512,'expert']]
// Knots: p10, median, p90, the share at or above 80 and the share at 100.
export function sampler(s){
 const h=Math.min(1,(s.hundredPct??0)/100),a80=Math.min(1,(s.atLeast80Pct??0)/100)
 const top=1-h
 const known=[[.1,s.p10],[.5,s.median],[.9,s.p90]]
 if(a80>0&&a80<1)known.push([1-a80,80])
 const knots=[[0,s.p10?Math.max(0,2*s.p10-s.median):0],...known.filter(([u])=>u<top).sort((a,b)=>a[0]-b[0])]
 knots.push([top,h>0?100:Math.min(100,Math.max(s.p90,80)+(a80>0?10:(s.p90-s.median)/2))])
 for(let i=1;i<knots.length;i++)knots[i][1]=Math.max(knots[i][1],knots[i-1][1])
 const q=u=>{
  if(u>=top)return h>0?100:knots.at(-1)[1]
  let i=1
  while(u>knots[i][0])i++
  const [a,x]=knots[i-1],[b,y]=knots[i]
  return b>a?x+(y-x)*(u-a)/(b-a):y
 }
 // Shift the curve below 100 until its mean equals the study mean.
 const grid=Array.from({length:2000},(_,j)=>(j+.5)/2000)
 const at=(u,d)=>u>=top&&h>0?100:Math.round(Math.min(100,Math.max(0,q(u)+d)))
 const mean=d=>grid.reduce((t,u)=>t+at(u,d),0)/grid.length
 let lo=-100,hi=100
 for(let k=0;k<40;k++){const m=(lo+hi)/2;if(mean(m)<s.mean)lo=m;else hi=m}
 const shift=(lo+hi)/2
 return u=>at(u,shift)
}
export function calibrate(days=128){
 const r=study(days),games={},content={},error={}
 for(const g of ids){
  const s=r.games[g].scores
  games[g]=POLICIES.map(([,name])=>sampler(s[name]))
  content[g]=r.games[g].content.en.items
  error[g]=Object.fromEntries(POLICIES.map(([,name],i)=>{
   let t=0;const n=4000
   for(let j=0;j<n;j++)t+=games[g][i]((j+.5)/n)
   return [name,{study:s[name].mean,model:digits(t/n)}]
  }))
 }
 return {days,start:r.start,end:r.end,games,content,error}
}
function skillScore(cal,g,e,r){
 const draw=cal.games[g]
 let i=0
 if(e>=512)i=3
 else if(e>4){
  let j=0
  while(e>POLICIES[j+1][0])j++
  const t=(Math.log2(e)-Math.log2(POLICIES[j][0]))/(Math.log2(POLICIES[j+1][0])-Math.log2(POLICIES[j][0]))
  i=r()<t?j+1:j
 }
 return draw[i](r())
}
function poisson(r,mean){
 const l=Math.exp(-mean);let k=0,p=1
 do{k++;p*=r()}while(p>l)
 return k-1
}
const pickWeighted=(w,mask,r)=>{
 let t=0
 for(let g=0;g<8;g++)if(!(mask>>g&1))t+=w[g]
 let x=r()*t
 for(let g=0;g<8;g++)if(!(mask>>g&1)&&(x-=w[g])<=0)return g
 for(let g=7;g>=0;g--)if(!(mask>>g&1))return g
}
function cohortOf(u,cohorts){
 for(const [name,c] of Object.entries(cohorts))if((u-=c.share)<0)return name
 return Object.keys(cohorts).at(-1)
}

// One player over the whole horizon. Play and shop draws use separate streams,
// so paying can never change a score. `on` receives day records for aggregation.
export function player(i,o,cal,on){
 const A=o.assumptions,play=rng(seedFor('cohort-lab',o.seed,i,'play')),shop=rng(seedFor('cohort-lab',o.seed,i,'shop'))
 const cohort=cohortOf(play(),A.cohorts),C=A.cohorts[cohort],mult=o.mult??{}
 const install=o.arrivals==='launch'?0:Math.floor(play()*A.arrivalsDays)
 const life=C.tau*(mult.retention??1)*(play()**(-1/C.k)-1)
 const w=ids.map(()=>-Math.log(1-play()))
 const conv=mult.conversion??1
 const st={i,cohort,install,life,xp:0,rounds:0,dailies:0,streak:0,bestStreak:0,lastDaily:null,count:new Array(8).fill(0),
  best:new Array(8).fill(0),scoreSum:new Array(8).fill(0),crew:shop()<C.crew,activeDays:0,
  starter:false,plus:null,plusUntil:0,payments:[],claims:new Set(),seasons:{},entries:o.trace?[]:null}
 let season=null
 const close=()=>{if(season)st.seasons[season.sku]=season}
 for(let d=install;d<o.days;d++){
  const n=d-install,ms=LAUNCH+d*DAY_MS
  const alive=n<life||n===0
  const today=alive&&(n===0||play()<C.active)
  // Subscription renewal runs on its own clock while the player still exists.
  if(st.plus==='month'&&ms>=st.plusUntil&&st.plusUntil){
   if(n<life+A.graceDays&&shop()<A.plusRenew){st.plusUntil+=30*DAY_MS;st.payments.push({d,sku:'plus-month',eur:price('plus-month')})}
   else{st.plus=null}
  }
  if(st.plus==='year'&&ms>=st.plusUntil)st.plus=null
  if(!today){on(st,d,null);continue}
  st.activeDays++;st.lastActive=d
  const sku=seasonSku(ms)
  if(season?.sku!==sku){
   close()
   const start=seasonDates(ms).start
   season=st.seasons[sku]??{sku,start,xp:0,pass:false,decided:false,
    weeks:challenges(start).filter(c=>c.scope==='week').map(c=>({kind:c.kind,target:c.target,min:c.min??0,games:0,peak:0,days:0,dailies:0})),
    twins:challenges(start).filter(c=>c.solo).map(c=>({...c.solo,seen:new Set()}))}
   st.seasons[sku]=season
  }
  const wk=season.weeks[Math.floor((ms-season.start)/(7*DAY_MS))]
  wk.days++
  if(!st.starter&&st.activeDays===1&&shop()<C.starter*conv){st.starter=true;st.payments.push({d,sku:'starter',eur:price('starter')})}
  if(!st.plus&&st.activeDays===A.plusOnActiveDay&&!st.plusTried){
   st.plusTried=true
   if(shop()<Math.min(1,C.plus*conv)){
    const year=shop()<C.plusYear
    st.plus=year?'year':'month';st.plusUntil=ms+(year?365:30)*DAY_MS
    st.payments.push({d,sku:year?'plus-year':'plus-month',eur:price(year?'plus-year':'plus-month')})
   }
  }
  const rounds=C.base+poisson(play,C.extra)
  let done=0,day={rounds:0,dailies:0}
  for(let k=0;k<rounds;k++){
   const daily=done!==255&&play()<C.dailyShare
   const g=pickWeighted(w,daily?done:0,play)
   if(daily)done|=1<<g
   const game=ids[g]
   const score=skillScore(cal,game,C.head+C.learn*st.count[g],play)
   st.count[g]++;st.best[g]=Math.max(st.best[g],score);st.scoreSum[g]+=score
   st.rounds++;st.xp+=roundXP(score);season.xp+=roundXP(score)
   wk.games|=1<<g;if(score>=85)wk.peak|=1<<g
   for(const t of season.twins)if(score>=t.min)t.seen.add(t.kind==='steady'?d:g)
   if(daily){
    st.dailies++;wk.dailies++;day.dailies++
    if(st.lastDaily!==d){st.streak=st.lastDaily!=null&&d-st.lastDaily<=3?st.streak+1:1;st.lastDaily=d;st.bestStreak=Math.max(st.bestStreak,st.streak)}
   }
   day.rounds++
   if(st.entries)st.entries.push({game,seed:daily?dailySeed(game,utcDate(ms)):seedFor('cohort-lab',o.seed,i,st.rounds),mode:daily?'daily':'endless',day:utcDate(ms),score,ms:A.roundSeconds*1000})
  }
  if(!season.decided&&season.xp>=A.passAfterXP){
   season.decided=true
   if(shop()<C.pass*conv){season.pass=true;st.payments.push({d,sku,eur:price('season')})}
  }
  if(st.plus)st.claims.add(new Date(ms).getUTCMonth())
  on(st,d,day)
 }
 close()
 return st
}
// The same counts game-core reads. Kinds and targets come from challenges().
export function weekDone(wk){
 const bits=x=>{let n=0;for(;x;x&=x-1)n++;return n}
 const count=wk.kind==='variety'?bits(wk.games):wk.kind==='peak'?bits(wk.peak):wk.kind==='days'?wk.days:wk.dailies
 return count>=wk.target
}
// Crew challenges are not modelled for the population; their solo twins are, from the same rounds.
export const seasonMarks=s=>s.xp>=MASTERY_XP?s.weeks.filter(weekDone).length+(s.twins??[]).filter(t=>t.seen.size>=t.target).length:0
const freeTier=xp=>tiers.filter(t=>t.free&&xp>=t.xp).length
const tierOf=xp=>tiers.filter(t=>xp>=t.xp).length
const rankIndex=sum=>rankCosts.filter(c=>sum>=c).length-1

function quant(a){
 if(!a.length)return {n:0}
 const s=Float64Array.from(a).sort(),at=f=>s[Math.min(s.length-1,Math.floor(f*s.length))]
 let t=0;for(const v of s)t+=v
 return {n:s.length,mean:digits(t/s.length),p50:at(.5),p90:at(.9),p99:at(.99)}
}

// THE POPULATION. One pass per player; horizons are cumulative snapshots of
// the same run, so a 7-day number equals a run that stops on day 7.
export function simulate(opts={}){
 const t0=performance.now()
 const o={players:1000,days:365,seed:1,arrivals:'launch',horizons:HORIZONS,assumptions:ASSUMPTIONS,...opts}
 const cal=o.cal??calibrate(o.calibrationDays??128)
 const hs=o.horizons.filter(h=>h<=o.days)
 const daily=Array.from({length:o.days},()=>({dau:0,rounds:0,dailies:0,crew:0,installs:0,eur:0}))
 const retain={},snaps=hs.map(h=>({h,rows:[]}))
 const traces=[]
 for(let i=0;i<o.players;i++){
  const st=player(i,o,cal,(st,d,day)=>{
   if(d===st.install)daily[d].installs++
   if(day){
    const D=daily[d];D.dau++;D.rounds+=day.rounds;D.dailies+=day.dailies;if(st.crew)D.crew++
    const n=d-st.install
    for(const k of [1,7,28,90,180])if(n===k)(retain[k]??=0,retain[k]++)
   }
   for(const p of st.payments)if(p.d===d&&!p.seen){p.seen=1;daily[d].eur+=p.eur}
   for(const s of snaps)if(s.h-1===d)s.rows.push(snapshot(st,d))
  })
  if(o.trace&&i<o.trace)traces.push(st)
 }
 const eligible=k=>o.arrivals==='launch'?(o.days>k?o.players:0):daily.slice(0,Math.max(0,o.days-k)).reduce((a,b)=>a+b.installs,0)
 const report={label:ASSUMPTIONS.label,players:o.players,days:o.days,seed:o.seed,arrivals:o.arrivals,
  launch:utcDate(LAUNCH),firstSeason:{sku:seasonSku(LAUNCH),daysLeftAtLaunch:(seasonDates(LAUNCH).end-LAUNCH)/DAY_MS},
  calibration:{days:cal.days,from:cal.start,to:cal.end,meanError:cal.error,contentItems:cal.content},
  retention:Object.fromEntries([1,7,28,90,180].filter(k=>eligible(k)).map(k=>['D'+k,pct(retain[k]??0,eligible(k))])),
  horizons:snaps.map(s=>summarise(s,o,cal)),
  load:load(daily,o),
  ms:0}
 report.ms=Math.round(performance.now()-t0)
 if(o.trace)report.traces=traces
 return report
}
function snapshot(st,d){
 const seasons=Object.values(st.seasons)
 const legend=st.scoreSum.filter(x=>x>=rankCosts[7]).length
 const topRank=Math.max(...st.scoreSum.map(rankIndex))
 const best=Math.max(0,...seasons.map(s=>s.xp))
 return {cohort:st.cohort,installed:st.install<=d,active:st.lastActive===d,rounds:st.rounds,xp:st.xp,dailies:st.dailies,
  chestsFull:st.rounds>=36,topRank,legend,bestStreak:st.bestStreak,crew:st.crew,
  freeTiers:freeTier(best),pass40:seasons.some(s=>s.xp>=MASTERY_XP),
  coverage:st.count.map((n,g)=>n),
  seasons:seasons.map(s=>({sku:s.sku,xp:s.xp,pass:s.pass,marks:seasonMarks(s)})),
  paid:st.payments.filter(p=>p.d<=d).reduce((a,p)=>a+p.eur,0),
  buys:st.payments.filter(p=>p.d<=d).map(p=>p.sku.startsWith('season-')?'season':p.sku),
  plus:!!st.plus,claims:st.claims.size}
}
function summarise({h,rows},o,cal){
 const A=o.assumptions,inst=rows.filter(r=>r.installed),N=inst.length||1
 const by={}
 for(const r of inst)(by[r.cohort]??=[]).push(r)
 const items=ids.map(g=>cal.content[g])
 const seen=(n,K)=>1-(1-1/K)**n
 const exhausted=r=>r.coverage.some((n,g)=>seen(n,items[g])>=.9)
 const cohort=list=>({installs:list.length,roundsPerInstall:digits(list.reduce((a,r)=>a+r.rounds,0)/(list.length||1),1),
  chestsFullPct:pct(list.filter(r=>r.chestsFull).length,list.length),
  keeperPlusPct:pct(list.filter(r=>r.topRank>=3).length,list.length),
  legendPct:pct(list.filter(r=>r.legend>0).length,list.length),
  tier40Pct:pct(list.filter(r=>r.pass40).length,list.length),
  poolExhaustedPct:pct(list.filter(exhausted).length,list.length),
  payerPct:pct(list.filter(r=>r.paid>0).length,list.length),
  eurPerInstall:digits(list.reduce((a,r)=>a+r.paid,0)/(list.length||1))})
 // Seasons: every pass season touched by the horizon.
 const seasons={}
 for(const r of inst)for(const s of r.seasons){
  const x=seasons[s.sku]??={sku:s.sku,players:0,passes:0,tier10:0,tier20:0,tier40:0,marks:[0,0,0,0,0],rank:[0,0,0,0],waitingPremium:0}
  x.players++;if(s.pass)x.passes++
  const t=tierOf(s.xp);if(t>=10)x.tier10++;if(t>=20)x.tier20++;if(t>=40)x.tier40++
  x.marks[s.marks]++;x.rank[prestige(s.marks).rank]++
  if(!s.pass&&tiers.some(v=>!v.free&&s.xp>=v.xp))x.waitingPremium++
 }
 const gross=inst.reduce((a,r)=>a+r.paid,0),net=gross/(1+A.vat)*(1-A.fee)
 const buys={};for(const r of inst)for(const b of r.buys)buys[b]=(buys[b]??0)+1
 const xp=inst.reduce((a,r)=>a+r.xp,0),rounds=inst.reduce((a,r)=>a+r.rounds,0)
 return {days:h,installs:inst.length,
  rounds:quant(inst.map(r=>r.rounds)),xp:quant(inst.map(r=>r.xp)),bestStreak:quant(inst.map(r=>r.bestStreak)),
  mastery:{keeperPlusPct:pct(inst.filter(r=>r.topRank>=3).length,N),masterPlusPct:pct(inst.filter(r=>r.topRank>=5).length,N),
   legendPct:pct(inst.filter(r=>r.legend>0).length,N),legendGames:quant(inst.map(r=>r.legend))},
  exhaustion:{chestsFullPct:pct(inst.filter(r=>r.chestsFull).length,N),allFreeTiersPct:pct(inst.filter(r=>r.freeTiers===10).length,N),
   tier40Pct:pct(inst.filter(r=>r.pass40).length,N),onePool90Pct:pct(inst.filter(exhausted).length,N),
   allPools90Pct:pct(inst.filter(r=>r.coverage.every((n,g)=>seen(n,items[g])>=.9)).length,N),
   plusAllMonthlyPct:pct(inst.filter(r=>r.claims>=12).length,N)},
  seasons:Object.values(seasons).sort((a,b)=>a.sku<b.sku?-1:1).map(s=>({...s,passPct:pct(s.passes,s.players),tier40Pct:pct(s.tier40,s.players)})),
  currency:{xpCreated:xp,xpPerRound:digits(xp/(rounds||1)),scoutsCreated:rounds,chestsCreated:inst.reduce((a,r)=>a+Math.min(12,Math.floor(r.rounds/3)),0)},
  commerce:{buys,payerPct:pct(inst.filter(r=>r.paid>0).length,N),grossEur:digits(gross),netEur:digits(net),
   netPerInstall:digits(net/N,3),plusActive:inst.filter(r=>r.plus).length},
  crews:{members:inst.filter(r=>r.crew).length},
  cohorts:Object.fromEntries(Object.entries(by).map(([k,v])=>[k,cohort(v)]))}
}
function load(daily,o){
 const L=o.assumptions.load,s=o.assumptions.roundSeconds
 let peak={day:0,requests:0}
 const rows=daily.map((D,d)=>{
  const requests=D.rounds*L.perRound+D.dau*L.perActive+D.crew*L.perCrewActive
  if(requests>peak.requests)peak={day:d,requests}
  return requests
 })
 const D=daily[peak.day]
 const hour=peak.requests*L.peakHourShare
 return {assumption:'peak hour holds '+L.peakHourShare*100+'% of a day, minute bursts ×'+L.burst,
  peakDay:utcDate(LAUNCH+peak.day*DAY_MS),dau:D?.dau??0,rounds:D?.rounds??0,requestsPerDay:peak.requests,
  peakRps:digits(hour/3600,2),burstRps:digits(hour/3600*L.burst,2),
  concurrent:Math.round((D?.rounds??0)*L.peakHourShare*s/3600),
  dau28:daily[27]?.dau??null,dau90:daily[89]?.dau??null,dau365:daily[364]?.dau??null,total:rows.reduce((a,b)=>a+b,0)}
}

// CREWS. A sample of real realms through world.ts: the same calls the server
// makes, with members drawn from the cohorts weighted by their crew odds.
export function realms(opts={}){
 const t0=performance.now()
 const o={realms:8,days:90,seed:1,small:true,assumptions:ASSUMPTIONS,...opts}
 const cal=o.cal??calibrate(o.calibrationDays??128)
 const A=o.assumptions,names=Object.keys(A.cohorts)
 const wts=names.map(n=>A.cohorts[n].share*A.cohorts[n].crew),tw=wts.reduce((a,b)=>a+b,0)
 const out={label:A.label,realms:o.realms,days:o.days,small:o.small,seasons:[],calls:0,ms:0}
 const tally={gold:0,income:0,relics:0,ruins:0,spent:0,buildings:0,banners:0,spentBanners:0,captures:0,attempts:0,scoutsMade:0,scoutsUsed:0,raids:0,golden:0,siegeDays:0,saturdays:0,held:0}
 for(let k=0;k<o.realms;k++){
  const r=rng(seedFor('cohort-lab',o.seed,'realm',k))
  let w=createWorld(seedFor('cohort-lab',o.seed,'world',k),o.small,LAUNCH)
  out.realmStart??=utcDate(w.start);out.realmEnd??=utcDate(w.end)
  out.passSeasonEnd??=utcDate(seasonDates(LAUNCH).end)
  const members=[]
  for(const c of w.crews)for(let j=0;j<w.limit;j++){
   let u=r()*tw,ci=0
   while((u-=wts[ci])>0&&ci<names.length-1)ci++
   const C=A.cohorts[names[ci]]
   const life=C.tau*(r()**(-1/C.k)-1)
   members.push({name:'p'+k+'-'+c.id+'-'+j,crew:c.id,C,life,hour:Math.floor(r()*24),count:new Array(8).fill(0)})
   w=joinCrew(w,members.at(-1).name,c.id,LAUNCH)
  }
  let seasonStats=null
  const open=()=>{seasonStats={start:utcDate(w.start),captures:0,goldCreated:0,goldSpent:0,buildings:0}}
  open()
  // Gold is conserved within a realm season: made minus spent is what the crews hold
  // when it ends. A new season starts every crew at zero, so that remainder expires.
  const finish=()=>{
   const before=w.crews.reduce((a,c)=>a+c.gold,0)
   const end=advance(w,Math.min(w.end,Math.max(w.now,LAUNCH+o.days*DAY_MS)))
   const held=end.crews.reduce((a,c)=>a+c.gold,0)
   tally.income+=held-before;seasonStats.goldCreated+=held-before
   const owned=end.crews.map(c=>end.tiles.filter(t=>t.owner===c.id).length)
   const awards=end.awards.filter(a=>a.day*DAY_MS>=w.start).length
   tally.held+=held;tally.golden+=awards
   out.seasons.push({...seasonStats,realm:k,end:utcDate(end.now),awards,idleGold:held,
    ground12:owned.filter(n=>n>=(o.small?12:18)).length,crews:end.crews.length,maxOwned:Math.max(...owned)})
  }
  for(let d=0;d<o.days;d++){
   const dayStart=LAUNCH+d*DAY_MS
   if(dayStart>=w.end){finish();w=nextSeason(w,dayStart);open()}
   const order=members.filter(m=>(d<m.life||d===0)&&(d===0||r()<m.C.active))
   for(const m of order)m.at=dayStart+m.hour*3600e3+Math.floor(r()*3600e3)
   order.sort((a,b)=>a.at-b.at)
   if(new Date(dayStart).getUTCDay()===6){tally.saturdays++;if(siegePairs(advance(w,dayStart+12*3600e3)).length)tally.siegeDays++}
   for(const m of order){
    const at=m.at
    const before=w.crews.reduce((a,c)=>a+c.gold,0)
    w=advance(w,at);out.calls++
    const income=w.crews.reduce((a,c)=>a+c.gold,0)-before
    tally.income+=income;seasonStats.goldCreated+=income
    const me=()=>w.players[m.name],mine=()=>w.crews[m.crew]
    tally.banners+=me().banners
    const rounds=m.C.base+poisson(r,m.C.extra)
    for(let x=0;x<rounds;x++){w=finishRound(w,m.name,at);out.calls++;tally.scoutsMade++}
    const rim=w.tiles.filter(t=>!t.protected&&!t.water&&!mine().visible.includes(t.id)&&w.adj[t.id].some(i=>w.tiles[i].owner===m.crew))
    if(rim.length&&me().scouts>0){
     const g0=mine().gold
     w=scout(w,m.name,rim[Math.floor(r()*rim.length)].id,at);out.calls++;tally.scoutsUsed++
     const found=mine().gold-g0;tally.relics+=found;seasonStats.goldCreated+=found
    }
    for(const id of mine().visible){
     if(w.tiles[id].feature!=='ruins'||mine().cleared.includes(id))continue
     const g=w.tiles[id].game,gi=ids.indexOf(g)
     const score=skillScore(cal,g,m.C.head+m.C.learn*m.count[gi]++,r)
     const g0=mine().gold
     w=raid(w,m.name,id,score,at);out.calls++;tally.raids++
     const won=mine().gold-g0;tally.ruins+=won;seasonStats.goldCreated+=won
     break
    }
    const tries=Math.min(me().banners,Math.max(1,Math.round(rounds/2)))
    for(let x=0;x<tries;x++){
     const list=targets(w,m.name)
     if(!list.length)break
     const id=list.map(id=>({id,c:defense(w,id,at)+r()*15})).sort((a,b)=>a.c-b.c)[0].id
     const g=w.tiles[id].game,gi=ids.indexOf(g)
     const score=skillScore(cal,g,m.C.head+m.C.learn*m.count[gi]++,r)
     const was=w.tiles[id].owner,g1=mine().gold
     w=attack(w,m.name,id,score,at);out.calls++;tally.attempts++;tally.spentBanners++
     // A capture of an unscouted hex discovers it, and a relic there pays out.
     const found=mine().gold-g1;tally.relics+=found;seasonStats.goldCreated+=found
     if(w.tiles[id].owner===m.crew&&was!==m.crew){tally.captures++;seasonStats.captures++}
    }
    const c=mine()
    for(const b of ['market','watchtower','road','harbor','wall','beacon']){
     if(c.buildings.length>=3||c.buildings.includes(b)||c.gold<costs[b])continue
     w=build(w,m.crew,b,ids[Math.floor(r()*8)],at);out.calls++
     tally.spent+=costs[b];tally.buildings++;seasonStats.goldSpent+=costs[b];seasonStats.buildings++
     break
    }
   }
  }
  finish()
 }
 const created=tally.income+tally.relics+tally.ruins
 out.gold={created,income:tally.income,relics:tally.relics,ruins:tally.ruins,spent:tally.spent,heldAtEnd:tally.held,
  buildings:tally.buildings,spentShare:pct(tally.spent,created),expiredShare:pct(tally.held,created),goldenAwards:tally.golden}
 out.banners={offeredOnVisits:tally.banners,spent:tally.spentBanners,usePct:pct(tally.spentBanners,tally.banners),perDayCap:BANNERS}
 out.scouts={made:tally.scoutsMade,used:tally.scoutsUsed,usePct:pct(tally.scoutsUsed,tally.scoutsMade)}
 out.war={attempts:tally.attempts,captures:tally.captures,winPct:pct(tally.captures,tally.attempts),raids:tally.raids,raidThreshold:BOSS}
 out.siege={saturdays:tally.saturdays,withEligiblePair:tally.siegeDays}
 out.ms=Math.round(performance.now()-t0)
 return out
}

// COMMERCIAL SENSITIVITY. Same seed, one change at a time. Revenue is booking
// arithmetic on the listed euro prices, never a forecast; price changes are
// reported as linear because no elasticity evidence exists here.
export function sensitivity(opts={}){
 const o={players:10000,days:90,seed:1,...opts}
 const cal=o.cal??calibrate(128)
 const run=(label,extra)=>{
  const r=simulate({...o,cal,horizons:[o.days],...extra})
  const h=r.horizons.at(-1)
  return {label,netEur:h.commerce.netEur,netPerInstall:h.commerce.netPerInstall,payerPct:h.commerce.payerPct,rounds:h.rounds.mean}
 }
 const base=run('base',{})
 const rows=[base,run('conversion ×0.5',{mult:{conversion:.5}}),run('conversion ×2',{mult:{conversion:2}}),
  run('retention ×0.7',{mult:{retention:.7}}),run('retention ×1.3',{mult:{retention:1.3}})]
 const fee30=(1-.3)/(1-ASSUMPTIONS.fee)
 rows.push({label:'store fee 30%',netEur:digits(base.netEur*fee30),netPerInstall:digits(base.netPerInstall*fee30,3),payerPct:base.payerPct,rounds:base.rounds})
 return {players:o.players,days:o.days,rows}
}

export function lab({sizes=SIZES,days=365,seed=1,realmCount=8}={}){
 const cal=calibrate(128)
 const runs=sizes.map(players=>simulate({players,days,seed,cal}))
 const steady=simulate({players:sizes.at(-1),days,seed,cal,arrivals:'steady',horizons:[days]})
 return {label:ASSUMPTIONS.label,node:process.version,assumptions:ASSUMPTIONS,
  runs:runs.map(r=>({...r,calibration:undefined})),calibration:runs[0].calibration,
  steadyLoad:{players:steady.players,load:steady.load,retention:steady.retention,ms:steady.ms},
  crews:realms({realms:realmCount,days,seed,cal}),
  sensitivity:sensitivity({seed,cal})}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=k=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:undefined}
 const report=lab({sizes:(arg('sizes')??SIZES.join(',')).split(',').map(Number),days:+(arg('days')??365),seed:+(arg('seed')??1),realmCount:+(arg('realms')??8)})
 const text=JSON.stringify(report,null,1)
 const out=arg('out')
 if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,text);console.log('wrote',out,text.length,'bytes')}
 else console.log(text)
}
