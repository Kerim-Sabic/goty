import assert from 'node:assert/strict'
import test from 'node:test'
import {seedFor} from '../packages/game-core/common.ts'
import {chain} from '../packages/game-core/scale.ts'
import {sightScale} from '../packages/game-core/scaleRevision.ts'
import {nextMeasure,recentMeasures} from '../packages/game-core/scaleVisits.ts'
import {registry,deal} from '../server/registry.ts'

test('Fresh rulers avoid recent subjects and the labelled reference, then replay by issued seed alone',()=>{
 for(const locale of ['bs','en','hr','sr']){
  const history=[],seen=new Set()
  for(let i=0;i<2000;i++){
    const n=seedFor('measures',locale,i)
    const difficulty=['easy','medium','hard'][i%3]
    const hints=recentMeasures(history)
    const seed=nextMeasure(n,difficulty,locale,hints)
    assert.equal(seed,registry.scale.spaceEndless(n,difficulty,locale,hints))
    const row={seed,difficulty,locale,game:'scale',mode:'endless',variant:null,scaleRev:'sight-1'}
    const round=deal(registry.scale,row)
    assert.deepEqual(round,sightScale.generate(seed,difficulty,locale))
    const subject=chain[round.piece].id
    assert(!hints.includes(subject))
    seen.add(subject)
    history.unshift(row)
  }
  assert.equal(seen.size,chain.length)
 }
})
test('Personal hints are optional and bounded. Old results stay out.',()=>{
 const bad=[undefined,123,[undefined,{}],new Array(900)]
 Object.defineProperty(bad[3],0,{get(){throw Error('getter')}})
 for(const x of bad)assert.equal(nextMeasure(97,'easy','bs',x),97)
 assert.deepEqual(recentMeasures([{mode:'daily',game:'scale',scaleRev:'sight-1',seed:0},
 {game:'scale',mode:'endless',seed:0}]),[])
})
