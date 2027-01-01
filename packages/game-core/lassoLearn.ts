import {lassoNear,lassoView,type LassoRound} from './lasso.ts'

// Restore only information already shown by a committed near miss. Keep the
// four tiles in board order, with no indication of which three belong together.
export function lassoRecall(round:LassoRound,pulls:readonly (readonly number[])[],target?:number){
  if(round.mode!=='endless'||target!==undefined||!pulls.length)return null
  const view=lassoView(round,pulls)
  if(!view||view.over)return null
  for(let i=pulls.length-1;i>=0;i--){
    const pull=pulls[i]
    if(view.hits[i]===null&&!pull.some(n=>view.taken[n])&&lassoNear(round,pull)===3)
      return [...pull].sort((a,b)=>a-b)
  }
  return null
}
