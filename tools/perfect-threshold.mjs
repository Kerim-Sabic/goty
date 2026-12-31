// Can the same five gestures clear a target without looking at the five tasks?
// Fit gestures to full boards, then measure once on a disjoint set.
// Usage: node tools/perfect-threshold.mjs [training boards] [held-out boards] [output.json]
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {points,rng,seedFor} from '../packages/game-core/common.ts'
import {generate,evaluateTest} from '../packages/game-core/perfect.ts'
import {generatePrecision,precisionScore,precisionTargets,precisionEvaluation} from '../packages/game-core/precision.ts'
import {FIXED,offOf,scoreTest,shown,variantOf,honest} from './perfect-study.mjs'

// Use an independent stream for this experiment. Never re-deal a held-out seed from training.
function sample(n,difficulty,calm,group,used) {
  const rows = []
  for(let i=0;rows.length<n;i++) {
    const seed = seedFor('perfect-threshold',difficulty,calm?'calm':'standard',group,i) >>> 0
    if(!seed || used.has(seed)) continue
    used.add(seed)
    const trial = difficulty === 'practice' ? generatePrecision(seed,calm) : null
    const round = trial?.source ?? generate(seed,difficulty,'en','endless',calm?'calm':undefined)
    const v = trial ? precisionTargets(seed) : variantOf(round)
    const tasks = trial?.tests ?? round.tests.map(t=>shown(t,v,'strict'))
    const jobs = tasks.map(t=>({t,off:offOf(round,t)}))
    rows.push({round,v,jobs,practice:!!trial})
  }
  return rows
}
function mark({round,v,practice},{t,off},id) {
  const m=FIXED[t.kind][id??0](t,off)
  return practice ? precisionEvaluation(t,m).score : scoreTest('strict',round,v,t,m)
}
const rate = (count,n)=>Math.round(count/n*10000)/100
function run(rows,policy,sd,live=false) {
  let sum=0,over=0,high=0
  for(const row of rows){
    const random=rng(seedFor('craft-noise',row.round.seed))
    const values=row.jobs.map((j,i)=>{
      if(live){
        const t=row.round.tests[i]
        const gesture=honest(sd,'live')[t.kind](t,j.off,row.v,random)
        return evaluateTest(t,gesture,row.round.difficulty).score
      }
      if(policy)return mark(row,j,policy[j.t.kind])
      const m=honest(sd,'strict')[j.t.kind](j.t,j.off,row.v,random)
      return row.practice ? precisionEvaluation(j.t,m).score : scoreTest('strict',row.round,row.v,j.t,m)
    })
    const value=!live && row.practice ? precisionScore(...values) : points(values.reduce((a,b)=>a+b)/3)
    sum+=value
    over+=Number(value>42)
    high+=Number(value>=80)
  }
  return {over42:rate(over,rows.length),at80:rate(high,rows.length),mean:Math.round(sum*100/rows.length)/100}
}

// A sparse training matrix indexed by task. A task appears at most once in a board.
function train(rows) {
  const matrix={}
  for(const [i,row] of rows.entries()) for(const j of row.jobs){
    const items=matrix[j.t.kind]??=[]
    items.push({i,row,j})
  }
  for(const [kind,items] of Object.entries(matrix)){
    const moves=FIXED[kind].map((_,id)=>{
      const values=Uint8Array.from(items,({row,j})=>mark(row,j,id))
      return {values,total:values.reduce((a,b)=>a+b)}
    })
    matrix[kind]={idx:Uint32Array.from(items,({i})=>i),moves}
  }
  return matrix
}
const maxIndex=a=>a.reduce((best,x,i)=>x>a[best]?i:best,0)
// Optimise exact threshold crossings on training boards, breaking ties by total points.
// This searches a finite set and can end at a local optimum. It is a lower bound.
function fit(matrix,count,goal,initial,attempts,practice) {
  const kinds=Object.keys(matrix)
  let top=-1, best=initial
  const random=rng(seedFor('perfect-threshold-restarts',goal))
  for(let rep=0;rep<attempts;rep++){
    const policy={...initial},sums=new Uint16Array(count)
    function change(k,id,sign) {
      const {idx,moves}=matrix[k],v=moves[id].values
      for(let i=0;i<idx.length;i++) sums[idx[i]]+=sign*v[i]
    }
    for(const k of kinds){
      if(rep) policy[k]=Math.floor(random()*matrix[k].moves.length)
      change(k,policy[k],1)
    }
    function minimum(skip) {
      const mins=new Uint8Array(count).fill(100)
      for(const k of kinds)if(k!==skip){
        const {idx,moves}=matrix[k],a=moves[policy[k]].values
        for(let i=0;i<idx.length;i++) mins[idx[i]]=Math.min(mins[idx[i]],a[i])
      }
      return mins
    }
    for(let pass=0;pass<10;pass++){
      let changed=false
      for(const k of kinds){
        change(k,policy[k],-1)
        const {idx,moves}=matrix[k]
        // With two other marks totalling S and the lower mark L, the new
        // mark x must satisfy S + x + min(L,x) >= goal in practice.
        const low=practice ? minimum(k) : null
        const bars=Int16Array.from(idx,i=>{
          const d=goal-sums[i]
          return low ? Math.max(Math.ceil(d/2),d-low[i]) : d
        })
        const wins=moves.map(({values,total})=>{
          let n=0
          for(let i=0;i<bars.length;i++) n+=Number(values[i]>=bars[i])
          return n*(count*100+1)+total
        })
        const id=maxIndex(wins)
        if(policy[k]!==id)changed=true
        policy[k]=id
        change(k,id,1)
      }
      if(!changed)break
    }
    const low=practice?minimum():null
    const result=sums.reduce((s,x,i)=>s+Number(x+(low?low[i]:0)>=goal),0)
    if(result>top){top=result;best=policy}
  }
  return best
}
export function threshold(difficulty,calm,n=1200,test=10000,restarts=6) {
  if(!['easy','medium','hard','practice'].includes(difficulty)||typeof calm!=='boolean'||![n,test,restarts].every(x=>Number.isSafeInteger(x)&&x>0))throw new RangeError('scenario')
  const used=new Set(), data=sample(n,difficulty,calm,'train',used)
  const matrix=train(data)
  const average=Object.fromEntries(Object.entries(matrix).map(([k,{moves}])=>[k,maxIndex(moves.map(m=>m.total))]))
  // Rounding the average means 128/3 clears 42 and 239/3 reaches 80.
  const practice=difficulty==='practice'
  const gate=fit(matrix,n,practice?170:128,average,restarts,practice)
  const high=fit(matrix,n,practice?318:239,average,restarts,practice)
  const held=sample(test,difficulty,calm,'test',used)
  const original={noisy:run(held,null,1,true),skilled:run(held,null,.5,true),rough:run(held,null,1.5,true)}
  return {difficulty,calm,n,test,restarts,original,
    noisy:run(held,null,1),skilled:run(held,null,.5),rough:run(held,null,1.5),
    policies:Object.fromEntries(Object.entries({average,gate,high}).map(([name,p])=>[name,{p,train:run(data,p),held:run(held,p)}]))}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const out=[]
  for(const difficulty of process.argv.includes('--practice')?['practice']:['medium','hard','easy','practice'])for(const calm of [false,true]){
    const r=threshold(difficulty,calm,Number(process.argv[2]??1200),Number(process.argv[3]??10000))
    out.push(r)
    console.log(difficulty,calm,...Object.entries(r.policies).map(([k,v])=>k+' '+v.held.over42+'/'+v.held.at80))
  }
  if(process.argv[4] && !process.argv[4].startsWith('--'))writeFileSync(process.argv[4],JSON.stringify(out,null,2)+'\n')
}
