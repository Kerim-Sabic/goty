import test from 'node:test'
import assert from 'node:assert/strict'
import {init,reward,consumeDaily} from '../packages/game-core/progress.ts'
import {SEASON_MS,DAY_MS,seasonDates,seasonSku,seasonIndex,seasonWindow,seasonWeeks,seasonWeek,seasonDaysLeft} from '../packages/game-core/seasons.ts'
import {tiers,passWindow} from '../packages/game-core/catalog.ts'
import {mirrorRights} from '../packages/game-core/receipts.ts'
import {hasPass,passes,settleSeason,mayWear,worn,seasonXP,calendarXP,ledger,kit,wear,unwear,kindOf,kinds,mastery,HISTORY_ROUNDS} from '../packages/game-core/achievements.ts'
import {challenges,standing,masteryMarks,prestige,MASTERY_XP} from '../packages/game-core/mastery.ts'

const A=Date.parse('2026-12-17'),B=A+SEASON_MS,C=B+SEASON_MS
const skuA='season-2026-12-17',skuB='season-2027-01-14',skuC='season-2027-02-11'
const day=at=>new Date(at).toISOString().slice(0,10)
let seed=0
// One round at 83 is worth exactly one tier (60 XP).
const play=(s,at,rounds=1,score=83,game='scale')=>{
 for(let i=0;i<rounds;i++)s=reward(s,{game,mode:'endless',score,day:day(at),seed:seed++,ms:2000})
 return s
}
const settle=(s,now,world={})=>({...s,keepsakes:settleSeason(s,{start:A,awards:[],...world},'me',now)})
const open=s=>tiers.filter(t=>mayWear(s,t.id)).map(t=>t.id)
const free=n=>tiers.filter(t=>t.free&&t.id<=n).map(t=>t.id)
const upTo=n=>tiers.filter(t=>t.id<=n).map(t=>t.id)

test('a season owns its first instant and not its last: 28 UTC days counted from 1970',()=>{
 assert.deepEqual(seasonDates(0),{start:0,end:SEASON_MS})
 assert.equal(seasonSku(0),'season-1970-01-01')
 assert.equal(seasonIndex(0),0);assert.equal(seasonIndex(-1),-1);assert.equal(seasonIndex(SEASON_MS),1)
 assert.deepEqual(seasonDates(A),{start:A,end:B})
 assert.equal(A%SEASON_MS,0)
 assert.equal(seasonSku(A),skuA);assert.equal(seasonSku(B-1),skuA);assert.equal(seasonSku(B),skuB);assert.equal(seasonSku(A-1),'season-2026-11-19')
 assert.equal(seasonIndex(B)-seasonIndex(A),1)
 assert.equal(seasonDaysLeft(A),28);assert.equal(seasonDaysLeft(B-1),1);assert.equal(seasonDaysLeft(B),28)
 assert.equal(seasonDaysLeft(A+DAY_MS),27);assert.equal(seasonDaysLeft(A+1),28)
})
test('only a SKU that names a real season start has dates, and the catalog agrees',()=>{
 assert.deepEqual(seasonWindow(skuA),{start:A,end:B})
 for(const bad of ['season','deluxe','season-2026-12-18','season-2026-04-31','season-2026-12-17 ','Season-2026-12-17','season-26-12-17',skuA+'x',null,7,undefined,{}]){
  assert.equal(seasonWindow(bad),undefined,String(bad))
 }
 for(let at=A-3*SEASON_MS;at<A+40*SEASON_MS;at+=SEASON_MS){
  const sku=seasonSku(at)
  assert.deepEqual(seasonWindow(sku),seasonDates(at))
  assert.deepEqual(passWindow(sku),seasonWindow(sku))
  assert.equal(seasonWindow(seasonSku(at+DAY_MS).replace(/\d\d$/,d=>String(Number(d)%28+1).padStart(2,'0')))?.start===at+DAY_MS,false)
 }
})
test('the four weeks tile the season exactly and share its rule for bounds',()=>{
 const weeks=seasonWeeks(A)
 assert.deepEqual(weeks.map(w=>w.index),[0,1,2,3])
 assert.equal(weeks[0].start,A);assert.equal(weeks[3].end,B)
 for(let i=1;i<4;i++)assert.equal(weeks[i].start,weeks[i-1].end)
 assert.equal(seasonWeek(A).index,0);assert.equal(seasonWeek(A+7*DAY_MS-1).index,0);assert.equal(seasonWeek(A+7*DAY_MS).index,1);assert.equal(seasonWeek(B-1).index,3)
 assert.throws(()=>seasonWeeks(A+DAY_MS))
})
test('a pass is the dated pass of the season being played, never an undated one',()=>{
 const s={owned:['season','deluxe','plus-year','starter']}
 assert.equal(hasPass(s,A),false)
 assert.deepEqual(passes(s),[])
 const held={owned:[skuB,'season',skuA,skuA,'season-2026-12-18','season-2026-04-31','divine-mage']}
 assert.deepEqual(passes(held),[skuA,skuB])
 assert.equal(hasPass(held,A),true);assert.equal(hasPass(held,B-1),true);assert.equal(hasPass(held,B),true)
 assert.equal(hasPass(held,C),false);assert.equal(hasPass(held,A-1),false)
 assert.equal(hasPass({owned:[skuA]},B),false)
})
test('free tiers come from play; a pass bought later opens at once everything already reached',()=>{
 let s=settle(init(),A)
 assert.deepEqual(open(s),[])
 s=settle(play(s,A+3*DAY_MS,10),A+3*DAY_MS)
 assert.equal(s.keepsakes.xp,600)
 assert.deepEqual(open(s),free(10))
 const paid={...s,owned:[skuA]}
 assert.deepEqual(open(paid),upTo(10))
 // The keepsakes hold nothing about the purchase, so the store stays the only word on ownership.
 assert.deepEqual(settle(paid,A+3*DAY_MS).keepsakes,settle(s,A+3*DAY_MS).keepsakes)
 // More play opens more, with no settle in between for premium tiers.
 const more=play(paid,A+4*DAY_MS,2)
 assert.deepEqual(open(more),upTo(12))
 assert.deepEqual(open({...more,owned:['season','deluxe']}),free(12))
})
test('a finished season keeps what it opened, the count starts again, and the new season needs its own pass',()=>{
 let s=settle(play({...init(),owned:[skuA]},A+DAY_MS,10),A+DAY_MS)
 s={...s,keepsakes:wear(s.keepsakes,9)}
 const next=settle(s,B)
 assert.equal(next.keepsakes.start,B);assert.equal(next.keepsakes.xp,0)
 assert.deepEqual(next.keepsakes.past,{[skuA]:600})
 assert.deepEqual(open(next),upTo(10))
 assert.equal(worn(next).id,9)
 assert.equal(hasPass(next,B),false)
 // 1,200 XP in the new season without its pass: the free tiers up to 20, and nothing premium beyond the old season's ten.
 const second=settle(play(next,B+2*DAY_MS,20),B+2*DAY_MS)
 assert.equal(second.keepsakes.xp,1200)
 assert.deepEqual(open(second),[...new Set([...upTo(10),...free(20)])].sort((a,b)=>a-b))
 assert.deepEqual(open({...second,owned:[skuA,skuB]}),upTo(20))
 // Years later both seasons are still on record and still open.
 const later=settle({...second,owned:[skuA,skuB]},C+10*SEASON_MS)
 assert.equal(later.keepsakes.xp,0)
 assert.deepEqual(later.keepsakes.past,{[skuA]:600,[skuB]:1200})
 assert.deepEqual(open(later),upTo(20))
})
test('a refund closes the premium tiers of the season it paid for and nothing else',()=>{
 let s=settle(play({...init(),owned:[skuA]},A+DAY_MS,6),A+DAY_MS)
 s=settle(play(settle(s,B),B+DAY_MS,14),B+DAY_MS)
 const both={...s,owned:[skuA,skuB,'plus-month'],keepsakes:wear(wear(wear(s.keepsakes,5),13),4)}
 assert.deepEqual(open(both),upTo(14))
 assert.deepEqual(kit(both),{crest:5,trail:13,companion:4})
 // Season B refunded: tiers 7 to 14 were only reached in B.
 const noB=mirrorRights(both,[skuA,'plus-month'],B+2*DAY_MS)
 assert.deepEqual(open(noB),[...new Set([...upTo(6),...free(14)])].sort((a,b)=>a-b))
 assert.deepEqual(kit(noB),{crest:5,companion:4})
 // Season A refunded instead: everything B reached stays, because B has its own pass.
 const noA=mirrorRights(both,[skuB,'plus-month'],B+2*DAY_MS)
 assert.deepEqual(open(noA),upTo(14))
 // Both refunded: the free tiers are untouched, the premium charm is no longer worn, and nothing is erased.
 const none=mirrorRights(both,[],B+2*DAY_MS)
 assert.deepEqual(open(none),free(14))
 assert.deepEqual(kit(none),{companion:4})
 assert.equal(worn(none)?.id,4)
 assert.deepEqual(none.keepsakes,both.keepsakes)
 assert.equal(worn({...none,keepsakes:{...none.keepsakes,pin:13}}),undefined)
 // Bought again (or the refund reversed): everything returns without a new grant.
 assert.deepEqual(open(mirrorRights(none,[skuA,skuB])),upTo(14))
})
test('a round counts for the season of its UTC day, on either side of the boundary',()=>{
 let s=settle({...init(),owned:[skuA,skuB]},B-DAY_MS)
 s=play(s,B-DAY_MS,3)
 s=settle(s,B-1)
 assert.equal(s.keepsakes.xp,180)
 s=settle(play(s,B,2),B)
 assert.equal(s.keepsakes.xp,120)
 assert.deepEqual(s.keepsakes.past,{[skuA]:180})
 // A round dealt on the last day and finished after the new season began still belongs to the old one.
 s=settle(play(s,B-DAY_MS,1),B+5)
 assert.equal(s.keepsakes.xp,120)
 assert.deepEqual(s.keepsakes.past,{[skuA]:240})
 assert.equal(calendarXP(s,A,B),240);assert.equal(calendarXP(s,B,C),120);assert.equal(calendarXP(s,A),360)
 assert.equal(seasonXP(s,skuA),240);assert.equal(seasonXP(s,skuB),120);assert.equal(seasonXP(s,skuC),0);assert.equal(seasonXP(s,'season'),0)
})
test('settling is repeatable, and saves from before dated seasons lose nothing they had earned',()=>{
 let s=settle(play({...init(),owned:[skuA]},A+DAY_MS,9),A+DAY_MS)
 assert.deepEqual(settle(settle(s,A+2*DAY_MS),A+2*DAY_MS),settle(s,A+2*DAY_MS))
 assert.deepEqual(settle(settle(s,B),B).keepsakes,settle(s,B).keepsakes)
 // An older save: the count began with its map (30 December), it owns an undated pass and wears a free charm.
 const old=play(play(init(),A+2*DAY_MS,4),A+14*DAY_MS,5)
 const legacy={...old,owned:['season','deluxe'],keepsakes:{start:Date.parse('2026-12-30'),xp:300,earned:[4,8,36],goldDays:[20800],pin:36}}
 const moved=settle(legacy,A+15*DAY_MS)
 assert.equal(moved.keepsakes.start,A)
 assert.equal(moved.keepsakes.xp,540)
 assert.deepEqual(moved.keepsakes.earned.sort((a,b)=>a-b),[4,8,36])
 assert.deepEqual(moved.keepsakes.goldDays,[20800])
 assert.equal(worn(moved).id,36)
 assert.deepEqual(open(moved),[4,8,36])
 assert.equal(mayWear(moved,-20800),true)
 assert.deepEqual(open({...moved,owned:[skuA]}),[...upTo(9),36])
})
test('when rounds have dropped off the history the running total is kept',()=>{
 let s=settle(init(),A)
 s=play(s,A+DAY_MS,HISTORY_ROUNDS+20,0)
 assert.equal(s.history.length,HISTORY_ROUNDS)
 assert.equal(s.keepsakes.xp,(HISTORY_ROUNDS+20)*10)
 s=settle(s,A+DAY_MS)
 assert.equal(s.keepsakes.xp,(HISTORY_ROUNDS+20)*10)
 const next=settle(s,B)
 assert.equal(next.keepsakes.xp,0)
 assert.equal(next.keepsakes.past[skuA],(HISTORY_ROUNDS+20)*10)
 // Two rounds of the next season played before anything noticed the change belong to the next season.
 const early=settle(play(s,B,2),B+1)
 assert.equal(early.keepsakes.xp,120)
 assert.equal(early.keepsakes.past[skuA],(HISTORY_ROUNDS+20)*10)
})
test('five kinds of charm are worn together, each in its own place',()=>{
 assert.deepEqual(tiers.slice(0,5).map(t=>kindOf(t.id)),[...kinds])
 for(const t of tiers)assert.equal(kindOf(t.id),t.title.split(' ')[0].toLowerCase())
 assert.equal(kindOf(-20800),'crest')
 let s=settle(play({...init(),owned:[skuA]},A+DAY_MS,40),A+DAY_MS)
 for(const id of [1,2,3,4,5])s={...s,keepsakes:wear(s.keepsakes,id)}
 assert.deepEqual(kit(s),{banner:1,tower:2,trail:3,companion:4,crest:5})
 assert.equal(worn(s).id,5)
 s={...s,keepsakes:wear(s.keepsakes,39)}
 assert.deepEqual(kit(s),{banner:1,tower:2,trail:3,companion:39,crest:5})
 s={...s,keepsakes:unwear(s.keepsakes,39)}
 assert.deepEqual(kit(s),{banner:1,tower:2,trail:3,crest:5})
 assert.equal(worn(s).id,5)
 for(const id of [5,3,2,1])s={...s,keepsakes:unwear(s.keepsakes,id)}
 assert.deepEqual(kit(s),{});assert.equal(worn(s),undefined);assert.equal(s.keepsakes.pin,undefined)
 // A save with only the old single pin wears it in the place of its kind.
 const legacy={...s,keepsakes:{...s.keepsakes,kit:undefined,pin:24}}
 assert.deepEqual(kit(legacy),{companion:24});assert.equal(worn(legacy).id,24)
 const golden={...s,keepsakes:{...wear({...s.keepsakes,goldDays:[20800]},-20800)}}
 assert.deepEqual(kit(golden),{crest:-20800});assert.equal(worn(golden).art,'icons/crown')
 assert.deepEqual(kit(init()),{})
})
test('the collection lists every season with something to show, newest first',()=>{
 let s=settle(play({...init(),owned:[skuA]},A+DAY_MS,10),A+DAY_MS)
 s=settle(play(settle(s,B),B+DAY_MS,5),B+DAY_MS)
 const pages=ledger(s,B+DAY_MS)
 assert.deepEqual(pages.map(p=>[p.sku,p.current,p.pass,p.xp,p.tier]),[[skuB,true,false,300,5],[skuA,false,true,600,10]])
 assert.deepEqual(pages[1].free,[4,8]);assert.deepEqual(pages[1].paid,[1,2,3,5,6,7,9,10]);assert.deepEqual(pages[1].waiting,[])
 assert.deepEqual(pages[0].free,[4]);assert.deepEqual(pages[0].paid,[]);assert.deepEqual(pages[0].waiting,[1,2,3,5])
 assert.deepEqual([pages[0].start,pages[0].end,pages[1].start,pages[1].end],[B,C,A,B])
 // A pass with no play yet and a season far in the future both read correctly.
 const fresh=ledger({...init(),owned:[skuC]},C)
 assert.deepEqual(fresh.map(p=>[p.sku,p.current,p.pass,p.xp]),[[skuC,true,true,0]])
 assert.deepEqual(ledger(s,C+5*SEASON_MS).map(p=>p.sku),[seasonSku(C+5*SEASON_MS),skuB,skuA])
 assert.deepEqual(ledger(init(),A).map(p=>[p.sku,p.xp,p.tier,p.pass]),[[skuA,0,0,false]])
})
test('mastery opens at the fortieth tier, counts the weeks already played and never touches play',()=>{
 const list=challenges(A)
 assert.deepEqual(list.map(c=>c.scope),['week','week','week','week','crew','crew','crew'])
 assert.equal(new Set(list.map(c=>c.id)).size,7)
 assert.equal(new Set(list.slice(0,4).map(c=>c.kind)).size,4)
 assert.notEqual(challenges(B)[0].kind,list[0].kind)
 assert.ok(list.slice(0,4).every((c,i)=>c.from===A+i*7*DAY_MS&&c.until===c.from+7*DAY_MS))
 assert.ok(list.slice(4).every(c=>c.from===A&&c.until===B))
 const games=['nobody','lockpick','scale','touchdown','lasso','line','perfect','top']
 const first=list[0],by=kind=>list.find(c=>c.kind===kind)
 // Week one, below the fortieth tier: six different games on four days, three of them at 85 or more,
 // and four dailies. Whichever challenge this season opens with, that is enough for it.
 let s=settle(init(),A)
 games.slice(0,6).forEach((game,i)=>{s=play(s,A+(i%4)*DAY_MS,1,i<3?85:60,game)})
 games.slice(0,4).forEach((game,i)=>{s=reward(consumeDaily(s,game,day(A+i*DAY_MS)),{game,mode:'daily',score:40,day:day(A+i*DAY_MS),seed:i,ms:900})})
 s=settle(s,A+4*DAY_MS)
 assert.ok(s.keepsakes.xp<MASTERY_XP)
 assert.equal(s.keepsakes.marks,undefined)
 const before=mastery(s,undefined,'me',A+4*DAY_MS)
 assert.equal(before.open,false);assert.equal(before.marks,0);assert.equal(before.rank,0)
 assert.equal(before.list.find(v=>v.challenge.id===first.id).done,true)
 // The same work in another week does not count for week one, and a 84 is not an 85.
 assert.equal(standing(by('peak'),[{game:'scale',mode:'endless',score:84,day:day(by('peak').from),seed:1,ms:1}],undefined,'me',B).count,0)
 assert.equal(standing(first,s.history,undefined,'me',A-1).open,false)
 assert.equal(standing({...first,from:first.from+7*DAY_MS,until:first.until+7*DAY_MS},s.history,undefined,'me',B).done,false)
 // Reaching tier forty in week three records week one at once.
 s=settle(play(s,A+15*DAY_MS,40,100),A+15*DAY_MS)
 assert.ok(s.keepsakes.xp>=MASTERY_XP)
 assert.ok(s.keepsakes.marks[skuA].includes(first.id))
 const stats=({xp,scouts,rounds,stats,streak,daily})=>({xp,scouts,rounds,stats,streak,daily})
 assert.deepEqual(stats(settle(s,A+15*DAY_MS)),stats(s))
 // Marks stay after their week and their season have passed.
 const later=settle(s,B+DAY_MS)
 assert.deepEqual(later.keepsakes.marks[skuA],s.keepsakes.marks[skuA])
 assert.equal(ledger(later,B+DAY_MS)[1].marks.length,s.keepsakes.marks[skuA].length)
 assert.deepEqual(masteryMarks([],undefined,'me',A,MASTERY_XP-1,['m0-w0',first.id]),[first.id])
 assert.deepEqual([0,1,2,3,4,5,6,7].map(n=>prestige(n).rank),[0,0,1,1,2,2,3,3])
 assert.equal(prestige(1).next,2);assert.equal(prestige(6).next,null)
})
test('daily rounds and crew objectives count inside their dates, for members of a real crew only',()=>{
 const list=challenges(A),dailies=list.find(c=>c.kind==='dailies')
 let s=settle(play(init(),A,40,100),A)
 for(const [i,game] of ['scale','top','line','lasso'].entries()){
  const at=dailies.from+i*DAY_MS
  s=reward(consumeDaily(s,game,day(at)),{game,mode:'daily',score:50,day:day(at),seed:i,ms:900})
 }
 assert.equal(standing(dailies,s.history,undefined,'me',dailies.from+4*DAY_MS).done,true)
 assert.equal(standing(dailies,s.history.slice(1),undefined,'me',dailies.from+4*DAY_MS).done,false)
 const tiles=Array.from({length:30},(_,i)=>({owner:i<12?2:i<20?1:null,protected:true}))
 const world={start:A,now:A+20*DAY_MS,small:true,tiles,players:{me:{crew:2},rival:{crew:1}},
  awards:[A,A+DAY_MS,A+2*DAY_MS].map(at=>({day:at/DAY_MS,crew:2,members:['me','friend']})).concat([{day:(B)/DAY_MS,crew:2,members:['me']},{day:(A+3*DAY_MS)/DAY_MS,crew:2,members:['friend']}]),
  flags:[{at:A+9*DAY_MS,winner:2,loser:1,capital:0},{at:A-1,winner:2,loser:1,capital:0}]}
 const crew=s=>mastery(s,world,'me',A+20*DAY_MS).list.filter(v=>v.challenge.scope==='crew').map(v=>[v.challenge.kind,v.count,v.done])
 assert.deepEqual(crew({...s,crew:2}),[['ground',12,true],['golden',3,true],['flags',1,true]])
 // The solo practice map and players outside the crew earn no crew marks.
 assert.deepEqual(crew({...s,crew:null}),[['ground',0,false],['golden',0,false],['flags',0,false]])
 assert.deepEqual(mastery({...s,crew:2},world,'rival',A+20*DAY_MS).list.slice(4).map(v=>v.done),[false,false,false])
 assert.deepEqual(mastery({...s,crew:2},{...world,tiles:tiles.slice(1)},'me',A+20*DAY_MS).list[4].count,11)
 const joined=settle({...s,crew:2},A+20*DAY_MS,world)
 assert.equal(joined.keepsakes.marks[skuA].filter(id=>!/-w\d$/.test(id)).length,3)
 assert.equal(mastery(joined,world,'me',A+20*DAY_MS).rank>=1,true)
 // Golden days from the map are still kept as before.
 assert.deepEqual(joined.keepsakes.goldDays.sort(),[A,A+DAY_MS,A+2*DAY_MS,B].map(at=>at/DAY_MS).sort())
})

const frozen=v=>{if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.freeze(v);Object.values(v).forEach(frozen)}return v}
test('a damaged save opens nothing and breaks nothing',()=>{
 let s=settle(play(init(),A+DAY_MS,6),A+2*DAY_MS)
 const kept=open(s)
 // Scores no game can give are not rounds: they neither add nor take away XP.
 const odd=[{game:'scale',mode:'endless',seed:1,ms:1,day:day(A+DAY_MS),score:-500},{game:'scale',mode:'endless',seed:2,ms:1,day:day(A+DAY_MS),score:1e9},
  {game:'scale',mode:'endless',seed:3,ms:1,day:'2026-13-45',score:83},{game:'scale',mode:'endless',seed:4,ms:1,day:day(A+DAY_MS)+'T23:00',score:83},
  {game:'scale',mode:'endless',seed:5,ms:1,day:20261218,score:83},{game:'scale',mode:'endless',seed:6,ms:1,day:day(A+DAY_MS),score:NaN},null]
 const noisy=settle({...s,history:[...odd,...s.history]},A+2*DAY_MS)
 assert.equal(noisy.keepsakes.xp,360);assert.deepEqual(open(noisy),kept)
 assert.equal(calendarXP({history:odd},A,B),0)
 // The optional records are not checked when a save is loaded. Whatever is in them, nothing throws and nothing opens.
 for(const junk of [null,'abc',7,[],[1,2],{__proto__:null,constructor:99},JSON.parse('{"__proto__":9000,"constructor":9000,"season-2026-12-17":"9000","season-2026-12-18":9000,"toString":9000}')]){
  const bad={...s,owned:[skuA,'__proto__','constructor',null,7],keepsakes:{...s.keepsakes,past:junk,kit:junk,marks:junk}}
  const again=settle(bad,A+3*DAY_MS)
  assert.deepEqual(open(again),upTo(6),'the real pass still opens what was reached')
  assert.deepEqual(open({...again,owned:[]}),free(6))
  assert.equal(seasonXP(bad,skuA),360);assert.equal(seasonXP(bad,'__proto__'),0)
  assert.deepEqual(passes(bad),[skuA])
  assert.deepEqual(kit(bad),{})
  assert.deepEqual(ledger(bad,A+3*DAY_MS).map(p=>p.sku),[skuA])
  assert.equal(mastery(bad,undefined,'me',A+3*DAY_MS).marks,0)
  assert.deepEqual(wear(bad.keepsakes,4).kit,{companion:4})
  assert.equal(unwear(wear(bad.keepsakes,4),4).pin,undefined)
  assert.deepEqual(Object.keys(again.keepsakes.past??{}),[])
 }
 // A mark list that is not a list is no mark, in this season or any other.
 const marked={...s,keepsakes:{...s.keepsakes,marks:{[skuA]:'m1-w0',[skuB]:{length:6},'season-x':['a','b']}}}
 assert.deepEqual(ledger(marked,A+3*DAY_MS).map(p=>[p.sku,p.marks.length,p.rank]),[[skuA,0,0]])
 assert.doesNotThrow(()=>settle(marked,A+3*DAY_MS))
 // Only a tier or a golden day can be worn.
 for(const id of [0,41,2.5,NaN,'5',Infinity])assert.equal(wear(s.keepsakes,id),s.keepsakes)
 assert.equal(mayWear(s,'4'),false);assert.equal(mayWear(s,4.5),false);assert.equal(mayWear(s,0),false);assert.equal(mayWear(s,41),false)
})

test('reading the rules never changes what they are given',()=>{
 let s=settle(play(init(),A+DAY_MS,9),A+2*DAY_MS)
 s={...s,owned:[skuA],crew:null,keepsakes:wear(wear(s.keepsakes,4),5)}
 const world=frozen({start:A,awards:[{day:A/DAY_MS,crew:0,hex:1,ms:1,members:['me'],outfit:0}]})
 frozen(s)
 const before=JSON.stringify(s)
 const next=settleSeason(s,world,'me',B+DAY_MS)
 mayWear(s,5);worn(s);kit(s);ledger(s,B+DAY_MS);mastery(s,world,'me',A+3*DAY_MS);passes(s);seasonXP(s,skuA);hasPass(s,A)
 const off=unwear(wear(s.keepsakes,8),5)
 assert.equal(JSON.stringify(s),before)
 assert.notEqual(next,s.keepsakes);assert.equal(next.past[skuA],540);assert.equal(next.xp,0)
 assert.deepEqual(off.kit,{companion:4,trail:8});assert.equal(off.pin,8)
})

test('a history one round short of its limit is still read whole; a full one keeps the running total',()=>{
 let s=init()
 for(let i=0;i<HISTORY_ROUNDS-1;i++)s=play(s,A+(i%20)*DAY_MS,1,0)
 assert.equal(s.history.length,HISTORY_ROUNDS-1)
 // 511 rounds of 10 XP. A running total that disagrees with a complete history gives way to it.
 const whole=settle({...s,keepsakes:{start:A,xp:99999,earned:[],goldDays:[]}},A+20*DAY_MS)
 assert.equal(whole.keepsakes.xp,5110)
 s=play(settle(s,A+20*DAY_MS),A+20*DAY_MS,1,0)
 assert.equal(s.history.length,HISTORY_ROUNDS)
 const full=settle(s,A+21*DAY_MS)
 assert.equal(full.keepsakes.xp,5120)
 // Ten more rounds push ten out of the history. Nothing is lost from the season.
 const later=settle(play(full,A+22*DAY_MS,10,0),A+23*DAY_MS)
 assert.equal(later.history.length,HISTORY_ROUNDS);assert.equal(later.keepsakes.xp,5220)
 // The season turns: the full total is filed, the count starts again from the rounds of the new season only.
 const turned=settle(play(later,B+DAY_MS,2),B+2*DAY_MS)
 assert.equal(turned.keepsakes.past[skuA],5220);assert.equal(turned.keepsakes.xp,120)
})
