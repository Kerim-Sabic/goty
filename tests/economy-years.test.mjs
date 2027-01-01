// node --no-warnings --test tests/economy-years.test.mjs
// The parity case at the end needs scratch PostgreSQL and supabase/migrations/20270101130000_wardrobe_coverage.sql.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {run,simulate,ASSUMPTIONS,reconcileWardrobe,subscriber,serverChecks,gameplay,SCRIPTS,LAUNCH} from '../tools/economy-years.mjs'
import {publicBackup,restoreBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'
import {seedFor} from '../packages/game-core/common.ts'
import {init,consumeDaily,reward,collect} from '../packages/game-core/progress.ts'
import {settleSeason,ledger,kit,mayWear,wear} from '../packages/game-core/achievements.ts'
import {mirrorRights,rights,planTerms} from '../packages/game-core/receipts.ts'
import {seasonSku,seasonDates,DAY_MS} from '../packages/game-core/seasons.ts'
import {tiers} from '../packages/game-core/catalog.ts'

const at=d=>LAUNCH+d*DAY_MS+12*3600000
const snap=(r,day)=>r.snaps.find(s=>s.day===day)

test('same script twice gives the same report; settling once a day equals settling after every round',()=>{
 const h=[7,30]
 const a=run('pass-first-day',{days:30,horizons:h}),b=run('pass-first-day',{days:30,horizons:h})
 assert.deepEqual(a.snaps,b.snaps)
 for(const [name,days] of [['free-regular',40],['free-grinder',8]]){
  const x=run(name,{days,horizons:[days]}),y=run(name,{days,horizons:[days],perRound:true})
  assert.deepEqual(x.final.save.keepsakes,y.final.save.keepsakes,name)
  assert.deepEqual(x.snaps,y.snaps,name)
 }
})

test('paying never changes gameplay: every paid script matches its free twin day by day',()=>{
 for(const name of ['pass-first-day','refunder','collector','account-switch','duplicate']){
  const days=name==='collector'?20:60,S=SCRIPTS[name]
  const a=run(name,{days,horizons:[],keep:true}),b=run(S.twin,{days,horizons:[],keep:true})
  a.trace.forEach((t,i)=>assert.deepEqual(t.play,b.trace[i].play,name+' day '+t.d))
  // And the paid script really did own something, or the comparison proves nothing.
  assert.ok(a.trace.length===days&&a.log.some(l=>l.op==='buy'||l.op==='subscribe'),name)
 }
})

test('refunds close exactly what they paid for; free progress and the worn choice survive',()=>{
 const r=run('refunder',{days:50,horizons:[1,2,3,16,25,26,44]})
 assert.ok(snap(r,1).owned.includes('starter'))
 assert.ok(!snap(r,3).owned.includes('starter'))
 const p2=seasonSku(at(15))
 assert.ok(snap(r,16).owned.includes(p2)&&snap(r,16).paidTiersOpen>0)
 assert.ok(!snap(r,26).owned.includes(p2))
 assert.equal(snap(r,26).paidTiersOpen,0)
 assert.ok(snap(r,26).freeTiers>=snap(r,25).freeTiers)
 assert.ok(snap(r,44).owned.includes(seasonSku(at(43))))
 // A paid charm worn before the refund stays in the record but is no longer worn.
 const s=r.final.save,now=at(49)
 const paid=tiers.find(t=>!t.free&&t.xp<=60*40)
 const before={...s,owned:[...s.owned,seasonSku(now)]}
 const stash=wear(before.keepsakes,paid.id)
 const worn={...before,keepsakes:stash},after=mirrorRights(worn,[],now)
 assert.ok(mayWear(worn,paid.id)===ledger(worn,now).some(p=>p.paid.includes(paid.id)))
 assert.ok(!Object.values(kit(after)).includes(paid.id)&&Object.values(after.keepsakes.kit).includes(paid.id))
})

test('a pass bought on the last day opens the same tiers as one bought on the first',()=>{
 const a=run('pass-first-day',{days:70,horizons:[14,42,70]}),b=run('pass-last-day',{days:70,horizons:[14,42,70]})
 for(const d of [14,42,70])assert.equal(a.snaps.find(s=>s.day===d).paidTiersOpen,b.snaps.find(s=>s.day===d).paidTiersOpen,'day '+d)
})

test('monthly looks: claims outlive a cancelled plan; refunding a term revokes only its own claim',()=>{
 const calls=[]
 const r=run('plus-monthly',{days:430,horizons:[2,180,212,240,300,320,321,322,330],record:calls})
 assert.equal(snap(r,2).monthlyClaims,1)
 // Cancelled on day 181, the paid term still runs to day 211 and may claim its month.
 const kept=snap(r,212).monthlyClaims
 assert.ok(kept>=snap(r,180).monthlyClaims&&kept>=6,'claims before the plan ended '+kept)
 assert.equal(snap(r,212).plus,false)
 assert.equal(snap(r,240).monthlyClaims,kept)
 // Back on day 300 (27 Oct 2027): that term claims October and, on 1 November, November.
 assert.equal(snap(r,320).monthlyClaims,kept+2)
 // Day 320 refunds that term: both of its claims go, the seven from the first plan stay.
 assert.deepEqual(snap(r,321).owned,snap(r,240).owned)
 // The plan bought on day 321 may claim the current month (November) again, not October.
 assert.ok(snap(r,322).owned.includes('monthly-10')&&!snap(r,322).owned.includes('monthly-9'))
 // Every claim is one row per month: asking again the same day adds nothing.
 const st={owned:[],checked:0,claims:[]},t=Date.UTC(2027,2,3)
 const terms=[{id:'plus-month',start:t-1000,refunded:false,sandbox:false}]
 reconcileWardrobe(st,{items:['plus-month'],as_of:t,claim_month:2,terms,allow_test:false})
 reconcileWardrobe(st,{items:['plus-month'],as_of:t,claim_month:2,terms,allow_test:false})
 reconcileWardrobe(st,{items:['plus-month'],as_of:t-5,claim_month:2,terms:[{...terms[0],refunded:true}],allow_test:false})
 assert.equal(st.claims.length,1)
})

test('duplicates and stale snapshots: two rows give one right, refunding both closes it, an older snapshot that still shows it changes nothing',()=>{
 const r=run('duplicate',{days:12,horizons:[4,8,9,10,12]})
 const sku=seasonSku(at(3))
 assert.deepEqual(snap(r,4).owned,[sku])
 assert.equal(snap(r,4).duplicateRows,1)
 assert.equal(snap(r,4).paidTiersOpen,3)
 // Both rows are refunded on day index 8, so the snapshot that closes day 8 still has the pass and day 9 has not.
 assert.deepEqual(snap(r,8).owned,[sku])
 assert.equal(snap(r,8).paidTiersOpen,6)
 assert.deepEqual(snap(r,9).owned,[])
 assert.equal(snap(r,9).paidTiersOpen,0)
 assert.equal(snap(r,9).listRefundedEUR,11.98)
 assert.equal(snap(r,9).staleIgnored,0)
 // On day index 9 a webhook from day 7 arrives whose snapshot still lists the pass. It is counted only
 // because it differs from the stored inventory, and the inventory stays empty.
 assert.equal(snap(r,10).staleIgnored,1)
 assert.deepEqual(snap(r,10).owned,[])
 assert.deepEqual(snap(r,12).owned,[])
 // The same sequence on the replica, and what an unguarded store would do.
 const call=(st,items,as_of)=>reconcileWardrobe(st,{items,as_of,claim_month:null,terms:[],allow_test:false})
 const st={owned:[],checked:0,claims:[]}
 assert.deepEqual(call(st,[sku],at(7)),[sku])
 assert.deepEqual(call(st,[],at(8)),[])
 assert.deepEqual(call(st,[sku],at(7)),[],'older snapshot')
 assert.deepEqual(call(st,[sku],at(8)),[],'same millisecond as the refund')
 assert.deepEqual(call({owned:[],checked:0,claims:[]},[sku],at(9)),[sku],'the same content as a NEWER snapshot does grant it')
 // Rows: one of two refunded leaves the pass; both refunded close it; a repeated item is one item.
 const row=(t,x={})=>({id:'x'+t,sku,start:at(t),...x})
 assert.deepEqual(rights(subscriber([row(3),row(3.5)],at(4)),at(4)),[sku])
 assert.deepEqual(rights(subscriber([row(3,{refunded:at(5)}),row(3.5)],at(6)),at(6)),[sku])
 assert.deepEqual(rights(subscriber([row(3,{refunded:at(5)}),row(3.5,{refunded:at(5)})],at(6)),at(6)),[])
 assert.deepEqual(call({owned:[],checked:0,claims:[]},[sku,sku],at(4)),[sku])
 // Core repeats.
 const day='2027-01-05'
 let s=consumeDaily(init(),'top',day)
 assert.throws(()=>consumeDaily(s,'top',day))
 s=reward(s,{game:'top',seed:1,mode:'daily',day,score:70,ms:9000})
 assert.throws(()=>reward(s,{game:'top',seed:1,mode:'daily',day,score:90,ms:9000}))
 const full={...init(),rounds:999,opened:12}
 assert.equal(collect(full),full)
 const w={awards:[],start:seasonDates(at(4)).start},once=settleSeason(s,w,'p',at(4))
 assert.deepEqual(settleSeason({...s,keepsakes:once},w,'p',at(4)),once)
 const m=mirrorRights({...s,skin:17},['starter'],at(4))
 assert.deepEqual(mirrorRights(m,m.owned,at(4)),m)
})

test('restore: exact facts from a backup, a fresh reinstall and a crafted copy',()=>{
 const a=run('reinstall-backup',{days:403,horizons:[400,403]}),b=run('free-regular',{days:403,horizons:[400,403]})
 const f=run('reinstall-fresh',{days:403,horizons:[400,403]})
 const la=a.log.find(l=>l.op==='reinstall'),lf=f.log.find(l=>l.op==='reinstall')
 assert.equal(snap(a,403).play,snap(b,403).play,'backup restore matches the free twin')
 // Backup: XP, 450 premium tiers and the 15 passes are all there, nothing extra.
 assert.equal(la.xpBefore,277359);assert.equal(la.xpAfter,277359);assert.equal(la.paidTiersAfter,450)
 assert.equal(la.ownedAfter.length,15);assert.ok(la.ownedAfter.every(x=>x.startsWith('season-')))
 // No backup: the same 15 passes come back from the store, the XP does not, so no premium tier opens.
 assert.equal(lf.xpBefore,277359);assert.equal(lf.xpAfter,0);assert.equal(lf.paidTiersAfter,0)
 assert.deepEqual(lf.ownedAfter,la.ownedAfter)
 assert.equal(snap(a,403).paidTiersOpen,450);assert.equal(snap(f,403).paidTiersOpen,25)
 assert.equal(snap(a,403).xp,279450);assert.equal(snap(f,403).xp,1982)
 assert.deepEqual(snap(f,403).owned,snap(a,403).owned)
 // A crafted copy: restore never grants. Passes the backup claims but the store does not list vanish.
 const now=at(10),real=seasonSku(at(3)),fake='season-2099-01-01'
 const world=joinCrew(createWorld(seedFor('Cloud fleet',1),true,now),'traveller',0,now)
 const save={...mirrorRights({...init(),started:true},['starter',real],now),owned:['starter',real,fake,'dominion']}
 const back=restoreBackup(JSON.parse(JSON.stringify(publicBackup({save,solo:world,preview:{},territory:false}))),[real])
 assert.deepEqual(back.save.owned,[real])
 assert.deepEqual(restoreBackup(JSON.parse(JSON.stringify(publicBackup({save,solo:world,preview:{},territory:false}))),[]).save.owned,[])
})

test('restore keeps the worn paid look and capital when the store still lists them, and drops them when it does not',()=>{
 const now=Date.UTC(2027,0,10),world=joinCrew(createWorld(seedFor('Cloud fleet',1),true,now),'traveller',0,now)
 const own=['starter','capital-sun']
 const save={...mirrorRights({...init(),started:true},own,now),skin:17,landmark:'sun'}
 const copy=()=>JSON.parse(JSON.stringify(publicBackup({save,solo:world,preview:{},territory:false})))
 const back=restoreBackup(copy(),own).save
 assert.deepEqual(back.owned,mirrorRights(save,own,now).owned)
 assert.equal(back.skin,17);assert.equal(back.landmark,'sun')
 const gone=restoreBackup(copy(),[]).save
 assert.deepEqual(gone.owned,[]);assert.equal(gone.skin,0);assert.equal(gone.landmark??null,null)
})

test('annual plan refunded on day 100: its 4 claims go, the worn look resets once, a later plan starts clean',()=>{
 const r=run('plus-annual',{days:182,horizons:[5,6,90,100,101,102,180,182]})
 assert.deepEqual(snap(r,5).owned,[]);assert.equal(snap(r,5).plus,false)
 assert.deepEqual(snap(r,6).owned,['plus-year']);assert.equal(snap(r,6).plus,true)
 assert.equal(snap(r,90).monthlyClaims,3)
 assert.deepEqual(snap(r,100).owned,['monthly-0','monthly-1','monthly-2','monthly-3','plus-year'])
 assert.equal(snap(r,100).monthlyClaims,4);assert.equal(snap(r,100).skinResets,0)
 for(const d of [101,102,180,182]){
  assert.deepEqual(snap(r,d).owned,[],'day '+d);assert.equal(snap(r,d).monthlyClaims,0);assert.equal(snap(r,d).plus,false)
  assert.equal(snap(r,d).skinResets,1,'the worn look is reset exactly once, day '+d)
 }
 assert.equal(snap(r,101).listRefundedEUR,+(snap(r,101).listEUR).toFixed(2),'the annual plan was the only purchase, so all of it is refunded')
})

// Replica of 20270101130000_wardrobe_coverage.sql. Terms are what planTerms returns: {id,start,refunded,sandbox}.
const M=Date.UTC(2027,2,2),Y=Date.UTC(2027,2,4),CLAIM=Date.UTC(2027,2,6),REFUND=Date.UTC(2027,3,3)
const term=(id,start,x={})=>({id,start,refunded:false,sandbox:false,...x})
const rec=(st,items,as_of,terms,claim_month=null)=>reconcileWardrobe(st,{items,as_of,claim_month,terms,allow_test:false})
const fresh=()=>({owned:[],checked:0,claims:[]})
function overlap(){
 const st=fresh()
 rec(st,['plus-month','plus-year'],CLAIM,[term('plus-month',M),term('plus-year',Y)],2)
 return st
}
test('coverage: a claim made under both plans records the other term and survives refunding the first',()=>{
 const st=overlap()
 assert.deepEqual(st.claims,[{month:2,sandbox:false,plan:'plus-month',term_start:M,claimed_at:CLAIM,other_start:Y}])
 // Monthly refunded in April while the annual term is still paid: rebound, not deleted, claim time kept.
 const owned=rec(st,['plus-year'],REFUND,[term('plus-month',M,{refunded:true}),term('plus-year',Y)])
 assert.deepEqual(owned,['monthly-2','plus-year'])
 assert.deepEqual(st.claims,[{month:2,sandbox:false,plan:'plus-year',term_start:Y,claimed_at:CLAIM,other_start:null}])
 // Now the annual is refunded too: the look goes with it, and nothing is granted by either refund.
 assert.deepEqual(rec(st,[],REFUND+DAY_MS,[term('plus-year',Y,{refunded:true})]),[])
 assert.equal(st.claims.length,0)
})
test('coverage: the preserved other term rebinds even when it is no longer listed or has expired',()=>{
 const st=overlap()
 assert.deepEqual(rec(st,[],REFUND,[term('plus-month',M,{refunded:true})]),['monthly-2'])
 assert.deepEqual(st.claims.map(c=>[c.plan,c.term_start,c.other_start]),[['plus-year',Y,null]])
})
test('coverage: if the other term is refunded first, refunding the primary removes the look',()=>{
 const st=overlap()
 rec(st,['plus-month'],REFUND,[term('plus-month',M),term('plus-year',Y,{refunded:true})])
 assert.equal(st.claims[0].other_start,null,'cleared on the sync that saw the other refund')
 assert.equal(st.claims[0].plan,'plus-month');assert.ok(st.owned.includes('monthly-2'))
 assert.deepEqual(rec(st,[],REFUND+DAY_MS,[term('plus-month',M,{refunded:true}),term('plus-year',Y,{refunded:true})]),[])
 assert.equal(st.claims.length,0)
 // Both refunded in one sync: the other is cleared first, so the claim is removed.
 const two=overlap()
 assert.deepEqual(rec(two,[],REFUND,[term('plus-month',M,{refunded:true}),term('plus-year',Y,{refunded:true})]),[])
 assert.equal(two.claims.length,0)
})
test('coverage: a claim with no other term recorded still loses its look on refund; legacy rows rebind only if the other is verified now',()=>{
 const single=fresh()
 rec(single,['plus-month'],CLAIM,[term('plus-month',M)],2)
 assert.equal(single.claims[0].other_start,null)
 assert.deepEqual(rec(single,['plus-year'],REFUND,[term('plus-month',M,{refunded:true}),term('plus-year',CLAIM+DAY_MS)]),['plus-year'],'no claim, so no look, and no grant')
 const legacy=()=>({owned:['monthly-2'],checked:CLAIM,claims:[{month:2,sandbox:false,plan:'plus-month',term_start:M,claimed_at:CLAIM,other_start:null}]})
 const mo=term('plus-month',M,{refunded:true})
 let st=legacy();rec(st,['plus-year'],REFUND,[mo,term('plus-year',Y)])
 assert.deepEqual(st.claims.map(c=>[c.plan,c.term_start,c.claimed_at,c.other_start]),[['plus-year',Y,CLAIM,null]],'verified now, started before the claim')
 st=legacy();rec(st,['plus-year'],REFUND,[mo,term('plus-year',CLAIM+DAY_MS)]);assert.equal(st.claims.length,0,'other started after the claim')
 st=legacy();rec(st,[],REFUND,[mo,term('plus-year',Y)]);assert.equal(st.claims.length,0,'other not in items')
 st=legacy();rec(st,['plus-year'],REFUND,[mo,term('plus-year',Y,{refunded:true})]);assert.equal(st.claims.length,0,'other refunded')
 st=legacy();rec(st,['plus-year'],REFUND,[mo,term('plus-year',Y,{sandbox:true})]);assert.equal(st.claims.length,0,'other in another sandbox')
})
test('coverage: stale and same-millisecond snapshots change nothing, and a claim is never replaced by a second one in its month',()=>{
 const st=overlap(),before=JSON.stringify(st)
 assert.deepEqual(rec(st,[],CLAIM-1,[term('plus-month',M,{refunded:true})]),st.owned)
 assert.equal(JSON.stringify(st),before,'an older snapshot with a refund is ignored')
 rec(st,['plus-month','plus-year'],CLAIM+1000,[term('plus-month',M),term('plus-year',Y)],2)
 assert.equal(st.claims.length,1);assert.equal(st.claims[0].claimed_at,CLAIM)
})
test('CONFIG: the economy model gives every SKU its own entitlement; behind one shared entitlement only the newest pass counts',()=>{
 assert.match(ASSUMPTIONS.entitlements,/NOT verified/)
 const a=Date.UTC(2027,0,5),b=seasonDates(a).end+DAY_MS,now=b+DAY_MS,skuA=seasonSku(a),skuB=seasonSku(b)
 const tool=subscriber([{id:'x',sku:skuA,start:a},{id:'y',sku:skuB,start:b}],now)
 assert.deepEqual(Object.keys(tool.entitlements).sort(),[skuA,skuB].sort())
 assert.deepEqual(rights(tool,now).sort(),[skuA,skuB].sort())
 const shared={...tool,entitlements:{season:{product_identifier:skuB,expires_date:null}}}
 assert.deepEqual(rights(shared,now),[skuB])
 const base={...init(),keepsakes:{start:seasonDates(now).start,xp:0,earned:[],goldDays:[],past:{[skuA]:2400}}}
 const open=owned=>ledger(mirrorRights(base,owned,now),now).find(p=>p.sku===skuA)?.paid.length??0
 assert.equal(open(rights(tool,now)),30);assert.equal(open(rights(shared,now)),0)
})

test('server: one settlement per ticket and the same score with or without every purchase',async()=>{
 const r=await serverChecks()
 for(const who of ['rich','poor']){
  const x=r[who]
  assert.equal(x.sameTicket,true)
  assert.equal(x.first,70)
  assert.equal(x.secondScore,70);assert.equal(x.secondRepeat,true);assert.equal(x.thirdRepeat,true)
  assert.equal(x.state,'done');assert.equal(x.stored,70)
 }
 assert.deepEqual({...r.rich},{...r.poor})
})

test('the reconcile replica answers and stores like the SQL function: recorded histories and the overlap cases',async t=>{
 const {openSql,u}=await import('../server/testkit.mjs')
 const sql=await openSql()
 if(sql.skip){t.skip(sql.skip);return}
 t.after(()=>sql.close?.())
 await sql.fresh()
 for(const name of ['20261231200000_save_and_store.sql','20270101002000_wardrobe.sql','20270101130000_wardrobe_coverage.sql'])
  await sql.admin.query(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'))
 const q='select public.reconcile_wardrobe($1,$2,$3,$4,$5,$6) as inventory'
 const histories={}
 histories.monthly=[];run('plus-monthly',{days:430,horizons:[],record:histories.monthly})
 histories.duplicate=[];run('duplicate',{days:12,horizons:[],record:histories.duplicate})
 histories.annual=[];run('plus-annual',{days:182,horizons:[],record:histories.annual})
 // Hand-built overlap histories: each call is {items,as_of,claim_month,terms}.
 const T=(id,start,x={})=>({id,start,refunded:false,sandbox:false,...x}),both=[T('plus-month',M),T('plus-year',Y)]
 const mk=cs=>{const st=fresh();return cs.map(c=>({...c,owned:rec(st,c.items,c.as_of,c.terms,c.claim_month).slice()}))}
 const call=(items,as_of,terms,claim_month=null)=>({items,as_of,claim_month,terms})
 histories.rebind=mk([call(['plus-month','plus-year'],CLAIM,both,2),call(['plus-year'],REFUND,[T('plus-month',M,{refunded:true}),T('plus-year',Y)]),
  call([],REFUND+DAY_MS,[T('plus-year',Y,{refunded:true})])])
 histories.expired=mk([call(['plus-month','plus-year'],CLAIM,both,2),call([],REFUND,[T('plus-month',M,{refunded:true})])])
 histories.otherFirst=mk([call(['plus-month','plus-year'],CLAIM,both,2),call(['plus-month'],REFUND,[T('plus-month',M),T('plus-year',Y,{refunded:true})]),
  call([],REFUND+DAY_MS,[T('plus-month',M,{refunded:true}),T('plus-year',Y,{refunded:true})])])
 histories.sameSync=mk([call(['plus-month','plus-year'],CLAIM,both,2),call([],REFUND,[T('plus-month',M,{refunded:true}),T('plus-year',Y,{refunded:true})])])
 histories.stale=mk([call(['plus-month','plus-year'],CLAIM,both,2),call([],CLAIM-1,[T('plus-month',M,{refunded:true})]),call(['plus-month'],CLAIM,[T('plus-month',M)],2)])
 histories.later=mk([call(['plus-month'],CLAIM,[T('plus-month',M)],2),
  call(['plus-year'],REFUND,[T('plus-month',M,{refunded:true}),T('plus-year',CLAIM+1)])])
 const users=Object.values(u)
 assert.ok(users.length>=Object.keys(histories).length)
 for(const [name,calls] of Object.entries(histories)){
  const user=users.shift(),st=fresh()
  for(const c of calls){
   const {rows}=await sql.service.query(q,[user,c.items,c.as_of,c.claim_month,JSON.stringify(c.terms),false])
   const mine=reconcileWardrobe(st,{items:c.items,as_of:c.as_of,claim_month:c.claim_month,terms:c.terms,allow_test:false})
   const at=new Date(c.as_of).toISOString()
   assert.deepEqual(rows[0].inventory,mine,name+' inventory '+at)
   const {rows:db}=await sql.admin.query('select month_index,sandbox,plan,term_start,claimed_at,other_start from public.monthly_wardrobe where user_id=$1 order by month_index,sandbox',[user])
   assert.deepEqual(db.map(r=>({month:r.month_index,sandbox:r.sandbox,plan:r.plan,term_start:+r.term_start,claimed_at:+r.claimed_at,other_start:r.other_start==null?null:+r.other_start})),
    [...st.claims].sort((x,y)=>x.month-y.month).map(c=>({month:c.month,sandbox:c.sandbox,plan:c.plan,term_start:c.term_start,claimed_at:c.claimed_at,other_start:c.other_start})),name+' claims '+at)
  }
 }
})

test('bounded: 14 scripts over 7 days on 2 threads stay far under the watchdog; a lower limit stops the run',async()=>{
 const r=await simulate({days:7,server:false})
 assert.equal(Object.keys(r.runs).length,Object.keys(SCRIPTS).length)
 assert.ok(process.memoryUsage().rss<600*2**20)
 await assert.rejects(simulate({days:0}),RangeError)
 await assert.rejects(simulate({days:2000}),RangeError)
 const {execFileSync}=await import('node:child_process')
 const tool=new URL('../tools/economy-years.mjs',import.meta.url)
 assert.throws(()=>execFileSync(process.execPath,['--no-warnings','--max-old-space-size=400',fileURLToPath(tool),'--days','30'],
  {env:{...process.env,ECONOMY_MAX_RSS_MB:'60'},stdio:'pipe',timeout:60000}),e=>/RSS \d+ MB > 60 MB/.test(String(e.stderr)))
})

// About 90 s on 2 threads. ECONOMY_FULL=1 node --no-warnings --test tests/economy-years.test.mjs
test('full two-year report: every fairness pair identical except a reinstall without backup',{skip:process.env.ECONOMY_FULL!=='1'&&'set ECONOMY_FULL=1',timeout:300000},async()=>{
 const r=await simulate({days:730})
 for(const f of r.fairness)if(!SCRIPTS[f.script].shop.some(o=>o.op==='reinstall'&&!o.backup))assert.ok(f.identical,f.script+' '+f.differFromDay)
 assert.equal(Object.keys(r.runs).length,Object.keys(SCRIPTS).length)
})

test('LIMIT: refunding an earlier monthly term after a renewal cannot revoke the look claimed in it',()=>{
 const d=30*DAY_MS,t1=Date.UTC(2027,2,2),t2=t1+d,t3=t2+d
 const txs=[{id:'a',sku:'plus-month',plan:true,start:t1,end:t2},{id:'b',sku:'plus-month',plan:true,start:t2,end:t3}]
 const st={owned:[],checked:0,claims:[]}
 const sync=(now,claim=null)=>{const s=subscriber(txs,now);return reconcileWardrobe(st,{items:rights(s,now),as_of:now,claim_month:claim,terms:planTerms(s),allow_test:false})}
 assert.ok(sync(t1+1000,2).includes('monthly-2'))
 txs[0].refunded=t2+DAY_MS
 // planTerms sees only the latest term (RevenueCat v1 subscriptions keeps one row per product).
 assert.deepEqual(planTerms(subscriber(txs,t2+2*DAY_MS)).map(t=>t.start),[t2])
 assert.ok(sync(t2+2*DAY_MS).includes('monthly-2'))
})
