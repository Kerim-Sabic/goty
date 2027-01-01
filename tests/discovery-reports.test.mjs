// Only synthetic submissions and disposable test stores. No live fixtures.
import test from 'node:test'
import assert from 'node:assert/strict'
import {onEachStore,u} from '../server/testkit.mjs'
import {registry} from '../server/registry.ts'
import {reviewDisputes} from '../tools/review-discovery.mjs'

await onEachStore(test,it=>{
 it('flags are tied to the issued vocabulary while answers, attempts and old flags remain separate',async s=>{
  const ask=s.as(u.ann)
  const base={op:'round.report',prompt:'instruments',text:'Qanun',locale:'en',edition:'discovery-1'}
  const enabled={...base,variant:'field-2'}
  const first=await ask(base)
  assert.equal(first.report.status,'pending')
  assert(!('variant' in first.report))
  const previous=await ask({...base,variant:'field-1'})
  assert.equal(previous.report.variant,'field-1')
  assert.notEqual(previous.report.id,first.report.id)
  assert.deepEqual((await ask({...base,variant:'field-1',text:'QANUN'})).report,previous.report)
  assert.equal((await ask(enabled)).reason,'Already accepted')
  const issue={...enabled,text:'Music stand'}
  const [left,right]=await Promise.all([ask(issue),ask(issue)])
  assert.equal(left.report.status,'pending')
  assert.deepEqual(left,right,'both racing reporters see the actual saved id')
  assert.deepEqual((await ask(issue)).report,left.report)
  assert.equal(left.report.variant,'field-2')
  assert.equal(left.report.prompt,'instruments')
  // The regional edition needs consent when a chemical symbol is also a word.
  const symbol={...enabled,prompt:'elements',text:'no'}
  assert.equal((await ask(symbol)).report.status,'pending')
  assert.equal((await ask({...symbol,text:'No'})).reason,'Already accepted')
  for(const bad of [{variant:'field-4'},{variant:'field-2',edition:undefined},{variant:null},
    {variant:'field-2.xx'},{variant:2},{prompt:'field-2.instruments'},{prompt:'d1.instruments'}]){
   assert.equal((await ask({...base,...bad})).error,'bad_request')
  }
  const local={...base,prompt:'workshop',variant:'field-3'}
  assert.equal((await ask({...local,text:'multimeter'})).reason,'Already accepted')
  const pending=await ask({...local,text:'Waiting for review'})
  assert.equal(pending.report.variant,'field-3')
  const list=(await ask({op:'reports.mine'})).reports
  assert.equal(list.length,5)
  for(const r of [first,previous,left,pending])assert.deepEqual(list.find(x=>x.id===r.report.id),r.report)
  assert.deepEqual((await s.as(u.bob)({op:'reports.mine'})).reports,[])
  const records=await s.store.reports(u.ann)
  assert.deepEqual(records.map(r=>r.prompt).sort(),['d1.field-1.instruments','d1.field-2.elements',
    'd1.field-2.instruments','d1.field-3.workshop','d1.instruments'])
  if(s.sql){
   const rows=await s.sql.rpc('play_disputes',{day:first.report.day})
   assert.equal(rows.length,5)
   assert(rows.every(r=>Object.keys(r).sort().join(',')==='locale,prompt,text,time'))
   const review=reviewDisputes(rows)
   assert.equal(review.find(x=>x.prompt==='elements').reason,'confirmation-only')
   assert.equal(review.filter(x=>x.variant==='field-2').length,2)
   assert.equal(review.find(x=>x.variant==='field-3').prompt,'workshop')
   assert.equal(review.find(x=>x.variant==='field-1').reason,'unlisted')
  }
  assert.deepEqual(s.errors,[])
 },{registry,at:Date.UTC(2020,0,1,9)})
})
