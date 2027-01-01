// Economy years. Two years of scripted play, earning, claiming, buying, refunding, cancelling and
// restoring, run day by day through the shipped rules. Pure local: no network, accounts, stores,
// services, files read at run time or dependencies. Node 24, Linux and Windows.
//
// What is REAL here: every rule call. Rounds go through progress.consumeDaily/reward, chests through
// collect, the pass through achievements.settleSeason/ledger/mayWear/wear/kit, ownership through
// receipts.rights/planTerms/mirrorRights, monthly looks through monthly.canClaimMonth/chooseMonthly,
// event seals through events.evaluateEventsCalendar/claimEventDistinction, free sets through
// expedition.earnedCollections, the solo map through world.ts + practice.ts as src/campaign.ts
// drives it, backups through backup.restoreBackup/publicBackup, and server settlement through
// server/local.ts (the same engine as the cloud).
// What is a REPLICA: reconcileWardrobe below follows supabase/migrations/20270101002000_wardrobe.sql as
// superseded by 20270101130000_wardrobe_coverage.sql. The replica was written from the written brief while
// that file did not exist yet, so equality with it is UNVERIFIED until tests/economy-years.test.mjs runs its
// parity case on scratch PostgreSQL (it skips, and says so, when none is configured).
// What is ASSUMED: every behaviour in SCRIPTS (who plays when, how many rounds, what scores, what they
// buy and when). These are test scripts, not players. Nothing here estimates users, conversion or revenue.
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {ids,rng,seedFor,utcDate,dailySeed,points} from '../packages/game-core/common.ts'
import {init,consumeDaily,reward,collect,nextPrize,gameRank,ranks,heroLevel} from '../packages/game-core/progress.ts'
import {tiers,products} from '../packages/game-core/catalog.ts'
import {rights,mirrorRights,planTerms} from '../packages/game-core/receipts.ts'
import {settleSeason,ledger,mayWear,wear,kit,hasPlus} from '../packages/game-core/achievements.ts'
import {DAY_MS,seasonDates,seasonSku} from '../packages/game-core/seasons.ts'
import {canClaimMonth,chooseMonthly,claimedMonths} from '../packages/game-core/monthly.ts'
import {evaluateEventsCalendar,claimEventDistinction} from '../packages/game-core/events.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
import {restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew,finishRound,scout,canScout,targets,inspectHex,attackTicket,settleAttack,
 build,costs,advance} from '../packages/game-core/world.ts'
import {opponents,tickPractice} from '../packages/game-core/practice.ts'
import {lightLantern,lightOffer} from '../packages/game-core/lanterns.ts'

export const LAUNCH=Date.UTC(2026,11,31)             // plus.ts launchDay, cohort-lab LAUNCH
export const HORIZONS=[1,7,30,90,180,365,730]
const ME='traveller'                                  // src/campaign.ts local
const NOON=12*3600000
const EVENT_ENDS=new Set(evaluateEventsCalendar(init(),LAUNCH).distinctions.map(x=>x.endDay))
export const EVENTS_END=[...EVENT_ENDS].sort().at(-1)
// The calendar reads the save's history and event record only. Scripts with the same play share it
// until a reinstall changes their history, so the key includes both.
const eventCache=new Map()
function events(save,now,play){
 const key=[play,now,save.rounds,save.history.length,save.history[0]?.day,JSON.stringify(save.events??null)].join('|')
 if(!eventCache.has(key))eventCache.set(key,evaluateEventsCalendar(save,now))
 return eventCache.get(key)
}
const price=id=>+products.find(p=>p.id===id).price.match(/[\d.]+/)[0]
const list=sku=>price(sku.startsWith('season-')?'season':sku)

// ASSUMED behaviour. active(d): plays on day d (0 = launch day). dailies: Daily games per active day,
// endless: extra rounds, score: mean and half-range of a uniform score, war: attacks per day (each a
// War round), scouts spent per day, whether the crew builds and lights lanterns. `shop` ops are dated
// in days since launch. Every paid script names the free script it copies, so the two play the same
// rounds with the same scores and any gameplay difference can only come from ownership.
const every=()=>true
const threeDays=d=>d%7===0||d%7===2||d%7===4
const lapse=d=>d<45||d>=300
const PLAY={
 casual:{active:threeDays,dailies:2,endless:0,score:[55,25],war:1,scouts:1,build:false},
 regular:{active:every,dailies:8,endless:2,score:[72,20],war:3,scouts:2,build:true},
 grinder:{active:every,dailies:8,endless:40,score:[90,10],war:5,scouts:5,build:true},
 returner:{active:lapse,dailies:8,endless:2,score:[72,20],war:3,scouts:2,build:true}
}
export const SCRIPTS={
 'free-casual':{play:'casual',shop:[]},
 'free-regular':{play:'regular',shop:[]},
 'free-grinder':{play:'grinder',shop:[]},
 'free-returner':{play:'returner',shop:[]},
 // Buys the dated pass on the first day of every season it plays.
 'pass-first-day':{play:'regular',twin:'free-regular',shop:[{every:'season',at:'first',op:'buy',sku:'pass'}]},
 // Buys it on the last day of every season. The comment in achievements.ts says buying late opens all.
 'pass-last-day':{play:'regular',twin:'free-regular',shop:[{every:'season',at:'last',op:'buy',sku:'pass'}]},
 // Starter on day 0 refunded on day 2, the pass of season 2 refunded 10 days after purchase.
 'refunder':{play:'regular',twin:'free-regular',shop:[{day:0,op:'buy',sku:'starter',tag:'s'},{day:2,op:'refund',tag:'s'},
  {day:15,op:'buy',sku:'pass',tag:'p'},{day:25,op:'refund',tag:'p'},{day:43,op:'buy',sku:'pass'}]},
 // Monthly plan from day 1, cancelled on day 181 (runs to the end of its paid term), back on day 300,
 // the term that claimed October and November 2027 refunded on day 320 and a new plan on day 321. Claims each
 // month's look on the first day it can.
 'plus-monthly':{play:'regular',twin:'free-regular',shop:[{day:1,op:'subscribe',sku:'plus-month'},{day:181,op:'cancel',sku:'plus-month'},
  {day:300,op:'subscribe',sku:'plus-month'},{day:320,op:'refund-term',sku:'plus-month'},{day:321,op:'subscribe',sku:'plus-month'}]},
 // Annual plan on day 5, refunded on day 100; a second year bought on day 380 and kept.
 'plus-annual':{play:'casual',twin:'free-casual',shop:[{day:5,op:'subscribe',sku:'plus-year'},{day:100,op:'refund-term',sku:'plus-year'},
  {day:380,op:'subscribe',sku:'plus-year'}]},
 // Every deliverable one-time item on day 0 plus every pass. Heaviest spend against the heaviest play.
 'collector':{play:'grinder',twin:'free-grinder',shop:[...['dominion','starter'].map(sku=>({day:0,op:'buy',sku})),
  {every:'season',at:'first',op:'buy',sku:'pass'},{day:0,op:'subscribe',sku:'plus-year'},{day:365,op:'subscribe',sku:'plus-year'}]},
 // Pays, then reinstalls on day 400: once from an opt-in backup, once with nothing.
 'reinstall-backup':{play:'regular',twin:'free-regular',shop:[{every:'season',at:'first',op:'buy',sku:'pass'},{day:400,op:'reinstall',backup:true}]},
 'reinstall-fresh':{play:'regular',twin:'free-regular',shop:[{every:'season',at:'first',op:'buy',sku:'pass'},{day:400,op:'reinstall',backup:false}]},
 // Signs out on day 200 for 10 days, then back in.
 'account-switch':{play:'regular',twin:'free-regular',shop:[{every:'season',at:'first',op:'buy',sku:'pass'},{day:0,op:'subscribe',sku:'plus-month'},
  {day:200,op:'signout'},{day:210,op:'signin'}]},
 // The store lists the same pass twice (day 3). Both rows are refunded on day 8, then on day 9 a delayed
 // webhook arrives whose snapshot is from day 7 and still shows the pass as owned.
 'duplicate':{play:'casual',twin:'free-casual',shop:[{day:3,op:'buy',sku:'pass',tag:'a'},{day:3,op:'buy',sku:'pass',tag:'b'},
  {day:8,op:'refund',tag:'a'},{day:8,op:'refund',tag:'b'},{day:9,op:'stale'}]}
}
export const ASSUMPTIONS={
 label:'SCRIPTED BEHAVIOUR, not players. No users, conversion, prices beyond catalog.ts list prices, or revenue.',
 play:'PLAY: rounds, scores (uniform in mean ± range), War attacks and scouts per active day',
 plans:'A monthly term is 30 days and an annual term 365 days. No billing retry or grace period is modelled.',
 entitlements:'CONFIGURATION: the simulated store gives every SKU (each dated season pass, plus-month, plus-year) its own entitlement keyed by that SKU. If production puts several dated passes behind one shared entitlement, rights() returns only the one named by its product_identifier, and every pass and restore figure here would be too high. A test pins that behaviour. The real store configuration is NOT verified.',
 stale:'A stale webhook counts as ignored only when its older snapshot lists something the stored inventory no longer has and the stored inventory is unchanged afterwards.',
 refunds:'A refund sets refunded_at on that store transaction. The entitlement row is left in place, the stricter case.',
 sync:'The app asks the purchases function once per active day and on every shop op, as_of = the day at noon.',
 backup:'An opt-in backup is the journey as publicBackup() writes it on the day before a reinstall.',
 excluded:'Not modelled: Duel, Siege, raids, gifts, Petalreach, atlas cards (so Harbor, the 24-card set, cannot be reached here), crews of other humans.'
}

// Replica of public.reconcile_wardrobe as superseded by 20270101130000_wardrobe_coverage.sql (which adds
// monthly_wardrobe.other_start to the function in 20270101002000_wardrobe.sql). state is one store_snapshots
// row plus its monthly_wardrobe rows: {owned,checked,claims:[{month,sandbox,plan,term_start,claimed_at,other_start}]}.
// other_start: start of the OTHER plan's term that was verified (in items, unrefunded, started) in the same
// sandbox when the claim was inserted, or null (also null for rows written before the column existed).
const otherPlan=id=>id==='plus-month'?'plus-year':'plus-month'
export function reconcileWardrobe(state,{items,as_of,claim_month,terms,allow_test}){
 const providerMonth=new Date(as_of).getUTCMonth()
 if(state.checked>as_of)return state.owned
 if(state.checked===as_of)items=items.filter(x=>state.owned.includes(x))
 const exact=(id,start,sandbox)=>terms.find(t=>t.id===id&&t.start===start&&t.sandbox===sandbox)
 // 1. the other plan's exact term was refunded: the preserved start no longer covers anything
 for(const c of state.claims)if(c.other_start!=null&&exact(otherPlan(c.plan),c.other_start,c.sandbox)?.refunded)c.other_start=null
 // 2. the exact primary term was refunded: rebind to the preserved other term, else (legacy rows) to an
 //    other term verified now, else remove. Nothing is granted and claimed_at is kept.
 state.claims=state.claims.flatMap(c=>{
  if(!exact(c.plan,c.term_start,c.sandbox)?.refunded)return [c]
  if(c.other_start!=null)return [{...c,plan:otherPlan(c.plan),term_start:c.other_start,other_start:null}]
  const o=terms.find(t=>t.id===otherPlan(c.plan)&&t.sandbox===c.sandbox&&items.includes(t.id)&&!t.refunded&&t.start<=c.claimed_at)
  return o?[{...c,plan:o.id,term_start:o.start,other_start:null}]:[]
 })
 if(claim_month===providerMonth){
  const t=[...terms].filter(t=>items.includes(t.id)&&t.start<=as_of&&!t.refunded&&(allow_test||!t.sandbox))
   .sort((a,b)=>+a.sandbox-+b.sandbox||(a.id<b.id?-1:a.id>b.id?1:0))[0]
  if(t&&!state.claims.some(c=>c.month===claim_month&&c.sandbox===t.sandbox)){
   const o=terms.find(x=>x.id===otherPlan(t.id)&&x.sandbox===t.sandbox&&items.includes(x.id)&&!x.refunded&&x.start<=as_of)
   state.claims.push({month:claim_month,sandbox:t.sandbox,plan:t.id,term_start:t.start,claimed_at:as_of,other_start:o?.start??null})
  }
 }
 const visible=[...new Set([...items.filter(x=>!x.startsWith('monthly-')),
  ...state.claims.filter(c=>allow_test||!c.sandbox).map(c=>'monthly-'+c.month)])].sort()
 state.owned=visible;state.checked=as_of
 return visible
}

// A RevenueCat v1 subscriber as of `now`, built from the script's own dated transactions.
const iso=ms=>new Date(ms).toISOString()
export function subscriber(txs,now){
 const s={entitlements:{},subscriptions:{},non_subscriptions:{}}
 for(const t of txs){
  if(t.start>now)continue
  const row={store_transaction_id:t.id,is_sandbox:false,purchase_date:iso(t.start),refunded_at:t.refunded!=null&&t.refunded<=now?iso(t.refunded):null}
  if(t.plan){
   const prior=s.subscriptions[t.sku]
   if(prior&&Date.parse(prior.purchase_date)>t.start)continue
   s.subscriptions[t.sku]={...row,expires_date:iso(t.end)}
   s.entitlements[t.sku]={product_identifier:t.sku,expires_date:iso(t.end),grace_period_expires_date:null}
  }else{
   (s.non_subscriptions[t.sku]??=[]).push(row)
   s.entitlements[t.sku]={product_identifier:t.sku,expires_date:null}
  }
 }
 return s
}

function newWorld(now){
 const w=createWorld(seedFor('Cloud fleet',1),true,now)            // src/campaign.ts newWorld(0,true,now)
 return opponents(joinCrew(w,ME,0,now),ME)
}
const current=(w,clock)=>tickPractice(opponents(w,ME),Math.max(w.now,clock))
const freshSave=now=>({...init('en'),started:true,keepsakes:{start:seasonDates(now).start,xp:0,earned:[],goldDays:[]}})

// Everything a paying player could have bought an edge in. Cosmetics and owned lists are left out.
export function gameplay(save,w){
 const me=w.players[ME],c=w.crews[me.crew]
 return {xp:save.xp,rounds:save.rounds,streak:save.streak,stats:save.stats,daily:save.daily,scouts:me.scouts,banners:me.banners,
  gold:c.gold,buildings:c.buildings,visible:c.visible.length,tiles:w.tiles.filter(t=>t.owner===c.id).map(t=>t.id+':'+t.score),
  history:save.history.map(e=>e.game+e.day+e.score)}
}

// One script over `days` days. Returns snapshots at each horizon and the event log.
export function run(name,{days=730,horizons=HORIZONS,keep=false,perRound=false,record=null}={}){
 const S=SCRIPTS[name],P=PLAY[S.play]
 const draw=(d,slot)=>rng(seedFor('economy-years',S.play,d,slot))()   // by play script, not by name
 const txs=[],tags={},wardrobe={owned:[],checked:0,claims:[]},log=[],snaps=[],trace=[]
 let save=freshSave(LAUNCH),w=newWorld(LAUNCH),signedIn=true,listRefunded=0,lastKeys=new Set()
 const eco={scoutsEarned:0,scoutsSpent:0,attacks:0,captures:0,bannersOffered:0,built:0,goldSpent:0,lanterns:0,expired:[],skinResets:0,
  unlocks:[],chestsDone:null,legendAll:null,tier40:[],eventClaims:0,staleIgnored:0,dupRows:0}
 const play=d=>P.active(d)
 const sync=(now,claim=null,as_of=now,seenAt=now)=>{
  if(!signedIn){save=mirrorRights(save,[],now);return}
  const sub=subscriber(txs,seenAt)                    // what the store knew at seenAt (older for a stale webhook)
  const items=rights(sub,seenAt),terms=planTerms(sub)
  const before=wardrobe.owned.slice(),owned=reconcileWardrobe(wardrobe,{items,as_of,claim_month:claim,terms,allow_test:false})
  record?.push({items,as_of,claim_month:claim,terms,owned:owned.slice()})
  if(as_of<now&&items.some(x=>!before.includes(x))&&JSON.stringify(before)===JSON.stringify(owned))eco.staleIgnored++
  const skin=save.skin
  save=mirrorRights(save,owned,now)
  if(skin!==save.skin)eco.skinResets++
 }
 const seasonOf=d=>seasonDates(LAUNCH+d*DAY_MS)
 const opsOn=d=>S.shop.filter(o=>{
  if(o.day!=null)return o.day===d
  const {start,end}=seasonOf(d),first=Math.max(0,Math.ceil((start-LAUNCH)/DAY_MS)),last=Math.floor((end-1-LAUNCH)/DAY_MS)
  let pick=o.at==='first'?first:last
  while(pick>=first&&pick<=last&&!play(pick))pick+=o.at==='first'?1:-1
  return pick===d
 })
 for(let d=0;d<days;d++){
  const now=LAUNCH+d*DAY_MS+NOON,day=utcDate(now)
  for(const o of opsOn(d)){
   const sku=o.sku==='pass'?seasonSku(now):o.sku
   if(o.op==='buy'){
    const id='tx-'+name+'-'+txs.length
    if(txs.some(t=>t.sku===sku&&t.refunded==null))eco.dupRows++
    txs.push({id,sku,start:now});if(o.tag)tags[o.tag]=id
   }
   if(o.op==='refund'){const t=txs.find(t=>t.id===tags[o.tag]);t.refunded=now;listRefunded+=list(t.sku)}
   if(o.op==='subscribe'){
    const len=(sku==='plus-year'?365:30)*DAY_MS
    for(let k=0,at=now;at<LAUNCH+days*DAY_MS;k++,at+=len){
     txs.push({id:'tx-'+name+'-'+txs.length,sku,plan:true,start:at,end:at+len,series:now})
     if(sku==='plus-year')break          // annual terms are bought one at a time by the script
    }
   }
   if(o.op==='cancel'){
    // Auto-renewal stops: remove the terms that would start after the cancellation.
    for(let i=txs.length-1;i>=0;i--)if(txs[i].sku===sku&&txs[i].plan&&txs[i].start>now)txs.splice(i,1)
   }
   if(o.op==='refund-term'){
    const live=txs.filter(t=>t.sku===sku&&t.plan&&t.start<=now).sort((a,b)=>b.start-a.start)[0]
    live.refunded=now;listRefunded+=list(sku)
    for(let i=txs.length-1;i>=0;i--)if(txs[i].sku===sku&&txs[i].plan&&txs[i].start>now)txs.splice(i,1)
   }
   if(o.op==='signout')signedIn=false
   if(o.op==='signin')signedIn=true
   if(o.op==='reinstall'){
    const verified=signedIn?wardrobe.owned:[]
    const before=gameplay(save,w)
    if(o.backup){
     const copy=restoreBackup(JSON.parse(JSON.stringify(publicBackup({save,solo:w,preview:{},territory:false}))),verified)
     save=copy.save;w=copy.solo
    }else{save=mirrorRights(freshSave(now),verified,now);w=newWorld(now)}
    log.push({d,op:'reinstall',backup:o.backup,xpBefore:before.xp,xpAfter:save.xp,ownedAfter:save.owned.slice(),skinAfter:save.skin,paidTiersAfter:ledger(save,now).reduce((n,p)=>n+p.paid.length,0)})
   }
   if(o.op==='stale'){
    // A webhook retry whose RevenueCat snapshot predates the last refresh.
    const older=wardrobe.checked-DAY_MS
    sync(now,null,older,older)
   }
   log.push({d,op:o.op,sku})
   sync(now)
  }
  if(play(d)){
   sync(now)
   // Claim this month's look on the first day the save shows the plan and no claim.
   const month=new Date(now).getUTCMonth()
   if(canClaimMonth(save,month,now))sync(now,month)
   const look=chooseMonthly(save,month,now)
   if(look)save={...save,...look}
   let slot=0
   // src/campaign.ts putWorld after each round. Every round of a day shares `now`, so settling once
   // after the day's rounds gives the same keepsakes (tested against perRound:true).
   const settle=()=>{save={...save,keepsakes:settleSeason(save,w,ME,now),scouts:w.players[ME].scouts}}
   const score=()=>points(P.score[0]+P.score[1]*(2*draw(d,slot++)-1))
   const round=(game,mode,seed)=>{
    if(w.now<now&&now>=w.end){const end=advance(w,w.end),c=end.crews[end.players[ME].crew];eco.expired.push({season:end.season,gold:c.gold})}
    w=current(w,now)
    if(mode==='daily')save=consumeDaily(save,game,day)
    save=reward(save,{game,seed,mode,day,score:score(),ms:60000})
    w=finishRound(w,ME,w.now);eco.scoutsEarned++
    if(perRound)settle()                                                                   // putWorld
   }
   const order=ids.map((_,i)=>ids[(i+d)%ids.length])
   for(const g of order.slice(0,P.dailies))round(g,'daily',dailySeed(g,day))
   for(let i=0;i<P.endless;i++){const g=order[i%8];round(g,'endless',seedFor('endless',S.play,d,i))}
   // War: spend scouts on the rim, then banners on the weakest visible target, each a War round.
   eco.bannersOffered+=w.players[ME].banners
   const crew=w.crews[w.players[ME].crew]
   for(let k=0;k<P.scouts;k++){
    const c=w.crews[crew.id]
    const rim=w.tiles.find(t=>!t.water&&!t.protected&&!c.visible.includes(t.id)&&w.adj[t.id].some(i=>w.tiles[i].owner===c.id))
    if(!rim||!canScout(w,ME,rim.id))break
    w=scout(w,ME,rim.id,w.now);eco.scoutsSpent++
   }
   for(let k=0;k<P.war;k++){
    const ids=targets(w,ME)
    if(!ids.length)break
    const id=ids.map(id=>[id,inspectHex(w,crew.id,id).score??101]).sort((a,b)=>a[1]-b[1])[0][0]
    const ticket=attackTicket(w,ME,id,w.now),s=score()
    save=reward(save,{game:ticket.game,seed:ticket.seed,mode:'war',day,score:s,ms:60000})
    w=finishRound(w,ME,w.now);eco.scoutsEarned++
    w=settleAttack(w,ticket,s,w.now);eco.attacks++
    if(w.tiles[id].owner===crew.id)eco.captures++
    if(perRound)settle()
   }
   settle()
   if(P.build){
    const order=['market','beacon','wall','watchtower','road','harbor']
    let c=w.crews[crew.id]
    const next=order.find(b=>!c.buildings.includes(b))
    if(c.buildings.length<3&&next&&c.gold>=costs[next]){w=build(w,crew.id,next,'scale',w.now);eco.built++;eco.goldSpent+=costs[next]}
    c=w.crews[crew.id]
    if(c.buildings.length===3&&c.gold>=50&&(w.lanterns?.stage??0)<5){
     try{w=lightLantern(w,ME,lightOffer(w,crew.id),'personal');eco.lanterns++;eco.goldSpent+=50}catch{}
    }
   }
   // Lodge chests, event seals, and the best charm the player may wear.
   while(nextPrize(save))save=collect(save)
   // Nothing can become claimable after the last published event ends.
   const snap=day<=EVENTS_END&&(d%3===0||EVENT_ENDS.has(day))?events(save,now,S.play):{distinctions:[]}
   for(const dist of snap.distinctions)if(dist.state==='claimable'){
    const patch=claimEventDistinction(save,dist.def.id,now,{equip:false})
    if(patch){save={...save,...patch};eco.eventClaims++}
   }
   const best=[...tiers].reverse().find(t=>mayWear(save,t.id))
   if(best)save={...save,keepsakes:wear(save.keepsakes,best.id)}
  }
  // New things unlocked today, of any kind the player keeps.
  const keys=unlockKeys(save,now)
  let fresh=0
  for(const k of keys)if(!lastKeys.has(k))fresh++
  eco.unlocks.push(fresh);lastKeys=keys
  if(eco.chestsDone==null&&save.opened>=12)eco.chestsDone=d
  const {start}=seasonDates(now),sku=seasonSku(now)
  if((save.keepsakes?.xp??0)>=tiers.at(-1).xp&&save.keepsakes.start===start&&!eco.tier40.some(t=>t.sku===sku))
   eco.tier40.push({sku,day:Math.floor((now-start)/DAY_MS)+1})
  if(eco.legendAll==null&&ids.every(g=>gameRank(save.stats[g]?.xp??0)==='Legend'))eco.legendAll=d
  if(keep)trace.push({d,play:gameplay(save,w)})
  if(horizons.includes(d+1))snaps.push({...snapshot(d+1,save,w,eco,now,{spentEUR:txs.filter(t=>t.start<=now).reduce((a,t)=>a+list(t.sku),0),listRefunded,signedIn}),
   play:createHash('sha256').update(JSON.stringify(gameplay(save,w))).digest('hex').slice(0,16),
   saveKB:+(JSON.stringify(save).length/1024).toFixed(1),dailyKeys:Object.keys(save.daily).length})
 }
 return {name,play:S.play,twin:S.twin??null,snaps,log,trace,final:{save,w}}
}

function unlockKeys(save,now){
 const k=new Set()
 for(const t of tiers)if(mayWear(save,t.id))k.add('tier'+t.id)
 for(const p of ledger(save,now))for(const id of p.paid)k.add(p.sku+':'+id)
 for(const s of save.heroSkins)k.add('skin:'+s)
 for(const o of save.owned)k.add('own:'+o)
 for(const e of save.events?.unlocked??[])k.add('seal:'+e)
 for(const f of earnedCollections(save))k.add('set:'+f)
 for(const g of ids)k.add(g+':'+gameRank(save.stats[g]?.xp??0))
 for(const [sku,m] of Object.entries(save.keepsakes?.marks??{}))for(const id of m)k.add(sku+':'+id)
 return k
}

function snapshot(day,save,w,eco,now,money){
 const pages=ledger(save,now),me=w.players[ME],c=w.crews[me.crew]
 const rankIx=g=>ranks.indexOf(gameRank(save.stats[g]?.xp??0))
 const window=eco.unlocks.slice(Math.max(0,day-30),day)
 return {day,date:utcDate(now),rounds:save.rounds,xp:save.xp,hero:heroLevel(save.xp),streak:save.streak,
  chests:save.opened,chestsDoneDay:eco.chestsDone,legendGames:ids.filter(g=>rankIx(g)===7).length,legendAllDay:eco.legendAll,
  seasons:pages.length,tier40Seasons:pages.filter(p=>p.tier===40).length,
  tier40MedianSeasonDay:eco.tier40.length?eco.tier40.map(t=>t.day).sort((a,b)=>a-b)[eco.tier40.length>>1]:null,
  freeTiers:tiers.filter(t=>t.free&&mayWear(save,t.id)).length,paidTiersOpen:pages.reduce((n,p)=>n+p.paid.length,0),
  paidTiersWaiting:pages.filter(p=>p.current).reduce((n,p)=>n+p.waiting.length,0),
  wearableTiers:tiers.filter(t=>mayWear(save,t.id)).length,kit:Object.keys(kit(save)).length,
  prestigeMax:Math.max(0,...pages.map(p=>p.rank)),marks:pages.reduce((n,p)=>n+p.marks.length,0),
  owned:save.owned.slice(),plus:hasPlus(save),monthlyClaims:claimedMonths(save).length,
  seals:save.events?.unlocked?.length??0,eventClaims:eco.eventClaims,sets:earnedCollections(save).length,
  unlocksLast30:window.reduce((a,b)=>a+b,0),quietDaysLast30:window.filter(x=>!x).length,
  scouts:me.scouts,scoutsEarned:eco.scoutsEarned,scoutsSpent:eco.scoutsSpent,attacks:eco.attacks,captures:eco.captures,
  bannersUsedPct:eco.bannersOffered?+(100*eco.attacks/eco.bannersOffered).toFixed(1):0,
  gold:c.gold,goldSpent:eco.goldSpent,buildings:c.buildings.length,lanterns:eco.lanterns,
  goldExpired:eco.expired.reduce((a,e)=>a+e.gold,0),realmSeasons:eco.expired.length,skinResets:eco.skinResets,
  staleIgnored:eco.staleIgnored,duplicateRows:eco.dupRows,
  listEUR:+money.spentEUR.toFixed(2),listRefundedEUR:+money.listRefunded.toFixed(2),signedIn:money.signedIn}
}

// Real local server (server/local.ts): the same round is settled once, a repeat returns the stored
// result, and owning everything changes nothing a rival can see in a score.
export async function serverChecks(){
 const {createLocal}=await import('../server/local.ts')
 const {top,topTurns}=await import('../packages/game-core/top.ts')
 let t=Date.UTC(2027,0,3,10)
 const everything=['dominion','starter','plus-year',seasonSku(t),...products.filter(p=>p.animation).map(p=>p.id)]
 const L=createLocal({now:()=>t,rights:u=>u==='rich'?{owned:everything,at:t}:null})
 const out={}
 const picks=(ticket,correct)=>{
  const round=top.generate(ticket.seed,ticket.difficulty,ticket.locale,ticket.mode),turns=topTurns(round)
  const p=turns.slice(0,correct).map(x=>x.winner)
  return correct<10?[...p,1-turns[correct].winner]:p
 }
 for(const who of ['rich','poor']){
  const call=L.as(who)
  const a=await call({op:'round.start',game:'top',mode:'daily',locale:'en'})
  const again=await call({op:'round.start',game:'top',mode:'daily',locale:'en'})
  t+=30000
  const f1=await call({op:'round.finish',key:a.ticket.key,moves:{picks:picks(a.ticket,7)}})
  const f2=await call({op:'round.finish',key:a.ticket.key,moves:{picks:picks(a.ticket,10)}})
  const f3=await call({op:'round.finish',key:a.ticket.key,moves:{picks:picks(a.ticket,7)}})
  const after=await call({op:'round.start',game:'top',mode:'daily',locale:'en'})
  const status=await call({op:'daily.status'})
  out[who]={seed:a.ticket.seed,sameTicket:again.ticket?.key===a.ticket.key,first:f1.score,secondScore:f2.score,secondRepeat:!!f2.repeat,
   thirdRepeat:!!f3.repeat,restartAfter:after.ok?'ticket':after.error,state:status.games?.top?.state,stored:status.games?.top?.score,streak:status.streak}
  t-=30000
 }
 return out
}

// SAFETY. Worker threads inherit process.argv, so the CLI block below must run on the main thread
// only: without that check every worker started its own simulate() and the workers multiplied until
// the machine ran out of memory (1 January 2027, 38 GB). Now: no worker may start a worker, each
// worker has a V8 heap limit, and one watchdog stops every worker and the run when the whole
// process passes MAX_RSS_MB. A single script measured 75–162 MB RSS over 730 days.
// ECONOMY_MAX_RSS_MB can only lower the limit (the test uses it to prove the watchdog stops a run).
export const MAX_RSS_MB=Math.min(600,Number(process.env.ECONOMY_MAX_RSS_MB)||600)
export const MAX_THREADS=2
const HEAP_MB=224
const alive=new Set()
function watchdog(){
 let tripped=null
 const timer=setInterval(()=>{
  const mb=process.memoryUsage().rss/2**20
  if(mb>MAX_RSS_MB&&!tripped){tripped=Math.round(mb);for(const w of alive)w.terminate()}
 },100)
 return {stop(){clearInterval(timer)},get tripped(){return tripped}}
}
function inWorker(name,days,horizons){
 if(!isMainThread)throw Error('economy-years: workers never start workers')
 return new Promise((ok,fail)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{economyYears:{name,days,horizons}},argv:[],
   resourceLimits:{maxOldGenerationSizeMb:HEAP_MB,maxYoungGenerationSizeMb:32}})
  alive.add(w)
  w.once('message',m=>{alive.delete(w);ok(m)})
  w.once('error',e=>{alive.delete(w);fail(e)})
  w.once('exit',code=>{alive.delete(w);if(code)fail(Error('economy-years worker '+name+' stopped, exit '+code))})
 })
}
export async function simulate({days=730,names=Object.keys(SCRIPTS),server=true,workers=Math.max(1,Math.min(MAX_THREADS,availableParallelism()-1))}={}){
 if(!isMainThread)throw Error('economy-years: simulate() runs on the main thread only')
 workers=Math.max(1,Math.min(MAX_THREADS,Math.floor(workers)||1))
 if(!Number.isInteger(days)||days<1||days>1095)throw RangeError('days must be 1 to 1095')
 const t0=performance.now(),runs={},horizons=HORIZONS.filter(h=>h<=days),queue=[...names],dog=watchdog()
 const strip=r=>({name:r.name,play:r.play,twin:r.twin,snaps:r.snaps,log:r.log})
 try{
  await Promise.all(Array.from({length:workers},async()=>{
   for(let n;(n=queue.shift());){
    if(dog.tripped)break
    runs[n]=workers>1?await inWorker(n,days,horizons):strip(run(n,{days,horizons}))
   }
  }))
 }catch(e){if(!dog.tripped)throw e}
 finally{dog.stop()}
 if(dog.tripped)throw Error('economy-years stopped: RSS '+dog.tripped+' MB > '+MAX_RSS_MB+' MB')
 // Fairness: a paid script against its free twin at every horizon, gameplay fields only (gameplay()).
 const fairness=names.filter(n=>SCRIPTS[n].twin&&runs[SCRIPTS[n].twin]).map(n=>{
  const a=runs[n].snaps,b=runs[SCRIPTS[n].twin].snaps
  const differ=a.filter((s,i)=>s.play!==b[i].play).map(s=>s.day)
  return {script:n,twin:SCRIPTS[n].twin,identical:!differ.length,differFromDay:differ[0]??null}
 })
 const out={generatedBy:'tools/economy-years.mjs',launch:utcDate(LAUNCH),days,assumptions:ASSUMPTIONS,
  scripts:Object.fromEntries(names.map(n=>[n,{play:SCRIPTS[n].play,twin:SCRIPTS[n].twin??null,shop:SCRIPTS[n].shop}])),
  runs:Object.fromEntries(names.map(n=>[n,{snaps:runs[n].snaps,log:runs[n].log}])),fairness,
  server:server?await serverChecks():null}
 out.ms=Math.round(performance.now()-t0)
 return out
}
if(!isMainThread&&workerData?.economyYears){
 const {name,days,horizons}=workerData.economyYears,r=run(name,{days,horizons})
 parentPort.postMessage({name:r.name,play:r.play,twin:r.twin,snaps:r.snaps,log:r.log})
}

const table=(r,keys)=>{
 const rows=Object.entries(r.runs).map(([n,x])=>[n,...keys.map(k=>{const s=x.snaps.at(-1);const v=s?.[k];return Array.isArray(v)?v.length:v??'-'})])
 return [['script',...keys],...rows].map(x=>x.join('\t')).join('\n')
}
if(isMainThread&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:d}
 const days=+arg('days',730),file=arg('out',null)
 const r=await simulate({days,...(arg('workers')?{workers:+arg('workers')}:{})})
 if(file){mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(r,null,1))}
 console.log(table(r,['rounds','xp','chests','legendGames','tier40Seasons','paidTiersOpen','wearableTiers','monthlyClaims','seals','sets','unlocksLast30','scouts','goldExpired','listEUR']))
 console.log('fairness',r.fairness.map(f=>f.script+':'+(f.identical?'same':'differs from day '+f.differFromDay)).join(' '))
 console.log('server',JSON.stringify(r.server))
 console.log('ms',r.ms,'maxRSS MB',Math.round(process.resourceUsage().maxRSS/1024),file?'wrote '+file:'')
}
