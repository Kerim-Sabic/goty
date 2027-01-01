import {test} from 'node:test'
import assert from 'node:assert/strict'
import {init,reward,collect,nextPrize} from '../packages/game-core/progress.ts'
import {grove,earnedPetal} from '../packages/game-core/grove.ts'
import {ids} from '../packages/game-core/common.ts'
import {restoreBackup,publicBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

const day='2027-01-01'
function play(s,game,score=62){
 return reward(s,{game,score,mode:'endless',ms:12000,day,seed:s.rounds})
}
function guest(){return {...init(),started:true}}
const rounds=(s,n,game)=>Array.from({length:n}).reduce(v=>collect(play(v,game)),s)

test('The final chest, not the round alone, reveals a gold petal on each earned threshold',()=>{
 const a=rounds(guest(),35,'scale')
 const b=play(a,'line')
 assert.equal(grove(a),undefined)
 assert.equal(grove(b),undefined)
 const save=collect(b)
 assert.equal(save.opened,12)
 const f=grove(save)
 assert.equal(f.petals,2)
 assert.deepEqual(f.paths[0],{game:'line',target:12,rounds:1,left:11})
 assert.equal(grove({...save,started:false}),undefined)
 assert.equal(grove({...save,rounds:35}),undefined)
 assert.equal(grove({...save,stats:{}}).petals,0)
 assert.equal(grove({...save,stats:{scale:{count:Infinity}}}).petals,0)
 assert.deepEqual(nextPrize(save),undefined)
})
test('12, 24 and 48 rounds per game give specialists and generalists a way to finish',()=>{
 for(const [width,want] of [[1,null],[2,95],[3,71],[5,60],[8,93]])for(const score of [0,100]){
   let s=guest(),first=null,last=0
   for(let i=0;i<117;i++){
     s=collect(play(s,ids[i%width],score))
     const before=JSON.stringify(s)
     const f=grove(s)
     if(f){
       assert(f.petals>=last&&f.petals<=5)
       if(f.petals===5){
         first??=i+1
         assert.deepEqual(f.paths,[])
       }else{
         assert(f.paths.length>0)
         assert(f.paths.every((p,j)=>p.left>0&&p.rounds+p.left===p.target&&(!j||f.paths[j-1].left<=p.left)))
       }
       last=f.petals
     }
     assert.equal(JSON.stringify(s),before)
   }
   assert.equal(first,want)
   if(width===1)assert.equal(last,3)
 }
})
test('A near petal and a full bloom survive 512 evictions, restoring the same wardrobe and counts',()=>{
 const now=Date.parse(day)
 const solo=joinCrew(createWorld(11,true,now),'traveller',0,now)
 const restore=save=>restoreBackup(JSON.parse(JSON.stringify(publicBackup({save,solo,preview:{},territory:false}))),[]).save
 const save=rounds(rounds(guest(),23,'line'),550,'scale')
 assert.equal(save.history.some(e=>e.game==='line'),false)
 const f=grove(restore(save))
 assert.deepEqual(f,grove(save))
 assert.equal(f.petals,4)
 assert.deepEqual(f.paths[0],{game:'line',target:24,rounds:23,left:1})
 const done=play(restore(save),'line')
 assert.deepEqual(grove(restore(done)),{petals:5,paths:[]})
 assert.deepEqual(done.heroSkins,save.heroSkins)
 assert.deepEqual(done.owned,save.owned)
 assert.equal(done.opened,12)
})

test('Only a crossing on a newly credited round announces a petal',()=>{
 const before=rounds(rounds(guest(),37,'scale'),11,'line')
 const after=play(before,'line',0)
 assert.equal(earnedPetal(before,after),3)
 assert.equal(earnedPetal(after,after),undefined)
 assert.equal(earnedPetal(before,play(before,'scale')),undefined)
 assert.equal(earnedPetal({...before,opened:11},after),undefined)
 assert.equal(earnedPetal({...before,started:false},after),undefined)
 assert.equal(earnedPetal({...before,rounds:before.rounds-1},after),undefined)
 const full=rounds(after,48,'top')
 assert.equal(earnedPetal(full,play(full,'top')),undefined)
})
