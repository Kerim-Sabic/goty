import {test} from 'node:test'
import assert from 'node:assert/strict'
import {computeAnalyticsReport,createCommerceLedger,ingestVerifiedCommerce} from '../packages/game-core/analytics.ts'

const day=86400000,start=Date.parse('2027-12-01T00:00:00Z')
const iso=n=>new Date(start+n*day).toISOString().slice(0,10)
const player=(n,from=0,visits=[])=>({
  actorKey:'p_early_'+n,firstSeenAt:start+day*from,cohortDay:iso(from),
  activeDays:[from,...visits].map(iso)
})
const group=()=>Array.from({length:8},(_,i)=>player(i,0,i<3?[89,90,90]:[89,91]))
function report(actors,age,events=[],options={}){
 const ledger=createCommerceLedger()
 ingestVerifiedCommerce(ledger,events)
 return computeAnalyticsReport({
   environment:'production',asOf:start+age*day,
   dataOrigin:'private_dataset',isMockFixture:true,
   privacyThreshold:5,payerPrivacyThreshold:5,
   actors,clientEvents:[],commerceEvents:ledger.events,...options
 })
}
const purchase=(n,age)=>({
 transactionId:'fixture-'+n,actorKey:player(n).actorKey,environment:'production',
 source:'revenuecat_server_lookup',verifiedByServer:true,kind:'purchase',sku:'starter',
 occurredAt:start+age*day,grossMinor:200,netMinor:170,currency:'EUR'
})

test('D90 is exact UTC activity across leap day, once per player, with mature denominators',()=>{
 const people=[...group(),...Array.from({length:6},(_,i)=>player(i+10,1,[90]))]
 const early=report(people,90-1/day)
 assert.equal(early.summary.retention.d90.rate,null)
 assert.equal(early.cohorts[0].d90,null)
 assert.equal(early.cohorts[0].ltvD90Minor,null)
 const reached=report(people,90)
 assert.equal(iso(90),'2028-02-29')
 assert.deepEqual(reached.summary.retention.d90,{day:90,eligible:8,retained:3,rate:.375})
 assert.deepEqual(reached.cohorts[0].d90,reached.summary.retention.d90)
 assert.equal(reached.cohorts[1].d90,null)
 assert.deepEqual(report(people,91).summary.retention.d90,{day:90,eligible:14,retained:3,rate:.2143})
})

test('An immature majority does not expose the only returning player in a small eligible group',()=>{
 const people=[player(0,0,[90]),...Array.from({length:25},(_,i)=>player(i+1,1,[90]))]
 for(const privacyThreshold of [5,0,NaN]){
   const r=report(people,90,[],{privacyThreshold})
   assert.deepEqual(r.summary.retention.d90,{day:90,eligible:null,retained:null,rate:null,suppressed:true})
   assert.equal(r.cohorts[0].d90,null)
   assert.equal(r.cohorts[0].ltvD90Minor,null)
   assert.equal(r.summary.retention.d30.eligible,26)
 }
})

test('Later buyers cannot reopen a one-buyer window and later refunds do not rewrite D90',()=>{
 const events=[purchase(0,1),...[1,2,3,4].map(i=>purchase(i,90)),
   {...purchase(1,91),kind:'refund',source:'revenuecat_verified_webhook'}]
 const r=report(group(),92,events)
 const row=r.cohorts[0]
 assert.equal(row.payers,5)
 assert.equal(row.revenueSuppressed,false)
 assert.deepEqual(row.hiddenRevenueDays,[1,7,30])
 for(const d of [1,7,30])assert.equal(row['ltvD'+d+'Minor'],null)
 assert.equal(row.ltvD90Minor,125)
 assert.equal(row.ltvTotalMinor,100)
 const small=report(group(),92,events.slice(0,2)).cohorts[0]
 assert(small.revenueSuppressed)
 assert.equal(small.ltvD90Minor,null)
})

test('Pre-install dates and future players do not enter active days or cohort revenue',()=>{
 const actors=[...group(),player(10,100,[101])]
 actors[0].activeDays.push(iso(-2))
 const r=report(actors,90,[purchase(0,-1),...[1,2,3,4,5].map(i=>purchase(i,2))])
 assert.equal(r.summary.players,8)
 assert.equal(r.summary.activeDaysCount,3)
 assert.equal(r.cohorts.length,1)
 assert.equal(r.cohorts[0].payers,5)
 assert.equal(r.cohorts[0].ltvD90Minor,125)
})

test('Unpriced purchases cannot expose the sole priced buyer even at the lifetime horizon',()=>{
 const events=[purchase(0,3),...[1,2,3,4].map(i=>({
   ...purchase(i,3),grossMinor:undefined,netMinor:undefined,currency:undefined
 }))]
 const row=report(group(),90,events).cohorts[0]
 assert.equal(row.payers,5)
 assert.equal(row.ltvD1Minor,0)
 assert.deepEqual(row.hiddenRevenueDays,[7,30,90])
 assert.equal(row.ltvD90Minor,null)
 assert.equal(row.ltvTotalMinor,null)
})
