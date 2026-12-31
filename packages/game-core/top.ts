import panels from '../../content/top/panels.json' with {type:'json'}
import {rng,seedFor,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'
import type {Card} from './progress.ts'

export const topKinds=['area','mass','birth','views'] as const
export type TopKind=typeof topKinds[number]
export type TopSide=0|1
export type TopFact=Readonly<{qid:string,value:number,mark:string}&Record<Locale,string>>
export type TopRound=Readonly<{
 seed:number,difficulty:Difficulty,mode:Mode,locale:Locale,kind:TopKind,version:string,sequence:readonly string[]
}>
export type TopMoves={picks:TopSide[]}
export type TopTurn={pair:[TopFact,TopFact],winner:TopSide,gap:number}
const version='2026-12-31.1'
const languages:Locale[]=['en','bs','hr','sr']
const other=(i:TopSide):TopSide=>i===0?1:0
const strength=(k:TopKind,f:TopFact)=>k==='birth'?-f.value:f.value
const all=new Map<string,TopFact>()
const pools=new Map<TopKind,TopFact[]>()
const options=new Map<TopFact,TopFact[]>()

export function topMark(item:TopFact,locale:Locale){
 if(item.mark)return item.mark
 const initials=item[locale].split(' ').map(word=>word[0])
 return (initials.length<=3?initials:[initials[0],initials[1],initials[initials.length-1]]).join('')
}

for(const kind of topKinds){
 const facts=[...panels[kind]].sort((a,b)=>strength(kind,a)-strength(kind,b))
 pools.set(kind,facts)
 for(const f of facts){
   all.set(f.qid,Object.freeze(f))
   // Order by absolute gap in the same units the player will see. Atomic
   // masses have already been rounded and equal displayed values are excluded.
   const choices=facts.filter(x=>x.value!==f.value&&(kind!=='birth'||
     languages.every(l=>topMark(f,l)!==topMark(x,l))))
   choices.sort((a,b)=>Math.abs(b.value-f.value)-Math.abs(a.value-f.value))
   options.set(f,choices)
 }
}

function line(kind:TopKind,difficulty:Difficulty,seed:number):string[]{
 const facts=pools.get(kind)!,roll=rng(seed)
 const depth=difficulty==='easy'?1:difficulty==='medium'?2:3
 // Build from the closest finish back to the widest opening. Each earlier
 // winner must be one of the two people or things in the following pair.
 for(let attempt=0;attempt<96;attempt++){
   let best=facts[Math.floor((.66+roll()*.34)*facts.length)]
   let gap=0,swaps=0,streak=1
   const seen=new Set([best.value]),sequence:string[]=[]
   for(let i=9;i>=0;i--){
     const eligible=options.get(best)!.filter(x=>!seen.has(x.value)&&
       strength(kind,best)-strength(kind,x)>gap)
     if(!eligible.length)break
     const max=i===9?4-depth:1+Math.floor(eligible.length/(i*4||1))
     const offset=i===0?Math.floor(eligible.length*((depth-1+roll())/3)):
       eligible.length-1-Math.floor(roll()*Math.min(max,eligible.length))
     const second=eligible[offset]
     gap=Math.abs(best.value-second.value)
     seen.add(second.value)
     if(i===0){
       sequence.unshift(best.qid,second.qid)
       if(roll()<.5)[sequence[0],sequence[1]]=[sequence[1],sequence[0]]
     }else if(streak>=4||roll()<.42){
       sequence.unshift(best.qid)
       best=second
       swaps++;streak=1
     }else{
       sequence.unshift(second.qid)
       streak++
     }
   }
   if(sequence.length===11&&swaps>=3&&swaps<=6)return sequence
 }
 // A fixed verified stream keeps the bounded search total for any seed.
 if(seed!==0)return line(kind,difficulty,0)
 throw Error('Invalid comparison catalog')
}
function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless'):TopRound{
 const kind=topKinds[(seed>>>0)%topKinds.length]
 const sequence=Object.freeze(line(kind,difficulty,seedFor('top',version,seed,difficulty,mode)))
 return Object.freeze({seed,difficulty,locale,mode,kind,sequence,version})
}
export function topTurns(round:TopRound):TopTurn[]{
 const items=round.sequence.map(id=>all.get(id)!)
 const pair:[TopFact,TopFact]=[items[0],items[1]]
 const turns:TopTurn[]=[]
 for(let i=0;i<10;i++){
   const winner:TopSide=strength(round.kind,pair[0])>strength(round.kind,pair[1])?0:1
   turns.push({pair:[...pair],winner,gap:Math.abs(pair[0].value-pair[1].value)})
   if(i<9)pair[other(winner)]=items[i+2]
 }
 return turns
}

type Input=RoundInput<TopRound,TopMoves>
function replay(round:TopRound,moves:TopMoves){
 if(!round||round.version!==version||!Number.isSafeInteger(round.seed)||!languages.includes(round.locale)||
    !['daily','endless','duel','war'].includes(round.mode)||!['easy','medium','hard'].includes(round.difficulty)||
    !Array.isArray(round.sequence)||round.sequence.length!==11||
    !Array.isArray(moves?.picks)||moves.picks.length<1||moves.picks.length>10)return null
 const expected=generate(round.seed,round.difficulty,round.locale,round.mode)
 if(round.kind!==expected.kind||expected.sequence.some((qid,i)=>round.sequence[i]!==qid))return null
 const turns=topTurns(expected)
 for(let i=0;i<moves.picks.length;i++){
   const side=moves.picks[i]
   if(side!==0&&side!==1)return null
   if(side!==turns[i].winner)return i===moves.picks.length-1?10*i:null
 }
 return moves.picks.length===10?100:null
}
function evaluate(input:Input){
 if(!input||!Number.isFinite(input.elapsedMs)||!Array.isArray(input.moves?.picks)||
    input.elapsedMs<60*input.moves.picks.length)return null
 return replay(input.round,input.moves)
}
export const top={generate,validate:(input:Input)=>evaluate(input)!==null,
 score:(input:Input)=>evaluate(input)??0} satisfies Plugin<TopRound,TopMoves>

export function topName(item:TopFact,locale:Locale){
 const name=item[locale]
 return name[0].toUpperCase()+name.slice(1)
}

export const topScope={
 area:{en:'US states · land + water, 2010',bs:'Države SAD-a · kopno i voda, 2010.',hr:'Države SAD-a · kopno i voda, 2010.',sr:'САД · копно и вода, 2010.'},
 birth:{en:'US presidents · year of birth',bs:'Predsjednici SAD-a · godina rođenja',hr:'Predsjednici SAD-a · godina rođenja',sr:'Председници САД · година рођења'},
 mass:{en:'Average atomic mass · rounded',bs:'Prosječna atomska masa · približno',hr:'Prosječna atomska masa · približno',sr:'Просечна атомска маса · приближно'},
 views:{en:'English Wikipedia · 1–28 Dec 2026',bs:'Engleska Wikipedija · 1–28. 12. 2026.',hr:'Engleska Wikipedija · 1.–28. 12. 2026.',sr:'Енглеска Википедија · 1–28. 12. 2026.'},
} as const
export function topValue(kind:TopKind,n:number){
 if(kind==='birth')return String(n)
 const digits=String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'\u2009')
 if(kind==='area')return digits+' km²'
 if(kind==='mass')return '≈'+digits+' Da'
 return digits
}

// Only facts revealed by the played prefix belong in the player's Atlas.
// The same entity can have a different fact in Nobody, hence scoped IDs.
export function topCards(round:TopRound,moves:TopMoves):Card[]{
 if(replay(round,moves)===null)return []
 const {kind,locale}=round
 return round.sequence.slice(0,moves.picks.length+1).map(qid=>{
   const fact=all.get(qid)!
   const label=kind==='views'?({en:'Views',bs:'Pregledi',hr:'Pregledi',sr:'Прегледи'})[locale]+' · ':''
   return {id:'top-'+kind+'-'+qid,name:topName(fact,locale),art:'games/scales',
     description:label+topValue(kind,fact.value)+' · '+topScope[kind][locale]}
 })
}
