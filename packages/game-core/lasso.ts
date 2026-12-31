import bank from '../../content/lasso/groups.json' with {type:'json'}
import {points,rng,seedFor,shuffle,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'

// Lasso: sixteen words on the sand hide four groups of four. A pull ropes four
// words. If they are one group they are bundled, otherwise the rope snaps.
// The fourth snapped rope ends the round.
export const LASSO_VERSION='r1.'+bank.version
export const LASSO_ROPES=4
export const LASSO_GROUP=20
export const LASSO_MISTAKE=5
export const LASSO_SPEED=20
export const LASSO_FAST_MS=30_000
export const LASSO_SLOW_MS=120_000

export type LassoGroup=Readonly<{id:string,name:string,members:readonly number[]}>
export type LassoRound=Readonly<{
  seed:number,difficulty:Difficulty,mode:Mode,locale:Locale,version:string
  /** false for a calm round: no clock, the speed points come with the last bundle.
   * Only endless practice can be calm, so a daily, duel or war round is always timed. */
  timed:boolean
  /** Sixteen words in reading order, four to a row. */
  words:readonly string[]
  /** members are positions in words. Every position is in exactly one group. */
  groups:readonly LassoGroup[]
}>
export type LassoMoves={pulls:number[][]}
export type LassoView={
  /** Groups bundled so far, in the order they were pulled. */
  bundled:number[]
  /** Per word: already in a bundle. */
  taken:boolean[]
  /** Per pull: the group it bundled, or null for a snapped rope. */
  hits:(number|null)[]
  mistakes:number,ropes:number,solved:boolean,over:boolean
}
export type LassoRefusal='over'|'count'|'taken'|'repeat'

type Entry={id:string,domain:string,name:string,words:string[],also:string[],clash:string[]}
const entries=bank as unknown as Record<Locale,Entry[]>
const domains=bank.domains as string[]
const locales:readonly Locale[]=['en','bs','hr','sr']
const levels:readonly Difficulty[]=['easy','medium','hard']
const modes:readonly Mode[]=['daily','endless','duel','war']
// How many categories share a domain. Unrelated groups are easy to tell apart,
// four kinds of animal are not.
const shapes:Record<Difficulty,readonly (readonly number[])[]>={easy:[[1,1,1,1]],medium:[[2,1,1]],hard:[[3,1],[2,2],[4]]}
const SIDE=4,CELLS=16
const title=(word:string)=>word.charAt(0).toUpperCase()+word.slice(1)
const key=(pull:readonly number[])=>[...pull].sort((a,b)=>a-b).join(',')

function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',variant?:string):LassoRound{
  const pool=entries[locale]
  if(!locales.includes(locale)||!pool||!levels.includes(difficulty))throw new RangeError('Unknown Lasso board')
  const random=rng(seedFor('lasso',seed,difficulty,locale))
  const mixed=<T,>(items:readonly T[])=>shuffle(items,Math.floor(random()*4294967296))
  for(let attempt=0;attempt<500;attempt++){
    const options=shapes[difficulty],shape=options[Math.floor(random()*options.length)]
    const order=mixed(domains),chosen:Entry[]=[]
    let at=0
    for(const count of shape){
      while(at<order.length&&pool.filter(group=>group.domain===order[at]).length<count)at++
      if(at>=order.length)break
      chosen.push(...mixed(pool.filter(group=>group.domain===order[at])).slice(0,count))
      at++
    }
    if(chosen.length!==SIDE)continue
    if(chosen.some(a=>chosen.some(b=>a.clash.includes(b.id))))continue
    // A word that would also fit another category on this board stays off it.
    const picks=chosen.map(group=>mixed(group.words.filter(word=>!chosen.some(other=>other!==group&&other.also.includes(word)))).slice(0,SIDE))
    if(picks.some(list=>list.length<SIDE))continue
    // One solution only: no four words on the board may fit a category that is not on it.
    const board=picks.flat()
    if(pool.some(group=>!chosen.includes(group)&&board.filter(word=>group.words.includes(word)||group.also.includes(word)).length>=SIDE))continue
    const cells=picks.flatMap((list,group)=>list.map(word=>({word,group})))
    let laid=mixed(cells)
    // No row or column may already be a finished group.
    for(let tries=0;tries<40&&lined(laid.map(cell=>cell.group));tries++)laid=mixed(cells)
    const groups=chosen.map((group,n)=>Object.freeze({id:group.id,name:group.name,
      members:Object.freeze(laid.flatMap((cell,i)=>cell.group===n?[i]:[]))}))
    return Object.freeze({seed,difficulty,mode,locale,version:LASSO_VERSION,timed:!(variant==='calm'&&mode==='endless'),
      words:Object.freeze(laid.map(cell=>title(cell.word))),groups:Object.freeze(groups)})
  }
  throw new RangeError('Unknown Lasso board')
}
function lined(group:number[]){
  for(let i=0;i<SIDE;i++){
    const row=[0,1,2,3].map(j=>group[i*SIDE+j]),column=[0,1,2,3].map(j=>group[j*SIDE+i])
    if(row.every(g=>g===row[0])||column.every(g=>g===column[0]))return true
  }
  return false
}

function table(round:LassoRound){
  const view:LassoView={bundled:[],taken:Array(CELLS).fill(false),hits:[],mistakes:0,ropes:LASSO_ROPES,solved:false,over:false}
  const missed=new Set<string>()
  const refuse=(pull:unknown):LassoRefusal|null=>{
    if(view.over)return 'over'
    if(!Array.isArray(pull)||pull.length!==SIDE||pull.some(i=>!Number.isInteger(i)||i<0||i>=CELLS)||new Set(pull).size!==SIDE)return 'count'
    if(pull.some(i=>view.taken[i]))return 'taken'
    if(missed.has(key(pull)))return 'repeat'
    return null
  }
  const make=(pull:readonly number[])=>{
    const hit=round.groups.findIndex(group=>key(group.members)===key(pull))
    view.hits.push(hit<0?null:hit)
    if(hit<0){missed.add(key(pull));view.mistakes++;view.ropes--}
    else{view.bundled.push(hit);for(const i of pull)view.taken[i]=true}
    view.solved=view.bundled.length===round.groups.length
    view.over=view.solved||view.mistakes>=LASSO_ROPES
  }
  return {view,refuse,make}
}

/** The board after these pulls, or null if any pull was not allowed. */
export function lassoView(round:LassoRound,pulls:readonly (readonly number[])[]):LassoView|null{
  const play=table(round)
  for(const pull of pulls){
    if(play.refuse(pull))return null
    play.make(pull)
  }
  return play.view
}
/** Why this pull cannot be made now. A refused pull costs nothing and changes nothing. */
export function lassoRefusal(round:LassoRound,pulls:readonly (readonly number[])[],pull:readonly number[]):LassoRefusal|null{
  const play=table(round)
  for(const earlier of pulls){
    const bad=play.refuse(earlier)
    if(bad)return bad
    play.make(earlier)
  }
  return play.refuse(pull)
}
/** The most words of this pull that sit in one open group: 3 is one word away. */
export function lassoNear(round:LassoRound,pull:readonly number[]){
  return Math.max(0,...round.groups.map(group=>pull.filter(i=>group.members.includes(i)).length))
}
/** Speed points: all of them up to 30 seconds, none from 120 seconds on. */
export function lassoSpeed(elapsedMs:number){
  return Math.round(LASSO_SPEED*Math.min(1,Math.max(0,(LASSO_SLOW_MS-elapsedMs)/(LASSO_SLOW_MS-LASSO_FAST_MS))))
}
export function lassoScore(round:LassoRound,view:LassoView,elapsedMs:number){
  const speed=view.solved?(round.timed?lassoSpeed(elapsedMs):LASSO_SPEED):0
  return points(LASSO_GROUP*view.bundled.length-LASSO_MISTAKE*view.mistakes+speed)
}
/** The four right pulls, for machine checks and the daily calendar. */
export function lassoSolution(round:LassoRound):LassoMoves{
  return {pulls:round.groups.map(group=>[...group.members])}
}

const plain=(round:LassoRound)=>JSON.stringify([round.seed,round.difficulty,round.mode,round.locale,round.version,round.timed,
  [...round.words],round.groups.map(group=>[group.id,group.name,[...group.members]])])
function evaluate(input:RoundInput<LassoRound,LassoMoves>):{round:LassoRound,view:LassoView}|null{
  try{
    if(!input||typeof input!=='object')return null
    const {round,moves,elapsedMs}=input
    if(typeof elapsedMs!=='number'||!Number.isFinite(elapsedMs)||elapsedMs<0)return null
    if(!round||typeof round!=='object'||!moves||typeof moves!=='object'||!Array.isArray(moves.pulls))return null
    if(!Number.isSafeInteger(round.seed)||!locales.includes(round.locale)||!levels.includes(round.difficulty)||!modes.includes(round.mode))return null
    if(typeof round.timed!=='boolean'||round.version!==LASSO_VERSION)return null
    // Never trust the words or groups that came back: deal the board again.
    const fresh=generate(round.seed,round.difficulty,round.locale,round.mode,round.timed?undefined:'calm')
    if(plain(fresh)!==plain(round))return null
    if(moves.pulls.length>2*LASSO_ROPES-1)return null
    const view=lassoView(fresh,moves.pulls)
    return view&&view.over?{round:fresh,view}:null
  }catch{return null}
}

export const lasso={
  generate,
  validate:(input:RoundInput<LassoRound,LassoMoves>)=>evaluate(input)!==null,
  score:(input:RoundInput<LassoRound,LassoMoves>)=>{
    const result=evaluate(input)
    return result?lassoScore(result.round,result.view,input.elapsedMs):0
  }
} satisfies Plugin<LassoRound,LassoMoves>
