import type {LockView,LockpickRound,Mark} from './lockpick.ts'

// Local recap only. Never inspect the word pool, seed, answer or draft.
export function canReviewClues(round:Pick<LockpickRound,'locks'|'mode'>,target?:number){
  return round.mode==='endless'&&round.locks===1&&target===undefined
}

export function clueRow(guess:readonly string[],lock:Pick<LockView,'marks'|'loose'>){
  const marks=lock.marks
  if(!marks||guess.length!==5||marks.length!==guess.length)return null
  const cells=guess.map((letter,i)=>{
    const mark:Mark=marks[i]
    // A grey copy can coexist with a gold or violet copy in this row.
    const extra=mark==='none'&&guess.some((x,j)=>x===letter&&marks[j]!=='none')
    return {letter,mark,extra}
  })
  return {cells,loose:[...lock.loose]}
}
