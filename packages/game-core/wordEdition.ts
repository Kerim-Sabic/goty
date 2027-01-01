import bank from '../../content/lockpick/words-v1/words.json' with {type:'json'}
import {dailySeed,seedFor,shuffle,utcDate,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'
import {LOCKPICK_DIALS,lockpickLetters,lockpickView,type LockpickMoves,type LockpickRound,type Mark} from './lockpick.ts'

// Lockpick words-1. The same game, rounds, moves, views and scores as legacy
// Lockpick (lockpick.ts); only the words differ. Answers come from the larger
// hand-curated banks in content/lockpick/words-v1. A round carries its own
// version, so a words-1 round never replays as legacy and legacy never as words-1.
// Guesses stay free: any five letters of the alphabet may be tried, as before.
// wordEditionClass only describes a guess (for hints or review), it never refuses one.

export const WORD_EDITION='words-1' as const
export const WORD_EDITION_VERSION='words-1.'+bank.version
type Bank=typeof bank.locales.en
type Tiers={easy:string[],medium:string[],hard:string[]}
const banks=bank.locales as unknown as Record<Locale,Bank>
const locales:readonly Locale[]=['en','bs','hr','sr']
const levels:readonly Difficulty[]=['easy','medium','hard']
const modes:readonly Mode[]=['daily','endless','duel','war']
type Input=RoundInput<LockpickRound,LockpickMoves>

/** The answers of one tier. Length 4 is curated data only: the vault has five dials. */
export function wordEditionPool(locale:Locale,difficulty:Difficulty,length:4|5=5):readonly string[]{
  const pool=(banks[locale]?.answers[length] as Tiers|undefined)?.[difficulty]
  if(!pool)throw new RangeError('Unknown Lockpick pool')
  return pool
}

// ---------------------------------------------------------------- Dailies
// A Daily stamped with its UTC day deals from a cycle: every tier word once per
// cycle, in a shuffle per cycle. The first DAILY_GAP slots of a cycle avoid the
// last DAILY_GAP words of the cycle before, so no word returns within 30 days.
// The seed must be dailySeed('lockpick', day): a forged day never replays.
export const DAILY_GAP=30
export const DAILY_FIRST='2027-01-01'
export const DAILY_LAST='2032-01-01'
const dayMs=(day:unknown):number|null=>{
  if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null
  const ms=Date.parse(day+'T00:00:00Z')
  return Number.isFinite(ms)&&utcDate(ms)===day&&day>=DAILY_FIRST&&day<DAILY_LAST?ms:null
}
const cycles=new Map<string,string[][]>()
function cycleOf(locale:Locale,difficulty:Difficulty,c:number):readonly string[]{
  const key=locale+'/'+difficulty,pool=wordEditionPool(locale,difficulty)
  if(pool.length<2*DAILY_GAP+1)throw new RangeError('Daily pool too small to space')
  let list=cycles.get(key)
  if(!list)cycles.set(key,list=[])
  while(list.length<=c){
    const order=shuffle(pool,seedFor(WORD_EDITION,'daily-cycle',locale,difficulty,list.length))
    const tail=new Set(list.length?list[list.length-1].slice(-DAILY_GAP):[])
    const head=order.filter(w=>!tail.has(w)).slice(0,DAILY_GAP),taken=new Set(head)
    list.push([...head,...order.filter(w=>!taken.has(w))])
  }
  return list[c]
}
/** The secret of a stamped single-lock Daily. Throws on a day outside 2027–2031. */
export function dailyWord(day:string,difficulty:Difficulty,locale:Locale):string{
  const ms=dayMs(day)
  if(ms===null)throw new RangeError('day')
  const k=Math.round((ms-Date.parse(DAILY_FIRST+'T00:00:00Z'))/86400000),n=wordEditionPool(locale,difficulty).length
  return cycleOf(locale,difficulty,Math.floor(k/n))[k%n]
}

export type WordRound=LockpickRound&Readonly<{day?:string}>
/** variant 'four' gives four locks. day spreads a single-lock Daily and is stamped on the round; it is ignored anywhere else. */
function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',variant?:string,day?:string|null):WordRound{
  const locks=variant==='four'?4:1
  const pool=wordEditionPool(locale,difficulty)
  if(day!=null&&mode==='daily'&&locks===1){
    if(dayMs(day)===null)throw new RangeError('day')
    return Object.freeze({seed,difficulty,mode,locale,version:WORD_EDITION_VERSION,locks,tries:6,
      secrets:Object.freeze([dailyWord(day,difficulty,locale)]),day})
  }
  return Object.freeze({seed,difficulty,mode,locale,version:WORD_EDITION_VERSION,locks,tries:locks===1?6:9,
    secrets:Object.freeze(shuffle(pool,seedFor(WORD_EDITION,seed,difficulty,locale,locks)).slice(0,locks))})
}

function evaluate(input:RoundInput<WordRound,LockpickMoves>):number|null{
  if(!input||!Number.isFinite(input.elapsedMs)||input.elapsedMs<0)return null
  const {round:r,moves}=input
  if(!r||!Number.isSafeInteger(r.seed)||!locales.includes(r.locale)||!levels.includes(r.difficulty)||!modes.includes(r.mode)||
    r.version!==WORD_EDITION_VERSION||(r.locks!==1&&r.locks!==4)||!Array.isArray(r.secrets)||!moves||!Array.isArray(moves.guesses))return null
  // A stamped day belongs only to a single-lock Daily dealt from that day's seed.
  const stamped=Object.hasOwn(r,'day')
  if(stamped&&(r.mode!=='daily'||r.locks!==1||dayMs(r.day)===null||r.seed!==dailySeed('lockpick',r.day!)))return null
  const fresh=generate(r.seed,r.difficulty,r.locale,r.mode,r.locks===4?'four':undefined,stamped?r.day:undefined)
  if(r.tries!==fresh.tries||r.secrets.length!==fresh.secrets.length||r.secrets.some((word,i)=>word!==fresh.secrets[i]))return null
  const view=lockpickView(fresh,moves.guesses)
  return view&&view.over?view.score:null
}

// ---------------------------------------------------------------- practice spacing
/**
 * Advisory spacing for returning single-lock practice. recent: up to the last 20
 * completed single-lock secrets in this locale, newest last; anything else is ignored.
 * Returns a seed whose dayless round avoids them (the first of 64 derived seeds, the
 * given seed first), its word, and how many seeds were skipped. When none avoids
 * them, the least recently seen word wins. Deal the round from the returned seed.
 */
export function spacedWord(seed:number,difficulty:Difficulty,locale:Locale,recent:unknown):{seed:number,word:string,skipped:number}{
  if(!Number.isSafeInteger(seed)||seed<0)throw new RangeError('seed')
  const pool=new Set(wordEditionPool(locale,difficulty))
  const list=Array.isArray(recent)?recent.slice(-20).filter((w):w is string=>typeof w==='string'&&pool.has(w)):[]
  const age=new Map<string,number>()
  list.forEach((w,i)=>age.set(w,list.length-i))
  let best={seed,word:generate(seed,difficulty,locale).secrets[0],skipped:0},bestAge=-1
  for(let k=0;k<64;k++){
    const s=k===0?seed:seedFor(WORD_EDITION,'space',seed,k)
    const word=generate(s,difficulty,locale).secrets[0],a=age.get(word)??Infinity
    if(a===Infinity)return {seed:s,word,skipped:k}
    if(a>bestAge){best={seed:s,word,skipped:k};bestAge=a}
  }
  return best
}

/** Same Plugin as lockpick, with the optional variant 'four'. */
export const wordEdition={generate,validate:(input:Input)=>evaluate(input)!==null,
  score:(input:Input)=>evaluate(input)??0} satisfies Plugin<WordRound,LockpickMoves>

export type WordClass='answer'|'guess'|'proper'|'offensive'|'inflected'|'regional'|'challenging'
const classes=new Map<Locale,Map<string,WordClass>>()
function classMap(locale:Locale){
  let map=classes.get(locale)
  if(map)return map
  map=new Map()
  const b=banks[locale]
  for(const n of [5,4] as const){
    for(const w of Object.values(b.answers[n] as Tiers).flat())map.set(w,'answer')
    for(const w of b.guesses[n])map.set(w,'guess')
  }
  for(const [c,list] of Object.entries(b.classes))for(const w of list as string[])map.set(w,c as WordClass)
  classes.set(locale,map)
  return map
}
/** What the bank knows about a word or a row of dial letters, or null for an unknown word. */
export function wordEditionClass(locale:Locale,word:string|readonly string[]):WordClass|null{
  if(!locales.includes(locale))return null
  const text=typeof word==='string'?word.normalize('NFC').toLowerCase():Array.isArray(word)?word.join(''):''
  return classMap(locale).get(text)??null
}

// ---------------------------------------------------------------- solver

/** Feedback for one lock, identical to lockpickView: locked dials stay 'lock' and neither give nor take a rattle. */
export function wordEditionMarks(secret:readonly string[],guess:readonly string[],locked?:readonly boolean[]):Mark[]{
  const marks:Mark[]=[],spare=new Map<string,number>()
  for(let i=0;i<secret.length;i++){
    if(locked?.[i]||guess[i]===secret[i])marks[i]='lock'
    else{marks[i]='none';spare.set(secret[i],(spare.get(secret[i])??0)+1)}
  }
  for(let i=0;i<secret.length;i++){
    if(marks[i]==='lock')continue
    const left=spare.get(guess[i])??0
    if(left){marks[i]='rattle';spare.set(guess[i],left-1)}
  }
  return marks
}
const code=(m:readonly Mark[])=>m.reduce((n,x)=>n*3+(x==='lock'?2:x==='rattle'?1:0),0)
const byCode=(a:string,b:string)=>a<b?-1:a>b?1:0

export type Lexicon=readonly (readonly string[])[]
/** Words an ordinary player of this language knows: every answer and every extra guess, five dials. */
export function wordEditionLexicon(locale:Locale,scope:'known'|'answers'='known'):Lexicon{
  const b=banks[locale]
  const words=[...Object.values(b.answers[5] as Tiers).flat(),...(scope==='known'?b.guesses[5]:[])].sort(byCode)
  return words.map(w=>lockpickLetters(w,locale))
}

/** Minimax over the candidates: the guess whose largest feedback group is smallest, then the most groups, then code order. */
function best(candidates:Lexicon,locked:readonly boolean[]):readonly string[]{
  if(candidates.length<=2)return candidates[0]
  let pick=candidates[0],worst=Infinity,groups=0
  for(const g of candidates){
    const count=new Map<number,number>()
    let max=0
    for(const c of candidates){
      const k=code(wordEditionMarks(c,g,locked)),n=(count.get(k)??0)+1
      count.set(k,n);if(n>max)max=n
      if(max>worst)break
    }
    if(max<worst||max===worst&&count.size>groups){pick=g;worst=max;groups=count.size}
  }
  return pick
}

const firsts=new Map<string,readonly string[]>()
/**
 * A deterministic player who knows the lexicon, reads only the feedback and
 * always tries a word still consistent with it (so locked dials are kept).
 * Returns the guesses, at most round.tries. The result is checked by lockpickView.
 */
export function solveWordEdition(round:LockpickRound,lexicon:Lexicon=wordEditionLexicon(round.locale),key='known'):string[][]{
  const guesses:string[][]=[]
  const sets=round.secrets.map(()=>lexicon)
  const open=round.secrets.map(()=>true)
  const lockedOf=round.secrets.map(()=>Array<boolean>(LOCKPICK_DIALS).fill(false))
  const cacheKey=round.locale+'/'+key+'/'+lexicon.length
  while(guesses.length<round.tries&&open.some(Boolean)){
    // The unopened lock with the fewest candidates chooses the word.
    let at=-1
    for(let i=0;i<sets.length;i++)if(open[i]&&(at<0||sets[i].length<sets[at].length))at=i
    if(!sets[at].length)break
    let guess:readonly string[]
    if(guesses.length===0&&firsts.has(cacheKey))guess=firsts.get(cacheKey)!
    else{
      guess=best(sets[at],lockedOf[at])
      if(guesses.length===0)firsts.set(cacheKey,guess)
    }
    guesses.push([...guess])
    const view=lockpickView(round,guesses)
    if(!view)throw new Error('solver made an illegal guess')
    view.locks.forEach((lock,i)=>{
      if(!open[i])return
      if(lock.opened){open[i]=false;return}
      const observed=code(lock.marks!),before=lockedOf[i]
      sets[i]=sets[i].filter(c=>code(wordEditionMarks(c,guess,before))===observed&&!(c.join('')===guess.join('')))
      lockedOf[i]=lock.dials.map(d=>d!==null)
    })
  }
  return guesses
}

export type SolveStats={boards:number,solved:number,tries:Record<string,number>,mean:number,worst:number,duplicates:number}
/** Solve every answer of a tier as a single lock. */
export function measureWordEdition(locale:Locale,difficulty:Difficulty,scope:'known'|'answers'='known'):SolveStats{
  const lexicon=wordEditionLexicon(locale,scope),pool=wordEditionPool(locale,difficulty)
  const tries:Record<string,number>={}
  let solved=0,total=0,worst=0,duplicates=0
  for(const secret of pool){
    const round:LockpickRound=Object.freeze({seed:0,difficulty,mode:'endless',locale,version:WORD_EDITION_VERSION,locks:1,tries:6,secrets:[secret]})
    const view=lockpickView(round,solveWordEdition(round,lexicon,scope))!
    const letters=lockpickLetters(secret,locale)
    if(new Set(letters).size<letters.length)duplicates++
    const k=view.solved?String(view.tried):'fail'
    tries[k]=(tries[k]??0)+1
    if(view.solved){solved++;total+=view.tried;worst=Math.max(worst,view.tried)}
  }
  return {boards:pool.length,solved,tries,mean:solved?Math.round(100*total/solved)/100:0,worst,duplicates}
}
