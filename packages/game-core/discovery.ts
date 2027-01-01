import {rng,seedFor,shuffle} from './common.ts'
import {scaleScore} from './scale.ts'

export type DiscoverySpecimen=Readonly<{id:string,meters:number,axis:string}>
export type DiscoveryItem=Readonly<{
  id:string,axis:string,referenceId:string,referenceAxis:string,referenceMeters:number,start:number
}>
export type DiscoveryRound=Readonly<{seed:number,items:readonly DiscoveryItem[]}>
export type DiscoveryMark=Readonly<{id:string,meters:number,guess:number,ratio:number,score:number}>


// All quantities are metres. The track depends only on the visible reference.
export function discoveryValue(referenceMeters:number,position01:number){
  'worklet'
  return referenceMeters*2**(6*Math.max(0,Math.min(1,position01))-3)
}
export function discoveryPosition(referenceMeters:number,meters:number){
  'worklet'
  return Math.max(0,Math.min(1,.5+Math.log2(meters/referenceMeters)/6))
}

function comparable(a:DiscoverySpecimen,b:DiscoverySpecimen){
  const factor=Math.max(a.meters,b.meters)/Math.min(a.meters,b.meters)
  return factor>=1.25&&factor<=6
}
const ordered=(a:DiscoverySpecimen,b:DiscoverySpecimen)=>a.id<b.id?-1:a.id>b.id?1:0
function checked(catalog:readonly DiscoverySpecimen[]){
  if(!Array.isArray(catalog)||catalog.length<6)throw new RangeError('Discovery catalog')
  const ids=new Set<string>()
  for(const x of catalog){
    if(!x||typeof x.id!=='string'||!x.id.trim()||ids.has(x.id)||typeof x.axis!=='string'||!x.axis.trim()||
      !Number.isFinite(x.meters)||x.meters<=0||!Number.isFinite(x.meters*8)||x.meters/8===0)
      throw new RangeError('Discovery specimen')
    ids.add(x.id)
  }
  return [...catalog].sort(ordered)
}

// Deal one fresh subject first, then hide its position. Neither a target nor
// its dimension can reappear on the board as another subject's ruler.
export function generateDiscovery(seed:number,catalog:readonly DiscoverySpecimen[],newIds:readonly string[]=[]):DiscoveryRound{
  if(!Number.isSafeInteger(seed)||!Array.isArray(newIds))throw new RangeError('Discovery deal')
  const all=checked(catalog),fresh=new Set(newIds)
  const anchors=all.filter(x=>!fresh.has(x.id)),subjects=all.filter(x=>fresh.has(x.id))
  if(subjects.length!==newIds.length)throw new RangeError('Discovery ids')
  const random=rng(seedFor('discovery-1',seed))
  const pick=<T,>(xs:readonly T[])=>xs[Math.floor(random()*xs.length)]
  const features=subjects.filter(x=>anchors.some(a=>comparable(x,a)))
  if(fresh.size&&!features.length)throw new RangeError('No comparable discovery subject')
  const focus=features.length?pick(features):null
  for(let attempt=0;attempt<32;attempt++){
    const used=new Set<number>(),items:DiscoveryItem[]=[]
    for(let slot=0;slot<3;slot++){
      const required=slot===0?focus:null
      const pool=all.filter(x=>!used.has(x.meters))
      const refs=anchors.filter(a=>!used.has(a.meters)&&(!required||comparable(required,a))).map(a=>{
        const choices=pool.filter(x=>comparable(x,a))
        const small=choices.filter(x=>x.meters<a.meters),large=choices.filter(x=>x.meters>a.meters)
        return {a,small,large,balance:Math.min(small.length,large.length),count:choices.length}
      }).filter(r=>r.count)
      if(!refs.length)break
      // Prefer at least two alternatives on either side. Sparse ends of the
      // catalog can support only one direction, so prefer the widest pool there.
      const best=Math.min(2,Math.max(...refs.map(r=>r.balance)))
      const broad=Math.max(...refs.map(r=>r.count))
      const {a,small,large}=pick(refs.filter(r=>best?r.balance>=best:r.count===broad))
      const x=required??pick(!large.length||(small.length&&random()<.5)?small:large)
      used.add(a.meters);used.add(x.meters)
      items.push(Object.freeze({id:x.id,axis:x.axis,referenceId:a.id,referenceAxis:a.axis,referenceMeters:a.meters,start:a.meters}))
    }
    if(items.length===3)return Object.freeze({seed,items:Object.freeze(shuffle(items,seedFor('discovery-order',seed)))})
  }
  throw new RangeError('No disjoint discovery board')
}

// Local recap only, with no per-step verdict or persistent state.
export function reviewDiscovery(round:DiscoveryRound,catalog:readonly DiscoverySpecimen[],guessesInMeters:readonly number[]){
  if(!Number.isSafeInteger(round?.seed)||!Array.isArray(round.items)||round.items.length!==3||
     !Array.isArray(guessesInMeters)||guessesInMeters.length!==3)return null
  const byId=new Map(checked(catalog).map(x=>[x.id,x]))
  const used=new Set<number>(),marks:DiscoveryMark[]=[]
  for(let i=0;i<3;i++){
    const item=round.items[i],guess=guessesInMeters[i]
    const x=byId.get(item?.id),a=byId.get(item?.referenceId)
    if(!x||!a||used.has(a.meters)||used.has(x.meters)||!comparable(x,a)||item.axis!==x.axis||
       item.referenceAxis!==a.axis||item.referenceMeters!==a.meters||item.start!==a.meters||
       !Number.isFinite(guess)||guess<a.meters/8||guess>a.meters*8)return null
    used.add(x.meters);used.add(a.meters)
    marks.push({id:x.id,meters:x.meters,guess,ratio:guess/x.meters,score:scaleScore(guess,x.meters)})
  }
  return {marks,score:Math.round(marks.reduce((n,m)=>n+m.score,0)/3),
    mastery:marks.filter(m=>m.ratio>=1/1.1&&m.ratio<=1.1).length}
}
