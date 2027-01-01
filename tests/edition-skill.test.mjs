// The edition skill lab (tools/edition-skill.mjs) on the real registry. Small board counts keep it quick.
// Serial, low memory: node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/edition-skill.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {ids} from '../packages/game-core/common.ts'
import {readyEditions,localScaleSchedule} from '../packages/game-core/currentPlay.ts'
import {revisionOn,SCALE_REVS} from '../packages/game-core/scaleRevision.ts'
import {registry,deal,pluginOf} from '../server/registry.ts'
import {compareTurns} from '../packages/game-core/compareEdition.ts'
import {GAMES,LOCALES,ROUTES,TIERS,MAX_DAILY,dealFor,settle,lab,engineCheck,heapGuard,summary,repeatLift,expectedScore,pieceSpacing}
 from '../tools/edition-skill.mjs'

const RULES={nobody:'discovery-1',lockpick:'words-1',touchdown:'atlas-1',lasso:'links-1',line:'legacy',perfect:'instinct-1',top:'compare-1'}
// Scale follows the preview schedule day by day (currentPlay.ts localScaleSchedule).
const scaleOn=day=>revisionOn(localScaleSchedule,day)
const rulesOf=(game,day)=>game==='scale'?scaleOn(day):RULES[game]
const legacyDeals=()=>JSON.stringify(ids.map(game=>LOCALES.map(locale=>deal(registry[game],
 {game,seed:12345,difficulty:'medium',locale,mode:'war',variant:null}))))
// Every entry field and every plugin method, by reference: a replaced method or a mutated value fails the comparison.
const registryShape=()=>Object.entries(registry).flatMap(([g,e])=>Object.entries(e).flatMap(([k,v])=>
 v&&typeof v==='object'&&!(v instanceof RegExp)?Object.entries(v).map(([m,f])=>[g,k,m,f]):[[g,k,v]]))
const sameShape=(a,b)=>a.length===b.length&&a.every((row,i)=>row.length===b[i].length&&row.every((x,j)=>Object.is(x,b[i][j])))

test('all eight games, every locale and route, deal the current client rules',()=>{
  assert.deepEqual([...GAMES],[...ids])
  assert.deepEqual([...Object.keys(RULES),'scale'].sort(),[...ids].sort())
  for(const day of ['2027-01-01','2027-01-02','2027-01-31','2031-12-31'])assert.ok(SCALE_REVS.includes(scaleOn(day)),day)
  for(const e of readyEditions)assert.ok(Object.values(RULES).includes(e),e)
  for(const game of GAMES)for(const route of Object.keys(ROUTES))for(const locale of LOCALES){
    const d=dealFor(game,route,3,locale)
    assert.equal(d.edition??d.scaleRev??'legacy',rulesOf(game,d.day??'2027-01-31'),`${game}/${route}/${locale}`)
    assert.equal(d.locale,locale)
    const round=deal(registry[game],d)
    assert.ok(pluginOf(registry[game],d).validate,`${game} plugin`)
    if(d.mode==='daily')assert.match(d.day,/^2027-01-04$/)
    if('locale' in round)assert.equal(round.locale,locale)
  }
  assert.throws(()=>dealFor('top','daily-medium',MAX_DAILY,'en'),/Daily boards run out/)
  assert.doesNotThrow(()=>dealFor('top','daily-medium',MAX_DAILY-1,'en'))
  assert.equal(dealFor('top','daily-medium',MAX_DAILY-1,'en').day,'2031-12-31')
})

test('every tier is legal and scored where a client could submit it; refusals are counted apart',()=>{
  const r=lab({boards:6,routes:['endless-easy','daily-medium','war-hard']})
  assert.equal(r.truncated,false)
  assert.deepEqual(r.mismatches,[])
  for(const game of GAMES){
    assert.equal(Object.keys(r.games[game]).length,3*LOCALES.length)
    for(const [cell,v] of Object.entries(r.games[game])){
      // Every board's stamp is counted; a cell lists each rule set it was dealt under.
      const days=Array.from({length:v.boards},(_,i)=>dealFor(game,cell.split('/')[0],i,'en').day??'2027-01-31')
      assert.deepEqual(v.rules.split('+').sort(),[...new Set(days.map(day=>rulesOf(game,day)))].sort(),cell)
      assert.equal(Object.values(v.ruleCounts).reduce((a,b)=>a+b,0),v.boards,cell)
      for(const [tier,t] of Object.entries(v.tiers)){
        // A complete random path can still arrive after the server's deadline.
        const expired=t.refused.expired??0
        if(expired)assert.ok(game==='line'&&tier==='blind-random')
        assert.deepEqual(t.refused,expired?{expired}:{},`${game} ${cell} ${tier}`)
        assert.equal(t.scored.n+t.unfinished+expired,v.boards,`${game} ${cell} ${tier}`)
        if(game!=='line'||tier==='expert')assert.equal(t.unfinished,0,`${game} ${cell} ${tier}`)
      }
      // The answer-aware expert always beats every knowledge-free player on average.
      const blind=Object.entries(v.tiers).filter(([,t])=>t.blind&&t.scored.n).map(([,t])=>t.scored.mean)
      assert.ok(Math.max(...blind,0)<v.tiers.expert.scored.mean,`${game} ${cell}`)
      // Line's repeated buttons never finish a path: no score, so no invented zero.
      if(game==='line')assert.equal(v.repeat.bestRepeat,null)
      else assert.equal(typeof v.repeat.bestRepeatMean,'number')
    }
  }
})

test('players and the report are deterministic and never mutate rounds, legacy deals or the registry',()=>{
  const before=legacyDeals(),shape=registryShape()
  const opts={boards:2,routes:['duel-medium']}
  const a=lab(opts),b=lab(opts)
  for(const r of [a,b]){delete r.ms;r.peakHeapMb=0}
  assert.deepEqual(a,b)
  assert.equal(legacyDeals(),before)
  assert.ok(sameShape(registryShape(),shape))
  // The comparison notices a replaced plugin method.
  const saved=registry.top.editionPlugin
  registry.top.editionPlugin={...saved,score:()=>0}
  try{assert.equal(sameShape(registryShape(),shape),false)}finally{registry.top.editionPlugin=saved}
  assert.ok(sameShape(registryShape(),shape))
  // A dealt round replayed after play is byte-identical, and frozen where the plugin freezes it.
  const d=dealFor('lasso','war-medium',1,'hr'),round=deal(registry.lasso,d),json=JSON.stringify(round)
  for(const def of Object.values(TIERS.lasso))settle(registry.lasso,d,round,def.play(round,'x').moves,60000)
  assert.equal(JSON.stringify(round),json)
  assert.equal(JSON.stringify(deal(registry.lasso,d)),json)
  assert.ok(Object.isFrozen(round))
})

test('settle follows the server order: floor, then validate, then score',()=>{
  const d=dealFor('lockpick','endless-easy',0,'en'),round=deal(registry.lockpick,d)
  const {moves}=TIERS.lockpick.expert.play(round,'k')
  assert.deepEqual(settle(registry.lockpick,d,round,moves,1),{refused:'too_fast'})
  assert.deepEqual(settle(registry.lockpick,d,round,{guesses:'x'},60000),{refused:'invalid_moves'})
  assert.equal(typeof settle(registry.lockpick,d,round,moves,60000).score,'number')
  assert.match(settle(registry.lockpick,{...d,edition:'words-9'},round,moves,60000).refused,/^throws:unknown_edition/)
})

test('independent formulas agree with the plugins on known positions',()=>{
  const t=dealFor('touchdown','war-hard',2,'bs'),tr=deal(registry.touchdown,t)
  for(const def of Object.values(TIERS.touchdown)){
    const a=def.play(tr,'k'),s=settle(registry.touchdown,t,tr,a.moves,a.elapsedMs)
    assert.equal(s.score,expectedScore('touchdown',tr,a.moves,a.elapsedMs))
  }
  const c=dealFor('top','endless-easy',5,'sr'),cr=deal(registry.top,c)
  assert.equal(settle(registry.top,c,cr,{picks:[1-TIERS.top.expert.play(cr).moves.picks[0]]},5000).score,0)
  const s=dealFor('scale','daily-medium',9,'hr'),sr=deal(registry.scale,s)
  assert.equal(settle(registry.scale,s,sr,{guess:sr.start},5000).score,expectedScore('scale',sr,{guess:sr.start},5000))
})

test('scale specimen spacing and Top challenge cards are measured per cell',()=>{
  assert.deepEqual(pieceSpacing([1,2,1,3,3],true),{boards:5,distinct:3,mostRepeated:2,repeats:2,minGap:1,within7Days:2,within30Days:2,nextDay:1})
  assert.deepEqual(pieceSpacing([4],false),{boards:1,distinct:1,mostRepeated:1,repeats:0,minGap:null})
  const r=lab({boards:20,games:['scale','top'],locales:['en'],routes:['daily-medium','endless-easy']})
  const sc=r.games.scale['daily-medium/en'],top=r.games.top['daily-medium/en']
  // The Daily cell crosses the schedule change: day 1 sight-1, days 2-20 ruler-1, split by rule set.
  assert.deepEqual(sc.ruleCounts,Object.fromEntries([...new Set(Array.from({length:20},(_,i)=>scaleOn(dealFor('scale','daily-medium',i,'en').day)))]
    .map(rule=>[rule,Array.from({length:20},(_,i)=>scaleOn(dealFor('scale','daily-medium',i,'en').day)).filter(x=>x===rule).length])))
  assert.ok(Object.keys(sc.ruleCounts).length>1,'the preview schedule changes inside the Daily cell')
  for(const [rule,n] of Object.entries(sc.ruleCounts))for(const tier of Object.keys(TIERS.scale))
    assert.equal(sc.byRules[rule][tier].n,n,rule+' '+tier)
  assert.equal(r.games.scale['endless-easy/en'].byRules,undefined)
  assert.equal(top.byRules,undefined)
  // Specimen spacing recomputed from the deals.
  const pieces=Array.from({length:20},(_,i)=>deal(registry.scale,dealFor('scale','daily-medium',i,'en')).piece)
  assert.deepEqual(sc.pieces,pieceSpacing(pieces,true))
  // Challenge cards recounted independently from compareTurns and each tier's picks.
  const count={defended:0,challenges:0},reach={}
  for(let i=0;i<20;i++){
    const d=dealFor('top','daily-medium',i,'en'),round=deal(registry.top,d),turns=compareTurns(round)
    for(const t of turns)if(t.carry!==null){count.challenges++;if(t.winner===t.carry)count.defended++}
    for(const [tier,def] of Object.entries(TIERS.top)){
      const x=(reach[tier]??={open:[0,0],challenge:[0,0]})
      def.play(round,['top','daily-medium','en',i].join('/')).moves.picks.forEach((p,j)=>{const leg=turns[j].carry===null?x.open:x.challenge;leg[0]++;if(p===turns[j].winner)leg[1]++})
    }
  }
  assert.equal(typeof top.challenge.defendPct,'number')
  assert.equal(top.challenge.defendPct,+(100*count.defended/count.challenges).toFixed(2))
  const pct=([n,k])=>n?+(100*k/n).toFixed(2):null
  for(const [tier,x] of Object.entries(reach))assert.deepEqual(top.challenge.tiers[tier],
    {openPct:pct(x.open),challengePct:pct(x.challenge),challengesPlayed:x.challenge[0]},tier)
  // Keeping the carried card reaches a challenge only after side 0 won, so it plays exactly as always-left.
  assert.deepEqual(top.challenge.tiers['blind-carry'],top.challenge.tiers['blind-left'])
})

test('summaries, repeat lift and the heap guard',()=>{
  assert.deepEqual(summary([]),{n:0})
  assert.deepEqual(summary([0,50,100,100]),{n:4,mean:62.5,p10:0,median:75,p90:100,max:100,atLeast42Pct:75,atLeast80Pct:50,hundredPct:50})
  const defs={a:{blind:true,repeat:true},b:{blind:true,repeat:true},r:{blind:true},expert:{}}
  const tiers={a:{scored:{n:1,mean:10,atLeast42Pct:0}},b:{scored:{n:1,mean:30,atLeast42Pct:20}},r:{scored:{n:1,mean:5}},expert:{scored:{n:1,mean:90}}}
  assert.deepEqual(repeatLift(tiers,defs),{bestRepeat:'b',bestRepeatMean:30,randomMean:5,liftOverRandom:25,expertMean:90,
    repeatShareOfExpertPct:33.33,repeatAtLeast42Pct:20})
  assert.equal(summary([0,100]).median,50)
  assert.equal(summary([1,2,9]).median,2)
  const none={a:{scored:{n:0}},r:{scored:{n:0}},expert:{scored:{n:1,mean:80}}}
  assert.deepEqual(repeatLift(none,{a:{blind:true,repeat:true},r:{blind:true},expert:{}}),{bestRepeat:null,bestRepeatMean:null,
    randomMean:null,liftOverRandom:null,expertMean:80,repeatShareOfExpertPct:null,repeatAtLeast42Pct:null})
  assert.throws(()=>heapGuard(1),/heap guard/)
  assert.ok(heapGuard(4096)>0)
  assert.throws(()=>lab({boards:0}),/1-5000/)
  assert.equal(lab({boards:50,games:['top'],locales:['en'],routes:['endless-easy'],budgetMs:-1}).truncated,true)
})

test('the engine settles issued tickets exactly as the lab replays them, and never rescores',async()=>{
  const r=await engineCheck({perCell:2})
  // Endless and Daily tickets, two per game and locale each.
  assert.equal(r.tickets,2*GAMES.length*LOCALES.length*2)
  assert.deepEqual([...new Set(r.rows.map(x=>x.mode))],['endless','daily'])
  assert.deepEqual(r.disagreements,[])
  assert.equal(r.agree,r.tickets)
  // The engine clock is 2027-02-01.
  for(const row of r.rows.filter(x=>!x.skipped))assert.equal(row.rules,rulesOf(row.game,'2027-02-01'),row.game)
  assert.ok(r.rows.filter(x=>!x.skipped).length>=r.tickets-2)
})

test('ruler-1 Daily boards are bound to their seed; a failed start is recorded, not thrown',async()=>{
  const {rulerScale,sightScale}=await import('../packages/game-core/scaleRevision.ts')
  const {dailySeed}=await import('../packages/game-core/common.ts')
  for(const day of ['2027-01-02','2027-03-01','2031-12-31']){
    const seed=dailySeed('scale',day),round=rulerScale.generate(seed,'medium','en','daily')
    const ok=r=>rulerScale.validate({round:r,moves:{guess:r.start},elapsedMs:5000})
    assert.equal(ok(round),true,day)
    const {seed:_,...seedless}=round
    assert.equal(ok(seedless),false,day+' seedless')
    assert.equal(ok({...round,seed:seed+1}),false,day+' other seed')
    assert.equal(ok(sightScale.generate(seed,'medium','en','daily')),false,day+' sight board')
  }
  // A Daily-mode ruler board outside 2027-31 carries its seed too, and is refused without it.
  const outside=rulerScale.generate(7,'medium','en','daily'),check=r=>rulerScale.validate({round:r,moves:{guess:r.start},elapsedMs:5000})
  assert.equal(outside.seed,7)
  assert.equal(check(outside),true)
  const {seed:_s,...bare}=outside
  assert.equal(check(bare),false)
  // Casual ruler boards stay byte-identical to sight-1 and seedless.
  assert.deepEqual(rulerScale.generate(7,'easy','en','endless'),sightScale.generate(7,'easy','en','endless'))
  const r=await engineCheck({perCell:1,games:['top'],locales:['en'],modes:['endless'],registry:{}})
  assert.equal(r.disagreements.length,1)
  assert.equal(r.rows[0].same,false)
})

test('the engine cross-check compares refusal reasons, not just refusal',async()=>{
  // A validator that throws is an invalid move on the engine and in the lab.
  const boom={...registry,top:{...registry.top,editionPlugin:{...registry.top.editionPlugin,validate:()=>{throw Error('boom')}}}}
  const r=await engineCheck({perCell:1,games:['top'],locales:['en'],modes:['endless'],registry:boom})
  assert.deepEqual([r.rows[0].local.refused,r.rows[0].engine.refused,r.agree],['invalid_moves','invalid_moves',1])
  // A score outside 0..100 is 'server' on both.
  const odd={...registry,top:{...registry.top,editionPlugin:{...registry.top.editionPlugin,score:()=>1.5}}}
  const o=await engineCheck({perCell:1,games:['top'],locales:['en'],modes:['endless'],registry:odd})
  assert.deepEqual([o.rows[0].local.refused,o.rows[0].engine.refused,o.agree],['server','server',1])
  // A refusal for a different reason is a disagreement.
  const slow={...registry,top:{...registry.top,floor:()=>1e12}}
  const s=await engineCheck({perCell:1,games:['top'],locales:['en'],modes:['endless'],registry:slow})
  assert.deepEqual([s.rows[0].local.refused,s.rows[0].engine.refused,s.agree],['too_fast','too_fast',1])
})

test('a valid path after the deadline is expired, and Lasso rejects missing or changed receipts',()=>{
 const d=dealFor('line','daily-medium',7,'bs'),round=deal(registry.line,d)
 const a=TIERS.line['blind-random'].play(round,'line/daily-medium/bs/7')
 assert.equal(a.elapsedMs,972750)
 assert.equal(typeof settle(registry.line,d,round,a.moves,900000).score,'number')
 for(const ms of [900001,a.elapsedMs])assert.deepEqual(settle(registry.line,d,round,a.moves,ms),{refused:'expired'})
 for(const route of ['duel-medium','war-hard']){
  const issued=dealFor('line',route,11,'en'),board=deal(registry.line,issued)
  const exact=TIERS.line.expert.play(board,'known').moves
  assert.equal(typeof settle(registry.line,issued,board,exact,600000).score,'number')
  assert.deepEqual(settle(registry.line,issued,board,exact,600001),{refused:'expired'})
 }
 const t=dealFor('lasso','daily-medium',31,'en'),board=deal(registry.lasso,t)
 const {moves}=TIERS.lasso.expert.play(board,'test')
 assert.equal(settle(registry.lasso,t,board,moves,40000).score,98)
 const nonce=deal(registry.lasso,dealFor('lasso','daily-medium',0,'en'))
 const stale=TIERS.lasso.expert.play(nonce,'test').moves.board
 for(const other of [undefined,stale])assert.deepEqual(settle(registry.lasso,t,board,{...moves,board:other},40000),{refused:'upgrade'})
 assert.deepEqual(settle(registry.lasso,t,board,moves,40000,{lassoBoard:stale}),{refused:'upgrade'})
})

test('empty score distributions preserve tier keys and a failed start records a disagreement',async()=>{
 const blocked={...registry,top:{...registry.top,floor:()=>1e12},scale:{...registry.scale,floor:()=>1e12}}
 const r=lab({boards:3,games:['scale','top'],locales:['en'],routes:['daily-medium'],registry:blocked})
 const sc=r.games.scale['daily-medium/en'],top=r.games.top['daily-medium/en']
 assert.deepEqual(Object.keys(sc.byRules).sort(),['ruler-1','sight-1'])
 for(const row of Object.values(sc.byRules)){
  assert.deepEqual(Object.keys(row).sort(),Object.keys(TIERS.scale).sort())
  assert.ok(Object.values(row).every(x=>x.n===0))
 }
 assert.deepEqual(Object.keys(top.challenge.tiers).sort(),Object.keys(TIERS.top).sort())
 for(const row of Object.values(top.challenge.tiers)){
  assert.equal(row.openPct,null)
  assert.equal(row.challengePct,null)
  assert.equal(row.challengesPlayed,0)
 }
 for(const c of [sc,top])for(const tier of Object.values(c.tiers)){
  assert.deepEqual(tier.refused,{too_fast:3})
  assert.deepEqual(tier.scored,{n:0})
 }
 const e=await engineCheck({perCell:1,games:['top','scale'],locales:['en'],registry:{...registry,top:undefined}})
 assert.equal(e.tickets,4)
 assert.equal(e.disagreements.length,2)
 assert.ok(e.disagreements.every(x=>x.game==='top'))
})
