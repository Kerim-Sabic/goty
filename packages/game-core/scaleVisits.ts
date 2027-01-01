import {SCALE_REVS} from './scaleRevision.ts'
import {seedFor,type Difficulty,type Locale} from './common.ts'
import {chain,generate} from './scale.ts'
import type {Entry} from './progress.ts'

// A reference is already labelled on screen. Avoid presenting it as the very
// next question, even if the player had never measured it as the target.
const shown=(seed:number,d:Difficulty,l:Locale)=>{
 const {piece,reference}=generate(seed,d,l,'endless')
 return [chain[piece].id,chain[reference].id] as const
}
export function recentMeasures(history:readonly Entry[]){
 const hints:string[]=[]
 for(const row of history){
   if(row?.game!=='scale'||row.mode!=='endless'||!row.scaleRev||!SCALE_REVS.includes(row.scaleRev)||!Number.isInteger(row.seed))continue
   const [subject,reference]=shown(row.seed,row.difficulty??'easy',row.locale??'en')
   if(!hints.length)hints.push(reference)
   hints.push(subject)
   if(hints.length>=16)break
 }
 return hints
}
export function nextMeasure(seed:number,d:Difficulty,l:Locale,recent:unknown){
 if(!Array.isArray(recent)||recent.length===0)return seed
 const hints:string[]=[]
 for(let i=0;i<Math.min(16,recent.length);i++){
  const key=Object.getOwnPropertyDescriptor(recent,String(i))?.value
  if(typeof key==='string'&&key.length<=40&&chain.some(item=>item.id===key))hints.push(key)
 }
 if(!hints.length)return seed
 let best=seed,bestIndex=-1
 for(let i=0;i<64;i++){
  const next=i?seedFor('sight-visits',seed,i):seed
  const [item]=shown(next,d,l)
  const index=hints.indexOf(item)
  if(index===-1)return next
  if(index>bestIndex){best=next;bestIndex=index}
 }
 return best
}
