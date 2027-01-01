import test from 'node:test'
import assert from 'node:assert/strict'
import {seedFor} from '../packages/game-core/common.ts'
import {advance,attack,build,canAttack,createWorld,DAY,finishRound,HOUR,inspectHex,joinCrew,
 nextHex,nextSeason,raid,scout,SEASON} from '../packages/game-core/world.ts'
import {opponents,tickPractice} from '../packages/game-core/practice.ts'
import {towerPreviews} from '../src/watchtower.ts'

const start=Date.UTC(2027,0,1),player='traveller'
function fresh(small=true,c=0,at=start){
 const w=createWorld(seedFor('Cloud fleet',small?1:0),small,at)
 return opponents(joinCrew(w,player,c,at),player)
}
function tower(w){
 return build(w,w.players[player].crew,'watchtower','scale',w.now)
}
function visit(small=true,c=0,at=start){
 const w=fresh(small,c,at)
 const held=attack(finishRound(w,player,at),player,nextHex(w,player),60,at)
 return tower(tickPractice(held,at+6*HOUR))
}

test('crew-specific, available without scouts, no visible or protected land, no side effects',()=>{
 const w=advance(fresh(),start+6*HOUR)
 assert.deepEqual(towerPreviews(w,player),[])
 const v=tower(w),snapshot=structuredClone(v)
 assert.deepEqual(towerPreviews(v,'missing'),[])
 assert.deepEqual(towerPreviews(v,'bot-1'),[])
 const choices=towerPreviews(v,player)
 assert.ok(choices.length>1)
 assert.equal(v.players[player].scouts,0)
 assert.ok(!choices.some(({id})=>id===nextHex(v,player)))
 for(const {id} of choices)assert.ok(!v.tiles[id].protected&&!v.tiles[id].water&&!v.crews[0].visible.includes(id))
 assert.deepEqual(v,snapshot)
 const clear=structuredClone(v)
 clear.crews[0].visible=clear.tiles.map(t=>t.id)
 assert.deepEqual(towerPreviews(clear,player),[])
})

test('controlled tile changes: zero ID, defense ties, perfect shield, decay and season reset',()=>{
 const w=visit(),choices=towerPreviews(w,player)
 const [a,b]=choices.map(x=>x.id).filter(Boolean)
 // Place the crew beside the center so zero is a real inspectHex preview.
 w.tiles[w.adj[0][0]].owner=0
 for(const tile of w.tiles)tile.score=70
 const ties=towerPreviews(w,player)
 assert.equal(ties[0].id,0)
 assert.ok(ties.every((t,i)=>t.score===70&&(!i||t.id>ties[i-1].id)))
 w.tiles[a].score=100
 w.tiles[b].score=99
 assert.ok(!towerPreviews(w,player).some(t=>t.id===a))
 assert.ok(towerPreviews(w,player).some(t=>t.id===b))
 const tomorrow=advance(w,start+DAY)
 assert.equal(towerPreviews(tomorrow,player).find(t=>t.id===a).score,94)
 assert.deepEqual(towerPreviews(advance(w,w.end),player),[])
 assert.deepEqual(towerPreviews(nextSeason(w),player),[])
})

test('same public preview despite hidden loot, fresh enemy immunity and inaccessible data changes',()=>{
 const w=visit(),choices=towerPreviews(w,player)
 const [a,b]=choices.map(t=>w.tiles[t.id]).filter(t=>!t.feature)
 a.feature='ruins';b.feature='relic'
 assert.deepEqual(towerPreviews(w,player),choices)
 a.feature='relic';b.feature='ruins'
 a.owner=1;a.capturedAt=w.now
 const remote=w.tiles.find(t=>!t.water&&!t.protected&&inspectHex(w,0,t.id).score===null)
 remote.score=99
 assert.deepEqual(towerPreviews(w,player),choices)
 a.owner=0
 assert.ok(!towerPreviews(w,player).some(t=>t.id===a.id))
 const revealed=scout(w,player,b.id,w.now)
 assert.equal(inspectHex(revealed,0,b.id).feature,'ruins')
 assert.ok(!towerPreviews(revealed,player).some(t=>t.id===b.id))
})

// Compare the current frontier with a local fallback only when the existing
// suggestion is itself clouded and previewable. Never peek at a feature.
function play(w,compare,score){
 const old=nextHex(w,player),c=w.players[player].crew
 if(old===null)return w
 const choices=towerPreviews(w,player)
 const id=compare&&choices.some(x=>x.id===old)?choices[0].id:old
 if(!inspectHex(w,c,id).visible&&w.players[player].scouts)w=scout(w,player,id,w.now)
 if(inspectHex(w,c,id).feature==='ruins'&&!w.crews[c].cleared.includes(id))
   return raid(finishRound(w,player,w.now),player,id,score,w.now)
 return canAttack(w,player,id)?attack(finishRound(w,player,w.now),player,id,score,w.now):w
}

for(const small of [true,false])test((small?91:169)+' hexes, all banners, eight seasons and eight visits',()=>{
 const counts={lower:0,first:[0,0],captures:[0,0]}
 for(let k=0;k<8;k++)for(let c=0;c<(small?4:6);c++){
   const at=start+k*SEASON,w=visit(small,c,at)
   const options=towerPreviews(w,player),old=nextHex(w,player)
   assert.ok(options.some(t=>t.id===old))
   const projected=w.tiles.flatMap(({id})=>{
     const {visible,score,game}=inspectHex(w,c,id)
     return visible||score===null||score===100?[]:[{id,score,game}]
   }).sort((a,b)=>a.score-b.score||a.id-b.id)
   assert.deepEqual(options,projected)
   if(options[0].score<inspectHex(w,c,old).score)counts.lower++
   for(const i of [0,1]){
     if(play(w,i,60).events.length>w.events.length)counts.first[i]++
     let v=w,h=0
     for(const score of [52,68,47,75,58,72,63,55]){
       v=tickPractice(v,at+(h+=6)*HOUR)
       const events=v.events.length
       v=play(v,i,score)
       if(v.events.length>events)counts.captures[i]++
     }
   }
 }
 console.log(small?91:169,counts)
 assert.equal(counts.lower,small?28:46)
 assert.deepEqual(counts.first,small?[23,31]:[26,42])
 assert.ok(counts.captures[1]>counts.captures[0])
})
