import test from 'node:test'
import assert from 'node:assert/strict'
import {seedFor,rng} from '../packages/game-core/common.ts'
import {chain,scale,scaleScore} from '../packages/game-core/scale.ts'
import {usesScalePractice,parseScaleRevision,band,scalePractice,tick,shiftSize,exactSize,fraction} from '../packages/game-core/scalePresentation.ts'

test('only ordinary local Endless and explicitly versioned practice links',()=>{
 const local={id:'scale',seed:25,mode:'endless'}
 const parse=q=>parseScaleRevision(new URLSearchParams(q))
 const base='game=scale&mode=endless&seed=25'
 const link=base+'&scaleRev=sight-1'
 assert.equal(parse(base),undefined)
 assert.equal(parse(link),'sight-1')
 assert.ok(usesScalePractice(local))
 assert.ok(!usesScalePractice({...local,challenge:true}))
 for(const bad of ['variant=step-2','target=0','key=x','day=d','kind=a','duel=a','hex=1','archive=true','visit=true','scaleRev=sight-1']){
   assert.equal(parse(link+'&'+bad),undefined)
 }
 for(const mode of ['daily','duel','war',''])assert.equal(parse(link.replace('endless',mode)),undefined)
 const challenge={...local,challenge:true,scaleRev:parse(link)}
 assert.ok(usesScalePractice(challenge))
 for(const extra of [{seed:0},{mode:'daily'},{mode:'war'},{id:'top'},{key:'x'},{kind:'raid'},{target:0},{variant:'step-0'},{archive:true},{visit:true},{scaleRev:'next'}]){
   for(const t of [local,challenge])assert.equal(usesScalePractice({...t,...extra}),false)
 }
})

test('car rounds to full points without an exact label, invalid inputs fail closed',()=>{
 const round=scalePractice.generate(8,'easy')
 const t=chain[round.piece].truth
 assert.equal(t,3.47)
 const input={round,moves:{guess:3.48},elapsedMs:1000}
 assert.equal(scalePractice.score(input),100)
 assert.equal(exactSize(3.48,t),false)
 assert.ok(exactSize(3.47,t))
 for(const guess of [0,NaN,Infinity,3.471,513,'3.47'])assert.ok(!scalePractice.validate({...input,moves:{guess}}))
 for(const patch of [{mode:'daily'},{reference:round.piece},{start:999}])assert.ok(!scalePractice.validate({...input,round:{...round,...patch}}))
 assert.equal(scalePractice.validate({...input,elapsedMs:-1}),false)
 assert.throws(()=>scalePractice.generate(8,'easy','sr','war'))
})

test('10k held-out boards, real scores and virtual control travel',()=>{
 const totals={},N=10000,seen=new Set(),sweep=new Float64Array(101)
 let outside=0,beyond=0
 for(let i=0;i<N;i++){
   const seed=seedFor('sight-holdout-v1',i)
   const old=scale.generate(seed,'easy'),round=scalePractice.generate(seed,'easy')
   const {piece,reference,start}=round,item=chain[piece],t=item.truth
   const {lo,hi,step}=band(item.unit)
   seen.add(piece)
   assert.equal(old.piece,piece)
   assert.equal(old.reference,reference)
   const snap=n=>tick(n,lo,hi,step)
   const slide=(from,d,slow=false)=>snap(shiftSize(from,d,slow,lo,hi))
   const pos=n=>fraction(n,lo,hi)
   assert.equal(slide(start,pos(t)-pos(start)),t)
   const add=(k,guess,legacy=false)=>{
     const g=legacy?scale:scalePractice
     const input={round:legacy?old:round,moves:{guess},elapsedMs:1200}
     assert.ok(g.validate(input))
     const score=g.score(input)
     if(!legacy&&scale.validate(input))assert.equal(score,scale.score(input))
     const a=totals[k]??={sum:0,full:0,pass:0}
     a.sum+=score
     a.full+=+(score===100)
     a.pass+=+(score>42)
   }
   if(start<item.lo||start>item.hi)beyond++
   if(!scale.validate({round:old,moves:{guess:start},elapsedMs:1200}))outside++
   add('oldStart',old.start,true)
   add('startOrTap',start)
   for(const p of [0,.25,.48,.5,1]){
     add('old'+p,tick(item.lo+p*(item.hi-item.lo),item.lo,item.hi,item.step),true)
     add('rail'+p,slide(lo,p))
   }
   for(let j=0;j<=100;j++)sweep[j]+=scaleScore(slide(lo,j/100),t)
   add('arithmetic',snap((lo+hi)/2))
   add('drag48',slide(start,.48))
   add('repeat',slide(slide(start,.1),.1))
   const error=rng(seedFor('supplied',i))()*2-1
   add('informed25',slide(start,pos(t*(1+error*.25))-pos(start)))
   add('expert5',slide(start,pos(t*(1+error*.05))-pos(start)))
   for(const width of [320,430]){
     const slip=(i%2?2:-2)/(width-156)
     add('coarse'+width,slide(start,pos(t)-pos(start)+slip))
     add('fine'+width,slide(t,slip,true))
   }
   add('truth',t)
 }
 assert.equal(seen.size,chain.length)
 assert.equal(totals.truth.full,N)
 assert.ok(totals.old0.full===0)
 assert.ok(totals['old0.48'].sum>totals['rail0.48'].sum)
 assert.ok(totals.expert5.sum>totals.informed25.sum&&totals.informed25.sum>Math.max(...sweep))
 assert.ok(totals.fine320.sum>totals.coarse320.sum)
 console.table(Object.fromEntries(Object.entries(totals).map(([k,a])=>[k,{mean:a.sum/N,full:a.full,above42:a.pass}])))
 console.log({outside,beyond,peak:sweep.indexOf(Math.max(...sweep)),mean:Math.max(...sweep)/N})
})
