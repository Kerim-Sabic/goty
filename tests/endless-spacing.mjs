import assert from 'node:assert/strict'
import {ids,rng,seedFor} from '../packages/game-core/common.ts'
import {createEndlessSpacing} from '../packages/game-core/endlessSpacing.ts'
import {lasso,lassoSolution} from '../packages/game-core/lasso.ts'
import {perfect,solveRound} from '../packages/game-core/perfect.ts'

function units(game,locale,variant,seed){
  const board=({lasso,perfect})[game].generate(seed,'easy',locale,'endless',variant)
  assert.equal(board.seed,seed)
  assert.equal(board.difficulty,'easy')
  assert.equal(board.mode,'endless')
  assert.equal(game==='lasso'?!board.timed:board.calm,variant==='calm')
  return game==='lasso'?board.groups.map(g=>g.id):[board.tests.map(t=>t.kind).sort().join('/')]
}
function permutations(items){
  if(!items.length)return [[]]
  return items.flatMap(x=>permutations(items.filter(y=>y!==x)).map(rest=>[x,...rest]))
}
const orders=permutations([0,1,2,3])
const overlap=(a,b)=>a.filter(x=>b.includes(x)).length
function best(candidates,recent){
  const cost=order=>{
    const boards=[...recent,...order.map(i=>candidates[i])]
    let total=0
    for(let i=recent.length;i<boards.length;i++){
      for(let j=0;j<i;j++)total+=([0,4,2,1][i-j]??0)*overlap(boards[i],boards[j])
    }
    return total
  }
  const costs=orders.map(cost)
  return orders[costs.indexOf(Math.min(...costs))]
}
function tally(out,list){
  for(let i=1;i<list.length;i++){
    const window=list.slice(Math.max(i-3,0),i)
    const hits=window.reverse().map(b=>overlap(b,list[i]))
    out.adjacent+=Number(hits[0]>0)
    out.last3+=Number(hits.some(Boolean))
    out.cost+=hits.reduce((sum,n,j)=>sum+n*[4,2,1][j],0)
  }
}
const make=()=>({adjacent:0,last3:0,cost:0})
const shared=createEndlessSpacing()
for(const g of ids)if(!['lasso','perfect'].includes(g))assert.equal(shared(g,'en',713),713)
for(const g of ['lasso','perfect'])for(const variant of ['angle','day','four','unknown','']){
  assert.equal(shared(g,'en',713,variant),713)
}
const times=[]
let count=0
for(const game of ['lasso','perfect'])for(const variant of [undefined,'calm']){
  const raw=make(),spaced=make(),fresh=make()
  for(const locale of ['en','bs','hr','sr']){
    const single=createEndlessSpacing()
    const before=[],after=[],ordinary=[]
    const describe=seed=>units(game,locale,variant,seed)
    const source=i=>seedFor('study',game,locale,variant??'regular',i)
    const draw=i=>{
      const seed=source(i)
      const t=performance.now()
      const actual=shared(game,locale,seed,variant)
      const dt=performance.now()-t
      if(i%4===1)times.push(dt)
      assert.equal(actual,single(game,locale,seed,variant))
      if(i<64){
        const plugin=game==='lasso'?lasso:perfect
        const round=plugin.generate(actual,'easy',locale,'endless',variant)
        const moves=game==='lasso'?lassoSolution(round):solveRound(round)
        const input={round,moves,elapsedMs:30000}
        assert.ok(plugin.validate(input))
        const replay=JSON.parse(JSON.stringify(input))
        replay.round=plugin.generate(replay.round.seed,'easy',locale,'endless',variant)
        assert.ok(plugin.validate(replay))
        assert.equal(plugin.score(replay),plugin.score(input))
        assert.equal(plugin.score(input),100)
      }
      ordinary.push(describe(seed))
      count++
      return actual
    }
    assert.equal(draw(0),source(0))
    before.push(describe(source(0)))
    after.push(before[0])
    for(let i=1;i<=512;i+=4){
      const rand=rng(source(i))
      const batch=[source(i),...Array.from({length:3},()=>Math.floor(rand()*2**32))]
      const boards=batch.map(describe)
      const actual=[0,1,2,3].map(j=>draw(i+j))
      const order=best(boards,after.slice(-3))
      assert.deepEqual(actual,order.map(j=>batch[j]))
      assert.deepEqual([...actual].sort(),[...batch].sort())
      before.push(...boards)
      after.push(...actual.map(describe))
    }
    tally(raw,before)
    tally(spaced,after)
    tally(fresh,ordinary)
  }
  console.log(game,variant??'standard',JSON.stringify({fresh,raw,spaced}))
  assert.ok(spaced.adjacent<raw.adjacent&&spaced.adjacent<fresh.adjacent)
  assert.ok(spaced.cost<raw.cost&&spaced.cost<fresh.cost)
}
times.sort((a,b)=>a-b)
console.log(count,'starts, 1024 scored replays,',times.length,'batches, refill ms p50 / p95 / max',
  ...[.5,.95,1].map(q=>times[Math.ceil(times.length*q)-1].toFixed(3)))
