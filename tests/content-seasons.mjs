// Synthetic clocks and local deals only. One process, no accounts or service calls.
import assert from 'node:assert/strict'
import {ids,seedFor,rng,shuffle,utcDate} from '../packages/game-core/common.ts'
import {createEndlessSpacing} from '../packages/game-core/endlessSpacing.ts'
import {defaultSchedule} from '../packages/game-core/events.ts'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import {scalePractice} from '../packages/game-core/scalePresentation.ts'
import {lasso} from '../packages/game-core/lasso.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {line,solveLine} from '../packages/game-core/line.ts'
import {touchdown,touchdownPlace,wrap} from '../packages/game-core/touchdown.ts'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
import {perfect} from '../packages/game-core/perfect.ts'

const games={nobody,scale:scalePractice,lasso,top,line,touchdown,lockpick,perfect}
const locales=['en','bs','hr','sr'],day=86400000
const weeks=defaultSchedule.weeks.filter(w=>w.startDay>='2026-12-28').slice(0,15)
assert.equal(weeks.length,15)
const time=i=>Date.parse(weeks[Math.floor(i/12)].startDay)+day/2+Math.floor((i%12)/2)*day+(i%2)*3600000
const seed=(game,i)=>seedFor(time(i),i,game)
const sorted=xs=>[...xs].sort().join('|')
const size=xs=>new Set(xs).size
const pct=(a,b)=>+(100*a/b).toFixed(1)
const ratio=(a,b)=>a+'/'+b
const rate=(xs,f)=>pct(xs.filter(f).length,xs.length)

// Paired control for spacing. Keep its generated four-seed batches in original order.
function unspaced(game,i){
  if(!i)return seed(game,0)
  const k=(i-1)%4,first=seed(game,i-k),random=rng(first)
  let s=first
  for(let j=0;j<k;j++)s=Math.floor(random()*4294967296)
  return s
}
function lineKeys(b){
  const path=solveLine(b)
  assert.ok(path&&line.validate({round:b,moves:{path},elapsedMs:b.parTimeMs}))
  const board=[],routes=[],n=b.cols
  for(let sym=0;sym<8;sym++){
    const turn=i=>{
      let x=i%n,y=Math.floor(i/n)
      if(sym&1)[x,y]=[y,x]
      return (sym&2?n-1-x:x)+n*(sym&4?n-1-y:y)
    }
    const walls=sorted(b.walls.map(w=>sorted(w.map(turn)).replace('|','-')))
    for(const rev of [false,true]){
      const order=list=>(rev?[...list].reverse():list).map(turn).join(',')
      board.push(walls+'/'+order(b.waypoints))
      routes.push(order(path))
    }
  }
  return [board.sort()[0],routes.sort()[0]]
}
function describe(game,s,l='en',level='easy'){
  assert.ok(s>0)
  const b=games[game].generate(s,level,l,'endless')
  let units,detail
  switch(game){
    case 'line':{
      const [board,path]=lineKeys(b)
      units=[board];detail=[path];break
    }
    case 'perfect':
      units=[sorted(b.tests.map(t=>t.kind))]
      detail=b.tests.map(t=>JSON.stringify(t))
      break
    case 'lasso':
      units=b.groups.map(g=>g.id)
      detail=b.groups.map(g=>sorted(g.members.map(i=>b.words[i])))
      break
    case 'nobody':
      units=b.ids
      detail=[nobodyResult(b,0,null).missed.map(x=>x.qid).join('/')]
      break
    case 'scale':
      units=[b.piece];detail=[b.piece+'/'+b.reference];break
    case 'touchdown':{
      const city=touchdownPlace(b)
      units=[b.qid];detail=[b.qid+'/'+(b.start.lat<city.lat?'S':'N')+(wrap(b.start.lon-city.lon)<0?'W':'E')];break
    }
    case 'lockpick':{
      units=b.secrets
      const letters=lockpickLetters(b.secrets[0],l)
      detail=[letters.map(x=>letters.indexOf(x)).join('')]
      break
    }
    case 'top':
      units=topTurns(b).map(t=>b.kind+'/'+sorted(t.pair.map(p=>p.qid)))
      detail=b.sequence.map(x=>b.kind+'/'+x)
      break
  }
  return {game,s,b,units,detail}
}
function stats(rows){
  const all=rows.flatMap(r=>r.units),detail=rows.flatMap(r=>r.detail)
  const soon=rows.filter((r,i)=>r.units.some(x=>rows.slice(Math.max(0,i-3),i).some(old=>old.units.includes(x)))).length
  const seen=new Set()
  const stale=rows.filter(r=>{
    const known=r.units.every(x=>seen.has(x))
    for(const x of r.units)seen.add(x)
    return known
  }).length
  return {units:ratio(size(all),all.length),detail:ratio(size(detail),detail.length),soon,stale}
}
const histories={},summary=[],controls=[]
for(const game of ids){
  const space=createEndlessSpacing()
  const rows=Array.from({length:180},(_,i)=>describe(game,space(game,'en',seed(game,i))))
  histories[game]=rows
  for(const k of [30,180])summary.push({game,k,...stats(rows.slice(0,k))})
  if(game==='perfect'||game==='lasso'){
    const raw=rows.map((_,i)=>describe(game,unspaced(game,i)))
    for(let i=1;i+4<=rows.length;i+=4)
      assert.equal(sorted(rows.slice(i,i+4).map(r=>r.s)),sorted(raw.slice(i,i+4).map(r=>r.s)))
    for(const k of [30,180]){
      const actual=stats(rows.slice(0,k)),control=stats(raw.slice(0,k))
      controls.push({game,k,raw:control.soon,spaced:actual.soon})
    }
  }
}
console.table(summary)
console.table(controls)

// Weekly score objective attempts precede Play launches. No assumed completions.
const space=createEndlessSpacing()
const tour=weeks.flatMap((week,w)=>{
  const objectives=week.objectives.filter(o=>o.kind==='rounds_score')
  const event=objectives.flatMap(o=>Array(o.target).fill(o.playGame))
  assert.equal(event.length,5)
  const other=ids.filter(g=>!event.includes(g))
  assert.equal(other.length,6)
  return [...event,...other,event[0]].map((game,j)=>{
    const i=w*12+j
    assert.ok(week.startDay<=utcDate(time(i))&&utcDate(time(i))<week.endDay)
    const value=seed(game,i)
    return {...describe(game,j<5?value:space(game,'en',value)),event:j<5}
  })
})
for(const k of [30,180]){
  const sample=tour.slice(0,k)
  console.log('Weekly + Play',k,'event starts',sample.filter(r=>r.event).length)
  console.table(ids.map(game=>{
    const rows=sample.filter(r=>r.game===game)
    return {game,count:rows.length,...stats(rows)}
  }))
}
// No guesses from future rounds. Learn the first displayed missed item on a timeout.
function remember(rows){
  const memory=new Map(),scores=[]
  let firsts=0
  for(const {b} of rows){
    const id=b.ids[0],known=memory.get(id)
    const move={id,text:known??null,ms:known?3000:20000}
    const input={round:b,moves:{answers:[move]},elapsedMs:move.ms}
    assert.ok(nobody.validate(input))
    const result=nobodyResult(b,0,move.text)
    assert.equal(nobody.score(input),result.score)
    if(!known){
      firsts++
      memory.set(id,result.missed[0].name)
    }else scores.push(result.score)
  }
  return {firsts,reused:scores.length,min:scores.length?Math.min(...scores):null,avg:+(scores.reduce((a,b)=>a+b,0)/rows.length).toFixed(1)}
}
// Compare actual easy selection with balanced cycles over the same pool, and a
// private cross-tier counterfactual. Only select among real generated rounds.
function cycle(locale,levels){
  const pool=new Map()
  for(const level of levels)for(let i=0;i<512;i++){
    const r=describe('nobody',seedFor('cycle',level,i),locale,level)
    if(!pool.has(r.units[0]))pool.set(r.units[0],r)
  }
  assert.equal(pool.size,levels.length===1?12:37)
  const rows=[]
  for(let i=0;rows.length<180;i++){
    const block=shuffle([...pool.values()],seedFor('order',i))
    if(rows.at(-1)===block[0])[block[0],block[1]]=[block[1],block[0]]
    rows.push(...block)
  }
  return rows.slice(0,180)
}
const memory=[]
for(const l of locales){
  const same=histories.nobody.map(r=>describe('nobody',r.s,l))
  for(const k of [30,180])memory.push({l,k,...remember(same.slice(0,k))})
  if(l==='en')for(const levels of [['easy'],['easy','medium','hard']]){
    const rows=cycle(l,levels)
    for(const k of [30,180]){
      const sample=rows.slice(0,k)
      memory.push({l:'cycle'+levels.length,k,...remember(sample),soon:stats(sample).soon})
    }
  }
  const locks=histories.lockpick.map(r=>describe('lockpick',r.s,l))
  console.log(l,'distinct lock targets and repeated-letter boards',...[30,180].map(k=>{
    const sample=locks.slice(0,k)
    return [size(sample.flatMap(r=>r.units)),sample.filter(r=>r.detail[0]!=='01234').length]
  }))
}
console.table(memory)
// Check sensitivity to a different time of day and a new application every day.
// A private collection idea asks for one more distinct accepted answer per return.
function collect(rows){
  const topics=new Map()
  let previouslyShown=0,unseenNeeded=0
  for(const {b} of rows){
    const id=b.ids[0]
    const log=topics.get(id)??{used:new Set(),shown:new Map()}
    topics.set(id,log)
    const pick=[...log.shown.values()].find(p=>!log.used.has(p.qid))
    const value=pick?.name??null
    const result=nobodyResult(b,0,value)
    assert.ok(nobody.validate({round:b,moves:{answers:[{id,text:value,ms:pick?3000:20000}]},elapsedMs:20000}))
    if(pick){
      assert.equal(result.pick.qid,pick.qid)
      log.used.add(pick.qid)
      previouslyShown++
    }else if(log.shown.size)unseenNeeded++
    for(const option of result.missed)log.shown.set(option.qid,option)
  }
  return {first:topics.size,previouslyShown,unseenNeeded}
}
for(const l of locales){
  const sessions=Array.from({length:12},(_,offset)=>Array.from({length:180},(_,i)=>
    describe('nobody',seedFor(time(i)+offset*301000,i%2,'nobody'),l)))
  const range=xs=>[Math.min(...xs),Math.max(...xs)]
  console.log(l,'daily resets',...[30,180].map(k=>{
    const outcomes=sessions.map(rows=>remember(rows.slice(0,k)))
    return {k,reused:range(outcomes.map(x=>x.reused)),average:range(outcomes.map(x=>x.avg))}
  }))
}
console.log('distinct-answer model 12 topics',collect(histories.nobody),'37 topics',collect(cycle('en',['easy','medium','hard'])))
// Offline feasibility check for a single follow-up. Exclude the whole previous
// submission/recap by canonical id. Check every round-tripping label and a timeout.
for(const l of locales){
  const pool=cycle(l,['easy','medium','hard']).slice(0,37)
  for(const rows of [pool.filter(r=>r.b.difficulty==='easy'),pool]){
    const smallest=[]
    for(const {b} of rows){
      const names=nobodyPanel(b,0).picks.filter(p=>nobodyResult(b,0,p.name)?.pick?.qid===p.qid)
      let min=Infinity
      for(const option of [null,...names]){
        const result=nobodyResult(b,0,option?.name??null)
        const used=new Set([option?.qid,...result.missed.map(x=>x.qid)])
        const free=names.filter(p=>!used.has(p.qid))
        min=Math.min(min,free.length)
        if(free.length)assert.ok(nobody.validate({round:b,moves:{answers:[{id:b.ids[0],text:free[0].name,ms:3000}]},elapsedMs:3000}))
      }
      smallest.push(min)
    }
    assert.ok(Math.min(...smallest)>=6)
    console.log(l,rows.length,'off-board minimum',Math.min(...smallest))
  }
}
console.log('Weekly Nobody',remember(tour.filter(r=>r.game==='nobody')))
console.log('calendar',weeks.length,'weeks',size(weeks.map(w=>sorted(w.games))),'pairs',
  weeks.filter((w,i)=>sorted(w.games)===sorted(weeks[i-4]?.games??[])).length,'same pair four weeks later')
for(const k of [30,180]){
  const rows=histories.top.slice(0,k)
  const turns=rows.map(r=>topTurns(r.b))
  // Ratings after a miss are not available. A left-side policy stops there.
  let reached=0,known=0
  const seen=new Set()
  for(const {b,units} of rows){
    const picks=[]
    for(const [j,t] of topTurns(b).entries()){
      reached++
      if(seen.has(units[j]))known++
      seen.add(units[j])
      picks.push(0)
      if(t.winner!==0)break
    }
    assert.ok(top.validate({round:b,moves:{picks},elapsedMs:picks.length*1000}))
  }
  console.log(k,'Top first/last unique pairs',size(rows.map(r=>r.units[0])),size(rows.map(r=>r.units.at(-1))),
    'left opening win %',rate(turns,t=>t[0].winner===0),'repeated reached pairs (left policy)',ratio(known,reached))
  const perfectTests=histories.perfect.slice(0,k).flatMap(r=>r.b.tests)
  console.log(k,'Perfect unique exact tasks / seen',Object.fromEntries([...new Set(perfectTests.map(t=>t.kind))].map(kind=>{
    const matches=perfectTests.filter(t=>t.kind===kind)
    return [kind,ratio(size(matches.map(t=>JSON.stringify(t))),matches.length)]
  })))
}
console.log('peak RSS MiB',Math.ceil(process.resourceUsage().maxRSS/1024))
