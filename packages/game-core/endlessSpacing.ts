import {rng,type GameId,type Locale} from './common.ts'
import {lasso} from './lasso.ts'
import {perfect} from './perfect.ts'

type Board={seed:number,units:string[]}
type Lane={recent:Board[],queue:Board[]}

// Minimize overlapping categories or repeated craft sets at distances 1, 2, 3.
// Enumerate only 4! orders. Identity is first and wins equal-cost ties.
function arrange(recent:Board[],batch:Board[]){
  const all=[...recent,...batch]
  const shared=all.map(a=>all.map(b=>a.units.filter(id=>b.units.includes(id)).length))
  const path=recent.map((_,i)=>i)
  let best=Infinity,order:number[]=[]
  function visit(cost:number){
    if(cost>=best)return
    const n=path.length
    if(n===all.length){
      best=cost
      order=path.slice(recent.length)
      return
    }
    for(let i=recent.length;i<all.length;i++){
      if(path.includes(i))continue
      let next=cost
      for(let gap=1;gap<=Math.min(n,3);gap++)next+=shared[i][path[n-gap]]*(1<<(3-gap))
      path.push(i)
      visit(next)
      path.pop()
    }
  }
  visit(0)
  return order.map(i=>all[i])
}

/** One instance per mounted game, invoked only by a fresh local Play launch.
 * Never use on an issued or saved ticket. Only the returned seed goes on the ticket. */
export function createEndlessSpacing(){
  const lanes=new Map<string,Lane>()
  return (game:GameId,locale:Locale,seed:number,variant?:string):number=>{
    if((game!=='lasso'&&game!=='perfect')||(variant!==undefined&&variant!=='calm'))return seed
    const key=game+'/'+locale+'/'+(variant??'standard')
    const describe=(value:number):Board=>({
      seed:value,
      units:game==='lasso'
        ?lasso.generate(value,'easy',locale,'endless',variant).groups.map(g=>g.id)
        :[perfect.generate(value,'easy',locale,'endless',variant).tests.map(t=>t.kind).sort().join('/')]
    })
    const lane=lanes.get(key)
    if(!lane){
      lanes.set(key,{recent:[describe(seed)],queue:[]})
      return seed
    }
    if(!lane.queue.length){
      // Freeze four seeds before dealing any of them. Every member is used
      // exactly once, independent of score, timing, completion or difficulty.
      const random=rng(seed)
      const batch=[seed,...Array.from({length:3},()=>Math.floor(random()*4294967296))]
      lane.queue=arrange(lane.recent,batch.map(describe))
    }
    const next=lane.queue.shift()!
    lane.recent.push(next)
    if(lane.recent.length>3)lane.recent.shift()
    return next.seed
  }
}
