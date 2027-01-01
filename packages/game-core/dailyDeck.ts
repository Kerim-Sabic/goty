import {dailySeed,seedFor,shuffle,utcDate,type GameId} from './common.ts'

// Daily spacing for seed-only plugins. A Daily is dealt with dailySeed(game, day), so the seed alone names the
// day: dailyOrdinal() turns it back into the day's index in the 2027–2031 window from a lazily built index.
// A seed that is not a Daily seed of the window, in Daily mode or not, gets undefined, and the plugin deals as
// it always did: nothing outside the window, no Endless, duel or war round, and no older board changes.
//
// deckAt() is a spaced deck over the window: one shuffle of the whole bank per cycle, and the first `gap`
// slots of a cycle avoid the last `gap` items of the cycle before, so an item never returns within `gap` days
// and every item is shown once per cycle. It depends only on its key and cycle number, never on dealt boards,
// so a cold load costs a few shuffles, not a replay of history.

export const DECK_FIRST='2027-01-01'
export const DECK_LAST='2031-12-31'
const DAY=86400000
export const DECK_DAYS=(Date.parse(DECK_LAST)-Date.parse(DECK_FIRST))/DAY+1

const ordinals=new Map<GameId,ReadonlyMap<number,number>>()
/** Every Daily seed of one game in the window and its day index. Built once per game; a collision throws. */
export function dailyIndex(game:GameId):ReadonlyMap<number,number>{
  let index=ordinals.get(game)
  if(!index){
    const built=new Map<number,number>(),start=Date.parse(DECK_FIRST)
    for(let k=0;k<DECK_DAYS;k++){
      const seed=dailySeed(game,utcDate(start+k*DAY))
      if(built.has(seed))throw new RangeError('Daily seed collision')
      built.set(seed,k)
    }
    ordinals.set(game,index=built)
  }
  return index
}
/** The window's day index of a Daily seed, or undefined for any other seed. */
export function dailyOrdinal(game:GameId,seed:number):number|undefined{
  return Number.isSafeInteger(seed)?dailyIndex(game).get(seed):undefined
}

type Deck={size:number,gap:number,spread:number,family?:(i:number)=>unknown,order:number[]}
const decks=new Map<string,Deck>()
/**
 * Item index at position p of a spaced deck: positions are consumed in order, size items per cycle.
 * gap: an item is never repeated within `gap` positions; needs size >= 2*gap. spread: where the bank allows,
 * the next item's family differs from the families of the last `spread` items (a preference, never at the cost
 * of the gap). The same key, size and settings always give the same deck.
 */
export function deckAt(key:string,size:number,gap:number,p:number,family?:(i:number)=>unknown,spread=0):number{
  if(!Number.isSafeInteger(p)||p<0||!Number.isSafeInteger(size)||size<1||!Number.isSafeInteger(gap)||gap<0||2*gap>size)
    throw new RangeError('deck')
  const id=key+'|'+size+'|'+gap+'|'+spread
  let deck=decks.get(id)
  if(!deck)decks.set(id,deck={size,gap,spread,family,order:[]})
  const {order}=deck
  while(order.length<=p){
    const c=order.length/size
    const left=shuffle(Array.from({length:size},(_,i)=>i),seedFor('daily-deck',key,size,c))
    const tail=new Set(order.slice(order.length-gap))
    for(let q=0;q<size;q++){
      const recent=new Set(spread&&family?order.slice(Math.max(0,order.length-spread)).map(family):[])
      const allowed=(i:number)=>q>=gap||!tail.has(i)
      let at=left.findIndex(i=>allowed(i)&&!(family&&recent.has(family(i))))
      if(at<0)at=left.findIndex(allowed)
      order.push(left.splice(at,1)[0])
    }
  }
  return order[p]
}

type Chain={size:number,take:number,lru:boolean,days:number[][],last:number[]}
const chains=new Map<string,Chain>()
/**
 * Day k's palette: `take` of the size items, never one of day k-1's, as a sorted index list. Each day is one
 * seeded shuffle of what yesterday left out, so neighbouring palettes are disjoint by construction. lru: prefer
 * items that have been out of the palette longest (ties in shuffle order). A cold load for day k computes k+1
 * small shuffles of sets, never a dealt board. Needs take <= size - take.
 */
export function paletteAt(key:string,size:number,take:number,k:number,lru=true):readonly number[]{
  if(!Number.isSafeInteger(k)||k<0||!Number.isSafeInteger(size)||!Number.isSafeInteger(take)||take<1||2*take>size)
    throw new RangeError('palette')
  const id=key+'|'+size+'|'+take+'|'+lru
  let c=chains.get(id)
  if(!c)chains.set(id,c={size,take,lru,days:[],last:Array(size).fill(-1)})
  while(c.days.length<=k){
    const d=c.days.length,before=new Set(d?c.days[d-1]:[])
    const free=shuffle(Array.from({length:size},(_,i)=>i).filter(i=>!before.has(i)),seedFor('daily-palette',key,size,take,d))
    if(lru)free.sort((a,b)=>c!.last[a]-c!.last[b])
    const today=free.slice(0,take).sort((a,b)=>a-b)
    for(const i of today)c.last[i]=d
    c.days.push(today)
  }
  return c.days[k]
}
