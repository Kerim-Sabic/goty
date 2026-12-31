import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,build,createWorld,joinCrew,nextSeason,DAY,HOUR} from '../packages/game-core/world.ts'
import {fairGoal,fairStage,fairView,lightLantern,lightOffer} from '../packages/game-core/lanterns.ts'
import {opponents} from '../packages/game-core/practice.ts'
import {init} from '../packages/game-core/progress.ts'
import {shapeOfBackup} from '../packages/game-core/backup.ts'
import {onEachStore,T0,u} from '../server/testkit.mjs'

function local(){
 let w=opponents(joinCrew(createWorld(172,true,T0),'traveller',0,T0),'traveller')
 for(const b of ['watchtower','road','market'])w=build(w,0,b,'top',T0+36*HOUR)
 return w
}

test('five personal lights use real spare gold and preserve all other progress including fifths',()=>{
 let w=local()
 for(let stage=1;stage<=5;stage++){
   const old=structuredClone(w),offer=lightOffer(w,0)
   assert.deepEqual(fairView(w,'traveller'),{stage:stage-1,lit:false})
   const next=lightLantern(w,'traveller',offer,'personal')
   assert.deepEqual(w,old)
   assert.equal(lightLantern(next,'traveller',offer,'personal'),next)
   assert.deepEqual(fairView(next,'traveller'),{stage,lit:true})
   old.crews[0].gold-=50
   old.players.traveller.litDay=offer.day
   assert.deepEqual(next,{...old,lanterns:{stage,count:stage}})
   w=advance(next,next.now+DAY)
   assert.throws(()=>lightLantern(w,'traveller',offer,'personal'),/expired/)
 }
 assert.throws(()=>lightLantern(w,'traveller',lightOffer(w,0),'personal'),/complete/)
 const next=nextSeason(w)
 assert.deepEqual(fairView(next,'traveller'),{stage:0,lit:false})
 assert.equal(next.lanterns,undefined)
 assert.equal(next.players.traveller.litDay,undefined)
})

test('saved practice fairs remain local and malformed contributions fail the backup shape check',()=>{
 const w=local(),solo=lightLantern(w,'traveller',lightOffer(w,0),'personal')
 const save=init('en'),shape=v=>shapeOfBackup({save,solo:v,preview:{},territory:false})
 assert.ok(shape(w)&&shape(solo))
 for(const lanterns of [{stage:6,count:6},{stage:1,count:-5},{stage:1.5,count:2},{stage:4,count:1},null]){
   assert.ok(!shape({...w,lanterns}))
 }
 assert.ok(!shape({...w,players:{...w.players,traveller:{...w.players.traveller,litDay:'tomorrow'}}}))
})

test('a larger roster cannot erase lights or skip all early stages for a lone player',()=>{
 for(const seats of [20,72]){
   let goal=0
   for(let names=1;names<=seats;names++){
     const old=goal
     goal=fairGoal(names,seats)
     assert.ok(Number.isInteger(goal)&&goal>=Math.max(5,old))
     let stage=0
     for(let count=0;count<=goal;count++){
       const updated=fairStage(count,goal,stage)
       assert.ok(updated===stage||updated===stage+1)
       if(count<goal)assert.ok(updated<5)
       assert.ok(fairStage(count,fairGoal(seats,seats),updated)>=updated)
       stage=updated
     }
     assert.equal(stage,5)
   }
 }
 assert.deepEqual([0,1,2,3,4,5].map(count=>fairStage(count,5)),[0,1,2,3,4,5])
})

const view=async s=>{
 const ann=s.as(u.ann),bob=s.as(u.bob),cy=s.as(u.cy)
 const {realm}=await ann({op:'war.join',crew:0})
 await bob({op:'war.join',crew:0})
 await cy({op:'war.join',crew:1})
 const ask={op:'war.light',realm,crew:0,day:Math.floor(T0/DAY),cost:50,owner:u.ann,as:'traveller'}
 const raw=async()=>s.store.doc('realm',realm)
 const fund=async gold=>s.edit('realm',realm,data=>{
   Object.assign(data.world.crews[0],{gold,buildings:['market','watchtower','road'],fifths:4})
 })
 return {ann,bob,cy,realm,ask,raw,fund}
}

await onEachStore(test,it=>{
 it('a repeated lantern confirmation makes one write and keeps the pot and individual turns private',async s=>{
   const {ann,bob,cy,ask,raw,fund}=await view(s)
   await fund(150)
   const old=await raw(),before=(await cy({op:'hello'})).feed
   const [a,b]=await Promise.all([ann(ask),ann(ask)])
   assert.ok(a.ok&&b.ok)
   assert.deepEqual(a,b)
   const first=await raw()
   assert.equal(first.v,old.v+1)
   assert.equal(first.data.world.crews[0].gold,100)
   assert.equal(first.data.world.crews[0].fifths,4)
   assert.deepEqual(first.data.world.lanterns,{stage:1,count:1})
   assert.deepEqual(a.fair,{stage:1,lit:true})
   assert.deepEqual(await ann(ask),a)
   const rival=await cy({op:'war.state',as:'traveller'}),mate=await bob({op:'war.state'})
   assert.deepEqual(rival.fair,{stage:1,lit:false})
   assert.deepEqual(mate.fair,rival.fair)
   assert.equal(mate.world.crews[0].gold,100)
   assert.equal(rival.world.crews[0].gold,0)
   for(const r of [a,rival,mate]){
     assert.equal(Object.hasOwn(r.world,'lanterns'),false)
     for(const p of Object.values(r.world.players))assert.equal(Object.hasOwn(p,'litDay'),false)
   }
   assert.equal((await cy({op:'hello'})).feed,before)
   assert.equal((await raw()).v,first.v)
   await ann({op:'war.leave'})
   const joined=await ann({op:'war.join',crew:0})
   assert.equal(joined.fair.lit,true)
   assert.equal((await ann(ask)).world.crews[0].gold,100)
   s.clock.tick(DAY)
   const invalid=await ann(ask)
   assert.equal(invalid.error,'rule')
   assert.equal(invalid.current.fair.lit,false)
   const fresh=await ann({...ask,day:ask.day+1})
   assert.equal(fresh.fair.lit,true)
   assert.equal(fresh.world.crews[0].gold,invalid.current.world.crews[0].gold-50)
   s.clock.set(fresh.world.end)
   const reset=await ann({op:'war.state'})
   assert.deepEqual(reset.fair,{stage:0,lit:false})
   assert.deepEqual(reset.world.crews[0].buildings,[])
 })
 it('a stale realm, actor change, altered price and incomplete capital cannot spend crew funds',async s=>{
   const {ann,ask,raw,fund,bob}=await view(s)
   const noBuildings=await ann(ask)
   assert.equal(noBuildings.reason,'Build three first')
   await fund(49)
   assert.equal((await ann(ask)).reason,'Insufficient gold')
   await fund(200)
   const old=await raw()
   for(const changed of [{day:ask.day-1},{day:ask.day+1},{crew:1},{realm:'another'},{owner:u.bob},{owner:null},{cost:25},{cost:0}]){
     assert.equal((await ann({...ask,...changed})).ok,false)
   }
   assert.equal((await bob(ask)).ok,false)
   assert.deepEqual(await raw(),old)
 })
 it('two different teammates competing for the last 50 gold see one shared verdict',async s=>{
   const {ann,bob,ask,raw,fund}=await view(s)
   await fund(50)
   const settled=await Promise.all([ann(ask),bob({...ask,owner:u.bob})])
   assert.equal(settled.filter(v=>v.ok).length,1)
   const denied=settled.find(v=>!v.ok)
   assert.equal(denied.reason,'Insufficient gold')
   assert.deepEqual(denied.current.fair,{stage:1,lit:false})
   assert.equal(denied.current.world.crews[0].gold,0)
   const w=(await raw()).data.world
   assert.equal(w.crews[0].fifths,4)
   assert.deepEqual(w.lanterns,{count:1,stage:1})
 })
})
