import test from 'node:test'
import assert from 'node:assert/strict'
import specimens from '../art/benchmarks/sizes.json' with {type:'json'}
import {scoutVolley,startVolley,playVolley,volleyReview,volleyCost} from '../packages/game-core/lastVolley.ts'
import {actions,createSiege,advanceWithBots,applySiege,neighbors,gradeFlash,siegeOutcome,SIEGE_MS,RELOAD_MS} from '../packages/game-core/siege.ts'

const seats = Array.from({length:10},(_,i)=>i)
const bots = seats.slice(1)
const plans = actions.flatMap(a=>actions.map(b=>[a,b]))
const cases = [
  {seed:357, at:54907, hp:[41,37], plan:['heavy'], final:[30,29], table:'LLLWWWLLL'},
  {seed:418, at:54148, hp:[29,25], plan:['shield','light'], final:[19,15], table:'LLLDDDWWW'},
  {seed:1771, at:52500, hp:[31,43], plan:['light','heavy'], final:[29,28], table:'LWLLLLLDL'},
]
const choose = (s,action)=>({type:'choose',seq:s.players[0].seq,action})
const answer = (s,value)=>({type:'answer',seq:s.players[0].seq,value})

function solve(f){
  switch(f.kind){
    case 'scale': return Math.round(100*specimens.find(item=>item.id===f.item).meters)
    case 'nobody': return f.words.findIndex(x=>f.words.indexOf(x)===f.words.lastIndexOf(x))
    case 'touchdown': return f.target
    case 'line': {
      function complete(path){
        if(path.length===9)return path.slice(f.path.length)
        for(let i=0;i<9;i++){
          if(!path.includes(i)&&neighbors(path.at(-1),i)){
            const result=complete([...path,i])
            if(result)return result
          }
        }
      }
      return complete(f.path)
    }
    default: assert.fail('unexpected or timed flash '+f.kind)
  }
}

function value(f,miss){
  const correct=solve(f)
  if(!miss)return correct
  if(f.kind==='scale')return f.cm.find(n=>n!==correct)
  if(f.kind==='nobody')return (correct+1)%f.words.length
  if(f.kind==='touchdown')return correct>50?0:100
  return [correct[1],correct[0],...correct.slice(2)]
}

function run(i,plan,miss=-1){
  let s=startVolley(i)
  for(const [j,a] of plan.entries()){
    if(s.ended)break
    const start=s.at
    s=playVolley(s,choose(s,a))
    if(s.ended){
      assert.ok(start+volleyCost(a)>=SIEGE_MS)
      break
    }
    const {flash,started}=s.players[0].round
    assert.equal(started,start+400)
    const v=value(flash,j===miss)
    assert.equal(gradeFlash(flash,v,volleyCost(a)-400),j!==miss)
    s=playVolley(s,answer(s,v))
    const shot=s.events.findLast(e=>e.seat===0)
    assert.equal(shot.at,start+volleyCost(a))
    if(!s.ended)assert.equal(s.at,shot.at+RELOAD_MS)
  }
  assert.ok(s.ended)
  return s
}

// Independent schedule: continuous nine-bot simulation between moves. Test a
// faster and a slower selection delay without changing the shipped drill.
function direct(i,plan,delay=400,miss=-1){
  const {seed,at}=cases[i]
  let s=advanceWithBots(createSiege(seed,5),seats,at)
  for(const [j,a] of plan.entries()){
    const t=Math.max(s.at,s.players[0].readyAt)+delay
    if(t+1600>=SIEGE_MS)break
    s=advanceWithBots(s,bots,t)
    s=applySiege(s,0,choose(s,a),t)
    const f=s.players[0].round.flash
    const end=t+({light:1600,shield:2100,heavy:3000})[a]
    s=advanceWithBots(s,bots,end)
    if(s.ended)break
    s=applySiege(s,0,answer(s,value(f,j===miss)),end)
  }
  return advanceWithBots(s,bots,SIEGE_MS)
}

for(const [i,c] of cases.entries()){
  test('bot handoff '+c.seed+', nine plans, both sides and same-seed replay',()=>{
    const initial=startVolley(i)
    assert.deepEqual(initial,advanceWithBots(createSiege(c.seed,5),seats,c.at))
    assert.equal(initial.players[0].round,null)
    assert.ok(initial.players[0].readyAt<=initial.at)
    assert.deepEqual(initial.hp,c.hp)
    assert.equal(volleyReview(initial),null)
    const table=plans.map(plan=>{
      const s=run(i,plan)
      assert.deepEqual(s,direct(i,plan))
      const r=volleyReview(s)
      assert.equal(r.index,i)
      assert.equal(s.at,SIEGE_MS)
      assert.equal(r.events[0].id,initial.events.at(-1).id+1,'no truncated branch history')
      assert.deepEqual(r.shots,r.events.filter(e=>e.seat===0))
      const hp=[...c.hp]
      for(const e of r.events)hp[e.target]-=e.damage
      assert.deepEqual(r.hp,hp)
      assert.equal(r.outcome,siegeOutcome(s,0))
      assert.equal(siegeOutcome(s,5),({win:'loss',loss:'win',draw:'draw'})[r.outcome])
      return r.outcome[0].toUpperCase()
    }).join('')
    assert.equal(table,c.table)
    const won=run(i,c.plan)
    assert.deepEqual(won.hp,c.final)
    assert.deepEqual(run(i,c.plan),won)
    assert.deepEqual(startVolley(i),initial)
    console.log(c.seed,table,c.hp,'→',won.hp)
  })
  test('seed '+c.seed+' preserves the winning first action at 300 and 500 ms',()=>{
    for(const delay of [300,500]){
      const winning=plans.filter(plan=>siegeOutcome(direct(i,plan,delay),0)==='win')
      assert.deepEqual([...new Set(winning.map(p=>p[0]))],[c.plan[0]])
    }
  })
  test('seed '+c.seed+' legal misses cost home HP and cannot masquerade as blocks',()=>{
    for(const plan of plans)for(const miss of [0,1]){
      const s=run(i,plan,miss)
      assert.deepEqual(s,direct(i,plan,400,miss))
      const r=volleyReview(s)
      const e=r.shots[miss]
      if(!e){assert.equal(miss,1);continue}
      assert.deepEqual([e.result,e.damage,e.target],['miss',1,0])
      if(miss===0)assert.ok(s.players[0].streak<=1)
    }
  })
}

test('shield credit distinguishes personal, allied and opponent shields',()=>{
  const r=volleyReview(run(1,['shield','light']))
  assert.deepEqual(r.blocks.map(e=>[e.at,e.action,e.target,e.damage]),[[56869,'heavy',0,0]])
  assert.equal(r.shots[0].at,56648)
  assert.equal(r.shots[1].result,'blocked')
  assert.deepEqual(volleyReview(run(1,['shield','light'],0)).blocks,[])
  const allied=volleyReview(run(2,['light','heavy']))
  assert.ok(allied.events.some(e=>e.target===0&&e.result==='blocked'))
  assert.deepEqual(allied.blocks,[])
})

test('late second action never offers a flash or scores an answer',()=>{
  const s=run(2,['heavy','heavy'])
  const r=volleyReview(s)
  assert.equal(r.late,'heavy')
  assert.equal(r.shots.length,1)
  assert.equal(s.at,60000)
  assert.equal(playVolley(s,answer(s,0)),s)
})

test('malformed, wrong-phase, stale and duplicate moves consume no time',()=>{
  const s=startVolley(0),m=choose(s,'light')
  for(const bad of [null,{},answer(s,0),{...m,action:'boost'},{...m,seq:0},{...m,extra:true}])
    assert.equal(playVolley(s,bad),s)
  const f=playVolley(s,m)
  for(const bad of [m,choose(f,'shield'),answer(f,-1),{...answer(f,0),extra:true}])
    assert.equal(playVolley(f,bad),f)
  const v=answer(f,solve(f.players[0].round.flash))
  const next=playVolley(f,v)
  assert.equal(playVolley(next,v),next)
})

test('duplicate cells are malformed, while a nonadjacent permutation is a real miss',()=>{
  const s=startVolley(2)
  const first=playVolley(s,choose(s,'light'))
  const next=playVolley(first,answer(first,solve(first.players[0].round.flash)))
  const line=playVolley(next,choose(next,'heavy'))
  const f=line.players[0].round.flash
  assert.equal(f.kind,'line')
  assert.equal(playVolley(line,answer(line,solve(f).map(()=>0))),line)
  const ended=playVolley(line,answer(line,value(f,true)))
  assert.equal(volleyReview(ended).shots.at(-1).result,'miss')
})

test('unrelated matches and pre-handoff states are not drill inputs',()=>{
  for(const s of [createSiege(357,1),createSiege(357,5),createSiege(5,5)]){
    assert.equal(playVolley(s,choose(s,'light')),s)
    assert.equal(volleyReview(s),null)
  }
})

test('the three opening clues follow the nine bots before any player input',()=>{
  assert.deepEqual(scoutVolley(0),{kind:'score',hp:[30,32]})
  assert.deepEqual(scoutVolley(1),{kind:'threat',time:2721,damage:4})
  assert.deepEqual(scoutVolley(2),{kind:'window',from:2514,to:4217})
  assert.notDeepEqual(scoutVolley(0).hp,startVolley(0).hp)
})
