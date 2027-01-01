// Legacy ticket replay fence. New editions need separate fixtures. Keep these
// expectations tied to the original dealer even when its files move.
import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import bank from '../content/lasso/groups.json' with {type:'json'}
import {dailySeed} from '../packages/game-core/common.ts'
import {lasso,lassoSolution,LASSO_VERSION} from '../packages/game-core/lasso.ts'
import {deal,pluginOf,registry} from '../server/registry.ts'

const legacy='r1.2026-12-31.1'
const entry=registry.lasso
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const board=r=>[r.version,r.seed,r.difficulty,r.locale,r.mode,r.timed,r.words,
 r.groups.map(g=>[g.id,g.name,g.members])]
const first={game:'lasso',mode:'daily',difficulty:'medium',locale:'en',
 day:'2027-01-01',seed:1787378427,variant:null}

test('unstamped Lasso keeps its ordered content, including exclusions and unused words',()=>{
 assert.equal(LASSO_VERSION,legacy)
 assert.equal(hash(bank),'be25bc7de562aaa848aabf4b1e5e229bff177e81ada528b1adb1bd8677c9ed14')
 assert.equal(dailySeed(first.game,first.day),first.seed)
})

test('unstamped registry and local replay preserve board order, memberships and timing',()=>{
 const samples=[]
 for(const locale of ['en','bs','hr','sr'])for(const difficulty of ['easy','medium','hard']){
  for(const [mode,variant] of [['daily',null],['endless',null],['endless','calm'],['duel',null],['war',null]]){
   if(mode==='daily'&&difficulty!=='medium')continue
   for(const seed of [0,25,first.seed,0xffffffff]){
    const d={game:'lasso',mode,difficulty,locale,seed,variant}
    const r=deal(entry,d),plugin=pluginOf(entry,d)
    assert.deepEqual(r,lasso.generate(seed,difficulty,locale,mode,variant??undefined))
    const moves=lassoSolution(r)
    const scores=[1600,75000,120000].map(elapsedMs=>{
     const input={round:r,moves,elapsedMs}
     assert.ok(plugin.validate(input))
     return plugin.score(input)
    })
    assert.deepEqual(scores,variant==='calm'?[100,100,100]:[100,90,80])
    samples.push(board(r))
   }
  }
 }
 assert.equal(samples.length,208)
 assert.equal(hash(samples),'222c40ca5db0ee746be22cdb0134a0ba355616601d658cfac0b88becb374b759')
})

test('a valid zero can also be four correct pulls on another board',()=>{
 const round=deal(entry,first),plugin=pluginOf(entry,first)
 // Same date and seed, different ticket locale. Both deals are genuine.
 const other=deal(entry,{...first,locale:'bs'})
 const moves=lassoSolution(other)
 for(const [r,expected] of [[other,100],[round,0]]){
  const input={round:r,moves,elapsedMs:15000}
  assert.equal(plugin.validate(input),true)
  assert.equal(plugin.score(input),expected)
 }
 assert.notEqual(hash(board(other)),hash(board(round)))
})
