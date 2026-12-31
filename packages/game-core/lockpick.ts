import words from '../../content/lockpick/words.json' with {type:'json'}
import {seedFor,shuffle,points,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'

// Lockpick. A vault hides a five-letter word, one letter behind each dial.
// Try any five letters. A dial that has the right letter locks gold and stays
// locked. A letter that belongs on another dial that is still turning rattles
// violet. Variant 'four' feeds every word to four locks at once.

export const LOCKPICK_VERSION='r1.'+words.version
export const LOCKPICK_DIALS=5
/** Points for opening the vault on the first try that could open it, the next and so on. */
export const LOCKPICK_LADDER=[100,95,85,70,55,40] as const
export type Mark='lock'|'rattle'|'none'
export type LockpickRound=Readonly<{
  seed:number,difficulty:Difficulty,mode:Mode,locale:Locale,version:string
  locks:1|4,tries:6|9,secrets:readonly string[]
}>
/** Each guess is five letters of the round's alphabet, one per dial. */
export type LockpickMoves={guesses:string[][]}
type Input=RoundInput<LockpickRound,LockpickMoves>

const latin='a b c č ć d dž đ e f g h i j k l lj m n nj o p r s š t u v z ž'.split(' ')
const cyrillic='а б ц ч ћ д џ ђ е ф г х и ј к л љ м н њ о п р с ш т у в з ж'.split(' ')
const alphabets:Record<Locale,readonly string[]>={en:[...'abcdefghijklmnopqrstuvwxyz'],bs:latin,hr:latin,sr:cyrillic}
const layouts:Record<Locale,readonly string[]>={
  en:['q w e r t y u i o p','a s d f g h j k l','z x c v b n m'],
  bs:['e r t z u i o p š đ','a s d f g h j k l č','c v b n m ć ž lj nj dž'],
  hr:['e r t z u i o p š đ','a s d f g h j k l č','c v b n m ć ž lj nj dž'],
  sr:['љ њ е р т з у и о п','а с д ф г х ј к л ч','џ ц в б н м ш ђ ћ ж']
}
const locales:readonly Locale[]=['en','bs','hr','sr']
const levels:readonly Difficulty[]=['easy','medium','hard']
const modes:readonly Mode[]=['daily','endless','duel','war']
// One key for a whole digraph on some keyboards.
const ligatures:Record<string,string>={'ǆ':'dž','ǅ':'dž','Ǆ':'dž','ǉ':'lj','ǈ':'lj','Ǉ':'lj','ǌ':'nj','ǋ':'nj','Ǌ':'nj'}
const pairs:Record<string,string>={'l+j':'lj','n+j':'nj','d+ž':'dž','л+ј':'љ','н+ј':'њ','д+ж':'џ'}

export const lockpickAlphabet=(locale:Locale)=>alphabets[locale]??alphabets.en
/** On-screen keyboard rows. Every letter of the alphabet appears exactly once. */
export const lockpickKeys=(locale:Locale)=>(layouts[locale]??layouts.en).map(line=>line.split(' '))
/** Upper case for a dial face: LJ, NJ and DŽ stay one glyph group. */
export const lockpickGlyph=(letter:string)=>letter.toUpperCase()

/** Split a word into dials. In bs and hr the letters lj, nj and dž take one dial. */
export function lockpickLetters(word:string,locale:Locale):string[]{
  if(locale!=='bs'&&locale!=='hr')return [...word]
  const out:string[]=[]
  for(let i=0;i<word.length;i++){
    const two=word.slice(i,i+2)
    if(two==='lj'||two==='nj'||two==='dž'){out.push(two);i++}
    else out.push(word[i])
  }
  return out
}

/** The letter a physical key stands for, or null. Serbian accepts Latin keys too. */
export function lockpickKey(locale:Locale,key:string):string|null{
  if(typeof key!=='string'||!key||key.length>4)return null
  const typed=key.normalize('NFC')
  const letters=lockpickAlphabet(locale)
  const one=(ligatures[typed]??typed).toLowerCase()
  if(locale==='sr'){
    if(letters.includes(one))return one
    const at=latin.indexOf(one)
    return at<0?null:cyrillic[at]
  }
  return letters.includes(one)?one:null
}
/** Typing l then j on a physical keyboard makes one lj dial. Returns the joined letter or null. */
export function lockpickJoin(locale:Locale,previous:string|null|undefined,key:string):string|null{
  if(locale==='en'||!previous)return null
  const next=lockpickKey(locale,key)
  if(!next)return null
  // In Serbian only Latin typing joins: Cyrillic has its own keys for љ, њ and џ.
  if(locale==='sr'&&lockpickAlphabet('sr').includes(key.normalize('NFC').toLowerCase()))return null
  return pairs[previous+'+'+next]??null
}

function pick(seed:number,difficulty:Difficulty,locale:Locale,locks:number){
  const pool=words[locale]?.[difficulty]
  if(!pool)throw new RangeError('Unknown Lockpick pool')
  return shuffle(pool,seedFor('lockpick',seed,difficulty,locale,locks)).slice(0,locks)
}
/** variant 'four' gives four locks and nine tries. Anything else is the single lock. */
function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',variant?:string):LockpickRound{
  const locks=variant==='four'?4:1
  return Object.freeze({seed,difficulty,mode,locale,version:LOCKPICK_VERSION,locks,tries:locks===1?6:9,
    secrets:Object.freeze(pick(seed,difficulty,locale,locks))})
}

export type LockView=Readonly<{
  /** The try that opened this lock, 0 while it is shut. */
  opened:number
  /** The locked letter on each dial, null while the dial still turns. */
  dials:readonly (string|null)[]
  /** What the latest word did to each dial. Null before the first word and once the lock was already open. */
  marks:readonly Mark[]|null
  /** Per dial, letters that rattled there and still have no dial. */
  tags:readonly (readonly string[])[]
  /** Letters known to belong on another dial, in the order they were found. */
  loose:readonly string[]
  /** What this lock has shown about each letter so far. */
  keys:Readonly<Record<string,Mark>>
}>
export type LockpickView=Readonly<{
  locks:readonly LockView[]
  tried:number,left:number,solved:boolean,over:boolean
  /** Locked dials over all locks. */
  count:number
  /** The score if the round ended now. */
  score:number
  /** Points for opening everything with the next word. */
  worth:number
}>

type Bench={secret:string[],dials:(string|null)[],opened:number,marks:Mark[]|null,
  at:string[][],owed:Map<string,number>,tried:Set<string>}

/** Why a word cannot be tried now, or null when it can. */
export function lockpickRefusal(round:LockpickRound,guesses:readonly (readonly string[])[],guess:readonly unknown[]):
  'over'|'length'|'letter'|'locked'|null{
  const view=lockpickView(round,guesses)
  if(!view||view.over)return 'over'
  if(!Array.isArray(guess)||guess.length!==LOCKPICK_DIALS)return 'length'
  const letters=lockpickAlphabet(round.locale)
  if(guess.some(x=>typeof x!=='string'||!letters.includes(x)))return 'letter'
  if(round.locks===1&&view.locks[0].dials.some((d,i)=>d!==null&&d!==guess[i]))return 'locked'
  return null
}

/** Replay the words tried so far. Null if any of them was not allowed. */
export function lockpickView(round:LockpickRound,guesses:readonly (readonly string[])[]):LockpickView|null{
  if(!round||!Array.isArray(round.secrets)||!Array.isArray(guesses))return null
  const letters=lockpickAlphabet(round.locale)
  const locks:Bench[]=round.secrets.map(word=>({secret:lockpickLetters(word,round.locale),
    dials:Array<string|null>(LOCKPICK_DIALS).fill(null),opened:0,marks:null,
    at:Array.from({length:LOCKPICK_DIALS},()=>[] as string[]),owed:new Map(),tried:new Set()}))
  let tried=0
  for(const guess of guesses){
    if(tried>=round.tries||locks.every(l=>l.opened))return null
    if(!Array.isArray(guess)||guess.length!==LOCKPICK_DIALS||guess.some(x=>typeof x!=='string'||!letters.includes(x)))return null
    // With one lock the locked dials are part of every later word.
    if(round.locks===1&&locks[0].dials.some((d,i)=>d!==null&&d!==guess[i]))return null
    tried++
    for(const lock of locks){
      if(lock.opened){lock.marks=null;continue}
      const marks:Mark[]=[],spare=new Map<string,number>(),fresh:string[]=[]
      for(let i=0;i<LOCKPICK_DIALS;i++){
        if(lock.dials[i]!==null)marks[i]='lock'
        else if(guess[i]===lock.secret[i]){marks[i]='lock';lock.dials[i]=guess[i];fresh.push(guess[i])}
        else{marks[i]='none';spare.set(lock.secret[i],(spare.get(lock.secret[i])??0)+1)}
      }
      // A letter that just found its dial no longer rattles.
      for(const x of fresh)if(lock.owed.get(x))lock.owed.set(x,lock.owed.get(x)!-1)
      const heard=new Map<string,number>()
      for(let i=0;i<LOCKPICK_DIALS;i++){
        // A dial that was locked before this word ignores what was typed on it.
        if(marks[i]==='lock')continue
        const x=guess[i],left=spare.get(x)??0
        lock.tried.add(x)
        if(!left)continue
        marks[i]='rattle'
        spare.set(x,left-1)
        heard.set(x,(heard.get(x)??0)+1)
        if(!lock.at[i].includes(x))lock.at[i].push(x)
      }
      for(const [x,n] of heard)lock.owed.set(x,Math.max(lock.owed.get(x)??0,n))
      lock.marks=marks
      if(lock.dials.every(d=>d!==null))lock.opened=tried
    }
  }
  const solved=locks.every(l=>l.opened>0),over=solved||tried>=round.tries
  const count=locks.reduce((sum,l)=>sum+l.dials.filter(d=>d!==null).length,0)
  const rung=(n:number)=>LOCKPICK_LADDER[Math.min(LOCKPICK_LADDER.length-1,Math.max(0,n-locks.length))]
  const score=solved?rung(tried):points(5*count/locks.length)
  return Object.freeze({tried,left:round.tries-tried,solved,over,count,score,worth:over?score:rung(tried+1),
    locks:Object.freeze(locks.map(l=>{
      const keys:Record<string,Mark>={}
      for(const x of l.tried)keys[x]='none'
      for(const d of l.dials)if(d!==null)keys[d]='lock'
      const loose:string[]=[]
      for(const [x,n] of l.owed)if(n>0){keys[x]='rattle';for(let k=0;k<n;k++)loose.push(x)}
      return Object.freeze({opened:l.opened,dials:Object.freeze([...l.dials]),marks:l.marks&&Object.freeze(l.marks),
        tags:Object.freeze(l.at.map((list,i)=>Object.freeze(l.dials[i]!==null?[]:list.filter(x=>(l.owed.get(x)??0)>0)))),
        loose:Object.freeze(loose),keys:Object.freeze(keys)})
    }))})
}

function evaluate(input:Input):number|null{
  if(!input||!Number.isFinite(input.elapsedMs)||input.elapsedMs<0)return null
  const {round:r,moves}=input
  if(!r||!Number.isSafeInteger(r.seed)||!locales.includes(r.locale)||!levels.includes(r.difficulty)||!modes.includes(r.mode)||
    r.version!==LOCKPICK_VERSION||(r.locks!==1&&r.locks!==4)||!Array.isArray(r.secrets)||!moves||!Array.isArray(moves.guesses))return null
  // The round is rebuilt from its seed, so a doctored secret or try count fails.
  const fresh=generate(r.seed,r.difficulty,r.locale,r.mode,r.locks===4?'four':undefined)
  if(r.tries!==fresh.tries||r.secrets.length!==fresh.secrets.length||r.secrets.some((word,i)=>word!==fresh.secrets[i]))return null
  const view=lockpickView(fresh,moves.guesses)
  // A finished round has opened everything or used every try.
  return view&&view.over?view.score:null
}

export const lockpick={generate,validate:(input:Input)=>evaluate(input)!==null,
  score:(input:Input)=>evaluate(input)??0} satisfies Plugin<LockpickRound,LockpickMoves>
