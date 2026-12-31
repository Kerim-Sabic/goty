import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld, joinCrew, recordSiege, nextSeason, advance, siegePairs, DAY, SEASON} from '../packages/game-core/world.ts'
import {MASTERY_XP, challenges, masteryMarks} from '../packages/game-core/mastery.ts'
import {seasonDates, seasonSku} from '../packages/game-core/seasons.ts'
import {mastery,settleSeason} from '../packages/game-core/achievements.ts'
import {creditSharedHonors} from '../src/sharedHonors.ts'
import {init,reward} from '../packages/game-core/progress.ts'

const opened=Date.UTC(2026,11,31), saturday=Date.UTC(2027,0,23,10)
const {start,end}=seasonDates(saturday), sku=seasonSku(saturday)
const flag=challenges(start).find(c=>c.kind==='flags')
function saturdayWin(small=true,when=saturday,created=opened){
 let world=createWorld(603,small,created)
 for(let i=0;i<10;i++)world=joinCrew(world,'guest'+i,Math.floor(i/5),when)
 const t=world.tiles.find(t=>!t.water&&t.owner===null&&world.adj[t.id].some(i=>world.tiles[i].owner===0))
 t.owner=1
 return recordSiege(world,0,1,when)
}
const marks=(w,who='guest4',xp=MASTERY_XP)=>masteryMarks([],w,who,w.now,xp)
function profile(){
 let save={...init(),crew:0}
 for(let i=0;i<39;i++)save=reward(save,{game:'scale',score:i<6?98:83,mode:'endless',day:'2027-01-23',ms:3100,seed:i})
 save.keepsakes=settleSeason(save,saturdayWin(),'guest1',saturday)
 return save
}

test('a January 23 win counts after the January 28 map reset until February 11',()=>{
 for(const small of [true,false]){
   const old=saturdayWin(small), before=structuredClone(old)
   const fresh=nextSeason(old)
   assert.deepEqual(old,before)
   assert.equal(fresh.now,Date.UTC(2027,0,28))
   assert.deepEqual(fresh.flags,[])
   assert.deepEqual(siegePairs(fresh),[])
   assert.deepEqual(marks(fresh),[flag.id])
   assert.deepEqual(marks(fresh,'guest5'),[])
   assert.deepEqual(marks(fresh,'guest4',MASTERY_XP-1),[])
   assert.deepEqual(marks(advance(fresh,end-1)),[flag.id])
   const expired=advance(fresh,end)
   assert.deepEqual(marks(expired),[])
   assert.equal(expired.previousFlagWins,undefined)
   assert.deepEqual(marks(nextSeason(old,old.end+SEASON*3)),[])
 }
})
test('a personal or shared win may be credited after tier 40, once and with the right season',()=>{
 const world=nextSeason(saturdayWin())
 const low=profile()
 assert.equal(low.keepsakes.xp,MASTERY_XP-6)
 assert.equal(creditSharedHonors(low,world,'guest1'),low)
 const high=reward(low,{game:'scale',score:58,mode:'endless',day:'2027-01-28',ms:3100,seed:400})
 assert.equal(high.keepsakes.xp,MASTERY_XP+39)
 const got=creditSharedHonors(high,world,'guest1')
 assert.deepEqual(got.keepsakes.marks[sku],[flag.id])
 assert.equal(creditSharedHonors(got,world,'guest1'),got)
 const personal=settleSeason(high,world,'guest1',world.now)
 assert.deepEqual(personal.marks[sku],[flag.id])
 const detail=mastery(high,world,'guest1',world.now).list.find(c=>c.challenge.id===flag.id)
 assert.ok(detail.done)
 assert.equal(detail.count,1)
 const next=settleSeason(got,advance(world,end),'guest1',end)
 assert.deepEqual(next.marks[sku],[flag.id])
 assert.equal(next.marks[seasonSku(end)],undefined)
})
test('only wins from the overlapping season survive and no battle details are carried',()=>{
 const old=saturdayWin()
 old.flags.push({at:saturday+1,winner:0,loser:2,capital:99})
 old.flags.push({at:saturday+2,winner:1,loser:2,capital:99})
 old.flags.push({at:start-1,winner:2,loser:1,capital:99})
 const world=nextSeason(old)
 assert.equal(world.previousFlagWins.length,2)
 assert.deepEqual(world.previousFlagWins.map(f=>f.winner).sort(),[0,1])
 for(const f of world.previousFlagWins)assert.deepEqual(Object.keys(f).sort(),['at','winner'])
 assert.deepEqual(marks(world),[flag.id])
 assert.deepEqual(marks(world,'guest6'),[flag.id])
 const beforeBoundary=saturdayWin(true,Date.UTC(2027,0,9,11),start-SEASON)
 const aligned=nextSeason(beforeBoundary)
 assert.equal(aligned.now,start)
 assert.deepEqual(marks(aligned),[])
 assert.equal(aligned.previousFlagWins,undefined)
})
test('the flag stays a single mark when the winning crew wins again after reset',()=>{
 const world=nextSeason(saturdayWin())
 const nextSaturday=saturday+7*DAY
 const t=world.tiles.find(t=>!t.water&&t.owner===null&&world.adj[t.id].some(i=>world.tiles[i].owner===0))
 t.owner=1
 const again=recordSiege(world,0,1,nextSaturday)
 assert.equal(again.flags.length,1)
 assert.equal(again.flags[0].at,nextSaturday)
 assert.deepEqual(marks(again),[flag.id])
 assert.deepEqual(marks(nextSeason(again)),[])
})
