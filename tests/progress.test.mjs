import test from 'node:test'
import assert from 'node:assert/strict'
import {init,consumeDaily,reward,collect,nextPrize} from '../packages/game-core/progress.ts'
function entry(day='2027-01-01'){return {day,game:'scale',mode:'daily',score:90,seed:0,ms:1500}}
test('UTC dailies lock on start, award once, preserve rewards after 2 automatic freeze days',()=>{
 let p=init()
 for(const day of ['2027-01-01','2027-01-04','2027-01-08']){
 const a=consumeDaily(p,'scale',day)
 assert.throws(()=>consumeDaily(a,'scale',day))
 p=reward(a,entry(day),[{id:'pip',name:'Pip'}])
 assert.throws(()=>reward(p,entry(day)))
 assert.equal(p.streak,day.endsWith('04')?2:1)
 }
 assert.equal(p.stats.scale.count,3)
 assert.equal(p.atlas.length,1)
 assert.equal(p.scouts,3)
 const w=collect(p)
 assert.ok(nextPrize(p));assert.equal(nextPrize(w),undefined)
 assert.deepEqual(collect(w),w)
 assert.equal(w.heroSkins.length,5)
})
test('calm disables streak accrual and does not erase XP',()=>{
 const s=init()
 s.settings.calm=true
 const a=reward(consumeDaily(s,'scale',entry().day),entry())
 assert.equal(a.streak,0);assert(a.xp>0)
})
