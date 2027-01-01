import { hasWall, isOrthogonalNeighbor, isPathComplete, type LineRound } from './line.ts'
import { restoreAfterStroke, type LineStroke } from './lineTrail.ts'

// Check the intact ticket before React consumes its reserved key prop.
type Scope = {
  id:string; mode:string; key?:unknown; kind?:unknown; challenge?:boolean; visit?:boolean
  archive?:boolean; duel?:unknown; target?:number; hex?:number; snapshot?:unknown
  issuedAt?:number; expiresAt?:number; day?:string; incompatible?:boolean
}
export function canCoachLine(t:Scope):boolean {
  return t.id==='line' && t.mode==='endless' && !t.challenge && !t.visit && !t.archive && !t.incompatible &&
    t.key===undefined && t.kind===undefined && t.duel===undefined && t.target===undefined &&
    t.hex===undefined && t.snapshot===undefined && t.issuedAt===undefined && t.expiresAt===undefined && t.day===undefined
}

export const LINE_SEARCH_LIMIT=4096
export type LineAdvice = {
  keep:number
  next:number
  nodes:number
}

// Search the player's branch first at every fork. Before returning a witness
// at a shorter prefix we have therefore exhausted every longer match.
// Exhaustion of the shared budget is inconclusive and never warrants a cut.
export function lineAdvice(round:LineRound,path:readonly number[],limit=LINE_SEARCH_LIMIT):LineAdvice|null {
  const {rows,cols,waypoints,walls}=round
  const n=rows*cols
  if (round.mode!=='endless' || !Number.isInteger(limit) || limit<1 || !Number.isInteger(rows) ||
    !Number.isInteger(cols) || rows<3 || cols<3 || rows>7 || cols>7 || walls.length>2*n ||
    waypoints.length<2 || waypoints.length>n || !path.length || path.length>=n || path[0]!==waypoints[0]) return null
  const budget=Math.min(limit,LINE_SEARCH_LIMIT)
  const adj=Array.from({length:n},(_,u)=>[u-cols,u+1,u+cols,u-1].filter(v=>
    isOrthogonalNeighbor(cols,rows,u,v) && !hasWall(round,u,v)))
  const rank=new Int8Array(n).fill(-1)
  for (let i=0;i<waypoints.length;i++) {
    const v=waypoints[i]
    if (!Number.isInteger(v) || v<0 || v>=n || rank[v]!==-1) return null
    rank[v]=i
  }
  const seen=new Uint8Array(n)
  let expected=0
  for (let i=0;i<path.length;i++) {
    const v=path[i]
    if (!Number.isInteger(v) || v<0 || v>=n || seen[v] || (i && !adj[path[i-1]].includes(v))) return null
    if (rank[v]>=0 && rank[v]!==expected++) return null
    seen[v]=1
  }
  seen.fill(0)
  const end=waypoints[waypoints.length-1]
  const route:number[]=[path[0]]
  seen[path[0]]=1
  const queue=new Uint8Array(n), stamp=new Uint16Array(n)
  let nodes=0
  function walk(u:number,next:number,keep:number):LineAdvice|null {
    if (nodes>=budget) return null
    nodes++
    if (u===end) return route.length===n && isPathComplete(round,route)
      ? {keep,next:route[keep],nodes} : null

    // Removing the head must leave one connected component. Each interior
    // square needs two available edges, counting a possible entry from u.
    let count=1
    queue[0]=end
    stamp[end]=nodes
    for(let i=0;i<count;i++){
      const v=queue[i]
      let degree=0
      for(const w of adj[v]){
        if (w===u || !seen[w]) degree++
        if (!seen[w] && stamp[w]!==nodes) {
          stamp[w]=nodes
          queue[count++]=w
        }
      }
      if (degree<(v===end?1:2)) return null
    }
    if (count!==n-route.length) return null

    const want=keep===route.length ? path[keep] : undefined
    for(let pass=0;pass<2;pass++) for(const v of adj[u]){
      if ((v===want)!==(pass===0) || seen[v] || (rank[v]>=0 && rank[v]!==next) ||
        (v===end && route.length!==n-1)) continue
      route.push(v)
      seen[v]=1
      const found=walk(v,next+Number(rank[v]>=0),keep+Number(v===want))
      if (found || nodes>=budget) return found
      seen[v]=0
      route.pop()
    }
    return null
  }
  return walk(path[0],1,1)
}

export type GridPoint={x:number;y:number}

// Preserve every accepted extension on cancellation. Even a single square
// lost on the interrupted stroke can come back via the existing Undo slot.
export function strokeRecovery(stroke:LineStroke,path:readonly number[],interrupted:boolean) {
  return restoreAfterStroke(stroke,path,interrupted ? 1 : undefined)
}

// Coordinates are in cells. Keep a narrow strip of hysteresis at the edge
// of the last accepted square. A release in that strip is still a hold.
// A straight stroke can cross several cells between input reports.
export function strokeCells(round:LineRound,head:number,from:GridPoint|null,to:GridPoint):number[] {
  const {cols,rows}=round
  function bounded(p:GridPoint){
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x<-.35 || p.y<-.35 ||
        p.x>cols+.35 || p.y>rows+.35) return null
    return {x:Math.max(0,Math.min(cols-1e-6,p.x)),y:Math.max(0,Math.min(rows-1e-6,p.y))}
  }
  const b=bounded(to)
  if (!b) return []
  const cell=Math.floor(b.y)*cols+Math.floor(b.x)
  if (!from) return [cell]
  const a=bounded(from)
  if (!a || head===cell) return []
  let x=head%cols,y=Math.floor(head/cols)
  if (b.x>x-.075 && b.x<x+1.075 && b.y>y-.075 && b.y<y+1.075) return []
  if (a.x===b.x && a.y===b.y) return []
  if (Math.floor(a.x)!==x || Math.floor(a.y)!==y) {
    // Re-enter after a blocked edge only on a neighbouring square.
    return isOrthogonalNeighbor(cols,rows,head,cell) ? [cell] : []
  }
  const dx=b.x-a.x,dy=b.y-a.y
  const result:number[]=[]
  while(y*cols+x!==cell && result.length<cols+rows){
    const tx=dx ? (x+Number(dx>0)-a.x)/dx : Infinity
    const ty=dy ? (y+Number(dy>0)-a.y)/dy : Infinity
    // Do not invent a turn through a corner with no meaningful contact.
    if (Math.abs(tx-ty)*Math.max(Math.abs(dx),Math.abs(dy))<.05) break
    if (tx<ty) x+=Math.sign(dx)
    else y+=Math.sign(dy)
    if (x<0 || x>=cols || y<0 || y>=rows) break
    if (y*cols+x===cell && (tx<ty ? Math.abs(dx)*(1-tx) : Math.abs(dy)*(1-ty))<.075) break
    result.push(y*cols+x)
  }
  return result
}
