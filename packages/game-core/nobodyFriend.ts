import {seedFor,shuffle,type Locale,type RoundInput} from './common.ts'
import {sessionPanel as nobodyPanel,sessionResult as nobodyResult,judge} from './answerSession.ts'
import {type NobodyMoves,type NobodyPick,type NobodyRound} from './nobody.ts'
import {DISCOVERY} from './rare.ts'
import {DIVE,isDive,isField} from './fieldVariant.ts'

type Side=0|1
export type FriendGuess=Readonly<{question:string,names:readonly [string,string]}>
export type FriendReveal=FriendGuess&Readonly<{hands:readonly [number,number],original:Side,chosen:Side}>
export type FriendTurn=Readonly<{
  guess:FriendGuess
  reveal:(index:number)=>FriendReveal|undefined
}>
export type FriendOwner=Readonly<{
  locale:Locale,question:string,original:string,alternatives:readonly string[]
  tiered?:true
  choose:(index:number)=>FriendTurn|undefined
}>

type Settlement=RoundInput<NobodyRound,NobodyMoves>&{
  ticket:{id:string,mode:string,seed:number,difficulty:string,locale:Locale,variant?:string,edition?:string,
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

function owner(locale:Locale,question:string,first:NobodyPick,others:NobodyPick[],seed:number,tiered:boolean):FriendOwner{
  const choices=shuffle(others,seedFor('friend-options',seed,first.qid))
  const alternatives=Object.freeze(choices.map(p=>p.name))
  return Object.freeze({locale,question,original:first.name,alternatives,...tiered?{tiered:true as const}:{},choose:(index:number)=>{
    if(!Number.isInteger(index)||index<0||index>=choices.length)return
    return turn(question,first,choices[index],seed)
  }})
}

/** Caller binds the settled result to its original local Play or replay ticket. */
export function startFriend(result:Settlement,seed:number):FriendOwner|undefined{
  if(!Number.isSafeInteger(seed)||!result?.ticket||!result.round)return
  const {ticket:t,round:r,moves,score}=result
  // No variant or Day keep the original rules. A vocabulary (field-1..3) or an
  // Oddsea dive is eligible only with the matching discovery-1 stamps on both.
  const stamped=isField(t.variant)||isDive(t.variant)
  if(t.id!=='nobody'||t.mode!=='endless'||t.difficulty!=='easy'||t.variant!==undefined&&t.variant!=='day'&&!stamped||
    t.key!==undefined||t.kind!==undefined||t.challenge||t.visit||t.archive||t.duel!==undefined||
    t.target!==undefined||t.hex!==undefined||t.snapshot!==undefined||t.issuedAt!==undefined||
    t.expiresAt!==undefined||t.day!==undefined||t.scaleRev!==undefined||t.incompatible||
    result.plot!==undefined||result.captured||result.plotBest)return
  if(stamped&&(t.edition!=='discovery-1'||r.version!==DISCOVERY||r.variant!==t.variant))return
  if(!stamped&&(r.variant!==undefined||t.edition!==undefined&&(t.edition!=='discovery-1'||r.version!==DISCOVERY)))return
  if(t.seed!==r.seed||t.locale!==r.locale||t.mode!==r.mode||t.difficulty!==r.difficulty||
    r.snapshot!==undefined||r.day!==undefined&&(typeof r.day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(r.day))||
    !Array.isArray(moves?.answers)||!judge(r).validate(result)||judge(r).score(result)!==score)return
  const dive=isDive(r.variant)
  if(dive?r.ids.length!==5||new Set(r.ids).size!==5:r.ids.length!==1)return
  // A dive hands over its best scored answer, the earliest on a tie. A pass never qualifies.
  let index=-1,first:ReturnType<typeof nobodyResult>=null
  for(let i=0;i<r.ids.length;i++){
    const hit=nobodyResult(r,i,moves.answers[i].text)
    if(hit?.pick&&(!first||hit.score>first.score)){index=i;first=hit}
  }
  if(!first?.pick||!dive&&first.score!==score)return
  const {question,picks}=nobodyPanel(r,index)
  // Other calls the owner already made on this question are theirs too, never decoys.
  const said=new Set((moves.answers[index].tries??[]).map(a=>nobodyResult(r,index,a.text)?.pick?.qid))
  const others=peers(picks,first.pick.qid).filter(p=>!said.has(p.qid))
  if(others.length<2||new Set([first.pick.name,...others.map(p=>p.name)]).size!==others.length+1)return
  return owner(r.locale,question,first.pick,others,seed,r.variant===DIVE)
}
