import {nobodyResult,type NobodyResult,type NobodyRound} from './nobody.ts'
import {resolveNobody} from './nobodyForms.ts'

// The intact ticket is checked by PlaySession before React consumes its key.
export function allowsEncore(round:NobodyRound,localEncore?:boolean){
 return localEncore===true&&round.mode==='endless'&&round.ids.length===1&&round.snapshot===undefined
}

export function shownAnswers(first:NobodyResult){
 return first.pick?[first.pick,...first.missed]:first.missed
}

// This surface has no score, move, clock or settlement API.
export function checkEncore(round:NobodyRound,first:NobodyResult,text:string){
 const blocked=new Set(shownAnswers(first).map(p=>p.qid))
 const resolution=resolveNobody(round.ids[0],text.trim(),round.locale,round.day)
 if(resolution.kind==='form'||resolution.kind==='choose'){
   const options=resolution.options.filter(p=>!blocked.has(p.qid))
   return options.length?{kind:'confirm',options} as const:{kind:'shown'} as const
 }
 const pick=nobodyResult(round,0,text.trim())?.pick
 if(!pick)return {kind:'unknown'} as const
 if(blocked.has(pick.qid))return {kind:'shown'} as const
 return {kind:'found',pick} as const
}
