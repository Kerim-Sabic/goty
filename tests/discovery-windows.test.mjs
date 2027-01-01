import test from 'node:test'
import assert from 'node:assert/strict'
import challenge from '../content/nobody/discovery/challenge.json' with {type:'json'}
import original from '../content/nobody/discovery/windows.json' with {type:'json'}
import {discoveryBank,dealDiscovery,discoveryPanel,discoveryResult} from '../packages/game-core/rare.ts'

const locales=['en','bs','hr','sr']
const notes=[...original,...challenge.map(({id,field})=>({id,...field}))]
const windows=new Map(notes.map(n=>[n.id,n]))
test('one answer-backed field note per eligible Discovery question',()=>{
 assert.equal(windows.size,notes.length)
 assert.deepEqual([...windows.keys()].sort(),discoveryBank.map(c=>c.id).sort())
 for(const c of discoveryBank){
  const row=windows.get(c.id)
  assert.deepEqual(Object.keys(row).sort(),['id','note','qid','source'])
  assert.equal(c.answers.filter(a=>a.qid===row.qid).length,1,c.id)
  const url=new URL(row.source)
  assert.equal(url.protocol,'https:')
  assert.ok(url.hostname.includes('.')&&url.pathname.length>1&&!url.username&&!url.password,c.id)
  assert.doesNotMatch(row.source,/\s|utm_|[?&](?:token|key)=/iu)
 }
})
test('four short, distinct localized sets with matching dates and native scripts',()=>{
 const seen=Object.fromEntries(locales.map(l=>[l,new Set()]))
 for(const {id,note} of notes){
  assert.deepEqual(Object.keys(note).sort(),[...locales].sort())
  for(const l of locales){
   const s=note[l]
   assert.ok(s.length>=20&&s.length<=80,id+' '+l+' '+s.length)
   assert.equal(s,s.trim().normalize('NFC'))
   assert.match(s,/^\p{Lu}.*[.!?]$/u)
   assert.doesNotMatch(s,/\s{2}|[\r\n\t<>%]/)
   // The mathematical symbol π is intentional in all four translations.
   const words=s.replaceAll('π','')
   assert.match(words,l==='sr'?/^[\p{Script=Cyrillic}0-9 ,.’!?-]+$/u:/^[\p{Script=Latin}0-9 ,.’!?-]+$/u,id+' '+l)
   assert.deepEqual(s.match(/\d+/g),note.en.match(/\d+/g),id)
   assert.ok(!seen[l].has(s),s)
   seen[l].add(s)
  }
 }
 console.log('longest by locale',Object.fromEntries(locales.map(l=>[l,Math.max(...[...seen[l]].map(s=>s.length))])))
})
test('real Endless deals accept both the featured name and another answer',()=>{
 // Hard Endless draws from the entire eligible pool, including easy questions.
 const found=new Set()
 for(let seed=0;seed<2048&&found.size<windows.size;seed++){
  const input={mode:'endless',difficulty:'hard',seed}
  const id=dealDiscovery({...input,locale:'en'}).ids[0]
  if(found.has(id))continue
  found.add(id)
  const {qid}=windows.get(id)
  for(const locale of locales){
   const r=dealDiscovery({...input,locale})
   assert.equal(r.ids[0],id)
   const {picks}=discoveryPanel(r,0)
   for(const a of [picks.find(p=>p.qid===qid),picks.find(p=>p.qid!==qid)]){
    const result=discoveryResult(r,0,a.name)
    assert.equal(result?.pick?.qid,a.qid,id+' '+locale+' '+a.name)
    assert.equal(result.score,100-a.hands)
    assert.ok(result.missed.every(x=>x.qid!==a.qid))
   }
  }
 }
 assert.equal(found.size,windows.size)
})
