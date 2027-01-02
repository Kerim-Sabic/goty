import type {Locale} from './common.ts'

// A find is a reading of the answer on the issued board. It adds no
// randomness. Only newly issued dive-2 boards apply the fixed rewards.
type Find={
 id:string,rank:number,metres:number,min:number,color:string,glow:string,
 name:Record<Locale,string>
}
export const ODDITIES=[
 {id:'common',rank:1,metres:30,min:30,color:'#ECF6FF',glow:'#A6D1EF',
  name:{en:'Common',bs:'Običan',hr:'Običan',sr:'Обичан'}},
 {id:'uncommon',rank:2,metres:50,min:50,color:'#70FFC1',glow:'#13E69B',
  name:{en:'Uncommon',bs:'Neobičan',hr:'Neobičan',sr:'Необичан'}},
 {id:'rare',rank:3,metres:70,min:68,color:'#77DFFF',glow:'#1589FF',
  name:{en:'Rare',bs:'Rijedak',hr:'Rijedak',sr:'Редак'}},
 {id:'epic',rank:4,metres:85,min:81,color:'#EEADFF',glow:'#BA52FF',
  name:{en:'Epic',bs:'Epski',hr:'Epski',sr:'Епски'}},
 {id:'legendary',rank:5,metres:100,min:93,color:'#FFDA64',glow:'#FF970D',
  name:{en:'Legendary',bs:'Legendaran',hr:'Legendaran',sr:'Легендаран'}}
] as const satisfies readonly Find[]
export type Oddity=typeof ODDITIES[number]

type Picks=readonly {hands:number}[]
const standard=ODDITIES.map(o=>o.min)

// Some questions have a much narrower range, e.g. the twelve zodiac
// animals. Keep tied answers together. For a missing band, place cuts near
// the cumulative 20/55/80/95% marks, reserving one distinct score per tier.
// A genuinely flat board cannot support five distinctions. Leave it alone.
export function oddityCuts(picks:Picks):readonly number[]{
 const groups=new Map<number,number>(),occupied=new Set<number>()
 for(const {hands} of picks){
   const value=100-hands
   groups.set(value,(groups.get(value)??0)+1)
   occupied.add(at(value,standard)?.rank??0)
 }
 if(groups.size<5)return standard
 // A long list of obscure answers can otherwise put nearly half the
 // roster in Legendary. If more than one in ten qualify, aim for the top
 // 5% by moving whole groups to Epic. Never split a tie or remove the
 // top group. Keep the other ranks and already-awarded boards intact.
 if(occupied.size===5){
   const top=standard[4]
   let count=0
   for(const [value,n] of groups)if(value>=top)count+=n
   if(count<=picks.length*.10)return standard
   const target=picks.length*.05
   let kept=0,cut:number=top,best=Infinity
   for(const value of [...groups.keys()].filter(v=>v>=top).sort((a,b)=>b-a)){
     kept+=groups.get(value)!
     const distance=Math.abs(kept-target)
     if(distance>=best)break
     cut=value
     best=distance
   }
   return [...standard.slice(0,4),cut]
 }
 const values=[...groups.keys()].sort((a,b)=>a-b)
 let count=0
 const below=values.map(value=>{const n=count; count+=groups.get(value)!;return n})
 let next=1
 const cuts=[.20,.55,.80,.95].map((fraction,k)=>{
   const target=picks.length*fraction
   let nearest=next
   for(let i=next+1;i<=values.length-4+k;i++){
     if(Math.abs(below[i]-target)<=Math.abs(below[nearest]-target))nearest=i
   }
   next=nearest+1
   return values[nearest]
 })
 return [standard[0],...cuts]
}

function at(score:number,limits:readonly number[]):Oddity|null{
 if(!Number.isInteger(score)||score>100||score<standard[0])return null
 for(let i=limits.length-1;i>=0;i--)if(score>=limits[i])return ODDITIES[i]
 return null
}

export function oddity(score:number,picks?:Picks){
 return at(score,picks?oddityCuts(picks):standard)
}

// The wire format still expresses a drop as 100 minus a cost. Compute
// every threshold before awarding the first catch, so roster order and
// different spellings can never influence which tier a tied pick receives.
export function awardFinds<T extends {hands:number}>(picks:readonly T[]):T[]{
 const cuts=oddityCuts(picks)
 return picks.map(p=>({...p,hands:100-at(100-p.hands,cuts)!.metres}))
}
