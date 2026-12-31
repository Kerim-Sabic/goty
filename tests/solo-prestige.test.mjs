import test from 'node:test'
import assert from 'node:assert/strict'
import {init,reward,consumeDaily} from '../packages/game-core/progress.ts'
import {SEASON_MS,DAY_MS,seasonSku} from '../packages/game-core/seasons.ts'
import {settleSeason,ledger,mastery,kit,wear,mayWear} from '../packages/game-core/achievements.ts'
import {challenges,standing,masteryMarks,prestige,MASTERY_XP} from '../packages/game-core/mastery.ts'
import {createWorld,joinCrew,attack,targets,advance} from '../packages/game-core/world.ts'
import {ids} from '../packages/game-core/common.ts'

const A=Date.parse('2026-12-17'),B=A+SEASON_MS
const skuA=seasonSku(A),skuB=seasonSku(B)
const day=at=>new Date(at).toISOString().slice(0,10)
let seed=0
const round=(s,at,game,score,mode='endless')=>{
 if(mode==='daily')s=consumeDaily(s,game,day(at))
 return reward(s,{game,mode,score,day:day(at),seed:seed++,ms:2000})
}
const settle=(s,now,w={})=>({...s,keepsakes:settleSeason(s,{start:A,awards:[],...w},'me',now)})
// Every weekly goal of season A met in its own week, with no crew and no solo twin met:
// three 85s on one day a week, the other games at 60, and filler at 60 to pass tier 40.
function weeks(s){
 for(let w=0;w<4;w++)for(let i=0;i<8;i++)s=round(s,A+(7*w+(i<3?0:1+i%3))*DAY_MS,ids[i],i<3?85:60,i<4?'daily':'endless')
 for(let i=0;i<18;i++)s=round(s,A,'scale',60)
 return s
}
const solo=(s,from=A)=>{
 // 80+ in all eight games, 70+ on twelve days, 100 in three games.
 ids.forEach((g,i)=>{s=round(s,from+i*DAY_MS,g,i<3?100:80)})
 for(let d=8;d<12;d++)s=round(s,from+d*DAY_MS,'scale',75)
 return s
}
const marks=s=>s.keepsakes.marks?.[skuA]??[]

test('a player without a crew reaches prestige 3 with the solo twins, from real rounds',()=>{
 let s=settle(init(),A)
 s=weeks(s)
 s=settle(s,A+27*DAY_MS)
 assert.ok(s.keepsakes.xp>=MASTERY_XP)
 assert.equal(marks(s).length,4)
 assert.equal(mastery(s,undefined,'me',A+27*DAY_MS).rank,2,'before: weeks alone stop at prestige 2')
 s=settle(solo(s),A+27*DAY_MS)
 const m=mastery(s,undefined,'me',A+27*DAY_MS)
 assert.equal(m.marks,7);assert.equal(m.rank,3);assert.equal(m.next,null)
 assert.deepEqual(marks(s).sort(),challenges(A).map(c=>c.id).sort())
 for(const v of m.list.filter(v=>v.challenge.scope==='crew')){
  assert.equal(v.count,0,'no crew work is invented');assert.deepEqual(v.solo,{count:v.challenge.solo.target,done:true})
 }
 assert.equal(ledger(s,B+DAY_MS).find(p=>p.sku===skuA).rank,3)
})

test('twins need the score, inside the dates, and never add marks beyond seven',()=>{
 const [ground,golden,flags]=challenges(A).filter(c=>c.scope==='crew')
 const e=(at,game,score)=>({game,mode:'endless',score,day:day(at),seed:1,ms:1})
 const allAt=score=>ids.map((g,i)=>e(A+i*DAY_MS,g,score))
 assert.equal(standing(ground,allAt(80),undefined,'me',A+9*DAY_MS).done,true)
 assert.equal(standing(ground,allAt(79),undefined,'me',A+9*DAY_MS).done,false)
 assert.equal(standing(ground,allAt(80).slice(1),undefined,'me',A+9*DAY_MS).solo.count,7)
 assert.equal(standing(flags,[e(A,'scale',100),e(A,'line',100),e(A,'top',99)],undefined,'me',A+DAY_MS).done,false)
 assert.equal(standing(flags,[e(A,'scale',100),e(A,'scale',100),e(A,'line',100)],undefined,'me',A+DAY_MS).solo.count,2)
 const days=n=>Array.from({length:n},(_,i)=>e(A+i*DAY_MS,'scale',70))
 assert.equal(standing(golden,days(12),undefined,'me',A+12*DAY_MS).done,true)
 assert.equal(standing(golden,days(11),undefined,'me',A+12*DAY_MS).done,false)
 assert.equal(standing(golden,days(12).map(x=>({...x,score:69})),undefined,'me',A+12*DAY_MS).done,false)
 // The UTC day before the season and the first day of the next count for neither.
 const edge=[e(A-1,'scale',100),e(A-1,'line',100),e(A-1,'top',100),e(B,'lasso',100)]
 assert.equal(standing(flags,edge,undefined,'me',B+DAY_MS).solo.count,0)
 assert.equal(standing(challenges(B).find(c=>c.kind==='flags'),edge,undefined,'me',B+DAY_MS).solo.count,1)
 // Rounds already played before the season starts are never counted ahead.
 assert.equal(standing(flags,allAt(100),undefined,'me',A-1).solo.count,0)
 assert.deepEqual([6,7,8].map(n=>prestige(n).rank),[3,3,3])
})

test('crew path unchanged; a crew member meeting both paths still earns one mark per goal',()=>{
 const tiles=Array.from({length:30},(_,i)=>({owner:i<12?2:null,protected:true,capturedAt:A}))
 const world={start:A,now:A+27*DAY_MS,small:true,tiles,players:{me:{crew:2}},
  awards:[0,1,2].map(i=>({day:(A+i*DAY_MS)/DAY_MS,crew:2,members:['me']})),flags:[{at:A+9*DAY_MS,winner:2,loser:1,capital:0}]}
 let s=settle(weeks(init()),A+27*DAY_MS)
 s=solo(s)
 s={...s,crew:2}
 s=settle(s,A+27*DAY_MS,world)
 const m=mastery(s,world,'me',A+27*DAY_MS)
 assert.deepEqual(m.list.filter(v=>v.challenge.scope==='crew').map(v=>[v.challenge.kind,v.count,v.done,v.solo.done]),
  [['ground',12,true,true],['golden',3,true,true],['flags',1,true,true]])
 assert.equal(m.marks,7);assert.equal(new Set(marks(s)).size,marks(s).length)
 // Crew work alone, with no solo scores: the same three ids as before.
 let c=settle({...settle(weeks(init()),A+27*DAY_MS),crew:2},A+27*DAY_MS,world)
 assert.deepEqual(marks(c).filter(id=>!/-w\d$/.test(id)).sort(),['m'+(A/SEASON_MS)+'-flags','m'+(A/SEASON_MS)+'-golden','m'+(A/SEASON_MS)+'-ground'])
})

test('held ground counts captures inside the season only, at the exact UTC boundary',()=>{
 const g=c=>challenges(c).find(x=>x.kind==='ground')
 const t=(capturedAt,extra={})=>({owner:2,protected:false,capturedAt,...extra})
 const w=(tiles,now)=>({start:A,now,small:true,tiles,players:{me:{crew:2}},awards:[],flags:[]})
 const home=Array.from({length:7},()=>t(A-5*DAY_MS,{protected:true}))
 const land=[t(A-1),t(A),t(B-1),t(B)]
 // In season A: home ring, the capture at its first instant and at its last. Not the one a moment before.
 assert.equal(standing(g(A),[],w([...home,...land],B-1),'me',B-1).count,9)
 // In season B the same realm: home ring and the capture at B only. A's captures stay with A.
 assert.equal(standing(g(B),[],w([...home,...land],B),'me',B).count,8)
 // Unprotected tiles without a real capture time never count.
 for(const bad of [undefined,null,NaN,Infinity,'0'])assert.equal(standing(g(A),[],w([t(bad)],A+DAY_MS),'me',A+DAY_MS).count,0,String(bad))
 // Golden days and flags were already dated: one ms before B stays in A.
 const crewB=challenges(B).filter(c=>c.scope==='crew'),crewA=challenges(A).filter(c=>c.scope==='crew')
 const dated={...w(home,B),awards:[{day:(B-DAY_MS)/DAY_MS,crew:2,members:['me']}],flags:[{at:B-1,winner:2,loser:1,capital:0}]}
 assert.deepEqual(crewB.slice(1).map(c=>standing(c,[],dated,'me',B).count),[0,0])
 assert.deepEqual(crewA.slice(1).map(c=>standing(c,[],{...dated,now:B-1},'me',B-1).count),[1,1])
})

test('real realm: a capture just before the UTC turn counts once, in the season it was made',()=>{
 let w=joinCrew(createWorld(7,true,A+20*DAY_MS),'me',0,A+20*DAY_MS)
 const before=B-60000
 w=advance(w,before)
 const id=targets(w,'me')[0]
 w=attack(w,'me',id,100,before)
 assert.equal(w.tiles[id].owner,0)
 const home=w.tiles.filter(t=>t.owner===0&&t.protected).length
 const cA=challenges(A).find(c=>c.kind==='ground'),cB=challenges(B).find(c=>c.kind==='ground')
 assert.equal(standing(cA,[],w,'me',before).count,home+1)
 const after=advance(w,B+1000)
 assert.equal(after.tiles[id].owner,0,'the realm still holds it after the pass season turns')
 assert.equal(standing(cB,[],after,'me',B+1000).count,home)
 assert.ok(after.end>B,'this realm outlives the pass season ('+day(after.end)+')')
})

test('existing saves, kits, refunds and finished seasons keep what they recorded',()=>{
 // An older save with marks from the crew path and a worn kit, now without a crew.
 let s=settle(weeks(init()),A+20*DAY_MS)
 const id='m'+(A/SEASON_MS)+'-ground'
 s={...s,owned:[skuA],keepsakes:{...wear(s.keepsakes,1),marks:{[skuA]:[...marks(s),id]}}}
 const worn=kit(s)
 s=settle(s,A+21*DAY_MS)
 assert.ok(marks(s).includes(id),'a recorded crew mark stays without a crew')
 assert.deepEqual(kit(s),worn)
 assert.deepEqual(masteryMarks([],undefined,'me',A,MASTERY_XP-1,[id]),[id])
 const v=mastery(s,undefined,'me',A+21*DAY_MS).list.find(v=>v.challenge.id===id)
 assert.equal(v.done,true);assert.equal(v.count,v.challenge.target)
 // A refund closes paid tiers and touches no mark; a later season leaves season A as it was.
 const refunded=settle({...s,owned:[]},A+21*DAY_MS)
 assert.deepEqual(marks(refunded),marks(s))
 assert.equal(mayWear(refunded,2),false)
 const next=settle(solo(s,B),B+15*DAY_MS)
 assert.deepEqual(next.keepsakes.marks[skuA],marks(s))
 assert.equal(next.keepsakes.marks[skuB],undefined,'season B is below tier 40, so its twins are not recorded yet')
 assert.deepEqual([next.xp-s.xp,next.rounds-s.rounds],[solo(s,B).xp-s.xp,solo(s,B).rounds-s.rounds],'marks add no XP')
})

// The Mastery tab reads each crew goal again without recorded marks and labels the route from that.
test('route labels follow what each path shows now, and say when only a record remains',async()=>{
 const {routeOf,seasonCopy}=await import('../src/SeasonCopy.ts')
 const [ground]=challenges(A).filter(c=>c.scope==='crew')
 const e=(at,game,score)=>({game,mode:'endless',score,day:day(at),seed:1,ms:1})
 const all80=ids.map((g,i)=>e(A+i*DAY_MS,g,80))
 const home=Array.from({length:7},()=>({owner:2,protected:true,capturedAt:A-DAY_MS}))
 const land=n=>Array.from({length:n},()=>({owner:2,protected:false,capturedAt:A+DAY_MS}))
 const realm=tiles=>({start:A,now:A+9*DAY_MS,small:true,tiles,players:{me:{crew:2}},awards:[],flags:[]})
 const at=A+9*DAY_MS
 const route=(history,world,recorded=[])=>{
  const v=standing(ground,history,world,'me',at,recorded),seen=standing(ground,history,world,'me',at,[])
  return routeOf(v.done,!!world&&seen.count>=ground.target,!!seen.solo?.done)
 }
 assert.equal(route(all80,undefined),'solo')
 assert.equal(route([],realm([...home,...land(5)])),'crew')
 assert.equal(route(all80,realm([...home,...land(5)])),'both')
 // One capture short, or the captures belonging to another season: the crew route is not claimed.
 assert.equal(route(all80,realm([...home,...land(4)])),'solo')
 assert.equal(route([],realm([...home,...land(4)])),undefined)
 assert.equal(route([],undefined,[ground.id]),'recorded')
 assert.equal(route([],realm([...home,...land(4)]),[ground.id]),'recorded')
 for(const [l,c] of Object.entries(seasonCopy)){
  for(const r of ['crew','solo','both','recorded'])assert.ok(c.route[r]?.length>8,l+' '+r)
  assert.equal(new Set(Object.values(c.route)).size,4,l+': four distinct labels')
  assert.ok(c.feats.ground(12).length>c.feats.golden(3).length,l+': ground explains ring and captures')
 }
 assert.match(seasonCopy.en.feats.ground(12),/home ring and this season’s captures/)
})
