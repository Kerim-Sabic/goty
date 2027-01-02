import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ODDITIES,oddity,oddityCuts,awardFinds} from '../packages/game-core/oddity.ts'
import {discoveryPanel,discoveryResult,dealDiscovery,discovery} from '../packages/game-core/rare.ts'
import {DIVE,FIRST_DIVE} from '../packages/game-core/fieldVariant.ts'

const values=[30,50,70,85,100]
const deal=(variant,opts={},snapshot)=>dealDiscovery({seed:96,difficulty:'easy',mode:'endless',locale:'en',variant,...opts},snapshot)
const pick=(points,i)=>({qid:String(i),hands:100-points})

test('five readable finds, each worth more than the preceding one, and no rank for a miss',()=>{
 assert.deepEqual(ODDITIES.map(x=>x.name.en),['Common','Uncommon','Rare','Epic','Legendary'])
 assert.deepEqual(ODDITIES.map(x=>x.rank),[1,2,3,4,5])
 assert.deepEqual(ODDITIES.map(x=>x.metres),values)
 assert.equal(new Set(ODDITIES.map(x=>x.color)).size,5)
 for(const l of ['en','bs','hr','sr'])assert.equal(new Set(ODDITIES.map(x=>x.name[l])).size,5)
 for(const n of [0,-4,29,101,NaN,Infinity,89.5,null])assert.equal(oddity(n),null)
 assert.deepEqual(values.map(n=>oddity(n)),ODDITIES)
})

test('all 66 opening boards in each language have five reachable ranks and preserve ties',()=>{
 for(const locale of ['en','bs','hr','sr']){
  const seen=new Set()
  for(let seed=0;seed<100;seed++)for(const difficulty of ['easy','medium','hard']){
   const opts={locale,seed,difficulty},r=deal(DIVE,opts),old=deal(FIRST_DIVE,opts)
   assert.deepEqual(r.ids,old.ids)
   r.ids.forEach((id,i)=>{
    if(seen.has(id))return
    seen.add(id)
    const {picks}=discoveryPanel(r,i),before=discoveryPanel(old,i).picks
    assert.deepEqual(picks.map(p=>p.qid),before.map(p=>p.qid))
    assert.deepEqual([...new Set(picks.map(p=>100-p.hands))],values.slice().reverse(),locale+' '+id)
    for(const value of values){
     const choice=picks.find(p=>100-p.hands===value)
     assert.equal(discoveryResult(r,i,choice.name).score,value,locale+' '+id+' '+choice.name)
    }
    for(let j=1;j<picks.length;j++){
     if(before[j].hands===before[j-1].hands)assert.equal(picks[j].hands,picks[j-1].hands)
     assert.ok(picks[j].hands>=picks[j-1].hands)
    }
   })
  }
  assert.equal(seen.size,66)
 }
})

test('reversed rosters, narrow bands and flat snapshots never use spelling or list position to break ties',()=>{
 for(const xs of [[70,70,70],[59,59,60,61,62,63,63],[40,41,42,43,44,45],[30,44,57,65,78,82,96],[31,76,98,98]]){
   const input=xs.map(pick)
   const awards=awardFinds(input)
   assert.deepEqual(awards,awardFinds(input.slice().reverse()).reverse())
   assert.deepEqual(awards,awardFinds(awards))
   assert.deepEqual(input,xs.map(pick))
   assert.equal(new Set(oddityCuts(input)).size,5)
   for(let j=1;j<xs.length;j++)if(xs[j]===xs[j-1])assert.equal(awards[j].hands,awards[j-1].hands)
 }
})

test('an overcrowded Legendary band narrows to whole top groups without moving lower ranks',()=>{
 const before=[30,40,42,50,54,60,68,75,81,85,94,94,95,96,96,97,97,97,98]
 const picks=before.map(pick)
 assert.deepEqual(oddityCuts(picks),[30,50,68,81,98])
 const drops=awardFinds(picks).map(p=>100-p.hands)
 assert.deepEqual(drops,[30,30,30,50,50,50,70,70,85,85,85,85,85,85,85,85,85,85,100])
 const tied=[30,50,70,85,94,96,98,98,98].map(pick)
 assert.deepEqual(awardFinds(tied).map(p=>100-p.hands),[30,50,70,85,85,85,100,100,100])
 assert.deepEqual(awardFinds(awardFinds(tied)),awardFinds(tied))
 for(const [locale,n] of [['bs',1],['hr',2],['sr',2]]){
   const r=deal(DIVE,{locale})
   const birds=discoveryPanel({...r,ids:['flightless']},0).picks
   assert.equal(birds.length,19)
   assert.equal(birds.filter(p=>p.hands===0).length,n)
   assert.equal(new Set(birds.map(p=>p.hands)).size,5)
 }
})

test('old invitations keep exact drops, current ones can reach 500 m and passing is never Common',()=>{
 const words=['plate','barium','oryx','gabon','anise']
 const check=(round,names,drops)=>{
   const answers=round.ids.map((id,i)=>({id,text:names[i],ms:1000}))
   const input={round,moves:{answers},elapsedMs:5500}
   assert.ok(discovery.validate(input))
   assert.deepEqual(names.map((text,i)=>discoveryResult(round,i,text).score),drops)
   assert.equal(discovery.score(input),Math.round(drops.reduce((a,b)=>a+b,0)/5))
 }
 check(deal(FIRST_DIVE),words,[46,65,74,88,84])
 const r=deal(DIVE)
 check(r,words,values)
 check(r,r.ids.map((_,i)=>discoveryPanel(r,i).picks[0].name),Array(5).fill(100))
 check(r,Array(5).fill(null),Array(5).fill(0))
 const qid=discoveryResult(r,0,'sahan').pick.qid
 const counts={kitchen:{[qid]:400}}
 const issued=deal(DIVE,{},{locale:'en',counts,cutoffMs:100000})
 const first=discoveryResult(issued,0,'sahan')
 assert.equal(first.score,30)
 counts.kitchen[qid]=0
 assert.deepEqual(discoveryResult(issued,0,'sahan'),first)
 assert.equal(discoveryResult(r,0,'sahan').score,100)
})
