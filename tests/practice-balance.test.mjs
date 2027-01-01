import test from 'node:test'
import assert from 'node:assert/strict'
import {practiceBalance,practiceKey} from '../src/practiceBalance.ts'
import {opponents,tickPractice} from '../packages/game-core/practice.ts'
import {BANNERS,DAY,HOUR,SEASON,attack,createWorld,finishRound,joinCrew,targets} from '../packages/game-core/world.ts'

const player='traveller'
const end=createWorld(19,true,Date.UTC(2027,0,1)).end
const savedAt=end-DAY-HOUR
function snapshot(crew,small){
 let w=opponents(joinCrew(createWorld(19,small,savedAt),player,crew,savedAt),player)
 w=finishRound(w,player,savedAt)
 return attack(w,player,targets(w,player)[0],99,savedAt)
}

test('a flag and board size address one reserve, including flags present on both boards',()=>{
 const keys=[]
 for(const small of [true,false]){
  const w=createWorld(19,small,savedAt)
  for(const {id} of w.crews){
   const key=practiceKey(id,small)
   assert.equal(key,id+'-'+w.tiles.length)
   keys.push(key)
  }
 }
 assert.equal(keys.length,10)
 assert.equal(new Set(keys).size,10)
})

test('fresh, absent player, saved zero and saved large balances stay distinct',()=>{
 const fresh={returning:false,banners:BANNERS,scouts:0}
 const w=joinCrew(createWorld(19,true,savedAt),player,0,savedAt)
 assert.deepEqual(practiceBalance(undefined,player,savedAt),fresh)
 assert.deepEqual(practiceBalance(w,'another',savedAt),fresh)
 assert.deepEqual(practiceBalance(w,player,savedAt),{...fresh,returning:true})
 const large={...w,players:{[player]:{...w.players[player],scouts:999999,banners:0}}}
 assert.deepEqual(practiceBalance(large,player,savedAt),{returning:true,scouts:999999,banners:0})
})

for(const small of [true,false])test('preview matches local re-entry at midnight and over seasons on '+(small?91:169)+' hexes',()=>{
 const w=snapshot(small?3:5,small)
 const before=structuredClone(w)
 assert.equal(w.players[player].banners,BANNERS-1)
 const midnight=(Math.floor(savedAt/DAY)+1)*DAY
 for(const now of [savedAt-DAY,savedAt,midnight-1,midnight,midnight+1,end-1,end,end+DAY,end+3*SEASON+HOUR]){
  const preview=practiceBalance(w,player,now)
  assert.deepEqual(w,before)
  const resumed=tickPractice(opponents(w,player),Math.max(w.now,now))
  const {banners,scouts}=resumed.players[player]
  assert.deepEqual(preview,{returning:true,banners,scouts},new Date(now).toISOString())
  assert.equal(scouts,1)
  assert.equal(banners,now<midnight?BANNERS-1:BANNERS)
 }
 assert.deepEqual(w,before)
})
