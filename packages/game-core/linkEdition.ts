import bank from '../../content/lasso/links-v1/groups.json' with {type:'json'}
import {rng,seedFor,shuffle,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'
import {lassoScore,lassoView,type LassoMoves,type LassoRound,type LassoView} from './lasso.ts'
import {dailyOrdinal,paletteAt} from './dailyDeck.ts'

// Lasso edition links-1: the same sixteen words and four groups of four, the
// same pulls, ropes, scoring and board receipt as legacy Lasso, dealt from a
// new hand-curated bank of semantic categories.
//
// What is new is misdirection. A word may genuinely fit a second category
// (Mars is a planet and a Roman god). The bank declares those overlaps by hand,
// and medium and hard boards deal them on purpose as lures. An incidence solver
// then proves the board still has exactly one way to split into four groups:
// every set of four words that fits any category in the bank is a candidate,
// and the board is kept only if exactly one choice of four disjoint candidates
// covers all sixteen words.
export const LINK_EDITION='links-1'
export const LINK_EDITION_VERSION=LINK_EDITION+'.'+bank.version

type Entry=Readonly<{id:string,domain:string,name:string,words:readonly string[],also:readonly string[],clash:readonly string[]}>
type Library={groups:readonly Entry[],byId:ReadonlyMap<string,Entry>,fits:ReadonlyMap<string,readonly string[]>,
  links:ReadonlyMap<string,ReadonlySet<string>>,domains:readonly string[]}

/** What makes a board hard to read, and whether it has one answer. */
export type LinkAudit=Readonly<{
  /** Ways to split the sixteen words into four categories of the bank. A dealt board always has 1. Counted up to 2. */
  solutions:number
  /** Words on the board that also fit another category on the board. */
  lures:number
  /** Sets of four words that fit some category but are not one of the four groups: tempting, always wrong. */
  decoys:number
  /** Categories not on the board that four or more of its words would fit. */
  phantoms:number
  /** How many different domains the four groups come from. */
  domains:number
}>

const locales:readonly Locale[]=['en','bs','hr','sr']
const levels:readonly Difficulty[]=['easy','medium','hard']
const modes:readonly Mode[]=['daily','endless','duel','war']
const SIDE=4,CELLS=16,ATTEMPTS=1500
const title=(word:string)=>word.charAt(0).toUpperCase()+word.slice(1)
const untitle=(word:string)=>word.charAt(0).toLowerCase()+word.slice(1)

const libraries=new Map<Locale,Library>()
function library(locale:Locale):Library{
  const known=libraries.get(locale)
  if(known)return known
  const groups=(bank as unknown as Record<string,Entry[]>)[locale]
  if(!locales.includes(locale)||!Array.isArray(groups))throw new RangeError('Unknown Lasso board')
  const byId=new Map(groups.map(g=>[g.id,g]))
  const fits=new Map<string,string[]>()
  for(const g of groups)for(const w of g.words)fits.set(w,[g.id])
  for(const g of groups)for(const w of g.also)fits.get(w)!.push(g.id)
  const links=new Map<string,Set<string>>(groups.map(g=>[g.id,new Set<string>()]))
  for(const [,ids] of fits)for(const a of ids)for(const b of ids)if(a!==b){links.get(a)!.add(b)}
  const made:Library={groups,byId,fits,links,domains:[...new Set(groups.map(g=>g.domain))]}
  libraries.set(locale,made)
  return made
}

const combos4=(items:readonly number[])=>{
  const out:number[]=[]
  for(let a=0;a<items.length;a++)for(let b=a+1;b<items.length;b++)for(let c=b+1;c<items.length;c++)for(let d=c+1;d<items.length;d++)
    out.push((1<<items[a])|(1<<items[b])|(1<<items[c])|(1<<items[d]))
  return out
}
/** Exact covers of all sixteen cells by disjoint candidate sets, counted up to cap. */
function covers(masks:readonly number[],cap:number){
  let found=0
  const walk=(used:number)=>{
    if(used===0xffff){found++;return}
    let low=0
    while(used&(1<<low))low++
    for(const m of masks){
      if(found>=cap)return
      if(m&(1<<low)&&!(m&used))walk(used|m)
    }
  }
  walk(0)
  return found
}
function audit(lib:Library,words:readonly string[],owners:readonly string[]):LinkAudit{
  const onBoard=new Set(owners)
  const at=new Map<string,number[]>()
  words.forEach((w,i)=>{for(const id of lib.fits.get(w)??[]){const list=at.get(id)??[];list.push(i);at.set(id,list)}})
  const masks=new Set<number>()
  let phantoms=0
  for(const [id,cells] of at){
    if(cells.length<SIDE)continue
    if(!onBoard.has(id))phantoms++
    for(const m of combos4(cells))masks.add(m)
  }
  const intended=new Set([...onBoard].map(id=>owners.reduce((m,o,i)=>o===id?m|(1<<i):m,0)))
  const lures=words.filter((w,i)=>(lib.fits.get(w)??[]).some(id=>id!==owners[i]&&onBoard.has(id))).length
  return Object.freeze({solutions:covers([...masks],2),lures,decoys:[...masks].filter(m=>!intended.has(m)).length,phantoms,
    domains:new Set([...onBoard].map(id=>lib.byId.get(id)!.domain)).size})
}
/** The audit of a dealt board: recomputed from the bank, never taken from the round. */
export function linkAudit(round:LassoRound):LinkAudit{
  const lib=library(round.locale)
  const words=round.words.map(untitle),owners=Array<string>(CELLS)
  for(const g of round.groups)for(const i of g.members)owners[i]=g.id
  return audit(lib,words,owners)
}
function suits(level:Difficulty,a:LinkAudit){
  if(a.solutions!==1)return false
  if(level==='easy')return a.lures===0&&a.decoys===0&&a.domains===SIDE
  if(level==='medium')return a.lures>=1&&a.lures<=2&&a.phantoms===0
  return a.lures>=3||a.lures>=2&&a.phantoms>=1
}

// Dailies of 2027–2031 (seed = dailySeed('lasso', day)) draw their four categories from the day's palette:
// LINK_DAILY_PALETTE categories, none of them in yesterday's palette, preferring those left out longest
// (dailyDeck.ts paletteAt). So no category is dealt on two days in a row, and the palette chain is a few set
// shuffles, never a replay of earlier boards. Level rules, lures and the one-solution audit are checked against
// the whole bank, as for any board. A palette that cannot make a board of its level falls back to the whole
// bank; in 2027–2031 that never happens at medium in any locale (tests/daily-deck.test.mjs).
// 40 is the smallest palette with no such fallback: medium boards need linked categories to set their lures.
export const LINK_DAILY_PALETTE=40
function palette(lib:Library,locale:Locale,difficulty:Difficulty,day:number):readonly Entry[]{
  return paletteAt(LINK_EDITION+'/daily/'+locale+'/'+difficulty,lib.groups.length,LINK_DAILY_PALETTE,day).map(i=>lib.groups[i])
}

function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',variant?:string):LassoRound{
  if(!levels.includes(difficulty))throw new RangeError('Unknown Lasso board')
  const day=mode==='daily'?dailyOrdinal('lasso',seed):undefined
  if(day!==undefined){
    const lib=library(locale)
    const board=deal(seed,difficulty,locale,mode,variant,{...lib,groups:palette(lib,locale,difficulty,day)},lib)
    if(board)return board
  }
  const board=deal(seed,difficulty,locale,mode,variant,library(locale),library(locale))
  if(board)return board
  throw new RangeError('Unknown Lasso board')
}
function deal(seed:number,difficulty:Difficulty,locale:Locale,mode:Mode,variant:string|undefined,
  pool:Library,full:Library):LassoRound|null{
  const lib=pool
  const random=rng(seedFor(LINK_EDITION,seed,difficulty,locale))
  const mixed=<T,>(items:readonly T[])=>shuffle(items,Math.floor(random()*4294967296))
  const one=<T,>(items:readonly T[]):T|undefined=>items[Math.floor(random()*items.length)]
  const fine=(chosen:readonly Entry[],g:Entry)=>!chosen.includes(g)&&!chosen.some(c=>c.clash.includes(g.id))
  const near=(chosen:readonly Entry[])=>lib.groups.filter(g=>fine(chosen,g)&&chosen.some(c=>c.domain===g.domain||lib.links.get(c.id)!.has(g.id)))
  const linked=(chosen:readonly Entry[])=>lib.groups.filter(g=>fine(chosen,g)&&chosen.some(c=>lib.links.get(c.id)!.has(g.id)))
  const pickGroups=():Entry[]|null=>{
    const chosen:Entry[]=[]
    const add=(g:Entry|undefined)=>{if(g)chosen.push(g);return !!g}
    if(difficulty==='easy'){
      for(const domain of mixed(lib.domains)){
        if(chosen.length===SIDE)break
        const g=one(lib.groups.filter(g=>g.domain===domain&&fine(chosen,g)&&!chosen.some(c=>lib.links.get(c.id)!.has(g.id))))
        add(g)
      }
    }else if(difficulty==='medium'){
      if(!add(one(lib.groups)))return null
      add(random()<0.6?one(linked(chosen))??one(near(chosen)):one(near(chosen)))
      while(chosen.length<SIDE&&add(one(lib.groups.filter(g=>fine(chosen,g)&&!chosen.some(c=>c.domain===g.domain)))));
    }else{
      if(!add(one(lib.groups.filter(g=>lib.links.get(g.id)!.size>0))))return null
      // Two categories that share words, then the rest close by: linked, the same domain, or anywhere.
      if(!add(one(linked(chosen))))return null
      while(chosen.length<SIDE){
        const roll=random(),pool=roll<0.45?linked(chosen):roll<0.8?near(chosen):lib.groups.filter(g=>fine(chosen,g))
        if(!add(one(pool.length?pool:lib.groups.filter(g=>fine(chosen,g)))))break
      }
    }
    return chosen.length===SIDE?chosen:null
  }
  for(let attempt=0;attempt<ATTEMPTS;attempt++){
    const chosen=pickGroups()
    if(!chosen)continue
    const ids=chosen.map(g=>g.id)
    const foreign=(g:Entry,w:string)=>lib.fits.get(w)!.some(id=>id!==g.id&&ids.includes(id))
    const want=difficulty==='easy'?0:difficulty==='medium'?1+(random()<0.4?1:0):3+(random()<0.5?1:0)
    const lures=new Map<string,string[]>(ids.map(id=>[id,[]]))
    let taken=0
    for(const [g,w] of mixed(chosen.flatMap(g=>g.words.filter(w=>foreign(g,w)).map(w=>[g,w] as const)))){
      if(taken>=want)break
      const mine=lures.get(g.id)!
      if(mine.length<2){mine.push(w);taken++}
    }
    if(difficulty==='medium'&&taken<1||difficulty==='hard'&&taken<2)continue
    const picks=chosen.map(g=>[...lures.get(g.id)!,...mixed(g.words.filter(w=>!foreign(g,w)))].slice(0,SIDE))
    if(picks.some(p=>p.length<SIDE))continue
    const cells=mixed(picks.flatMap((list,group)=>list.map(word=>({word,group}))))
    const report=audit(full,cells.map(c=>c.word),cells.map(c=>ids[c.group]))
    if(!suits(difficulty,report))continue
    let laid=cells
    // No row or column may already be a finished group.
    for(let tries=0;tries<40&&lined(laid.map(cell=>cell.group));tries++)laid=mixed(cells)
    if(lined(laid.map(cell=>cell.group)))continue
    const groups=chosen.map((group,n)=>Object.freeze({id:group.id,name:group.name,
      members:Object.freeze(laid.flatMap((cell,i)=>cell.group===n?[i]:[]))}))
    return Object.freeze({seed,difficulty,mode,locale,version:LINK_EDITION_VERSION,timed:!(variant==='calm'&&mode==='endless'),
      words:Object.freeze(laid.map(cell=>title(cell.word))),groups:Object.freeze(groups)})
  }
  return null
}
function lined(group:number[]){
  for(let i=0;i<SIDE;i++){
    const row=[0,1,2,3].map(j=>group[i*SIDE+j]),column=[0,1,2,3].map(j=>group[j*SIDE+i])
    if(row.every(g=>g===row[0])||column.every(g=>g===column[0]))return true
  }
  return false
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
    if(typeof round.timed!=='boolean'||round.version!==LINK_EDITION_VERSION)return null
    // Never trust the words or groups that came back: deal the board again.
    const fresh=generate(round.seed,round.difficulty,round.locale,round.mode,round.timed?undefined:'calm')
    if(plain(fresh)!==plain(round))return null
    if(moves.pulls.length>2*SIDE-1)return null
    const view=lassoView(fresh,moves.pulls)
    return view&&view.over?{round:fresh,view}:null
  }catch{return null}
}

/** Lasso links-1. Same round, moves, view, score and receipt as legacy Lasso. */
export const linkEdition={
  generate,
  validate:(input:RoundInput<LassoRound,LassoMoves>)=>evaluate(input)!==null,
  score:(input:RoundInput<LassoRound,LassoMoves>)=>{
    const result=evaluate(input)
    return result?lassoScore(result.round,result.view,input.elapsedMs):0
  }
} satisfies Plugin<LassoRound,LassoMoves>
