// Actual Daily generator, validator, history and store across an edition change.
import assert from 'node:assert/strict'
import test from 'node:test'
import {createEngine} from '../server/engine.ts'
import {memoryStore} from '../server/store.ts'
import {openSql,u} from '../server/testkit.mjs'
import {registry,deal,pluginOf} from '../server/registry.ts'
import {dailySeed,rng,utcDate} from '../packages/game-core/common.ts'
import {dealNobody,nobody,nobodyPanel,nobodyResult,almanacQuestions,ALMANAC_VERSION} from '../packages/game-core/nobody.ts'
import {readDailySchedule} from '../packages/game-core/dailyRevision.ts'
import {archiveRound} from '../packages/game-core/plus.ts'
import {init,consumeDaily,reward} from '../packages/game-core/progress.ts'
import cards from '../content/nobody/almanac/cards.json' with {type:'json'}

const rev='almanac-1'
const schedule=readDailySchedule({DAILY_REV_SCHEDULE:rev+'@2027-01-01/2032-01-01'})
const day='2027-01-02',stamp={game:'nobody',seed:dailySeed('nobody',day),mode:'daily',difficulty:'medium',locale:'en',day,dailyRev:rev}
const iso=d=>Date.parse(d+'T00:00:00Z')
const start={op:'round.start',game:'nobody',mode:'daily',locale:'en',supports:{daily:[rev]}}
const movesFor=round=>({answers:round.ids.map((id,i)=>({id,ms:850,text:nobodyPanel(round,i).picks[i].name}))})

test('real registry rejects mixed editions, other games and out-of-window boards',()=>{
 const entry=registry.nobody,r=deal(entry,stamp)
 const moves=movesFor(r)
 assert.equal(r.version,ALMANAC_VERSION)
 assert.deepEqual(r.ids,['si_base_units','rainbow_colours','japan','chess_pieces','greek_letters'])
 assert.equal(nobody.validate({round:r,moves,elapsedMs:6000}),true)
 for(const edit of [{dailyRev:'future'},{day:'2027-01-01'},{seed:0},{kind:'war'},{mode:'endless'},
  {game:'lasso'},{locale:'wrong'},{variant:'calm'},{difficulty:'hard'},{scaleRev:'sight-1'},
  {day:'2032-01-01',seed:dailySeed('nobody','2032-01-01')}]){
   assert.throws(()=>deal(entry,{...stamp,...edit}),RangeError)
 }
 for(const game of ['scale','top','lasso','perfect','lockpick','line','touchdown']){
  assert.throws(()=>deal(registry[game],{...stamp,game}),RangeError)
  assert.throws(()=>pluginOf(registry[game],{...stamp,game}),RangeError)
 }
 for(const wrong of [{locale:'en',counts:{},cutoffMs:iso(day)+1},{locale:'bs',counts:{},cutoffMs:iso(day)},
   {locale:'en',counts:{si_base_units:{Q2:4}},cutoffMs:iso(day)}])
  assert.throws(()=>deal(entry,stamp,wrong),RangeError)
 const old=nobody.generate(stamp.seed,'medium','en','daily')
 assert.deepEqual(deal(entry,{...stamp,dailyRev:null}),old)
 for(const bad of [{...r,version:old.version},{...r,ids:old.ids},old,{...r,ids:r.ids.slice().reverse()}]){
  assert.equal(nobody.validate({round:bad,moves,elapsedMs:6000}),false)
 }
})

test('no traffic values are presented as observations from players',()=>{
 for(const c of cards)for(const lang of ['en','bs','hr','sr']){
  let at=iso('2027-01-01')
  while(!almanacQuestions(utcDate(at)).includes(c.id))at+=86400000
  const date=utcDate(at)
  const r=dealNobody({...stamp,locale:lang,day:date,seed:dailySeed('nobody',date)})
  const i=r.ids.indexOf(c.id)
  assert.equal(nobodyPanel(r,i).sample,0)
  for(const a of c.answers){
   const result=nobodyResult(r,i,a[lang])
   assert.equal(result.pick.qid,a.qid)
   assert.equal(result.sample,0)
   assert.ok(Number.isFinite(a.prior[lang])&&a.prior[lang]>=0&&a.prior[lang]<=1)
   assert.equal(result.pick.hands,Math.round(100*a.prior[lang]))
   assert.equal(result.score,100-result.pick.hands)
   assert.equal(new Set([a.qid,...result.missed.map(x=>x.qid)]).size,6)
  }
 }
})

const sql=await openSql()
test.after(()=>sql.close?.())
for(const db of [false,true])test((db?'PostgreSQL':'memory')+' issues before UTC midnight, finishes on a restarted host, restores once',{skip:db&&sql.skip},async()=>{
 const store=db?(await sql.fresh()).store:memoryStore()
 let now=iso(day)+86400000-2700
 const engine=active=>createEngine({store,now:()=>now,random:rng(active?37:38),dailySchedule:active?schedule:[]})
 const host=engine(true),rolledBack=engine(false)
 const old=(await host.handle(u.ann,{...start,supports:undefined})).body
 assert.equal(old.error,'upgrade')
 assert.deepEqual(await store.dailies(u.ann,day),[])
 const t=(await host.handle(u.ann,start)).body.ticket
 assert.equal(t.dailyRev,rev)
 assert.equal(t.snapshot.cutoffMs,iso(day))
 assert.equal((await store.ticket(t.key)).dailyRev,rev)
 assert.equal((await rolledBack.handle(u.ann,{...start,supports:undefined})).body.error,'upgrade')
 const r=dealNobody(t,t.snapshot),moves=movesFor(r)
 const legacy=nobody.generate(t.seed,t.difficulty,t.locale,t.mode)
 now+=6000
 const finish={op:'round.finish',key:t.key,moves}
 const stale=await rolledBack.handle(u.ann,{...finish,moves:movesFor(legacy)})
 assert.equal(stale.body.error,'invalid_moves')
 assert.equal((await store.ticket(t.key)).settledAt,null)
 const result=(await rolledBack.handle(u.ann,finish)).body
 assert.equal(result.ok,true,JSON.stringify(result))
 assert.equal(result.daily.day,day)
 assert.equal(result.score,nobody.score({round:r,moves,elapsedMs:result.elapsedMs}))
 const repeat=(await host.handle(u.ann,finish)).body
 assert.equal(repeat.repeat,true)
 assert.equal(repeat.score,result.score)
 const after=await store.counts('en',iso('2027-01-04'))
 for(const [i,id] of r.ids.entries())assert.deepEqual(after[id],{[nobodyPanel(r,i).picks[i].qid]:1})
 const saved=reward(consumeDaily(init(),'nobody',day),{game:'nobody',mode:'daily',seed:t.seed,score:result.score,ms:result.elapsedMs,day,dailyRev:t.dailyRev})
 const replay=archiveRound({...saved,owned:['plus-year']},'nobody',day,iso('2027-01-04'))
 assert.equal(replay.dailyRev,rev)
 assert.deepEqual(dealNobody(replay).ids,r.ids)
 // A subsequent board may count those answers, without rewriting the original snapshot.
 const date=Array.from({length:45},(_,i)=>utcDate(iso('2027-01-04')+86400000*i)).find(d=>almanacQuestions(d).includes('si_base_units'))
 assert.ok(date)
 now=iso(date)+4000
 const t2=(await host.handle(u.bob,start)).body.ticket
 const next=dealNobody(t2,t2.snapshot)
 assert.equal(nobodyPanel(next,next.ids.indexOf('si_base_units')).sample,1)
 assert.equal(nobodyPanel(r,0).sample,0)
})
