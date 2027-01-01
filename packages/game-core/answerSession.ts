import {nobody,nobodyPanel,nobodyResult,type NobodyRound} from './nobody.ts'
import {FIELD_LOCAL,isDive} from './fieldVariant.ts'
import {resolveNobody,type NobodyResolution} from './nobodyForms.ts'
import {DISCOVERY,decide,discovery,discoveryOffer,discoveryPanel,discoveryResult} from './rare.ts'

export function sessionPanel(r:NobodyRound,i:number){
 return r.version===DISCOVERY?discoveryPanel(r,i):nobodyPanel(r,i)
}
export function sessionResult(r:NobodyRound,i:number,text:string|null){
 return r.version===DISCOVERY?discoveryResult(r,i,text):nobodyResult(r,i,text)
}
// Historical tickets still settle and replay on the original matcher. When
// typing a surname, let players send the intended full name instead of
// silently accepting a different person. Check every option on that ticket.
const people=new Set(['physics','chemistry','medicine','economics','literature','peace','actor','actress','support_actor','support_actress','direction'])
export function sessionOffer(r:NobodyRound,i:number,text:string):NobodyResolution{
 const id=r.ids[i]
 const original=r.version===DISCOVERY?discoveryOffer(id,text,r.locale,r.variant):resolveNobody(id,text,r.locale,r.day)
 if(r.variant===FIELD_LOCAL||isDive(r.variant)||!people.has(id)||typeof text!=='string'||!/^\p{L}{4,36}$/u.test(text.normalize('NFKC').trim()))return original
 const read=decide(id,text,r.locale,FIELD_LOCAL)
 if(read.kind==='invalid'||read.kind==='ambiguous'&&!read.options.length)return {kind:'reject'}
 if(!read.options.length||read.kind==='correction')return original
 if(read.options.length===1&&original.kind==='accept'&&sessionResult(r,i,text)?.pick?.qid===read.options[0].qid)return original
 const options=read.options.map(p=>({name:p[r.locale],qid:p.qid,typed:text}))
 if(!options.every(o=>sessionResult(r,i,o.name)?.pick?.qid===o.qid))return {kind:'reject'}
 return options.length===2?{kind:'choose',options:[options[0],options[1]]}:{kind:'form',options:[options[0]]}
}
export const judge=(r:NobodyRound)=>r.version===DISCOVERY?discovery:nobody
