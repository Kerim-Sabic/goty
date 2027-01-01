import {seedFor,shuffle,type Locale,type RoundInput} from './common.ts'
import {sessionPanel as nobodyPanel,sessionResult as nobodyResult,judge} from './answerSession.ts'
import {type NobodyMoves,type NobodyPick,type NobodyRound} from './nobody.ts'

type Side=0|1
export type FriendGuess=Readonly<{question:string,names:readonly [string,string]}>
export type FriendReveal=FriendGuess&Readonly<{hands:readonly [number,number],original:Side,chosen:Side}>
export type FriendTurn=Readonly<{
  guess:FriendGuess
  reveal:(index:number)=>FriendReveal|undefined
}>
export type FriendOwner=Readonly<{
  locale:Locale,question:string,original:string,alternatives:readonly string[]
  choose:(index:number)=>FriendTurn|undefined
}>

type Settlement=RoundInput<NobodyRound,NobodyMoves>&{
  ticket:{id:string,mode:string,seed:number,difficulty:string,locale:Locale,variant?:string,
    key?:unknown,kind?:unknown,challenge?:boolean,visit?:boolean,archive?:boolean,duel?:unknown,
    target?:number,hex?:number,snapshot?:unknown,issuedAt?:number,expiresAt?:number,
    incompatible?:boolean,day?:string,scaleRev?:string}
  score:number,plot?:number,plotBest?:boolean,captured?:boolean
}

// Split the entire hands-sorted panel independently of the owner's answer.
// Minimize squared group spans so a short tail doesn't force a distant foil.
// Every pair is available in both directions, including ties.
function peers(picks:readonly NobodyPick[],qid:string){
  const n=picks.length,cost=Array<number>(n+1).fill(Infinity),next=Array<number>(n)
  cost[n]=0
  for(let i=n-3;i>=0;i--){
    for(let end=i+3;end<=Math.min(i+5,n);end++){
      const total=(picks[end-1].hands-picks[i].hands)**2+cost[end]
      if(total<cost[i]){cost[i]=total;next[i]=end}
    }
  }
  const at=picks.findIndex(p=>p.qid===qid)
  if(at<0||!Number.isFinite(cost[0]))return []
  let start=0
  while(next[start]<=at)start=next[start]
  return picks.slice(start,next[start]).filter(p=>p.qid!==qid)
}

// Only the controller keeps this object. Render just turn.guess after handover.
function turn(question:string,first:NobodyPick,other:NobodyPick,seed:number):FriendTurn{
  const sorted=first.qid<other.qid?[first,other]:[other,first]
  const [a,b]=shuffle(sorted,seedFor('friend-sides',seed,sorted[0].qid,sorted[1].qid))
  const original=a===first?0:1
  const guess=Object.freeze({question,names:Object.freeze([a.name,b.name] as const)})
  const hands=Object.freeze([a.hands,b.hands] as const)
  return Object.freeze({guess,reveal:(chosen:number):FriendReveal|undefined=>{
    if(chosen!==0&&chosen!==1)return
    return Object.freeze({...guess,hands,original,chosen})
  }})
}

function owner(locale:Locale,question:string,first:NobodyPick,others:NobodyPick[],seed:number):FriendOwner{
  const choices=shuffle(others,seedFor('friend-options',seed,first.qid))
  const alternatives=Object.freeze(choices.map(p=>p.name))
  return Object.freeze({locale,question,original:first.name,alternatives,choose:(index:number)=>{
    if(!Number.isInteger(index)||index<0||index>=choices.length)return
    return turn(question,first,choices[index],seed)
  }})
}

/** Caller binds the settled result to its original local Play or replay ticket. */
export function startFriend(result:Settlement,seed:number):FriendOwner|undefined{
  if(!Number.isSafeInteger(seed)||!result?.ticket||!result.round)return
  const {ticket:t,round:r,moves,score}=result
  if(t.id!=='nobody'||t.mode!=='endless'||t.difficulty!=='easy'||t.variant!==undefined&&t.variant!=='day'||
    t.key!==undefined||t.kind!==undefined||t.challenge||t.visit||t.archive||t.duel!==undefined||
    t.target!==undefined||t.hex!==undefined||t.snapshot!==undefined||t.issuedAt!==undefined||
    t.expiresAt!==undefined||t.day!==undefined||t.scaleRev!==undefined||t.incompatible||
    result.plot!==undefined||result.captured||result.plotBest)return
  if(t.seed!==r.seed||t.locale!==r.locale||t.mode!==r.mode||t.difficulty!==r.difficulty||
    r.snapshot!==undefined||r.day!==undefined&&(typeof r.day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(r.day))||
    !judge(r).validate(result))return
  const first=nobodyResult(r,0,moves.answers[0].text)
  if(!first?.pick||first.score!==score)return
  const {question,picks}=nobodyPanel(r,0)
  const others=peers(picks,first.pick.qid)
  if(others.length<2||new Set([first.pick.name,...others.map(p=>p.name)]).size!==others.length+1)return
  return owner(r.locale,question,first.pick,others,seed)
}
