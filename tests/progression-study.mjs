// Synthetic, offline. No human telemetry, deployed service or persisted state.
// node --max-old-space-size=384 --no-warnings tests/progression-study.mjs
import assert from 'node:assert/strict'
import {ids,rng,seedFor,dailySeed,utcDate,clamp} from '../packages/game-core/common.ts'
import {deal,pluginOf,registry} from '../server/registry.ts'
import {createLocal} from '../server/local.ts'
import {init,consumeDaily,reward,earned,collect,heroLevel,rankCosts} from '../packages/game-core/progress.ts'
import {seasonDates,DAY_MS,seasonSku} from '../packages/game-core/seasons.ts'
import {settleSeason,mastery,seasonXP} from '../packages/game-core/achievements.ts'
import {challenges} from '../packages/game-core/mastery.ts'
import {chain} from '../packages/game-core/scale.ts'
import {band,tick,scalePractice,usesScalePractice} from '../packages/game-core/scalePresentation.ts'
import {touchdownPlace,wrap} from '../packages/game-core/touchdown.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {lockpickView,lockpickLetters,lockpickAlphabet} from '../packages/game-core/lockpick.ts'
import {lassoView} from '../packages/game-core/lasso.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {effectiveTests,polygonCentroid} from '../packages/game-core/perfect.ts'
import {nobodyPanel,nobodyResult,snapshotFromHistory} from '../packages/game-core/nobody.ts'
import {createWorld,joinCrew,finishRound,canScout,scout} from '../packages/game-core/world.ts'

const {start,end}=seasonDates(Date.UTC(2027,0,1))
const langs=['en','bs','hr','sr']
const fmt=n=>+n.toFixed(2)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const mean=xs=>fmt(sum(xs)/xs.length)
const pick=(list,r)=>list[Math.floor(r()*list.length)]
const rate=(xs,f)=>fmt(100*xs.filter(f).length/xs.length)
const rawXP=score=>reward(init(),{game:'scale',mode:'endless',day:utcDate(start),score,ms:1,seed:1}).xp
const xp=Array.from({length:101},(_,i)=>rawXP(i))
const level={newcomer:.45,fast:.62,advanced:.95,repeat:.77,calm:.68,returning:.68,steady:.68}
const settings=(game,seed,locale='en',mode='endless',calm=false)=>({
  game,seed,locale,mode,difficulty:mode==='daily'?'medium':'easy',
  variant:calm&&mode==='endless'&&['line','lasso','perfect'].includes(game)?'calm':null
})

function generate(d,online=false,day=utcDate(start),snapshot){
  const reg=registry[d.game]
  const local=usesScalePractice({...d,variant:d.variant??undefined,id:d.game,key:online?'server':undefined})
  const plugin=local?scalePractice:pluginOf(reg,d)
  const round=local?plugin.generate(d.seed,d.difficulty,d.locale,d.mode):
    deal(reg,d,reg.snapshot?snapshot??snapshotFromHistory(d.locale,Date.parse(day),[]):undefined)
  return {round,d,plugin,local}
}

// Model accuracy explicitly using the target. These are parameterized probes,
// not autonomous solvers. The separate low-effort branch never needs the answer
// to choose a move, except to stop where the game ends.
function attempt({round:b,d,local},profile,random,calm=false){
  const q=level[profile]??0,blind=!q,quick=profile==='fast',noise=()=>random()*2-1
  const speed=blind?.35:quick?.5:1
  const timed=(moves,seconds)=>({moves,elapsedMs:Math.round(1000*seconds*speed)})
  switch(d.game){
    case 'top':{
      const picks=[]
      for(const {winner} of topTurns(b)){
        const side=blind?0:random()<.5+.5*q?winner:1-winner
        picks.push(side)
        if(side!==winner)break
      }
      return timed({picks},2*picks.length)
    }
    case 'scale':{
      const x=chain[b.piece],{lo,hi,step}=local||d.scaleRev?band(x.unit):x
      const g=profile==='mid'?Math.sqrt(lo*hi):blind?b.start:x.truth*2**(noise()*1.4*(1-q))
      return timed({guess:local||d.scaleRev?tick(g,lo,hi,step):+clamp(Math.round(g/step)*step,lo,hi).toFixed(3)},blind?3:8)
    }
    case 'line':{
      if(blind)return timed({path:[b.waypoints[0]]},3)
      const path=solveLine(b,1000000)
      assert.ok(path)
      return {moves:{path},elapsedMs:Math.round(b.parTimeMs*(.76+3.3*(1-q))*(quick?.68:1))}
    }
    case 'touchdown':{
      if(blind)return timed(b.start,3)
      const city=touchdownPlace(b),spread=20*(1-q)
      return timed({lat:clamp(city.lat+spread*noise(),-90,90),lon:wrap(city.lon+spread*noise())},10)
    }
    case 'lasso':{
      const pulls=[]
      for(;;){
        const v=lassoView(b,pulls)
        if(v.over)break
        const free=b.groups.filter((_,i)=>!v.bundled.includes(i))
        const g=free[0].members
        if(blind){pulls.push([0,1,2,3].map(i=>i+4*pulls.length));continue}
        const miss=free.length>1&&random()>q
        const near=miss?[...g.slice(0,3),free[1].members[v.mistakes]]:g
        pulls.push([...near])
      }
      return timed({pulls},pulls.length*(blind?4:6+10*(1-q)))
    }
    case 'lockpick':{
      const guesses=[],letters=lockpickAlphabet(d.locale),word=lockpickLetters(b.secrets[0],d.locale)
      for(;;){
        const v=lockpickView(b,guesses)
        if(v.over)break
        const chance=guesses.length?q*.75:q*.08
        guesses.push(v.locks[0].dials.map((x,i)=>x??(blind?letters[0]:random()<chance?word[i]:pick(letters,random))))
      }
      return timed({guesses},guesses.length*5)
    }
    case 'nobody':{
      const answers=b.ids.map((id,i)=>{
        const pool=nobodyPanel(b,i).picks.filter(x=>x.name.length<=64&&nobodyResult(b,i,x.name)?.pick)
        const known=!blind&&random()<q&&pool.length
        const text=known?pool[Math.floor((1-q)*random()*pool.length)].name:null
        return {id,text,ms:calm?0:text?quick?1500:4000:20000}
      })
      return {moves:{answers},elapsedMs:sum(answers.map(x=>x.ms||1000))+answers.length*800}
    }
    case 'perfect':{
      const tests=effectiveTests(b,calm).map(t=>{
        const kind=t.kind,err=1-q
        if(kind==='angle')return {kind,angleDeg:blind?t.startDeg:Math.round(clamp(t.targetDeg+60*err*noise(),1,179))}
        if(kind==='color')return {kind,guess:blind?t.start:{
          h:Math.round((360+t.target.h+100*err*noise())%360),
          s:Math.round(clamp(t.target.s+45*err*noise())),l:Math.round(clamp(t.target.l+35*err*noise(),10,92))}}
        if(kind==='stopwatch')return {kind,stoppedMs:blind?750:Math.round(t.targetMs+2000*noise()*err)}
        if(kind==='slice'){
          const y=blind?.15:clamp(polygonCentroid(t.vertices).y+.2*err*noise(),.02,.98)
          return {kind,a:{x:0,y},b:{x:1,y}}
        }
        return {kind,points:Array.from({length:65},(_,i)=>{
          const angle=(blind?.7:2)*Math.PI*i/64,radius=.27+.09*err*noise()
          return {x:.5+radius*Math.cos(angle),y:.5+radius*Math.sin(angle)}
        })}
      })
      return timed({tests,...(calm?{calm:true}:{})},30)
    }
  }
}

let evaluated=0
function play(d,profile,online=false,day=utcDate(start),snapshot){
  const env=generate(d,online,day,snapshot),{round,plugin}=env
  const random=rng(seedFor('progression-1',d.seed,d.game,d.locale))
  const {moves,elapsedMs}=attempt(env,profile,random,profile==='calm')
  const input={round,moves,elapsedMs}
  const valid=plugin.validate(input)
  if(!valid){
    assert.ok(d.game==='line'&&profile==='low',JSON.stringify({d,profile,moves}))
    return {valid,elapsedMs,moves,round}
  }
  const score=plugin.score(input)
  assert.ok(Number.isInteger(score)&&score>=0&&score<=100)
  assert.equal(plugin.score(input),score)
  const floor=registry[d.game].floor(moves)
  assert.ok(elapsedMs>=floor)
  evaluated++
  return {valid,moves,round,score,elapsedMs,floor}
}
for(const game of ids)for(const profile of ['low',...Object.keys(level)])play(settings(game,123,'sr','endless',profile==='calm'),profile)

// Four slots per active day. Slot 0 is Daily. Each specialist plays its
// own game in all four slots. Never call reward on an incomplete attempt.
const player='traveller'
function runSeason(profile,locale,favorite,tour=false){
  let save=init(locale),cap=0,seconds=0,n=0,withheld=0
  save.settings.calm=profile==='calm'
  const weeks=[]
  for(let day=0;day<28;day++){
    const now=start+day*DAY_MS+3600000,date=utcDate(now)
    const active=profile!=='returning'||day%8<4
    const grant=participation()
    for(let k=0;active&&k<4;k++){
      const visit=tour&&day>=7&&day<12&&k===1
      const game=visit?ids.filter(g=>g!==favorite)[day-7]:favorite??ids[(day+2*k)%8]
      const mode=k?'endless':'daily'
      const seed=k?seedFor('solo',day,k,game):dailySeed(game,date)
      const d=settings(game,seed,locale,mode,save.settings.calm)
      if(!k)save=consumeDaily(save,game,date)
      const result=play(d,profile,false,date)
      assert.ok(result.valid)
      const {score,elapsedMs:ms}=result
      if(k&&!grant(game,score))withheld++
      save=reward(save,{game,mode,day:date,score,ms,seed})
      save=collect(save)
      save.keepsakes=settleSeason(save,{awards:[],start},player,now)
      seconds+=ms/1000;n++
      if(!cap&&mastery(save,undefined,player,now).open)cap=n
    }
    if(day%7===6)weeks.push(mastery(save,undefined,player,now).marks)
  }
  const m=mastery(save,undefined,player,end-1)
  assert.equal(m.xp,save.xp)
  assert.equal(save.scouts,save.rounds)
  assert.equal(save.opened,earned(save))
  const next=settleSeason(save,{awards:[],start:end},player,end)
  assert.equal(next.xp,0)
  assert.equal(seasonXP({keepsakes:next},seasonSku(start)),save.xp)
  const rankUps=sum(Object.values(save.stats).map(s=>rankCosts.filter(cost=>cost>0&&cost<=s.xp).length))
  return {n,withheld,xp:m.xp,hero:heroLevel(save.xp),avg:mean(save.history.map(e=>e.score)),rankUps,cap,
    seconds,scouts:save.scouts,chests:save.opened,marks:m.marks,prestige:m.rank,streak:save.streak,weeks,
    objectives:m.list.filter(x=>x.done).map(x=>x.challenge.kind)}
}
const summary={},specialists={},raw={}
for(const profile of Object.keys(level)){
  const rows=langs.flatMap(l=>profile==='repeat'?ids.map(g=>runSeason(profile,l,g)):[runSeason(profile,l)])
  raw[profile]=rows
  const avg=k=>mean(rows.map(r=>r[k]))
  summary[profile]={withheld:avg('withheld'),n:avg('n'),score:avg('avg'),xp:avg('xp'),scouts:avg('scouts'),chests:avg('chests'),
    min:fmt(avg('seconds')/60),rankUps:avg('rankUps'),streak:avg('streak'),capRound:avg('cap'),
    marks:[0,1,2,3].map(j=>mean(rows.map(r=>r.weeks[j]))).join('/'),prestige:avg('prestige')}
  if(profile==='repeat')for(const [i,g] of ids.entries()){
    const a=rows.filter((_,n)=>n%8===i)
    specialists[g]={score:mean(a.map(r=>r.avg)),xp:mean(a.map(r=>r.xp)),marks:mean(a.map(r=>r.marks)),capPct:rate(a,r=>r.cap>0)}
  }
}
console.log('season',utcDate(start),utcDate(end-1),challenges(start).map(c=>c.kind))
console.table(summary);console.table(specialists)
console.log('completed objectives by profile')
for(const [k,rows] of Object.entries(raw))console.log(k,challenges(start).map(c=>rate(rows,r=>r.objectives.includes(c.kind))).join('/'))

// A flat results/menu allowance prevents tiny individual action times from
// being interpreted as measured throughput. Compare scripted button choices.
const stats={},replay={}
function metrics(rows,overhead=4000){
 const paid=rows.filter(x=>x.valid)
 const total=sum(rows.map(x=>x.elapsedMs+overhead))
 return {mean:paid.length?mean(paid.map(x=>x.score)):null,xpm:fmt(60000*sum(paid.map(x=>xp[x.score]))/total),
   spm:fmt(60000*paid.length/total),zero:rate(rows,x=>x.valid&&x.score===0)}
}
function signature(g,b){
 switch(g){
   case 'top':return [b.sequence,b.sequence.slice(0,2)]
   case 'nobody':return [b.ids,b.ids]
   case 'lockpick':return [b.secrets,b.secrets]
   case 'lasso':return [[b.words,b.groups.map(x=>x.id)],b.groups.map(x=>x.id)]
   case 'touchdown':return [[b.qid,b.start], [b.qid]]
   case 'line':return [[b.walls,b.waypoints],[JSON.stringify([b.walls,b.waypoints])]]
   case 'perfect':return [b.tests,[b.tests.map(x=>x.kind).sort().join('/')]]
   case 'scale':return [[b.piece,b.reference,b.start],[b.piece]]
 }
}
for(const g of ids){
 const rows=[],low=[],daily=[],mid=[],legacy=[],revised=[]
 for(let i=0;i<112;i++){
   const d=settings(g,seedFor('fresh',g,i))
   rows.push(play(d,'steady'));low.push(play(d,'low'))
   const day=utcDate(start+i*DAY_MS)
   daily.push(play(settings(g,dailySeed(g,day),'en','daily'),'steady',false,day))
   if(g==='scale'){
     mid.push(play(d,'mid'))
     legacy.push(play(d,'mid',true))
     revised.push(play({...d,scaleRev:'sight-1'},'mid',true))
   }
 }
 if(g==='scale'){
   assert.deepEqual(mid.map(x=>x.score),revised.map(x=>x.score))
   console.log('Scale geometric midpoint local / legacy ticket / stamped',metrics(mid),metrics(legacy),metrics(revised))
 }
 const a=metrics(rows),b=metrics(low)
 stats[g]={score:a.mean,low:b.mean,lowZero:b.zero,xpm:a.xpm,lowXpm:b.xpm,spm:a.spm,lowSpm:b.spm,
   steady10:metrics(rows,10000).xpm,lowXpm10:metrics(low,10000).xpm,daily:metrics(daily).mean}
 const variety=list=>{
   const deals=new Set(),prompts=new Set(),first=[]
   let repeats=0,previous=new Set()
   for(const [i,{round}] of list.entries()){
     const [deal,items]=signature(g,round)
     deals.add(JSON.stringify(deal))
     if(items.some(x=>previous.has(x)))repeats++
     previous=new Set(items)
     items.forEach(x=>prompts.add(x))
     if([6,27,111].includes(i))first.push(prompts.size)
   }
   return {distinct:deals.size,prompts:first.join('/'),adjacent:repeats}
 }
 const e=variety(rows),d=variety(daily)
 replay[g]={E:e.distinct,Eunits:e.prompts,Eadj:e.adjacent,D:d.distinct,Dunits:d.prompts,Dadj:d.adjacent}
}
console.table(stats);console.table(replay)


// One guest, no shared services. Verify receipts and repeated submissions.
let now=start+3600000
const call=createLocal({now:()=>now,random:rng(321)}).as('00000000-0000-4000-8000-000000000001')
async function receipt(game,mode='endless'){
  const ask={op:'round.start',game,mode,locale:'en',difficulty:'easy'}
  const {ticket:t}=await call(ask)
  assert.ok(t)
  const d={...t,game:t.id,variant:t.variant??null}
  const r=play(d,game==='line'?'steady':'low',true,utcDate(now),t.snapshot)
  const submit={op:'round.finish',key:t.key,moves:r.moves}
  if(r.floor>0)assert.equal((await call(submit)).error,'too_fast')
  now+=r.elapsedMs
  if(game==='line')assert.equal((await call({...submit,moves:play(d,'low',true).moves})).error,'invalid_moves')
  const done=await call(submit)
  assert.equal(done.score,r.score,JSON.stringify(done))
  assert.deepEqual(await call(submit),{...done,repeat:true})
  if(mode==='daily')assert.equal((await call(ask)).error,'daily_used')
  return [r.score,r.floor]
}
await receipt('top','daily')
assert.equal((await call({op:'war.join',crew:0})).me.scouts,0)
const checks={}
for(const [i,g] of ids.entries()){
  checks[g]=await receipt(g)
  assert.equal((await call({op:'war.state'})).me.scouts,i+1)
}
console.log('server score/floor ms, duplicate safe',JSON.stringify(checks))

// Supply vs fog with no territory changes. One solo member spends as soon as possible.
for(const small of [true,false]){
  let w=joinCrew(createWorld(713,small,start),player,0,start)
  const hidden=w.tiles.length-w.crews[0].visible.length
  for(let i=0;i<112;i++){
    const t=start+Math.floor(i/4)*DAY_MS
    w=finishRound(w,player,t)
    const tile=w.tiles.find(x=>canScout(w,player,x.id))
    if(tile)w=scout(w,player,tile.id,t)
  }
  assert.equal(w.players[player].scouts,Math.max(112-hidden,0))
  console.log('map',{small,hidden,unused:w.players[player].scouts,remaining:w.tiles.length-w.crews[0].visible.length})
}

let farm=init(),zeros=0
for(let i=1;i<=540;i++){
  const game='lasso',seed=seedFor('rows',i)
  const {score,elapsedMs:ms}=play(settings(game,seed),'low')
  if(!score)zeros++
  farm=collect(reward(farm,{game,score,ms,seed,day:utcDate(start),mode:'endless'}))
  farm.keepsakes=settleSeason(farm,{awards:[],start},player,start)
  if([36,240,540].includes(i)){
    const m=mastery(farm,undefined,player,start)
    assert.equal(m.xp,farm.xp)
    console.log('rows',i,{zeros,xp:m.xp,gameXP:farm.stats[game].xp,scouts:farm.scouts,chests:farm.opened,history:farm.history.length,marks:m.marks})
  }
}

// Alternative A. Local, fresh, easy Endless only. No evaluation of scores
// or moves when selecting. A stable tie favors the original seed.
for(const game of ['lasso','nobody','lockpick','perfect','scale','touchdown','top']){
  const results=[]
  for(const size of [1,4]){
    const recent=[],seen=new Set(),scores=[]
    let repeated=0,changed=0,adjacent=0
    for(let i=0;i<112;i++){
      const candidates=Array.from({length:size},(_,j)=>{
        const seed=j?seedFor('spare',game,i,j):seedFor('fresh',game,i)
        const d=settings(game,seed)
        const units=signature(game,generate(d).round)[1]
        const overlap=units.filter(x=>recent.flat().includes(x)).length
        return {d,units,overlap,j}
      })
      const {d,units,overlap,j}=candidates.sort((a,b)=>a.overlap-b.overlap)[0]
      scores.push(play(d,'steady').score)
      if(overlap)repeated++
      if(j)changed++
      if(units.some(x=>recent.at(-1)?.includes(x)))adjacent++
      units.forEach(x=>seen.add(x))
      recent.push(units)
      if(recent.length>3)recent.shift()
    }
    results.push({repeated,adjacent,changed,distinct:seen.size,score:mean(scores)})
  }
  assert.equal(results[0].score,stats[game].score)
  console.log('chooser',game,JSON.stringify(results))
}

// Alternative B. Count every fourth low result after three in one game
// on one UTC day for participation only. Scores and game XP untouched.
function participation(){
  const counts=new Map()
  return (g,score)=>{
    if(score>=20)return true
    const n=(counts.get(g)??0)+1
    counts.set(g,n)
    return n<=3||(n-3)%4===0
  }
}
for(const game of ids){
  const pressure={}
  for(const profile of ['newcomer','steady','low']){
    const grant=participation()
    let withheld=0,total=0,paid=0,firstLoss=0
    for(let i=0;i<36;i++){
      const r=play(settings(game,seedFor('fresh',game,i)),profile)
      if(!r.valid)continue
      if(!grant(game,r.score))withheld++
      total+=xp[r.score];paid++
      if(game==='top'&&r.score===0&&r.moves.picks.length===1)firstLoss++
    }
    pressure[profile]={paid,withheld,total,adjusted:total-10*withheld,...(game==='top'?{firstLoss}:{})}
  }
  console.log('participation',game,JSON.stringify(pressure))
}
// Same specialist, replacing five Endless slots during variety week.
assert.equal(challenges(start)[1].kind,'variety')
const tour=langs.flatMap(l=>ids.map(g=>runSeason('repeat',l,g,true)))
for(const [group,rows] of [['specialist',raw.repeat],['tour',tour]]){
  console.log(group,{xp:mean(rows.map(r=>r.xp)),marks:mean(rows.map(r=>r.marks)),
    second:rate(rows,r=>r.prestige>=2),third:rate(rows,r=>r.prestige===3)})
}
console.log('valid replays',evaluated,'peak RSS KiB',process.resourceUsage().maxRSS)
