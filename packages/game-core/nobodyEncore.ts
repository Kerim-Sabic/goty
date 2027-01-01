import {type NobodyResult,type NobodyRound,type NobodyPick} from './nobody.ts'
import {sessionPanel,sessionOffer,sessionResult as nobodyResult} from './answerSession.ts'

// The intact ticket is checked by PlaySession before React consumes its key.
export function allowsEncore(round:NobodyRound,localEncore?:boolean){
 return localEncore===true&&round.mode==='endless'&&round.ids.length===1&&round.snapshot===undefined
}

export function shownAnswers(first:NobodyResult){
 return first.tried?[...first.tried,...first.missed]:first.pick?[first.pick,...first.missed]:first.missed
}

// Three fresh identities are the entire side challenge. Revealed examples,
// declined suggestions and spelling variants never increase the tally.
export const encoreLimit=3
export function encoreGoal(round:NobodyRound,first:NobodyResult,trail:readonly NobodyPick[]){
 const blocked=new Set(shownAnswers(first).map(p=>p.qid))
 const picks=sessionPanel(round,0).picks
 const used:NobodyPick[]=[]
 let best=first.pick
 for(const item of trail){
   const p=picks.find(x=>x.qid===item.qid)
   if(!p||blocked.has(p.qid))continue
   blocked.add(p.qid)
   used.push(p)
   if(!best||p.hands<best.hands)best=p
   if(used.length===encoreLimit)break
 }
 const left=picks.filter(p=>!blocked.has(p.qid))
 const canBeat=best!=null&&left.some(x=>x.hands<best!.hands)
 return {best,count:used.length,canBeat,done:used.length>=encoreLimit||left.length===0}
}

// This surface has no score, move, clock or settlement API.
export function checkEncore(round:NobodyRound,first:NobodyResult,text:string,trail:readonly NobodyPick[]=[]){
 const blocked=new Set(shownAnswers(first).map(p=>p.qid))
 for(const p of trail)blocked.add(p.qid)
 const resolution=sessionOffer(round,0,text.trim())
 if(resolution.kind==='form'||resolution.kind==='choose'){
   const options=resolution.options.filter(p=>!blocked.has(p.qid))
   return options.length?{kind:'confirm',options} as const:{kind:'shown'} as const
 }
 if(resolution.kind==='reject')return {kind:'unknown'} as const
 const pick=nobodyResult(round,0,text.trim())?.pick
 if(!pick)return {kind:'unknown'} as const
 if(blocked.has(pick.qid))return {kind:'shown'} as const
 return {kind:'found',pick} as const
}
