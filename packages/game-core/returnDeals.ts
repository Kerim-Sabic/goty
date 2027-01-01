import {rng,seedFor,type Difficulty,type GameId,type Locale} from './common.ts'
import {instinctDeal,rangeVariant} from './instinct.ts'
import {atlasEdition,atlasRegions} from './atlasEdition.ts'
import {compareEdition} from './compareEdition.ts'
import {linkEdition} from './linkEdition.ts'

// Returning players: space out recent concepts in fresh single-player Endless
// rounds of four editions only (Instinct, Atlas Touchdown, Top That compare-1,
// Lasso links-1).
//
//   const recent = returnHints(game, locale, save.history)      // plain strings, newest first
//   const seed = pickReturnSeed(game, seed, difficulty, locale, recent, variant)
//
// Only the returned seed goes on the ticket. The board is then the ordinary
// board of that seed, so validation, scoring and replay never see this module.
// Never call it for an issued, saved, Daily, duel, war or room ticket.

export const RETURN_EDITION={perfect:'instinct-1',touchdown:'atlas-1',top:'compare-1',lasso:'links-1'} as const
type Spaced=keyof typeof RETURN_EDITION
/** Candidate seeds tried per pick, the requested one first. Each costs one deal. */
export const RETURN_CANDIDATES:Readonly<Record<Spaced,number>>={perfect:12,touchdown:24,top:6,lasso:6}
/** Completed rounds remembered per game. Lasso and Top re-deal each one, so they look back less far. */
export const RETURN_ROUNDS:Readonly<Record<Spaced,number>>={perfect:20,touchdown:20,top:10,lasso:12}
export const RETURN_HINTS=20
export const RETURN_HINT_CHARS=64
const SCAN=60,UNITS=5
const levels:readonly Difficulty[]=['easy','medium','hard']
const locales:readonly Locale[]=['en','bs','hr','sr']
const UNIT=/^[A-Za-z0-9_-]{1,24}$/

const spaced=(game:unknown):game is Spaced=>typeof game==='string'&&Object.hasOwn(RETURN_EDITION,game)
const seedOk=(seed:unknown):seed is number=>Number.isSafeInteger(seed)&&(seed as number)>=0&&(seed as number)<=0xffffffff

/** Retain only a variant that participates in the actual deal. */
function only(game:Spaced,variant:unknown):string|undefined{
  if(typeof variant!=='string')return
  if(game==='perfect'&&rangeVariant(variant))return variant
  if(game==='touchdown')return (atlasRegions as readonly string[]).includes(variant)?variant:undefined
  return game!=='top'&&variant==='calm'?variant:undefined
}
function deal(game:Spaced,seed:number,difficulty:Difficulty,locale:Locale,variant?:string):string[]{
  if(game==='perfect')return instinctDeal(seed,difficulty,locale,'endless',variant).trials.map(t=>t.kind).sort()
  if(game==='touchdown')return [atlasEdition.generate(seed,difficulty,locale,'endless',variant).qid]
  if(game==='top')return [...compareEdition.generate(seed,difficulty,locale,'endless').groups].sort()
  return linkEdition.generate(seed,difficulty,locale,'endless',variant).groups.map(g=>g.id).sort()
}
// The same history is read again before every pick. Remember recent deals so that
// only new rounds cost a generator call. Bounded, insertion order, pure values.
const CACHE=256,known=new Map<string,readonly string[]|null>()
/** The concepts one fresh Endless deal presents, as plain ids. Throws if the generator refuses. */
function concepts(game:Spaced,seed:number,difficulty:Difficulty,locale:Locale,variant?:string):readonly string[]{
  const key=game+'/'+seed+'/'+difficulty+'/'+locale+'/'+(variant??'')
  let units=known.get(key)
  if(units===undefined){
    try{units=Object.freeze(deal(game,seed,difficulty,locale,variant))}catch{units=null}
    if(known.size>=CACHE)known.delete(known.keys().next().value!)
    known.set(key,units)
  }
  if(!units)throw new RangeError('No deal')
  return units
}
const hint=(units:readonly string[])=>{
  const text=units.join('.')
  return units.length&&units.length<=UNITS&&units.every(u=>UNIT.test(u))&&text.length<=RETURN_HINT_CHARS?text:undefined
}
const size=(list:unknown)=>{const n=field(list,'length');return Number.isSafeInteger(n)&&n>0?n as number:0}
// Plain data properties only: no getters run, a hostile object reads as nothing.
const field=(o:unknown,k:string)=>{
  try{
    if(!o||typeof o!=='object')return
    const d=Object.getOwnPropertyDescriptor(o,k)
    return d&&'value' in d?d.value:undefined
  }catch{return}
}

/** Hints for the next pick: one per completed Endless round of this game's edition in this
 * locale, newest first, at most 20. Undefined for a game this module does not space. */
export function returnHints(game:GameId,locale:Locale,history:unknown):string[]|undefined{
  if(!spaced(game)||!locales.includes(locale))return
  const out:string[]=[]
  if(!Array.isArray(history))return out
  const length=Math.min(size(history),SCAN)
  for(let i=0;i<length&&out.length<RETURN_ROUNDS[game];i++){
    const e=field(history,String(i))
    if(field(e,'game')!==game||field(e,'edition')!==RETURN_EDITION[game]||field(e,'mode')!=='endless'||field(e,'locale')!==locale)continue
    const seed=field(e,'seed'),difficulty=field(e,'difficulty'),variant=field(e,'variant'),score=field(e,'score')
    if(!seedOk(seed)||!(levels as readonly unknown[]).includes(difficulty)||typeof score!=='number'||!Number.isFinite(score))continue
    try{
      const text=hint(concepts(game,seed,difficulty as Difficulty,locale,only(game,variant)))
      if(text)out.push(text)
    }catch{}
  }
  return out
}

/** Bounded, untrusted hints: at most 20 plain strings of at most 64 characters, each a dot-joined set of ids. */
function readHints(recent:unknown):string[][]{
  if(!Array.isArray(recent))return []
  const out:string[][]=[]
  const length=Math.min(size(recent),RETURN_HINTS)
  for(let i=0;i<length;i++){
    const text=field(recent,String(i))
    if(typeof text!=='string'||text.length>RETURN_HINT_CHARS)continue
    const units=text.split('.')
    if(units.length<=UNITS&&units.every(u=>UNIT.test(u)))out.push(units)
  }
  return out
}

/** A seed for a fresh Endless round of one of the four editions, at the requested difficulty and
 * variant (Atlas region, calm). Prefers concepts the player has not met recently and never repeats
 * a recent deal when another candidate avoids it. Deterministic in its arguments. With no usable
 * hints, or for any other game, returns the requested seed. */
export function pickReturnSeed(game:GameId,seed:number,difficulty:Difficulty,locale:Locale,recent:unknown,variant?:string|null):number{
  if(!spaced(game)||!seedOk(seed)||!levels.includes(difficulty)||!locales.includes(locale))return seed
  const seen=readHints(recent)
  if(!seen.length)return seed
  const v=only(game,variant)
  const random=rng(seedFor('return-1',game,seed))
  let best=seed,bestCost=Infinity
  for(let n=0;n<RETURN_CANDIDATES[game];n++){
    const candidate=n===0?seed:Math.floor(random()*4294967296)
    let units:readonly string[]
    try{units=concepts(game,candidate,difficulty,locale,v)}catch{continue}
    let cost=0
    for(const [i,past] of seen.entries()){
      const weight=RETURN_HINTS-i,shared=units.filter(u=>past.includes(u)).length
      cost+=weight*shared
      if(shared===units.length&&shared===past.length)cost+=1000*weight
    }
    // Strictly better only: the requested seed wins every tie.
    if(cost<bestCost){best=candidate;bestCost=cost}
    if(cost===0)break
  }
  return best
}
