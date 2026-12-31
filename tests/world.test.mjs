import test from 'node:test'
import assert from 'node:assert/strict'
import {ids} from '../packages/game-core/common.ts'
import {
 DAY,HOUR,SEASON,IMMUNITY,BANNERS,FLOOR,BOSS,createWorld,nextSeason,neighbors,advance,joinCrew,finishRound,
 canScout,scout,raid,targets,canAttack,canContinueAttack,attack,attackTicket,settleAttack,inspectHex,nextHex,defense,
 income,build,quickChat,siegePairs,recordSiege,replay,costs,
} from '../packages/game-core/world.ts'
import {simulate} from '../tools/season.mjs'

const monday=Date.UTC(2026,0,5)
const fresh=(seed=0,small=true,at=monday)=>createWorld(seed,small,at)
function seated(seed=0,small=true,size=1){
 let w=fresh(seed,small)
 for(const c of w.crews)for(let i=0;i<size;i++)w=joinCrew(w,c.id+'-'+i,c.id,w.now)
 return w
}
const home='0-0',rival='1-0'
const first=w=>w.crews[0].visible[7]
function uncover(w,p,id){
 if(w.crews[w.players[p].crew].visible.includes(id))return w
 return scout(finishRound(w,p,w.now),p,id,w.now)
}
// Walk a legal shortest land path to a fixture. No fabricated ownership,
// currency, timers or banners are used by the scenario tests.
function reach(w,crewId,id,reveal=true){
 const visited=new Set(w.tiles.filter(t=>t.owner===crewId).map(t=>t.id))
 if(visited.has(id))return w
 const queue=[...visited].map(i=>[i,[]])
 for(const [here,path] of queue){
   for(const j of neighbors(w,here)){
     if(j===id){
       for(const step of path){
         const p=w.crews[crewId].members.find(p=>w.players[p].banners>0)
         w=uncover(w,p,step)
         w=attack(w,p,step,90,w.now)
       }
       return reveal?uncover(w,w.crews[crewId].members[0],id):w
     }
     if(visited.has(j)||w.tiles[j].owner!==null||w.tiles[j].water)continue
     visited.add(j);queue.push([j,[...path,j]])
   }
 }
 assert.fail('Fixture has no legal land path')
}

test('hex grids, connected land, six protected neighbors per capital and changing seasons',()=>{
 for(const small of [true,false])for(let seed=0;seed<64;seed++){
   const w=fresh(seed,small,monday+seed*SEASON)
   assert.deepEqual(w,createWorld(seed,small,w.start))
   assert.equal(w.tiles.length,small?91:169)
   assert.equal(w.limit,small?5:12)
   assert.equal(w.crews.length,small?4:6)
   assert.equal(w.end-w.start,28*DAY)
   assert.equal(w.tiles.filter(t=>t.protected).length,w.crews.length*7)
   assert.equal(w.tiles.filter(t=>t.capital).length,w.crews.length)
   assert.equal(new Set(w.tiles.map(t=>t.q+','+t.r)).size,w.tiles.length)
   assert.equal(w.tiles.filter(t=>t.feature==='landmark').length,1)
   assert.deepEqual(new Set(w.tiles.map(t=>t.game)),new Set(ids))
   for(const c of w.crews){
     const ring=neighbors(w,c.capital)
     assert.equal(ring.length,6)
     assert.ok(w.tiles[c.capital].capital)
     for(const id of [...ring,c.capital]){
       const t=w.tiles[id]
       assert.ok(t.protected&&!t.water&&t.owner===c.id)
     }
     assert.equal(w.tiles.filter(t=>t.owner===c.id).length,7)
   }
   const seen=new Set([0])
   for(const id of seen)for(const i of neighbors(w,id))if(!w.tiles[i].water)seen.add(i)
   assert.equal(seen.size,w.tiles.filter(t=>!t.water).length)
   for(const t of w.tiles){
     assert.ok(Math.max(Math.abs(t.q),Math.abs(t.r),Math.abs(t.q+t.r))<=(small?5:7))
     assert.ok(neighbors(w,t.id).every(n=>neighbors(w,n).includes(t.id)))
     if(t.feature==='shortcut'){
       const target=w.tiles[t.link]
       assert.equal(target.link,t.id)
       const q=target.q-t.q,r=target.r-t.r
       assert.ok(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))>=4)
     }
   }
   const next=nextSeason(w)
   assert.equal(next.start,w.end)
   assert.equal(next.season,w.season+1)
   assert.notEqual(w.twist,next.twist)
   assert.notEqual(w.landmark,next.landmark)
   assert.notDeepEqual(w.tiles.map(t=>t.water),next.tiles.map(t=>t.water))
 }
})

test('players, chat codes, crew limits and monotone UTC time are validated',()=>{
 const w=seated(0,true,5),before=JSON.stringify(w)
 assert.throws(()=>joinCrew(w,'overflow',0,w.now))
 assert.throws(()=>joinCrew(w,home,1,w.now))
 for(const p of ['','constructor','__proto__',null,9])assert.throws(()=>joinCrew(fresh(),p,0,w.now))
 assert.throws(()=>joinCrew(w,'a',99,w.now))
 assert.throws(()=>finishRound(w,'visitor',w.now))
 assert.throws(()=>advance(w,w.now-1))
 assert.throws(()=>advance(w,NaN))
 assert.throws(()=>neighbors(w,-1))
 assert.throws(()=>defense(w,'1',w.now))
 for(const code of ['join me','attack<script>','👍evil','constructor',3,undefined])assert.throws(()=>quickChat(w,home,code,0,w.now))
 assert.throws(()=>quickChat(w,home,'attack',w.tiles.length,w.now))
 const next=quickChat(quickChat(w,home,'attack',first(w),w.now),home,'👏',null,w.now)
 assert.deepEqual(next.chat.map(m=>m.code),['attack','👏'])
 assert.equal(next.chat[1].crew,0)
 assert.deepEqual(JSON.parse(JSON.stringify(next)),next)
 assert.equal(JSON.stringify(w),before)
 assert.throws(()=>nextSeason(w,w.end-1))
 assert.throws(()=>finishRound(w,home,w.end))
 assert.equal(advance(w,w.end+DAY).now,w.end)
 const after=nextSeason(next)
 assert.deepEqual(after.crews[0].members,w.crews[0].members)
 assert.equal(after.chat.length,0)
})

test('one scout per verified round, one reveal, isolated team vision and first-clear loot',()=>{
 let w=seated()
 const relic=w.tiles.find(t=>t.feature==='relic').id
 const boss=w.tiles.find(t=>t.feature==='ruins').id
 assert.deepEqual(inspectHex(w,0,relic),{visible:false,feature:null,game:null,score:null})
 assert.throws(()=>scout(w,home,relic,w.now))
 w=finishRound(w,home,w.now)
 assert.ok(canScout(w,home,relic))
 const reveal=w.crews[0].visible.length
 w=scout(w,home,relic,w.now)
 assert.equal(w.crews[0].visible.length,reveal+1)
 assert.equal(w.players[home].scouts,0)
 assert.deepEqual(w.crews[0].relics,[relic])
 assert.equal(w.crews[0].gold,w.twist==='relic-rush'?40:20)
 assert.equal(inspectHex(w,0,relic).feature,'relic')
 assert.equal(inspectHex(w,1,relic).visible,false)
 w=finishRound(w,home,w.now)
 assert.throws(()=>scout(w,home,relic,w.now))
 assert.throws(()=>raid(w,home,boss,100,w.now))
 w=scout(w,home,boss,w.now)
 const before=w.crews[0].gold
 assert.equal(raid(w,home,boss,BOSS,w.now).crews[0].gold,before)
 assert.throws(()=>raid(w,home,boss,101,w.now))
 w=raid(w,home,boss,BOSS+1,w.now)
 assert.equal(w.crews[0].gold-before,w.twist==='rich-ruins'?100:50)
 assert.equal(w.players[home].banners,BANNERS)
 assert.throws(()=>raid(w,home,boss,99,w.now))
})

test('legal ties spend one banner, invalid attacks spend none, midnight replenishes only banners',()=>{
 let w=seated(),id=first(w)
 assert.equal(id,nextHex(w,home))
 assert.deepEqual(targets(w,home),[id])
 assert.equal(defense(w,id,w.now),42)
 for(const bad of [NaN,Infinity,101,-1,0.5,'100',null])assert.throws(()=>attack(w,home,id,bad,w.now))
 for(const t of w.tiles.filter(t=>t.protected||t.water))assert.throws(()=>attack(w,home,t.id,100,w.now))
 const hidden=w.tiles.find(t=>!t.protected&&!t.water&&!w.crews[0].visible.includes(t.id))
 assert.throws(()=>attack(w,home,hidden.id,100,w.now))
 const distant=w.crews[2].visible[7]
 assert.throws(()=>attack(uncover(w,home,distant),home,distant,100,w.now))
 w=finishRound(w,home,w.now)
 for(let i=0;i<BANNERS;i++){
   w=attack(w,home,id,42,monday+DAY-1)
   assert.equal(w.tiles[id].owner,null)
   assert.equal(w.players[home].banners,BANNERS-i-1)
 }
 assert.equal(w.players[rival].banners,BANNERS)
 assert.throws(()=>attack(w,home,id,100,w.now))
 assert.deepEqual(targets(w,home),[])
 w=advance(w,monday+DAY)
 assert.equal(w.players[home].banners,BANNERS)
 assert.equal(w.players[home].scouts,1)
 const captured=attack(w,home,id,43,w.now)
 assert.equal(captured.tiles[id].owner,0)
 assert.equal(w.tiles[id].owner,null)
 assert.throws(()=>attack(captured,home,id,100,w.now+IMMUNITY))
})

test('fresh constant-level tickets reject stale submissions, twins and mismatched replays',()=>{
 let w=seated(0,true,2),id=first(w)
 const a=attackTicket(w,home,id,w.now),b=attackTicket(w,'0-1',id,w.now)
 assert.equal(a.mode,'war')
 assert.equal(a.difficulty,b.difficulty)
 assert.notEqual(a.seed,b.seed)
 for(const edit of [{game:'perfect'},{seed:0},{issuedAt:w.now+1},{banners:1},{difficulty:'hard'},{player:rival}]){
   assert.throws(()=>settleAttack(w,{...a,...edit},100,w.now))
 }
 assert.throws(()=>settleAttack(w,a,100,w.now+DAY))
 w=settleAttack(w,a,42,w.now+5000)
 assert.throws(()=>settleAttack(w,a,99,w.now))
 const second=attackTicket(w,home,id,w.now)
 assert.notEqual(second.seed,a.seed)
 w=settleAttack(w,b,72,w.now+1000)
 assert.throws(()=>settleAttack(w,second,100,w.now))
 assert.equal(w.events.length,1)
 assert.equal(w.players[home].banners,4)
})

test('capture immunity expires at exactly 12 hours and every defense reaches 35',()=>{
 let w=seated(0,true,5)
 const id=first(w),at=monday+5*HOUR
 w=attack(w,home,id,97,at)
 w=reach(w,1,id)
 assert.equal(w.tiles[id].capturedAt,at)
 assert.throws(()=>attack(w,rival,id,100,at+IMMUNITY-1))
 const tied=attack(w,rival,id,97,at+IMMUNITY)
 assert.equal(tied.tiles[id].owner,0)
 const taken=attack(tied,rival,id,98,at+IMMUNITY)
 assert.equal(taken.tiles[id].owner,1)
 assert.equal(taken.tiles[id].score,98)
 assert.equal(taken.tiles[id].decay,0)
 assert.equal(defense(w,id,at+DAY-1),97)
 assert.equal(defense(w,id,at+DAY),91)
 for(let days=0;days<=26;days++){
   const now=at+days*DAY
   const projected=advance(w,now)
   const expected=Math.max(FLOOR,97-6*days)
   assert.equal(defense(w,id,now),expected)
   assert.equal(defense(projected,id,now),expected)
 }
 assert.ok(advance(w,w.end).tiles.every(t=>defense(w,t.id,w.end)>=35))
})

test('a perfect visible defence cannot take a new banner until the first decay tick',()=>{
 let w=seated(0,true,5)
 const id=first(w),at=monday+5*HOUR
 w=reach(attack(w,home,id,100,at),1,id)
 for(const now of [at+IMMUNITY,at+DAY-1]){
   const locked=advance(w,now)
   assert.equal(inspectHex(locked,1,id).score,100)
   assert.equal(canAttack(locked,rival,id),false)
   assert.equal(targets(locked,rival).includes(id),false)
   assert.notEqual(nextHex(locked,rival),id)
   assert.throws(()=>attackTicket(locked,rival,id,now),/Attack unavailable/)
   assert.throws(()=>attack(locked,rival,id,100,now),/Attack unavailable/)
 }
 w=advance(w,at+DAY)
 assert.equal(inspectHex(w,1,id).score,94)
 assert.equal(canAttack(w,rival,id),true)
 assert.ok(targets(w,rival).includes(id))
 const taken=settleAttack(w,attackTicket(w,rival,id,w.now),95,w.now)
 assert.equal(taken.tiles[id].owner,1)
 assert.equal(taken.players[rival].banners,w.players[rival].banners-1)
})

test('a wall built during an issued round still permits settlement under the original rules',()=>{
 let w=seated(0,true,5)
 const id=first(w)
 w=advance(reach(attack(w,home,id,97,w.now),1,id),w.now+IMMUNITY)
 const existing=attackTicket(w,rival,id,w.now)
 w=build(w,0,'wall',w.tiles[id].game,w.now)
 assert.equal(inspectHex(w,1,id).score,100)
 assert.ok(canContinueAttack(w,rival,id))
 assert.throws(()=>attackTicket(w,rival,id,w.now),/Attack unavailable/)
 const tie=settleAttack(w,existing,100,w.now+1)
 assert.equal(tie.tiles[id].owner,0)
 assert.equal(tie.players[rival].banners,w.players[rival].banners-1)
 assert.throws(()=>settleAttack(tie,existing,100,tie.now),/Stale/)
})

test('a road stays blind until a watchtower makes the perfect defence public',()=>{
 const demo=score=>{
   let w=seated(0,true,5)
   const id=first(w)
   w=reach(attack(w,home,id,score,w.now),1,id,false)
   w=build(w,1,'road','scale',monday+16*HOUR)
   assert.equal(inspectHex(w,1,id).score,null)
   assert.ok(canAttack(w,rival,id))
   const ticket=attackTicket(w,rival,id,w.now)
   const preview=build(w,1,'watchtower','scale',w.now)
   assert.equal(inspectHex(preview,1,id).score,score)
   assert.equal(canAttack(preview,rival,id),score<100)
   const played=settleAttack(preview,ticket,100,w.now+1)
   assert.equal(played.tiles[id].owner,score===100?0:1)
   return [targets(w,rival),nextHex(w,rival),ticket]
 }
 assert.deepEqual(demo(99),demo(100))
})

test('hourly income, exact fifths, three slots, paid choices and one-region Wall',()=>{
 let w=seated()
 assert.equal(income(w,0),7)
 assert.equal(advance(w,w.start+HOUR-1).crews[0].gold,0)
 assert.equal(advance(w,w.start+HOUR).crews[0].gold,7)
 assert.throws(()=>build(w,0,'market','scale',w.now))
 w=advance(w,monday+12*HOUR)
 w=build(w,0,'market','scale',w.now)
 assert.equal(w.crews[0].gold,84-costs.market)
 assert.equal(income(w,0),8.4)
 const start=w.now
 let stepped=w
 for(let h=1;h<=5;h++)stepped=advance(stepped,start+h*HOUR)
 assert.deepEqual(stepped,advance(w,start+5*HOUR))
 assert.equal(stepped.crews[0].gold,w.crews[0].gold+42)
 w=advance(w,monday+2*DAY)
 assert.throws(()=>build(w,0,'market','scale',w.now))
 assert.throws(()=>build(w,0,'gallery','scale',w.now))
 assert.throws(()=>build(w,0,'wall','fake',w.now))
 const id=first(w)
 w=attack(w,home,id,80,w.now)
 const other=w.tiles.find(t=>t.owner===0&&t.game!=='scale')
 const before=defense(w,other.id,w.now)
 w=build(w,0,'wall','scale',w.now)
 assert.equal(defense(w,id,w.now),83)
 assert.equal(defense(w,other.id,w.now),before)
 assert.equal(defense(w,id,w.end),35)
 w=build(w,0,'beacon','line',w.now)
 assert.throws(()=>build(w,0,'road','top',w.now))
 assert.deepEqual(w.crews[0].buildings,['market','wall','beacon'])
})

test('Beacon eases future border decay only. Long offline and frequent ticks agree',()=>{
 let w=seated()
 const id=first(w),at=monday+3*HOUR
 w=attack(w,home,id,90,at)
 w=build(w,0,'beacon','scale',at+2*DAY)
 assert.equal(defense(w,id,w.now),78)
 assert.equal(defense(w,id,w.now+DAY),74)
 assert.equal(defense(w,id,w.end),35)
 const cap=w.crews[0].capital
 assert.equal(defense(w,cap,w.now+DAY),65-3*6)
 let frequent=w
 for(let h=1;h<=48;h++)frequent=advance(frequent,w.now+h*HOUR)
 assert.deepEqual(frequent,advance(w,w.now+2*DAY))
 const once=advance(w,w.end)
 let daily=w
 for(let d=3;d<=28;d++)daily=advance(daily,monday+d*DAY)
 assert.deepEqual(daily,once)
})

test('Watchtower previews without revealing loot. Road, Harbor and shortcuts open real routes',()=>{
 const w=advance(seated(),monday+DAY)
 const adjacent=id=>w.adj[id].some(i=>w.tiles[i].owner===0)
 const frontier=w.tiles.find(t=>adjacent(t.id)&&!t.protected&&!t.water&&!w.crews[0].visible.includes(t.id))
 assert.equal(inspectHex(w,0,frontier.id).score,null)
 assert.equal(canAttack(w,home,frontier.id),false)
 const view=build(w,0,'watchtower','scale',w.now)
 assert.deepEqual(inspectHex(view,0,frontier.id),{visible:false,game:frontier.game,score:defense(w,frontier.id,w.now),feature:null})
 const road=build(w,0,'road','scale',w.now)
 assert.ok(canAttack(road,home,frontier.id))
 const over=attack(road,home,frontier.id,97,w.now)
 assert.ok(inspectHex(over,0,frontier.id).visible)
 const coast=w.tiles.find(t=>!t.water&&!t.protected&&!adjacent(t.id)&&w.adj[t.id].some(i=>w.tiles[i].water&&adjacent(i)))
 const sea=uncover(w,home,coast.id)
 assert.ok(!canAttack(sea,home,coast.id))
 assert.ok(canAttack(build(sea,0,'harbor','scale',w.now),home,coast.id))
 const portal=w.tiles.find(t=>t.link!==null&&adjacent(t.id)&&!adjacent(t.link))
 let a=uncover(uncover(w,home,portal.id),home,portal.link)
 assert.ok(!canAttack(a,home,portal.link))
 a=attack(a,home,portal.id,91,a.now)
 assert.ok(canAttack(a,home,portal.link))
})

test('one daily golden land tile, aggregate hold wins for every member, strict midnight cutoff',()=>{
 let w=seated(0,true,5)
 const id=w.golden
 const golden=new Set()
 for(let d=0;d<28;d++){
   const at=advance(w,monday+d*DAY)
   assert.ok(!at.tiles[at.golden].water&&!at.tiles[at.golden].protected)
   golden.add(at.golden)
 }
 assert.equal(golden.size,28)
 assert.deepEqual(advance(w,w.end).awards,[])
 w=reach(w,0,id)
 w=attack(w,home,id,80,w.now)
 w=reach(w,1,id)
 const tie=attack(w,rival,id,90,monday+12*HOUR)
 assert.equal(advance(tie,monday+DAY).awards[0].ms,12*HOUR)
 assert.deepEqual(advance(tie,monday+DAY),advance(advance(tie,monday+19*HOUR),monday+DAY))
 w=attack(w,rival,id,90,monday+13*HOUR)
 assert.deepEqual(w.hold,[13*HOUR,0,0,0])
 assert.equal(w.awards.length,0)
 w=advance(w,monday+DAY)
 assert.equal(w.awards.length,1)
 assert.equal(w.awards[0].ms,13*HOUR)
 assert.equal(w.awards[0].hex,id)
 assert.equal(w.awards[0].crew,0)
 assert.deepEqual(w.awards[0].members,w.crews[0].members)
 assert.ok(w.awards[0].outfit)
 assert.deepEqual(nextSeason(w).awards,advance(w,w.end).awards)
 assert.ok(nextSeason(w).awards.some(a=>a.hex===id&&a.crew===0))
 assert.deepEqual(w.hold,[0,0,0,0])
 assert.deepEqual(w,advance(w,w.now))
})

test('adjacent 5v5 Saturday flags leave capitals intact. Replays fit five seconds',()=>{
 let w=seated(0,true,5)
 const saturday=monday+5*DAY
 assert.deepEqual(siegePairs(advance(w,saturday)),[])
 w=advance(w,monday+HOUR)
 const id=first(w)
 w=reach(attack(w,home,id,77,w.now),1,id)
 assert.throws(()=>recordSiege(w,0,1,saturday-1))
 w=advance(w,saturday)
 assert.ok(siegePairs(w).some(([a,b])=>a===0&&b===1))
 const result=recordSiege(w,1,0,w.now)
 assert.deepEqual(result.tiles,w.tiles)
 assert.equal(result.flags[0].capital,w.crews[0].capital)
 assert.throws(()=>recordSiege(result,0,1,w.now))
 assert.throws(()=>recordSiege(w,0,1,saturday+DAY))
 assert.throws(()=>recordSiege(w,0,0,w.now))
 const events=replay(result,monday)
 assert.ok(events.length>1&&events.every((e,i)=>e.offset<5000&&(!i||e.offset>events[i-1].offset)))
 assert.deepEqual(replay(result,saturday),[])
})

test('28-day simulations are reproducible and stay active on both maps without a majority',()=>{
 for(const small of [true,false]){
   const result=simulate(0,small)
   assert.deepEqual(result,simulate(0,small))
   assert.equal(result.cells,small?91:169)
   assert.equal(result.players,small?20:72)
   assert.equal(result.days.length,28)
   assert.ok(result.peak*2<=result.land)
   assert.equal(result.active,7)
   assert.ok(result.days.slice(-7).every(d=>d.ordinary>0&&d.sites>1))
   assert.ok(result.stale>0)
   assert.ok(result.scheduled>=result.attempts+result.stale)
   assert.ok(result.flags>0&&result.awards>0)
   assert.ok(result.days.every(d=>d.attempts<=result.players*BANNERS))
 }
})

test('the model never caps a legal conquest or awards free territory to a trailing crew',()=>{
 let w=seated(0,true,5)
 // Only one crew plays, winning every attack. There is deliberately no
 // rubber band, auto-flip or scripted loss at 50% of either measure.
 for(let d=0;d<2;d++){
   w=advance(w,monday+d*DAY)
   for(const p of w.crews[0].members)for(let j=0;j<BANNERS;j++){
     const target=w.tiles.find(t=>!t.water&&t.owner===null&&w.adj[t.id].some(i=>w.tiles[i].owner===0))
     if(!target)break
     w=attack(uncover(w,p,target.id),p,target.id,94,w.now)
   }
 }
 assert.ok(w.tiles.filter(t=>t.owner===0).length>w.tiles.length/2)
 assert.ok(w.crews.slice(1).every(c=>w.tiles.filter(t=>t.owner===c.id).length===7))
})

test('skill sensitivity keeps schedules identical and tracks intraday peaks',()=>{
 const base=simulate(15,true),byGame=simulate(15,true,'specialist')
 assert.equal(base.scheduled,byGame.scheduled)
 assert.notDeepEqual(base.days,byGame.days)
 for(const s of [base,byGame]){
   const closing=Math.max(...s.days.flatMap(d=>d.held))
   assert.ok(s.peak>=closing)
   assert.ok(s.peakDay>=1&&s.peakDay<=28)
 }
 assert.throws(()=>simulate(0,true,'unknown'))
})

test('majority durations run from capture to capture, including short and overnight leads',()=>{
 for(const seed of [15,41,170]){
   const run=simulate(seed,true)
   assert.equal(run.majorities.length,2)
   assert.equal(Math.max(...run.majorities.map(m=>m.peak)),run.peak)
   let lastEnd=0
   for(const {crew,from,until,peak} of run.majorities){
     assert.ok(from>=lastEnd&&until>from&&until<SEASON)
     assert.ok(peak*2>run.land)
     lastEnd=until
     assert.ok(run.days.at(-1).held[crew]*2<=run.land)
   }
   for(const day of run.days){
     const atClose=run.majorities.find(m=>m.from<day.day*DAY&&m.until>=day.day*DAY)
     const counted=day.held.findIndex(count=>count*2>run.land)
     assert.equal(atClose?.crew??-1,counted)
   }
   assert.equal(run.days.some(d=>d.held.some(n=>n*2>run.land)),seed===170)
 }
})
