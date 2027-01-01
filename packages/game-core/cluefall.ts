import {seedFor,shuffle,type Locale} from './common.ts'
import {clueCards,type ClueCard} from './clueCards.ts'
import {knowledgeDraw} from './clueKnowledge.ts'

// A local, untimed practice session. No ranked GameId, receipts or save fields.
export const CLUE_VALUES=[100,70,40] as const
export const CLUE_SET=3
export type ClueStep=0|1|2
export type ClueDeck='pictures'|'knowledge'
export type ClueTurn=Readonly<{
 deck?:'knowledge',
 seed:number,index:number,card:ClueCard,options:readonly string[],step:ClueStep,
 pick?:string,score?:number,total:number
}>

// Every riddle belongs to four illustrated panels and vice versa. Find
// four disjoint perfect matchings. Removing each match leaves a regular
// bipartite graph, so the next pass still has a match. Shuffle candidates
// independently to avoid a single known answer giving away the entire pass.
const pictures=clueCards.map(c=>[c.answer,...c.others])
const eligible=clueCards.map(c=>pictures.flatMap((ids,i)=>ids.includes(c.answer)?[i]:[]))
function assignments(seed:number,book:number){
 const left=eligible.map((choices,i)=>shuffle(choices,seedFor('clue-seat',seed,book,i)))
 return [0,1,2,3].map(pass=>{
  const owner=new Map<number,number>()
  function seat(i:number,tried:Set<number>):boolean{
   for(const panel of left[i]){
    if(tried.has(panel))continue
    tried.add(panel)
    const previous=owner.get(panel)
    if(previous===undefined||seat(previous,tried)){
     owner.set(panel,i)
     return true
    }
   }
   return false
  }
  for(const i of shuffle(left.map((_,i)=>i),seedFor('clue-seating',seed,book,pass))){
   if(!seat(i,new Set()))throw new Error('No complete riddle assignment')
  }
  const match:number[]=[]
  for(const [panel,i] of owner){
   match[i]=panel
   left[i]=left[i].filter(p=>p!==panel)
  }
  return match
 })
}

// Revisit every picture before dealing it again. At the seam swap the
// opener with an interior card if it would repeat the preceding closer.
// The closer never moves, including for random access to later editions.
function order(seed:number,cycle:number){
 return shuffle(clueCards,seedFor('cluefall-1',seed,cycle))
}
export function dealClue(seed:number,index=0,total=0,deck:ClueDeck='pictures'):ClueTurn{
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
    !Number.isSafeInteger(index)||index<0||!Number.isInteger(total)||
    total<0||total>100*(index%CLUE_SET))throw new RangeError('Invalid practice position')
 if(deck==='knowledge')return {seed,index,total,step:0,deck,...knowledgeDraw(seed,index)}
 if(deck!=='pictures')throw new RangeError('Unknown clue deck')
 const size=clueCards.length,cycle=Math.floor(index/size)
 const cards=order(seed,cycle)
 if(cycle&&cards[0]===order(seed,cycle-1)[size-1])[cards[0],cards[1]]=[cards[1],cards[0]]
 const card=cards[index%size]
 const plan=assignments(seed,Math.floor(cycle/4))
 const panel=plan[cycle%4][clueCards.indexOf(card)]
 const options=shuffle(pictures[panel],seedFor('clue-choices',seed,index,card.id))
 return {seed,index,card,options,step:0,total}
}

export type ClueAction={type:'more'}|{type:'answer',id:string}|{type:'next'}
export function playClue(turn:ClueTurn,action:ClueAction):ClueTurn{
 if(turn.pick!==undefined){
  if(action.type!=='next')return turn
  const next=turn.index+1
  return dealClue(turn.seed,next,next%CLUE_SET===0?0:turn.total,turn.deck)
 }
 if(action.type==='more'&&turn.step<2)return {...turn,step:turn.step===0?1:2}
 if(action.type!=='answer'||!turn.options.includes(action.id))return turn
 const score=turn.card.answer===action.id?CLUE_VALUES[turn.step]:0
 return {...turn,pick:action.id,score,total:turn.total+score}
}


// Keep each local language's place when returning from Play. Direct seeded
// links have no book. Books belong to one active user and never enter a Save.
export type ClueSession={active:ClueDeck,pictures:ClueTurn,knowledge:ClueTurn}
export function beginClueSession(seed:number,active:ClueDeck):ClueSession{
 return {active,pictures:dealClue(seed),knowledge:dealClue(seed,0,0,'knowledge')}
}
export function clueBook(){
 const sessions=new Map<Locale,ClueSession>()
 return {
  read(locale:Locale,seed:number,initial:ClueDeck){
   const last=sessions.get(locale)
   if(!last)return beginClueSession(seed,initial)
   // The previous reveal is complete. Resume unfinished questions with all
   // requested clues and the original stake, advance completed ones once.
   const resume=(t:ClueTurn)=>t.pick===undefined?t:playClue(t,{type:'next'})
   return {active:last.active,pictures:resume(last.pictures),knowledge:resume(last.knowledge)}
  },
  keep(locale:Locale,session:ClueSession){sessions.set(locale,session)}
 }
}
