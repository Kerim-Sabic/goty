import {nobody,nobodyPanel,nobodyResult,type NobodyRound} from './nobody.ts'
import {resolveNobody} from './nobodyForms.ts'
import {DISCOVERY,discovery,discoveryOffer,discoveryPanel,discoveryResult} from './rare.ts'

export function sessionPanel(r:NobodyRound,i:number){
 return r.version===DISCOVERY?discoveryPanel(r,i):nobodyPanel(r,i)
}
export function sessionResult(r:NobodyRound,i:number,text:string|null){
 return r.version===DISCOVERY?discoveryResult(r,i,text):nobodyResult(r,i,text)
}
export function sessionOffer(r:NobodyRound,i:number,text:string){
 const id=r.ids[i]
 return r.version===DISCOVERY?discoveryOffer(id,text,r.locale,r.variant):resolveNobody(id,text,r.locale,r.day)
}
export const judge=(r:NobodyRound)=>r.version===DISCOVERY?discovery:nobody
