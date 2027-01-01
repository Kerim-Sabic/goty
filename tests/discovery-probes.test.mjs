import test from 'node:test'
import assert from 'node:assert/strict'
import {measure,probes} from '../tools/discovery-probes.mjs'

test('the original guess list stays reproducible, with contradictions held out of the comparison',()=>{
 const {all,unique,duplicates,disputed}=probes()
 assert.equal(all.length,6234)
 assert.equal(unique.length,6229)
 assert.equal(new Set(unique.map(x=>[x.prompt,x.locale,x.text].join('/'))).size,unique.length)
 assert.deepEqual(duplicates.map(x=>x.key),['stadium/semafor'])
 assert.equal(disputed.length,4)
 assert.deepEqual(new Set(disputed.map(x=>x.key)),new Set(['desserts/tiramisu','bih_mountains/velebit']))
 assert(!unique.some(x=>disputed.some(d=>d.key===x.key)))
 assert.throws(()=>measure('field-4'),/Unknown vocabulary/)
})

test('regional additions retain the original comparison, with control words requiring explicit consent',()=>{
 const reports=[undefined,'field-1','field-2'].map(measure)
 assert.deepEqual(reports.map(r=>Object.values(r.original)),[
  [1487,11,417,28,9,4282],[1609,21,285,0,28,4291],[1627,21,267,0,28,4291]
 ])
 assert.deepEqual(reports.map(r=>Object.values(r.total)),[
  [1486,11,415,28,9,4280],[1608,21,283,0,28,4289],[1626,21,265,0,28,4289]
 ])
 for(const r of reports){
  for(const group of [r.byLocale,r.byPrompt])for(const k of Object.keys(r.total))
   assert.equal(Object.values(group).reduce((n,x)=>n+x[k],0),r.total[k])
 }
 for(const [locale,item] of Object.entries(reports[2].byLocale)){
  assert.equal(item.controlAccepted,0)
  assert(item.accepted>=reports[0].byLocale[locale].accepted)
  const ambiguous=reports[2].diagnostics.filter(d=>d.locale===locale&&d.outcome==='controlOffered')
  assert.deepEqual(ambiguous.map(d=>d.text).sort(),['i','ne','no','o','se','ti','u'])
  assert(ambiguous.every(d=>d.prompt==='elements'&&d.ids.length===1))
 }
})

test('the current Endless matcher recovers everyday guesses without adding false acceptances',()=>{
 const old=measure('field-2'),current=measure('field-3')
 assert.deepEqual(Object.values(current.total),[1733,15,164,0,28,4289])
 for(const [locale,now] of Object.entries(current.byLocale)){
  assert.ok(now.accepted>old.byLocale[locale].accepted)
  assert.equal(now.controlAccepted,0)
  assert.equal(now.controlOffered,7)
 }
 const oldGaps=new Set(old.diagnostics.filter(x=>x.outcome==='unlisted').map(x=>JSON.stringify([x.prompt,x.locale,x.text])))
 for(const x of current.diagnostics)if(x.outcome==='unlisted')assert.ok(oldGaps.has(JSON.stringify([x.prompt,x.locale,x.text])))
})
