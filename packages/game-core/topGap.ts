import panels from '../../content/top/panels.json' with {type:'json'}
import {rng,seedFor,shuffle,type Locale} from './common.ts'
import {topCards,topKinds,topMark,topName,topScope,topTurns,topValue,
  type TopFact,type TopKind,type TopRound,type TopSide} from './top.ts'

export type GapPrior = {round:TopRound,picks:readonly TopSide[]}
export type GapChoice = 0|1|2
export type GapCard = Readonly<{name:string,mark:string,value:number,display:string}>
type Pair<T> = readonly [T,T]
const commit = Symbol('commit')
const advance = Symbol('advance')
export type GapLeg = Readonly<{
  leg:1|2|3
  kind:TopKind
  scope:string
  origin:'last'|'earlier'|'reference'|'fresh'|'carry'
  anchors:Pair<GapCard>
  target:Readonly<{name:string,mark:string}>
  [commit]:(choice:GapChoice)=>GapReview
}>
export type GapReview = Readonly<{
  leg:GapLeg
  choice:GapChoice
  correct:GapChoice
  ordered:readonly [GapCard,GapCard,GapCard]
  gaps:Pair<number>
  hasNext:boolean
  [advance]:()=>GapLeg|null
}>

const languages:Locale[] = ['en','bs','hr','sr']
const compatible = (a:TopFact,b:TopFact)=>a.value!==b.value &&
  (a.mark && b.mark ? a.mark!==b.mark : languages.every(l=>topMark(a,l)!==topMark(b,l)))

type Range = {
  anchors:Pair<TopFact>
  bins:[TopFact[],TopFact[],TopFact[]]
  origin:GapLeg['origin']
}

// Only compare the published values. A tied rounded mass or year cannot be placed.
function range(pool:TopFact[],a:TopFact,b:TopFact,origin:GapLeg['origin']):Range|null {
  if(!compatible(a,b))return null
  const [low,high]=a.value<b.value?[a,b]:[b,a]
  const bins:Range['bins']=[[],[],[]]
  for(const f of pool){
    if(!compatible(f,low)||!compatible(f,high))continue
    bins[f.value<low.value?0:f.value<high.value?1:2].push(f)
  }
  return bins.every(bin=>bin.length)?{anchors:[low,high],bins,origin}:null
}

function reference(pool:TopFact[],fixed:readonly TopFact[],origin:GapLeg['origin']){
  for(const a of fixed){
    // A minimum or maximum makes one outside slot empty with every partner.
    if(!pool.some(f=>f.value<a.value)||!pool.some(f=>f.value>a.value))continue
    for(const b of pool){
      const match=range(pool,a,b,origin)
      if(match)return match
    }
  }
  return null
}

function deal(seed:number,locale:Locale,kind:TopKind,leg:GapLeg['leg'],match:Range,pool:TopFact[]):GapLeg {
  const {anchors:[low,high],bins,origin}=match
  // No resampling based on continuation. Even a singleton or terminal slot gets 1/3.
  const roll=rng(seedFor('gap-slot-v1',seed,leg,kind,low.qid,high.qid))
  const correct=Math.floor(roll()*3) as GapChoice
  const bin=bins[correct]
  const fact=bin[Math.floor(roll()*bin.length)]
  const title=(f:TopFact)=>Object.freeze({name:topName(f,locale),mark:topMark(f,locale)})
  const card=(f:TopFact)=>Object.freeze({...title(f),value:f.value,display:topValue(kind,f.value)})
  const question:GapLeg=Object.freeze({
    leg,kind,scope:topScope[kind][locale],origin,target:title(fact),
    anchors:Object.freeze([card(low),card(high)] as const),
    [commit](choice:GapChoice):GapReview {
      const sorted=[low,high]
      sorted.splice(correct,0,fact)
      const [a,b,c]=sorted
      const remaining=pool.filter(f=>f.value!==low.value&&f.value!==high.value&&f.value!==fact.value)
      const carry=leg===3?null:range(remaining,fact,low,'carry')??
        range(remaining,fact,high,'carry')??reference(remaining,[fact],'carry')
      return Object.freeze({
        leg:question,choice,correct,
        ordered:Object.freeze([card(a),card(b),card(c)] as const),
        gaps:Object.freeze([b.value-a.value,c.value-b.value] as const),
        hasNext:!!carry,
        [advance]:()=>carry?deal(seed,locale,kind,leg===1?2:3,carry,remaining):null
      })
    }
  })
  return question
}

/** Caller supplies only a finished local solo round. No ticket or persistence here. */
export function startGap(seed:number,locale:Locale,prior?:GapPrior):GapLeg {
  if(!Number.isSafeInteger(seed)||!languages.includes(locale))throw new RangeError('Invalid gap input')
  let kind=topKinds[Math.floor(rng(seedFor('gap-kind-v1',seed))()*topKinds.length)]
  let prefix:ReturnType<typeof topTurns>=[]
  if(prior?.round?.mode==='endless'&&Array.isArray(prior.round.sequence)&&
      prior.round.sequence.length===11&&Array.from(prior.round.sequence).every(id=>typeof id==='string')&&
      Array.isArray(prior.picks)&&prior.picks.length<=10&&
      topCards(prior.round,{picks:[...prior.picks]}).length){
    kind=prior.round.kind
    prefix=topTurns(prior.round).slice(0,prior.picks.length).reverse()
  }
  const used=new Set(prefix.flatMap(t=>t.pair.map(f=>f.value)))
  const pool=shuffle<TopFact>(panels[kind].filter(f=>!used.has(f.value)),seedFor('gap-pool-v1',seed,kind))
  for(const [i,t] of prefix.entries()){
    const match=range(pool,t.pair[0],t.pair[1],i?'earlier':'last')
    if(match)return deal(seed,locale,kind,1,match,pool)
  }
  const last=prefix[0]
  const match=last&&reference(pool,[last.pair[1-last.winner],last.pair[last.winner]],'reference')
  const start=match||reference(pool,pool,'fresh')
  if(!start)throw new Error('No playable range')
  return deal(seed,locale,kind,1,start,pool)
}

export function reviewGap(leg:GapLeg,choice:GapChoice):GapReview {
  if(choice!==0&&choice!==1&&choice!==2)throw new RangeError('Invalid gap choice')
  return leg[commit](choice)
}
export const nextGap=(review:GapReview):GapLeg|null=>review[advance]()
export const retryGap=(review:GapReview):GapLeg=>review.leg
