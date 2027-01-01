import {canal} from './garden.ts'
import {hasWall,isOrthogonalNeighbor,type LineRound} from './line.ts'

export type Bank='north'|'east'

const rounds:Record<Bank,LineRound>={
  north:{...canal,walls:[...canal.walls,[10,11]]},
  east:{...canal,walls:[...canal.walls,[5,10]]}
}

export function canalRound(bank?:Bank):LineRound{
  return bank===undefined?canal:rounds[bank]
}

// The fixed v1 board has exactly one completion per first edge. The tests
// enumerate both via native moves. No search or saved solution is needed.
const routes:Record<Bank,readonly number[]>={
  north:[10,5,0,1,6,11,12,13,8,7,2,3,4,9,14,19,24,23,18,17,16,15,20,21,22],
  east:[10,11,6,5,0,1,2,7,12,13,8,3,4,9,14,19,24,23,18,17,16,15,20,21,22]
}

// Check the expanded trace, not raw pointer samples. The final waypoint
// can be entered early by one adjacent move but cannot be left again.
function legal(path:readonly number[]){
  const {cols,rows,waypoints}=canal
  if(!Array.isArray(path)||path[0]!==waypoints[0]||path.length>cols*rows)return false
  const seen=new Set([path[0]])
  let next=1
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    if(next===waypoints.length||seen.has(b)||!isOrthogonalNeighbor(cols,rows,a,b)||hasWall(canal,a,b))return false
    const gate=waypoints.indexOf(b)
    if(gate!==-1){
      if(gate!==next)return false
      next++
    }
    seen.add(b)
  }
  return true
}

export function bankOf(path?:readonly number[]):Bank|undefined{
  if(!path||path.length<2||!legal(path))return
  return path[1]===5?'north':'east'
}

export function canalHelp(path:readonly number[],bank?:Bank):{next?:number,rewind?:number[],bank?:Bank}|undefined{
  if(bank!==undefined&&bank!=='north'&&bank!=='east')return
  if(!Array.isArray(path))return
  if(path.length===1&&path[0]===10){
    return bank?{bank,next:routes[bank][1]}:{next:routes.north[1]}
  }
  const chosen=bankOf(path)
  if(!chosen||bank&&chosen!==bank)return
  const route=routes[chosen]
  const mismatch=path.findIndex((cell,i)=>cell!==route[i])
  if(mismatch>=0)return {bank:chosen,rewind:path.slice(0,mismatch)}
  if(path.length<route.length)return {bank:chosen,next:route[path.length]}
}
