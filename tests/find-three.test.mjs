import test from 'node:test'
import assert from 'node:assert/strict'
import {dealDiscovery,discoveryResult,discoveryPanel,discoveryBank,discovery} from '../packages/game-core/rare.ts'
import {shownAnswers,encoreGoal,checkEncore} from '../packages/game-core/nobodyEncore.ts'

test('three discoveries are possible on every card in every language, without changing the original result',()=>{
 const found=new Set()
 for(let seed=0;seed<2048&&found.size<discoveryBank.length;seed++){
  const d={mode:'endless',difficulty:'hard',seed,locale:'en'}
  const id=dealDiscovery(d).ids[0]
  if(found.has(id))continue
  found.add(id)
  for(const locale of ['en','bs','hr','sr']){
   const round=dealDiscovery({...d,locale},{locale,cutoffMs:5000,counts:{}})
   const {picks}=discoveryPanel(round,0)
   const pick=picks.at(-1)
   const first=discoveryResult(round,0,pick.name)
   const before=JSON.stringify(first)
   const input={round,elapsedMs:2400,moves:{answers:[{id,ms:2000,text:pick.name}]}}
   const score=discovery.score(input)
   assert.equal(score,first.score)
   const blocked=new Set(shownAnswers(first).map(p=>p.qid)),trail=[]
   const spare=picks.filter(p=>!blocked.has(p.qid))
   for(const p of shownAnswers(first))assert.equal(checkEncore(round,first,p.name,trail).kind,'shown')
   const goal=encoreGoal(round,first,trail)
   assert.equal(goal.canBeat,spare.some(p=>p.hands<pick.hands))
   for(const p of spare.slice(0,3).reverse()){
    const hit=checkEncore(round,first,p.name,trail)
    assert.equal(hit.kind,'found')
    trail.push(hit.pick)
    const entity=discoveryBank.find(c=>c.id===id).answers.find(a=>a.qid===p.qid)
    for(const alias of [entity.en,entity.sr,...entity.aliases??[]]){
     assert.equal(checkEncore(round,first,alias,trail).kind,'shown',id+' '+alias)
    }
    const next=encoreGoal(round,first,trail)
    assert.equal(next.count,trail.length)
    assert.equal(next.done,trail.length===3)
    assert.equal(next.best.hands,Math.min(first.pick.hands,...trail.map(q=>q.hands)))
   }
   const forged=[pick,trail[0],{...trail[0],hands:-100},{qid:'missing',hands:-50}]
   assert.equal(encoreGoal(round,first,forged).count,1)
   assert.equal(encoreGoal(round,first,forged).best.hands,trail[0].hands)
   assert.equal(JSON.stringify(first),before)
   assert.equal(discovery.score(input),score)
   assert.equal(encoreGoal(round,discoveryResult(round,0,picks[0].name),[]).canBeat,false)
  }
 }
 assert.equal(found.size,discoveryBank.length)
})
