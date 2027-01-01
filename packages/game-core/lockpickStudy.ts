import bank from '../../content/lockpick/words.json' with {type:'json'}
import {lockpick,lockpickLetters,lockpickRefusal,lockpickView,type LockpickMoves,type LockpickRound} from './lockpick.ts'
import {seedFor,shuffle,type Locale,type Difficulty} from './common.ts'

// Local practice only. Indices into the other two tiers in order, computed and
// checked by tests/lockpick-study.mjs. No target, round seed or feedback input.
const choices:Record<string,number[]>={
  'en-easy':[78,11,25,36,55,49,33,48,69,1,4,28,92,3,57,66],
  'en-medium':[97,35,73,68,51,1,56,96,88,74,72,50,7,2,89,28],
  'en-hard':[33,22,29,35,67,30,74,75,34,38,90,17,81,14,51,61],
  'bs-easy':[58,17,93,4,21,16,92,65,79,118,63,26,39,66,5,59],
  'bs-medium':[91,27,80,53,99,35,23,114,24,64,113,52,21,15,95,11],
  'bs-hard':[92,68,70,134,106,129,135,104,58,32,69,36,115,97,109,12],
  'hr-easy':[68,27,70,42,45,32,31,29,36,24,55,62,4,15,82,114],
  'hr-medium':[51,45,59,52,54,53,75,30,23,47,67,27,99,43,73,42],
  'hr-hard':[26,66,132,120,71,12,3,124,72,83,116,58,79,8,101,123],
  'sr-easy':[71,22,124,10,68,131,126,60,125,65,44,17,113,53,21,40],
  'sr-medium':[5,46,69,64,128,117,40,48,100,115,30,6,28,49,79,19],
  'sr-hard':[22,14,77,91,124,98,80,26,11,28,5,95,33,110,119,49]
}
const tiers:Difficulty[]=['easy','medium','hard']
export type OpeningChoice=Readonly<{style:'catch'|'split',letters:readonly string[]}>

/** Supply a separate session salt unrelated to any deal and a zero-based play index.
 * Both rows are legal probes. Only the selected row consumes a try. */
export function lockpickOpenings(locale:Locale,difficulty:Difficulty,session:number,index:number):readonly OpeningChoice[]{
  const key=locale+'-'+difficulty
  const ids=choices[key]
  if(bank.version!=='2026-12-31.1'||!ids||!Number.isSafeInteger(session)||!Number.isSafeInteger(index)||index<0)
    throw new RangeError('Unknown opening deck')
  const pool=tiers.filter(t=>t!==difficulty).flatMap(t=>bank[locale][t])
  const cycle=Math.floor(index/8),slot=index%8
  const order=(n:number)=>shuffle([0,1,2,3,4,5,6,7],seedFor('opening-v1',key,session,n))
  const deck=order(cycle)
  if(cycle&&deck[0]===order(cycle-1)[7])[deck[0],deck[1]]=[deck[1],deck[0]]
  const pair=(['catch','split'] as const).map((style,i)=>Object.freeze({
    style,letters:Object.freeze(lockpickLetters(pool[ids[2*deck[slot]+i]],locale))
  }))
  return Object.freeze(shuffle(pair,seedFor('sides',key,session,index)))
}

/** Compare two separate first turns only after a complete private replay.
 * The unused opening never sees any locks from the chosen one. */
export function openingReview(round:LockpickRound,moves:LockpickMoves,choices:readonly OpeningChoice[]){
  if(round.mode!=='endless'||round.locks!==1||choices.length!==2||
    !lockpick.validate({round,moves,elapsedMs:0})||
    choices.some(c=>lockpickRefusal(round,[],c.letters)))return null
  const picked=choices.findIndex(c=>c.letters.every((x,i)=>moves.guesses[0][i]===x))
  if(picked<0)return null
  const pool=bank[round.locale][round.difficulty]
  const rows=choices.map(choice=>{
    const first=[choice.letters]
    const marks=lockpickView(round,first)!.locks[0].marks!
    const remaining=pool.filter(word=>{
      const alternate=lockpickView({...round,secrets:[word]},first)!.locks[0].marks!
      return marks.every((mark,i)=>mark===alternate[i])
    }).length
    return {...choice,marks,remaining,gold:marks.filter(mark=>mark==='lock').length}
  })
  const own=rows[picked],other=rows[1-picked],difference=own.remaining-other.remaining
  const lesson=!difference?(own.remaining===1?'unique':'same'):
    difference*(own.gold-other.gold)>0?'trade':difference<0?'tighter':'wider'
  return {picked,rows,solution:lockpickLetters(round.secrets[0],round.locale),lesson} as const
}
