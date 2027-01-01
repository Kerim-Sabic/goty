import {seedFor,shuffle} from './common.ts'
import type {NobodyPick} from './nobody.ts'

/** Stamped Daily reveal only. Supply nobodyPanel's unique, ascending picks.
 * Draw before excluding the submitted QID so a different answer cannot reroll
 * the list. Keep the panel objects, including ties and frozen estimates. */
export function almanacExamples(day:string,id:string,picks:readonly NobodyPick[],pick:NobodyPick|null):NobodyPick[]{
  const n=picks.length
  const draw=(pool:readonly NobodyPick[],slot:number)=>shuffle(pool,seedFor('show-v1',day,id,slot))
  const byHands=(a:NobodyPick,b:NobodyPick)=>a.hands-b.hands

  // A singleton band could force both the example and the collision.
  // Small panels instead draw from the whole list with a separate spare.
  if(n<10){
    const shown=draw(picks,0).slice(0,5)
    const collision=shown.findIndex(p=>p.qid===pick?.qid)
    if(collision>=0){
      const spare=picks.filter(p=>!shown.includes(p))
      if(spare.length)shown[collision]=draw(spare,6)[0]
      else shown.splice(collision,1)
    }
    return shown.sort(byHands)
  }

  // Each fifth contains at least two answers. A collision stays in its fifth.
  const shown:NobodyPick[]=[]
  for(let i=0;i<5;i++){
    const band=picks.slice(Math.ceil(n*i/5),Math.ceil(n*(i+1)/5))
    const [first,second]=draw(band,i)
    shown.push(first.qid===pick?.qid?second:first)
  }
  return shown
}
