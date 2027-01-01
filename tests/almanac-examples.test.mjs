import test from 'node:test'
import assert from 'node:assert/strict'
import {almanacExamples} from '../packages/game-core/almanacExamples.ts'
import {dailySeed,utcDate} from '../packages/game-core/common.ts'
import {dealNobody,nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'

const locales=['en','bs','hr','sr']
const ids=items=>items.map(p=>p.qid)
const deal=(day,locale,snapshot)=>dealNobody({day,locale,mode:'daily',difficulty:'medium',
  dailyRev:'almanac-1',seed:dailySeed('nobody',day)},snapshot)
const day='2028-02-29'

test('only the submitted QID can displace a draw, even on ties and short panels',()=>{
 for(const n of [0,1,4,5,6,7,8,9,10,11,12,19,235]){
  const panel=Object.freeze(Array.from({length:n},(_,i)=>Object.freeze({
   qid:'Q'+(i+1),name:'Answer '+i,hands:Math.floor(i/3)
  })))
  const draw=pick=>almanacExamples(day,'fixture',panel,pick)
  const original=draw(null)
  for(const pick of [null,...panel]){
   const list=draw(pick&&{...pick})
   assert.equal(list.length,Math.min(5,n-Number(!!pick)))
   assert.equal(new Set(ids(list)).size,list.length)
   assert.ok(!list.includes(pick))
   assert.ok(original.every(a=>a===pick||list.includes(a)))
   assert.ok(list.every((a,i)=>panel.includes(a)&&(!i||list[i-1].hands<=a.hands)))
   if(n>=10)assert.deepEqual(list.map(a=>Math.floor(5*panel.indexOf(a)/n)),[0,1,2,3,4])
   // Localized labels alone cannot change the draw.
   const translated=panel.map(a=>({...a,name:'Одговор '+a.qid}))
   assert.deepEqual(ids(almanacExamples(day,'fixture',translated,pick)),ids(list))
  }
  assert.deepEqual(draw(null),original)
 }
})

test('stamped leap day, pass, accepted answers and frozen estimates survive replay',()=>{
 const r=deal(day,'en')
 const expected={
  constellations:['Q10508','Q10515','Q10521','Q10580','Q8918'],
  si_base_units:['Q25272','Q11570','Q41509','Q11574','Q11579']
 }
 for(const [id,qids] of Object.entries(expected)){
  const i=r.ids.indexOf(id)
  assert.deepEqual(ids(nobodyResult(r,i,null).missed),qids)
 }
 for(const locale of locales){
  const initial=deal(day,locale)
  const id=initial.ids[0],first=nobodyPanel(initial,0).picks[0]
  const snapshot={locale,cutoffMs:Date.parse(day+'T00:00:00Z'),counts:{[id]:{[first.qid]:400}}}
  const round=deal(day,locale,snapshot)
  const {picks,sample}=nobodyPanel(round,0)
  assert.equal(sample,400)
  assert.ok(picks.find(p=>p.qid===first.qid).hands>first.hands)
  for(const pick of [null,...picks]){
   const result=nobodyResult(round,0,pick?.name??null)
   assert.equal(result.sample,sample)
   assert.equal(result.pick,pick)
   assert.equal(result.score,pick?100-pick.hands:0)
   assert.deepEqual(result.missed,almanacExamples(day,id,picks,pick))
   assert.ok(result.missed.every(a=>a!==pick&&picks.includes(a)))
   assert.deepEqual(nobodyResult(JSON.parse(JSON.stringify(round)),0,pick?.name??null),result)
  }
 }
})

test('legacy Daily, Endless, duel and war still show the first five alternatives',()=>{
 for(const mode of ['daily','endless','duel','war'])for(const locale of locales){
  const round=nobody.generate(25,'medium',locale,mode)
  round.ids.forEach((_,i)=>{
   const {picks}=nobodyPanel(round,i)
   for(const pick of [null,picks[0],picks.at(-1)]){
    assert.deepEqual(nobodyResult(round,i,pick?.name??null).missed,picks.filter(p=>p!==pick).slice(0,5))
   }
  })
 }
})

// Keep the submitted answer constant to isolate the display effect. Separately,
// a perfect-memory bot retains the best of its own answer and the five shown.
function measure(locale){
 const seen=new Set(),previous=new Map(),bank=new Set()
 const bots=Array.from({length:4},(_,i)=>({warm:i>=2,varied:i%2===1,best:new Map(),score:0,hits:0}))
 let changed=0,returns=0,minimum=0,fresh=0,identical=0,chess=0
 for(let d=0;d<730;d++){
  const round=deal(utcDate(Date.UTC(2030,0,1+d)),locale)
  const measured=d>=365
  const panels=round.ids.map((id,i)=>{
   const {picks}=nobodyPanel(round,i)
   const median=picks[Math.floor(picks.length/2)]
   if(measured){
    const list=nobodyResult(round,i,median.name).missed
    assert.equal(new Set(ids(list)).size,5)
    assert.ok(list.every(a=>a!==median&&picks.includes(a)))
    const keys=list.map(a=>id+'/'+a.qid)
    const last=previous.get(id)
    if(last){
     returns++
     const count=keys.filter(k=>!last.includes(k)).length
     changed+=count
     if(!count){identical++;if(id==='chess_pieces')chess++}
     if(keys.some(k=>!seen.has(k)))fresh++
    }
    if(list[0].hands===picks[0].hands)minimum++
    previous.set(id,keys)
    for(const key of keys)seen.add(key)
    for(const a of picks.filter(p=>p!==median).slice(0,5))bank.add(id+'/'+a.qid)
   }
   return {id,picks,median}
  })
  for(const bot of bots){
   if(!measured&&!bot.warm)continue
   let sum=0
   const answers=panels.map(({id,picks,median},i)=>{
    const qid=bot.best.get(id)
    const pick=qid?picks.find(a=>a.qid===qid):median
    const result=nobodyResult(round,i,pick.name)
    assert.equal(result.score,100-pick.hands)
    const example=bot.varied?result.missed[0]:picks.find(a=>a!==pick)
    bot.best.set(id,pick.hands<=example.hands?pick.qid:example.qid)
    if(measured&&pick.hands===picks[0].hands)bot.hits++
    sum+=result.score
    return {id,text:pick.name,ms:1000}
   })
   if(measured){
    const score=nobody.score({round,moves:{answers},elapsedMs:5000})
    assert.equal(score,Math.round(sum/5))
    bot.score+=score
   }
  }
 }
 return {locale,baseline:bank.size,unique:seen.size,changed,returns,fresh,minimum,identical,chess,
  means:bots.map(b=>+(b.score/365).toFixed(2)),optimal:bots.map(b=>b.hits)}
}

test('2031 UTC stamped Daily, 365 days per language with and without 2030 memory',()=>{
 for(const locale of locales){
  const m=measure(locale)
  console.log(JSON.stringify(m))
  assert.equal(m.baseline,220)
  assert.equal(m.returns,1781)
  assert.ok(m.unique>9*m.baseline)
  assert.ok(m.changed>3.5*m.returns)
  assert.ok(m.fresh>750)
  assert.ok(m.minimum>0&&m.minimum<1825/3)
  assert.ok(m.chess>0&&m.chess<=m.identical)
  assert.ok(m.optimal[1]<m.optimal[0])
 }
})
