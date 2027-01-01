import {test} from 'node:test'
import assert from 'node:assert/strict'
import {line,solveLine,extendPathToCell,stepDirection,isOrthogonalNeighbor,hasWall} from '../packages/game-core/line.ts'
import {beginStroke,trackStroke,canRestore,restoreAfterClear} from '../packages/game-core/lineTrail.ts'
import {canCoachLine,lineAdvice,LINE_SEARCH_LIMIT,strokeCells,strokeRecovery} from '../packages/game-core/lineCoach.ts'

const base={id:'line',mode:'endless'}
const easy=line.generate(25,'easy')
const solved=solveLine(easy)
const valid=(round,path)=>line.validate({round,moves:{path},elapsedMs:42000})
const point=i=>({x:i%5+.5,y:Math.floor(i/5)+.5})

test('assistance requires an ordinary local ticket',()=>{
  assert.ok(canCoachLine(base))
  for(const patch of [{id:'scale'},{key:''},{duel:'match'},{kind:'daily'},{visit:true},{challenge:true},
    {target:0},{archive:true},{hex:0},{issuedAt:0},{expiresAt:0},{snapshot:{}},{day:'2027-01-01'},{incompatible:true}]){
    assert.equal(canCoachLine({...base,...patch}),false)
  }
  for(const mode of ['daily','duel','war']){
    assert.equal(canCoachLine({...base,mode}),false)
    assert.equal(lineAdvice({...easy,mode},[18]),null)
  }
})

test('bounded search respects the player’s own alternate solution',()=>{
  const round=line.generate(4,'easy')
  const reference=solveLine(round)
  const path=[8,13]
  assert.notEqual(reference[1],path[1])
  while(path.length<25){
    const hint=lineAdvice(round,path)
    assert.equal(hint.keep,path.length)
    const res=extendPathToCell(round,path,hint.next)
    assert.equal(res.action,'advance')
    assert.deepEqual(res.added,[hint.next])
    path.push(hint.next)
  }
  assert.ok(valid(round,path))
  assert.ok(valid(round,reference))
  assert.equal(lineAdvice(round,path),null)
  assert.equal(lineAdvice(round,[8],1),null)
  for(const bad of [[],[18,13],[18,18],[18,19,24,23,22,21,16],[18,0],[18,NaN]]){
    assert.equal(lineAdvice(easy,bad),null)
  }
})

test('exhaustive small-board oracle checks longest match even after a legal dead end',()=>{
  const round={...easy,rows:3,cols:4,walls:[],waypoints:[0,4,11]}
  const solutions=[],prefixes=[]
  function visit(path){
    if(path.length===12){
      if(valid(round,path))solutions.push(path)
      return
    }
    prefixes.push(path)
    for(const [dr,dc] of [[0,1],[1,0],[0,-1],[-1,0]]){
      const move=stepDirection(round,path,dr,dc)
      if(move.action==='advance')visit(move.path)
    }
  }
  visit([0])
  assert.ok(solutions.length>1)
  let rewound=0
  for(const path of prefixes){
    const advice=lineAdvice(round,path)
    let keep=path.length
    const matches=p=>solutions.some(s=>p.every((c,i)=>s[i]===c))
    while(!matches(path.slice(0,keep)))keep--
    assert.equal(advice.keep,keep)
    assert.ok(matches([...path.slice(0,keep),advice.next]))
    if(keep<path.length)rewound++
  }
  assert.ok(rewound>0)
})

test('rewind offers a one-step restore, budget exhaustion leaves input intact',()=>{
  const path=[...solved.slice(0,9),11]
  const snapshot=path.slice()
  assert.equal(lineAdvice(easy,path,5),null)
  const hint=lineAdvice(easy,path)
  assert.equal(hint.keep,9)
  assert.equal(hint.next,5)
  const cut=path.slice(0,hint.keep)
  const offer=restoreAfterClear(path,cut,1)
  assert.ok(canRestore(offer,cut))
  assert.deepEqual(offer.line,snapshot)
  assert.deepEqual(path,snapshot)
  assert.ok(!canRestore(offer,[...cut,hint.next]))
})

test('coalesced moves follow the crossed edges, stop at walls and ignore jitter',()=>{
  assert.deepEqual(strokeCells(easy,18,null,point(23)),[23])
  assert.deepEqual(strokeCells(easy,24,point(24),point(20)),[23,22,21,20])
  assert.deepEqual(strokeCells(easy,20,point(20),point(0)),[15,10,5,0])
  assert.deepEqual(strokeCells(easy,18,point(18),point(24)),[])
  assert.deepEqual(strokeCells(easy,18,point(18),{x:4.04,y:3.5}),[])
  assert.deepEqual(strokeCells(easy,18,{x:4.04,y:3.5},{x:4.05,y:3.5}),[])
  assert.deepEqual(strokeCells(easy,18,{x:4.05,y:3.5},point(19)),[19])
  for(const x of [NaN,Infinity,-1,6])assert.deepEqual(strokeCells(easy,18,point(18),{x,y:3}),[])
  const cells=strokeCells(easy,18,point(18),point(3))
  assert.deepEqual(cells,[13,8,3])
  assert.equal(extendPathToCell(easy,[18],cells[0]).blockedReason,'wall')
  assert.deepEqual(strokeCells(easy,18,point(3),point(4)),[])
})

test('interrupted strokes keep accepted moves and offer even a short cut back',()=>{
  const before=solved.slice(0,5),peak=solved.slice(0,7),cut=peak.slice(0,-1)
  const stroke=trackStroke(beginStroke(before),peak)
  assert.equal(strokeRecovery(stroke,peak,true),null)
  assert.equal(strokeRecovery(stroke,cut,false),null)
  const recovery=strokeRecovery(stroke,cut,true)
  assert.deepEqual(recovery.line,peak)
  assert.equal(recovery.restored,1)
  assert.ok(canRestore(recovery,cut))
})

test('seeded structural sample, real validation and bounded hint coverage',t=>{
  for(const d of ['easy','medium','hard']){
    let maxNodes=0,turns=0,forks=0,openings=0,alternates=0
    for(let seed=0;seed<256;seed++){
      const r=line.generate(seed,d,['en','bs','hr','sr'][seed%4])
      const solution=solveLine(r)
      assert.ok(valid(r,solution))
      const hint=lineAdvice(r,[solution[0]])
      if(hint){
        openings++
        if(hint.next!==solution[1])alternates++
        maxNodes=Math.max(maxNodes,hint.nodes)
      }
      for(let i=1;i<solution.length;i++){
        const u=solution[i-1],v=solution[i]
        const p=c=>({x:c%r.cols+.5,y:Math.floor(c/r.cols)+.5})
        assert.deepEqual(strokeCells(r,u,p(u),p(v)),[v])
        if(i>1 && v-u!==u-solution[i-2])turns++
        const options=[u+1,u-1,u+r.cols,u-r.cols].filter(c=>isOrthogonalNeighbor(r.cols,r.rows,u,c)&&
          !hasWall(r,u,c)&&!solution.slice(0,i).includes(c))
        if(options.length>1)forks++
      }
      const length=1+seed%(solution.length-1)
      const result=lineAdvice(r,solution.slice(0,length))
      assert.equal(result.keep,length)
      assert.ok(result.nodes<=LINE_SEARCH_LIMIT)
    }
    t.diagnostic(JSON.stringify({d,openings,alternates,maxNodes,turns:turns/256,forks:forks/256}))
    assert.equal(openings,256)
    assert.ok(maxNodes<=LINE_SEARCH_LIMIT)
  }
})
