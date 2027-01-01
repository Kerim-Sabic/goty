import type {Locale} from '../packages/game-core/common.ts'
import {seedFor} from '../packages/game-core/common.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'

// Kept only for one running player's practice visits. Request a card on
// entry and on Next. Rendering, changing the window and Retry never draw.
export type LockVisit=Readonly<{seed:number,session:number,index:number}>
export function wordPractice(random:()=>number=Math.random){
  const tables=new Map<Locale,number>()
  const locks=new Map<Locale,{session:number,index:number,recent:string[]}>()
  const draw=()=>Math.floor(random()*0x100000000)>>>0
  function workshop(locale:Locale){
    const seed=tables.get(locale)??(draw()>>>1)
    tables.set(locale,seed===Number.MAX_SAFE_INTEGER?0:seed+1)
    return seed
  }
  function opening(locale:Locale):LockVisit{
    const original=draw()
    const state=locks.get(locale)??{session:draw(),index:0,recent:[]}
    // The opening pair is fixed independently of the vault. Only redraw
    // the target. Prefer an unseen one, or the least recently seen option.
    let seed=original,chosen='',oldest=Infinity
    for(let attempt=0;attempt<4;attempt++){
      const candidate=attempt===0?original:seedFor('alternative',original,attempt)
      const word=lockpick.generate(candidate,'medium',locale,'endless').secrets[0]
      const last=state.recent.lastIndexOf(word)
      if(last<oldest){seed=candidate;chosen=word;oldest=last}
      if(last===-1)break
    }
    const {session,index}=state
    locks.set(locale,{session,index:index+1,recent:[...state.recent.slice(-7),chosen]})
    return {seed,session,index}
  }
  return {workshop,opening}
}
