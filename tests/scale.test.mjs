import test from 'node:test'
import assert from 'node:assert/strict'
import {chain,scale,scaleScore,dailySeed} from '../packages/game-core/index.ts'
test('logarithmic size accuracy and invalid guesses',()=>{
 for(const [guess,score] of [[100,100],[110,86],[150,42],[200,0],[50,0],[0,0],[NaN,0],[Infinity,0]]){
  assert.equal(scaleScore(guess,100),score)
  assert.equal(scaleScore(100,guess),score)
 }
})
test('daily is UTC and deterministic',()=>{
 assert.equal(dailySeed('scale','2026-12-31'),dailySeed('scale','2026-12-31'))
 assert.notEqual(dailySeed('scale','2026-12-31'),dailySeed('scale','2027-01-01'))
})
test('10,000 reproducible, reachable To Scale prompts',()=>{
 const seen=new Set()
 for(let i=0;i<10000;i++){
  const difficulty=['easy','medium','hard'][i%3]
  const round=scale.generate(i,difficulty)
  assert.deepEqual(round,scale.generate(i,difficulty))
  const obj=chain[round.piece]
  seen.add(obj.id)
  const submit=guess=>({round,moves:{guess},elapsedMs:1200})
  assert.ok(scale.validate(submit(round.start)))
  assert.ok(scale.validate(submit(obj.truth)))
  assert.equal(scale.score(submit(obj.truth)),100)
  assert.equal(scale.validate(submit(obj.truth+.031)),false)
  assert.equal(scale.validate(submit(Infinity)),false)
 }
 assert.equal(seen.size,chain.length)
})
