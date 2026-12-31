import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld, joinCrew, DAY} from '../packages/game-core/world.ts'
import {init} from '../packages/game-core/progress.ts'
import {seasonDates,seasonSku} from '../packages/game-core/seasons.ts'
import {challenges,MASTERY_XP} from '../packages/game-core/mastery.ts'
import {sharedBoard,creditSharedHonors} from '../src/sharedHonors.ts'

const player='traveller', owner='member',realm='canal'
const at=Date.UTC(2027,0,2,10), {start,end}=seasonDates(at), sku=seasonSku(at)
const key=kind=>challenges(start).find(c=>c.kind===kind).id
const weekly=challenges(start)[0].id
function make(crew=0,small=true){
  const w=joinCrew(createWorld(85,small,at),player,crew,at)
  const board={realm,v:1,world:w,me:{id:player,...w.players[player]}}
  const s={...init(),role:'mage',crew:2,owned:['permanent'],keepsakes:{
    xp:MASTERY_XP,start,kit:{crest:3},pin:3,earned:[1,2],goldDays:[6],past:{older:99},marks:{[sku]:[weekly],older:['historic']}
  }}
  return {w,board,s}
}
const marks=s=>s.keepsakes.marks[sku]
const earn=(s,w)=>creditSharedHonors(s,w,player)

test('only a matching session, realm, alias and roster can supply shared goals',()=>{
  const {board,w}=make(), hello={user:owner,realm}
  const source=(o,h,b,p=player)=>sharedBoard(o,h,b,p)
  assert.equal(source(owner,hello,board),w)
  for(const args of [
    [undefined,hello,board],['other',hello,board],[owner,undefined,board],[owner,hello,undefined],
    [owner,{...hello,realm:null},board],[owner,{...hello,realm:'other'},board],
    [owner,hello,board,'someone'],[owner,hello,{...board,me:{...board.me,crew:1}}],
  ]) assert.equal(source(...args),undefined)
  w.crews[0].members=[]
  assert.equal(source(owner,hello,board),undefined)
})

test('a flag credits the entire crew exactly once without replacing the device campaign',()=>{
  const {w,s}=make()
  w.flags=[{at,winner:0,loser:1,capital:2}]
  const prior=structuredClone(s),board=structuredClone(w)
  const got=earn(s,w)
  assert.deepEqual(s,prior)
  assert.deepEqual(w,board)
  assert.deepEqual(marks(got),[weekly,key('flags')])
  const expected=structuredClone(prior)
  expected.keepsakes.marks[sku].push(key('flags'))
  assert.deepEqual(got,expected)
  assert.equal(earn(got,w),got)
  w.flags=[]
  assert.equal(earn(got,w),got)
})

test('a player can reach tier 40 later in the same season and retain a single mark on both routes',()=>{
  const {w,s}=make()
  s.crew=null
  w.flags=[{at,winner:0}]
  s.keepsakes.xp=MASTERY_XP-1
  assert.equal(earn(s,w),s)
  s.keepsakes.xp++
  const credited=earn(s,w)
  assert.equal(credited.crew,null)
  assert.deepEqual(marks(credited),[weekly,key('flags')])
  const solo={...s,keepsakes:{...s.keepsakes,marks:{[sku]:[key('flags')]}}}
  assert.equal(earn(solo,w),solo)
})

test('wrong winners, other seasons and an expired or incomplete board grant nothing',()=>{
  const {w,s}=make()
  w.flags=[{at,winner:1},{at:start-1,winner:0},{at:end,winner:0}]
  assert.equal(earn(s,w),s)
  w.flags.push({at,winner:0})
  assert.equal(earn(s,{...w,now:end}),s)
  assert.equal(earn(s,{...w,now:w.end}),s)
  assert.equal(earn(s,{...w,now:w.start-1}),s)
  assert.equal(earn(s,{...w,players:{}}),s)
  assert.equal(earn(s,{...w,now:NaN}),s)
  assert.equal(earn({...s,keepsakes:undefined},w).keepsakes,undefined)
})

test('incomplete local totals cannot unlock Mastery or crash a refresh',()=>{
  const {w,s}=make()
  w.flags=[{at,winner:0}]
  for(const xp of [NaN,Infinity,'2500',undefined]){
    const got={...s,keepsakes:{...s.keepsakes,xp,goldDays:undefined,marks:{[sku]:1}}}
    assert.equal(earn(got,w),got)
  }
  const fixed=earn({...s,keepsakes:{...s.keepsakes,marks:{[sku]:7}}},w)
  assert.deepEqual(marks(fixed),[key('flags')])
})

test('golden days use that day’s roster, deduplicate and do not manufacture XP',()=>{
  const {w,s}=make(1)
  const day=Math.floor(at/DAY)
  const medal=d=>({day:d,crew:1,members:[player]})
  w.awards=[medal(day-1),medal(day-2),{...medal(day-3),members:['other']},{...medal(day-4),crew:2}]
  const got=earn(s,w)
  assert.equal(got.xp,s.xp)
  assert.deepEqual(got.keepsakes.goldDays,[6,day-1,day-2])
  assert.deepEqual(marks(got),[weekly])
  w.awards.push(medal(day-3))
  const third=earn(got,w)
  assert.deepEqual(marks(third),[weekly,key('golden')])
  assert.equal(earn(third,w),third)
})

test('shared ground honors both map sizes and ignores observations from an earlier pass',()=>{
  for(const small of [true,false]){
    const {w,s}=make(1,small)
    const target=challenges(start,small).find(c=>c.kind==='ground').target
    const home=w.tiles.filter(t=>t.owner===1&&t.protected).length
    const taken=w.tiles.filter(t=>t.owner===null&&!t.water).slice(0,target-home)
    for(const t of taken) Object.assign(t,{owner:1,capturedAt:at})
    taken[0].capturedAt=start-1
    assert.equal(earn(s,w),s)
    taken[0].capturedAt=start
    assert.deepEqual(marks(earn(s,w)),[weekly,key('ground')])
  }
})
