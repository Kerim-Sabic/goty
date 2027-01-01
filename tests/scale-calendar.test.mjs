import assert from 'node:assert/strict'
import test from 'node:test'
import {dailySeed,utcDate} from '../packages/game-core/common.ts'
import {localScaleSchedule} from '../packages/game-core/currentPlay.ts'
import {dealScale,revisionOn,scaleSchedule} from '../packages/game-core/scaleRevision.ts'
import {setScaleLink,parseScaleRevision} from '../packages/game-core/scalePresentation.ts'
import {consumeDaily,init,reward} from '../packages/game-core/progress.ts'
import {archiveRound} from '../packages/game-core/plus.ts'

const date=n=>utcDate(Date.UTC(2027,0,1+n))
function ticket(day,locale='sr'){
 return {id:'scale',difficulty:'medium',locale,mode:'daily',seed:dailySeed('scale',day),
  scaleRev:revisionOn(localScaleSchedule,day),day}
}
function share(t){
 const q=new URLSearchParams({game:t.id,mode:t.mode,difficulty:t.difficulty,locale:t.locale,seed:String(t.seed)})
 assert.equal(setScaleLink(q,t),true)
 return q
}
test('5 years of private links reproduce the exact target, reference and start across the switch',()=>{
 const seen=new Map()
 let prior
 for(let n=0;n<1826;n++){
  const day=date(n)
  for(const locale of ['en','bs','hr','sr']){
   const t=ticket(day,locale),q=share(t)
   assert.equal(q.has('day'),n>0)
   assert.equal(q.has('key'),false)
   const scaleRev=parseScaleRevision(q)
   assert.equal(scaleRev,n?'ruler-1':'sight-1')
   const linked=dealScale({...Object.fromEntries(q),scaleRev,seed:+q.get('seed')})
   const r=dealScale(t)
   assert.deepEqual([linked.piece,linked.reference,linked.start],[r.piece,r.reference,r.start])
   if(locale==='en'){
    assert.notEqual(r.piece,prior?.reference)
    assert(n-(seen.get(r.piece)??-100)>10)
    seen.set(r.piece,n)
    prior=r
   }
  }
 }
 assert.equal(seen.size,22)
})
test('ruler links require a single canonical seed, date, mode, difficulty and language',()=>{
 const t=ticket('2028-02-29'),q=share(t)
 for(const k of ['game','mode','day','scaleRev','difficulty','seed','locale']){
  const dupe=new URLSearchParams(q)
  dupe.append(k,dupe.get(k))
  assert.equal(parseScaleRevision(dupe),undefined,k)
  dupe.delete(k)
  assert.equal(parseScaleRevision(dupe),undefined,k)
 }
 for(const [k,v] of Object.entries({day:'2028-03-01',mode:'endless',locale:'x',variant:'step-0',
   seed:'0'+t.seed,game:'nobody',key:'private',edition:'atlas-1',difficulty:'hard',archive:'1',scaleRev:'ruler-2'})){
  const broken=new URLSearchParams(q)
  broken.set(k,v)
  assert.equal(parseScaleRevision(broken),undefined,k)
 }
 for(const mode of ['endless','duel','war']){
  const t2={...t,day:undefined,mode}
  const p=share(t2)
  assert.equal(p.get('mode'),'endless')
  assert.equal(parseScaleRevision(p),'ruler-1')
  assert.equal(dealScale(t2).piece,dealScale({...t2,mode:'endless'}).piece)
 }
})
test('interrupted, completed and missed Daily archive entries retain their own revision',()=>{
 const day='2029-05-19',now=Date.parse('2030-01-01'),host=scaleSchedule([{rev:'sight-1',from:date(0)}])
 const save={...init('hr'),owned:['plus-month']}
 const open=(s,plan)=>archiveRound(JSON.parse(JSON.stringify(s)),'scale',day,now,plan)
 assert.equal(open(save,localScaleSchedule).scaleRev,'ruler-1')
 for(const rev of [undefined,'sight-1','ruler-1']){
  const plan=rev==='ruler-1'?host:localScaleSchedule
  const started=consumeDaily(save,'scale',day,undefined,undefined,rev)
  const entry={game:'scale',mode:'daily',day,seed:dailySeed('scale',day),ms:3800,score:79,scaleRev:rev}
  for(const s of [started,reward(started,entry),reward({...save,daily:{[day+'/scale']:-1}},entry)]){
   const t=open(s,plan)
   assert.equal(t.scaleRev,rev)
   assert.deepEqual(dealScale(t),dealScale({...ticket(day,'hr'),scaleRev:rev}))
  }
 }
})
