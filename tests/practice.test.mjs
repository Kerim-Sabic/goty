import test from 'node:test'
import assert from 'node:assert/strict'
import {joinCrew,createWorld,DAY,HOUR,replay} from '../packages/game-core/world.ts'
import {opponents,tickPractice} from '../packages/game-core/practice.ts'
const a=Date.UTC(2026,11,31)
function start(){
 return opponents(joinCrew(createWorld(19,true,a),'traveller',2,a),'traveller')
}
test('bot activity and five-second replay use only resolved world moves',()=>{
 const initial=start(),a1=tickPractice(initial,a+2*HOUR)
 assert.equal(replay(a1,a).length,0)
 const after=tickPractice(initial,a+DAY*6)
 let partial=initial
 for(let h=1;h<=144;h++)partial=tickPractice(partial,a+h*HOUR)
 assert.deepEqual(after,partial)
 assert.ok(after.events.length>0)
 assert.ok(replay(after,a).every(e=>e.offset<5000&&e.to!==2&&e.score>=35))
 assert.equal(after.players.traveller.banners,5)
 assert.equal(after.players.traveller.scouts,0)
 assert.deepEqual(initial.events,[])
})
test('catching up across seasons keeps human and bot seats separate',()=>{
 const startMap=start(),w=tickPractice(startMap,a+DAY*63+HOUR)
 assert.equal(w.start,a+DAY*56)
 assert.equal(w.players.traveller.crew,2)
 assert.ok(w.crews.every(c=>c.members.length===1))
 assert.ok(w.now<w.end)
})
