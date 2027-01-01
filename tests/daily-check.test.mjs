import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {inspectChange} from '../tools/daily-check.mjs'

const before=Date.parse('2027-02-28T23:59:59.999Z'),now=before+1
const current='almanac-1@2027-03-01/2027-04-01'
test('validate dates at UTC midnight, protect active days and preview fallback',()=>{
 const launch={current:'off',proposed:current,preview:'2027-03-01'}
 assert.equal(inspectChange(launch,before).ok,true)
 const report=inspectChange(launch,now)
 assert.equal(report.ok,false)
 assert.deepEqual(report.conflicts,['nobody@2027-03-01'])
 assert.equal(report.preview.revision,'almanac-1')
 assert.equal(report.preview.questions.length,5)
 const rollback={current,proposed:'off'}
 assert.equal(inspectChange(rollback,before).ok,true)
 assert.equal(inspectChange(rollback,now).ok,false)
 assert.deepEqual(inspectChange(rollback,now+86400000).conflicts,['nobody@2027-03-01','nobody@2027-03-02'])
 const safe=inspectChange({current,proposed:'almanac-1@2027-03-01/2027-03-02',preview:'2027-03-02'},now)
 assert.equal(safe.ok,true)
 assert.equal(safe.preview.revision,'legacy')
 assert.equal(safe.fallback.on,'2027-03-02')
})
test('questions are localized and contain no estimates, answers or keys',()=>{
 const preview='2028-02-29',proposed='almanac-1@2028-02-29/2028-03-01'
 const sample=locale=>inspectChange({current:'off',proposed,preview,locale},now).preview.questions
 for(const l of ['bs','hr','sr']){
  assert.deepEqual(sample(l).map(q=>q.id),sample('en').map(q=>q.id))
  assert.notDeepEqual(sample(l),sample('en'))
  assert.ok(sample(l).every(q=>Object.keys(q).sort().join(',')==='id,text'))
 }
 for(const x of [{current:''},{proposed:'unknown'},{preview:'2027-02-29'},{locale:'zz'}])
  assert.throws(()=>inspectChange({current:'off',proposed,preview,...x},now))
})
test('operator tool requires both values and never writes configuration',()=>{
 const check=(...args)=>spawnSync(process.execPath,['--no-warnings','tools/daily-check.mjs',...args],{encoding:'utf8'})
 assert.equal(check('--current','off').status,2)
 assert.equal(check('--current','off','--proposed','off','--current','off').status,2)
 assert.equal(check('--current',current,'--proposed',current).status,0)
})
