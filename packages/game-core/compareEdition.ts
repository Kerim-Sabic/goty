import {catalog,families,type Panel,type Topic} from '../../content/top/compare-v1/catalog.ts'
import type {Observation} from '../../content/top/compare-v1/facts.ts'
import {sources} from '../../content/top/compare-v1/sources.ts'
import {rng,seedFor,shuffle,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'
import type {Card} from './progress.ts'
import {topName,type TopFact,type TopKind,type TopMoves,type TopRound,type TopSide,type TopTurn} from './top.ts'

export const COMPARE_EDITION='compare-1' as const
export type CompareRound=TopRound & Readonly<{
  edition:typeof COMPARE_EDITION
  groups:readonly Topic[]
}>
export type CompareTurn=TopTurn & {
  topic:Topic
  panel:Panel
  pair:[Observation,Observation]
  carry:TopSide|null
}
export function isCompareRound(round:unknown):round is CompareRound {
  return !!round && typeof round==='object' && (round as CompareRound).edition===COMPARE_EDITION
}

const other=(side:TopSide):TopSide=>side===0?1:0
const wins=(p:Panel,a:Observation,b:Observation)=>p.unit==='year'?a.value<b.value:a.value>b.value
// The opening family fills the legacy discriminator. Only the current panel
// determines question, unit and ordering inside the edition.
const kindOf=(p:Panel):TopKind=>p.unit==='year'?'birth':p.unit==='people'?'views':p.unit==='km'?'area':'mass'

type Opening={winner:Observation,loser:Observation,gap:number,spread:number}
const openings=new Map<Topic,Opening[]>()
function eligible(topic:Topic,p:Panel,a:Observation,b:Observation){
  if(topic==='capsule' && (a.source==='cinema')===(b.source==='cinema'))return false
  const gap=Math.abs(a.value-b.value)
  return gap>=(p.minGap??1) && gap*100>=Math.min(a.value,b.value)*(p.minPercent??0)
}

// Only keep openings where *both* a successful defence and an upset are
// possible at a strictly smaller gap. Never deal a known maximum as a free
// second point. Lazy, bounded quadratic catalogue work, no retries or I/O.
function pool(topic:Topic,p:Panel) {
  const ready=openings.get(topic)
  if(ready)return ready
  const rows:Opening[]=[]
  for(const winner of p.facts){
    const weaker:Opening[]=[]
    let closestWin=Infinity,closestLoss=Infinity
    for(const loser of p.facts){
      if(!eligible(topic,p,winner,loser))continue
      const gap=Math.abs(winner.value-loser.value)
      if(wins(p,winner,loser)){
        closestWin=Math.min(closestWin,gap)
        const spread=p.unit==='year'?gap:gap/winner.value
        weaker.push({winner,loser,gap,spread})
      }else closestLoss=Math.min(closestLoss,gap)
    }
    for(const opening of weaker)if(opening.gap>Math.max(closestWin,closestLoss))rows.push(opening)
  }
  // Stable ties retain the frozen editorial order. Locale is never a sort key.
  rows.sort((a,b)=>a.spread-b.spread)
  openings.set(topic,rows)
  return rows
}

function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',_variant?:string|null):CompareRound{
  const key=seedFor(COMPARE_EDITION,seed,mode)
  const roll=rng(key)
  // Keep topics and spread ranks paired across levels for progression, but
  // solving one level must not give away a different level's winning sides.
  const outcomes=rng(seedFor(key,'sides',difficulty))
  const groups=shuffle(families.map(family=>family[Math.floor(roll()*family.length)]),seedFor(key,'order'))
  const ids:string[]=[]
  const level={easy:0,medium:1,hard:2}[difficulty]
  for(const [i,topic] of groups.entries()){
    const panel=catalog[topic],rows=pool(topic,panel)
    // A year's head start and a kilometre have no common magnitude. Use
    // within-panel percentiles and overlap adjacent bands for variety.
    const q=(76-16*level-11*i+24*roll())/100
    const {winner,loser,gap}=rows[Math.floor(q*rows.length)]
    const defend=outcomes()<.5
    const rematches=panel.facts.filter(b=>eligible(topic,panel,winner,b) &&
      wins(panel,winner,b)===defend && Math.abs(winner.value-b.value)<gap)
    rematches.sort((a,b)=>Math.abs(winner.value-a.value)-Math.abs(winner.value-b.value))
    const challenger=rematches[Math.floor((.45*q+.55*roll())*rematches.length)]
    if(outcomes()<.5)ids.push(winner.qid,loser.qid)
    else ids.push(loser.qid,winner.qid)
    ids.push(challenger.qid)
  }
  return Object.freeze({
    edition:COMPARE_EDITION,version:COMPARE_EDITION,seed,difficulty,locale,mode,
    kind:kindOf(catalog[groups[0]]),groups:Object.freeze(groups),sequence:Object.freeze(ids),
  })
}

const observations=new Map<string,Observation>()
for(const panel of Object.values(catalog)){
  for(const fact of panel.facts)observations.set(fact.qid,fact)
  Object.freeze(panel.facts)
  Object.freeze(panel)
}
Object.freeze(catalog)

export function compareTurns(round:CompareRound):CompareTurn[]{
  const turns:CompareTurn[]=[]
  for(const [i,topic] of round.groups.entries()){
    const panel=catalog[topic]
    const item=(offset:number)=>observations.get(round.sequence[i*3+offset])!
    const pair:[Observation,Observation]=[item(0),item(1)]
    let carry:TopSide|null=null
    for(let leg=0;leg<2;leg++){
      const winner:TopSide=wins(panel,pair[0],pair[1])?0:1
      turns.push({topic,panel,pair:[...pair],carry,winner,gap:Math.abs(pair[0].value-pair[1].value)})
      if(leg===0){
        carry=winner
        pair[other(winner)]=item(2)
      }
    }
  }
  return turns
}

type Input=RoundInput<TopRound,TopMoves>
function replay(r:TopRound,moves:TopMoves){
  if(!isCompareRound(r)||r.version!==COMPARE_EDITION||!Number.isSafeInteger(r.seed)||
    !['daily','war','duel','endless'].includes(r.mode)||!['easy','medium','hard'].includes(r.difficulty)||
    !['en','bs','hr','sr'].includes(r.locale)||!Array.isArray(r.groups)||r.groups.length!==5||
    !Array.isArray(r.sequence)||r.sequence.length!==15||!Array.isArray(moves?.picks)||
    moves.picks.length<1||moves.picks.length>10)return null
  const expected=generate(r.seed,r.difficulty,r.locale,r.mode)
  if(r.kind!==expected.kind||expected.groups.some((g,i)=>g!==r.groups[i])||
      expected.sequence.some((id,i)=>id!==r.sequence[i]))return null
  const turns=compareTurns(expected)
  for(const [i,pick] of moves.picks.entries()){
    if(pick!==0&&pick!==1)return null
    if(pick!==turns[i].winner)return i===moves.picks.length-1?{turns,score:10*i}:null
  }
  return moves.picks.length===10?{turns,score:100}:null
}

function evaluate(input:Input){
  if(!input||!Number.isFinite(input.elapsedMs)||!Array.isArray(input.moves?.picks)||
    input.elapsedMs<60*input.moves.picks.length)return null
  return replay(input.round,input.moves)
}

export const compareEdition={
  generate,validate:(input:Input)=>evaluate(input)!==null,score:(input:Input)=>evaluate(input)?.score??0,
} satisfies Plugin<CompareRound,TopMoves>

const thin=(n:number)=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'\u2009')

// Preserve stylized product names such as iPhone. The shared element
// dictionary alone uses lowercase common nouns.
export function compareName(f:TopFact,locale:Locale){
  return f.qid.startsWith('elements-')?topName(f,locale):f[locale]
}

export function compareValue(panel:Panel,n:number,locale:Locale,gap=false){
  const unit=panel.unit
  if(unit==='year')return String(n)+(gap?{en:' yr',bs:' god.',hr:' god.',sr:' год.'}[locale]:'')
  if(unit==='people'||unit==='protons')return thin(n)
  const suffix=unit==='days'?{en:'days',bs:'dana',hr:'dana',sr:'дана'}[locale]:unit
  return '≈'+thin(n)+' '+suffix
}

export function compareSource(panel:Panel){
  return [...new Set(panel.facts.map(f=>sources[f.source].publisher))].join(' · ')
}

// Numbers for the small graphic come from the same displayed observations
// as replay. A calendar year has no meaningful ratio to another year.
export function compareInsight(turn:CompareTurn,locale:Locale){
  const high=Math.max(turn.pair[0].value,turn.pair[1].value)
  const low=high-turn.gap
  const time=turn.panel.unit==='year'
  const tilt=4+7*Math.sqrt(Math.min(1,time?turn.gap/60:turn.gap/low))
  if(time)return {tilt,text:low+' → '+high}
  const times=high>=low*2
  const n=times?high:100*turn.gap
  const scaled=Math.round(10*n/low)
  const approx=scaled*low!==10*n||!['people','protons'].includes(turn.panel.unit)
  const digits=String(scaled/10).replace('.',locale==='en'?'.':',')
  // The plus sign distinguishes a relative gain from the share of the
  // bar. Never turn a narrow lead into +0%.
  const text=times?(approx?'≈':'')+digits+'×':scaled?'+'+digits+'%':'<0'+(locale==='en'?'.':',')+'1%'
  return {tilt,text}
}

// One Atlas card per revealed observation. A retained winner was already
// played, while its next challenger must stay private after a miss.
export function compareCards(round:TopRound,moves:TopMoves):Card[]{
  const result=replay(round,moves)
  if(!result)return []
  const locale=round.locale
  const cards=new Map<string,Card>()
  for(const {panel,pair,topic} of result.turns.slice(0,moves.picks.length)){
    for(const fact of pair){
      const scope=topic==='capsule'?(fact.source==='cinema'?catalog.film:catalog.tech).scope:panel.scope
      cards.set(fact.qid,{id:'top-c1-'+fact.qid,name:compareName(fact,locale),art:'games/scales',
        description:compareValue(panel,fact.value,locale)+' · '+scope[locale]})
    }
  }
  return [...cards.values()]
}
