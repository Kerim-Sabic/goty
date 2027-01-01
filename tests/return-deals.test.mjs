import test from 'node:test'
import assert from 'node:assert/strict'
import {rng} from '../packages/game-core/common.ts'
import {instinctDeal} from '../packages/game-core/instinct.ts'
import {atlasEdition,atlasPlace} from '../packages/game-core/atlasEdition.ts'
import {compareEdition,compareTurns} from '../packages/game-core/compareEdition.ts'
import {linkEdition} from '../packages/game-core/linkEdition.ts'
import {lassoSolution} from '../packages/game-core/lasso.ts'
import {pickReturnSeed,returnHints,RETURN_CANDIDATES,RETURN_EDITION,RETURN_HINT_CHARS,RETURN_HINTS,RETURN_ROUNDS}
  from '../packages/game-core/returnDeals.ts'

const GAMES=['perfect','touchdown','top','lasso']
const entry=(game,seed,extra={})=>({game,edition:RETURN_EDITION[game],mode:'endless',locale:'en',difficulty:'medium',
  seed,score:60,ms:9000,day:'2027-01-01',...extra})
// What one deal presents, straight from the generators (the test's own reading, not the module's).
const unitsOf=(game,seed,difficulty,locale,variant)=>
  game==='perfect'?instinctDeal(seed,difficulty,locale,'endless',variant).trials.map(t=>t.kind).sort():
  game==='touchdown'?[atlasEdition.generate(seed,difficulty,locale,'endless',variant).qid]:
  game==='top'?[...compareEdition.generate(seed,difficulty,locale,'endless').groups].sort():
  linkEdition.generate(seed,difficulty,locale,'endless',variant).groups.map(g=>g.id).sort()

// A scripted Endless session: fresh seeds from one fixed stream, with or without spacing.
function session(game,locale,difficulty,variant,rounds,spaced){
  const draw=rng(11),shown=[]
  let history=[]
  for(let r=0;r<rounds;r++){
    const raw=Math.floor(draw()*4294967296)
    const seed=spaced?pickReturnSeed(game,raw,difficulty,locale,returnHints(game,locale,history),variant):raw
    history=[entry(game,seed,{locale,difficulty,...(variant?{variant}:{})}),...history]
    shown.push(unitsOf(game,seed,difficulty,locale,variant))
  }
  const overlap=shown.slice(1).reduce((n,u,i)=>n+u.filter(x=>shown[i].includes(x)).length/u.length,0)/(rounds-1)
  const repeats=shown.filter((u,i)=>shown.slice(Math.max(0,i-8),i).some(p=>p.join()===u.join())).length
  return {overlap,repeats,shown}
}

test('hints: only the four editions, completed Endless rounds of this locale, newest first, bounded',()=>{
  for(const game of ['scale','nobody','line','lockpick'])assert.equal(returnHints(game,'en',[entry('lasso',1)]),undefined)
  for(const game of GAMES){
    assert.deepEqual(returnHints(game,'en',undefined),[])
    assert.deepEqual(returnHints(game,'en',{length:3}),[])
    const kept=[entry(game,5),entry(game,6,{difficulty:'hard'})]
    const noise=[
      entry(game,7,{mode:'daily'}),entry(game,8,{mode:'duel'}),entry(game,9,{locale:'sr'}),
      entry(game,10,{edition:undefined}),entry(game,11,{edition:'words-1'}),entry(game,12,{score:undefined}),
      entry(game,13,{difficulty:'expert'}),entry(game,-1),entry(game,2**32),entry(game,1.5),null,'x',
      {...entry(game,14),game:'line'},
    ]
    const got=returnHints(game,'en',[kept[0],...noise,kept[1]])
    assert.deepEqual(got,kept.map(e=>unitsOf(game,e.seed,e.difficulty,'en').join('.')),game+' keeps only completed endless edition rounds, in order')
    const many=Array.from({length:100},(_,i)=>entry(game,1000+i))
    const hints=returnHints(game,'en',many)
    assert.equal(hints.length,RETURN_ROUNDS[game])
    assert.ok(hints.length<=RETURN_HINTS)
    for(const h of hints)assert.ok(typeof h==='string'&&h.length<=RETURN_HINT_CHARS&&/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(h),h)
    assert.deepEqual(hints[0],unitsOf(game,1000,'medium','en').join('.'),'newest first')
    // Only the first 60 entries are read, whatever the save holds.
    const late=[...Array.from({length:60},()=>entry(game,3,{mode:'daily'})),entry(game,4)]
    assert.deepEqual(returnHints(game,'en',late),[])
  }
  // Getters never run; a hostile entry reads as nothing.
  let ran=false
  const trap={get game(){ran=true;return 'lasso'},edition:'links-1',mode:'endless',locale:'en',difficulty:'easy',seed:1,score:1}
  assert.deepEqual(returnHints('lasso','en',[trap,new Proxy({},{getOwnPropertyDescriptor(){throw Error('no')}})]),[])
  assert.equal(ran,false)
  // The Atlas region and the calm variant are read back from the entry.
  const region=returnHints('touchdown','en',[entry('touchdown',77,{variant:'oceania',difficulty:'hard'})])[0]
  assert.equal(atlasPlace(atlasEdition.generate(77,'hard','en','endless','oceania')).qid,region)
})

test('pick: other games, no hints or junk hints keep the requested seed; the result is deterministic',()=>{
  for(const game of ['scale','nobody','line','lockpick'])assert.equal(pickReturnSeed(game,42,'easy','en',['solar.roman.dogs.cards']),42)
  for(const game of GAMES){
    for(const junk of [undefined,null,[],'solar',{0:'a.b',length:1},[1,2,{}],['x'.repeat(65)],['a..b'],['a.b.c.d.e.f'],['<b>']])
      assert.equal(pickReturnSeed(game,42,'medium','en',junk),42,game+' '+JSON.stringify(junk))
    assert.equal(pickReturnSeed(game,-3,'medium','en',['a']),-3,'an invalid seed is left alone')
    const recent=returnHints(game,'en',Array.from({length:12},(_,i)=>entry(game,500+i)))
    const a=pickReturnSeed(game,4242,'medium','en',recent),b=pickReturnSeed(game,4242,'medium','en',[...recent])
    assert.equal(a,b)
    assert.ok(Number.isSafeInteger(a)&&a>=0&&a<=0xffffffff)
    // Only the first 20 hints count.
    assert.equal(pickReturnSeed(game,4242,'medium','en',[...recent,...Array(500).fill('zzz')]),a)
    assert.ok(RETURN_CANDIDATES[game]>=1)
  }
  assert.ok(RETURN_CANDIDATES.lasso<=6&&RETURN_CANDIDATES.top<=6,'Lasso and Top are capped hardest')
})

test('the picked seed keeps the requested difficulty, region and calm, and replays as an ordinary deal',()=>{
  const recent=g=>returnHints(g,'en',Array.from({length:8},(_,i)=>entry(g,900+i,{difficulty:'hard',...(g==='touchdown'?{variant:'asia'}:{})})))
  // Atlas: level and region preserved.
  for(const region of ['asia','oceania',undefined]){
    const seed=pickReturnSeed('touchdown',31337,'hard','sr',recent('touchdown'),region)
    const round=atlasEdition.generate(seed,'hard','sr','endless',region),place=atlasPlace(round)
    assert.equal(place.level,'hard')
    if(region){assert.equal(place.region,region);assert.equal(round.region,region)}
    assert.ok(atlasEdition.validate({round:JSON.parse(JSON.stringify(round)),moves:{lat:0,lon:0},elapsedMs:4000}))
  }
  // Lasso: difficulty and calm preserved, the solution validates.
  for(const variant of ['calm',undefined]){
    const seed=pickReturnSeed('lasso',2027,'hard','hr',recent('lasso'),variant)
    const round=linkEdition.generate(seed,'hard','hr','endless',variant)
    assert.equal(round.difficulty,'hard')
    assert.equal(round.timed,variant!=='calm')
    assert.ok(linkEdition.validate({round:JSON.parse(JSON.stringify(round)),moves:lassoSolution(round),elapsedMs:9000}))
  }
  // Top: the winning picks validate at the requested difficulty.
  const seed=pickReturnSeed('top',77,'easy','bs',recent('top'))
  const round=compareEdition.generate(seed,'easy','bs','endless')
  assert.equal(compareEdition.score({round:JSON.parse(JSON.stringify(round)),moves:{picks:compareTurns(round).map(t=>t.winner)},elapsedMs:20000}),100)
  // Instinct: the deal of the picked seed is the ordinary deal, calm kept.
  const s=pickReturnSeed('perfect',5,'medium','en',recent('perfect'),'calm')
  assert.deepEqual(instinctDeal(s,'medium','en','endless','calm'),instinctDeal(s,'medium','en','endless','calm'))
  assert.equal(instinctDeal(s,'medium','en','endless','calm').calm,true)
})

test('scripted sessions with the real generators: fewer recent concepts, no recent repeats',()=>{
  const report=[]
  for(const game of GAMES)for(const [locale,difficulty] of [['en','easy'],['sr','hard']]){
    const before=session(game,locale,difficulty,undefined,24,false),after=session(game,locale,difficulty,undefined,24,true)
    report.push(game+' '+locale+' '+difficulty+' overlap '+before.overlap.toFixed(2)+' -> '+after.overlap.toFixed(2)+', repeats '+before.repeats+' -> '+after.repeats)
    assert.ok(after.overlap<=before.overlap,report.at(-1))
    assert.equal(after.repeats,0,report.at(-1))
    if(game!=='touchdown')assert.ok(after.overlap<before.overlap||before.overlap===0,report.at(-1))
  }
  // A deck of three: the places rotate, never one twice in a row.
  const small=session('touchdown','en','hard','oceania',12,true).shown.map(u=>u[0])
  assert.equal(new Set(small).size,3)
  for(let i=3;i<small.length;i++)assert.equal(small[i],small[i-3],'oceania rotates '+small.join(' '))
  // The world deck: twenty fresh places in twenty rounds.
  assert.equal(new Set(session('touchdown','hr','medium',undefined,20,true).shown.map(u=>u[0])).size,20)
  console.log(report.join('\n'))
})

test('replay stability: order of calls and the cache never change a pick',()=>{
  const history=Array.from({length:10},(_,i)=>entry('lasso',70+i,{difficulty:'hard'}))
  const hints=returnHints('lasso','en',history)
  const first=[1,2,3].map(s=>pickReturnSeed('lasso',s,'hard','en',hints))
  for(let s=100;s<400;s++)pickReturnSeed('lasso',s,'easy','en',hints)      // churn the cache past its bound
  assert.deepEqual([3,2,1].map(s=>pickReturnSeed('lasso',s,'hard','en',hints)).reverse(),first)
  assert.deepEqual(returnHints('lasso','en',history),hints)
})
