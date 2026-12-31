import prompts from '../../content/nobody/prompts.json' with {type:'json'}
import {seedFor,shuffle,points,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'

type Localized<T> = Record<Locale,T>
type Answer = Localized<string> & {qid:string, prior:Localized<number>, aliases?:string[]}
type Prompt = {id:string, question:Localized<string>, answers:Answer[]}
const bank=new Map<string,Prompt>(prompts.map(p=>[p.id,p]))
const easy=['countries','flightless','instruments','capitals','kitchen','zodiac_animals','eu','elements','states','months','presidents','africa']
const medium=['eu_capitals','south_america','constellations','actor','actress','direction','croatia','germany','italy','spain','state_capitals','peace','literature']
const hard=prompts.map(p=>p.id).filter(id=>!easy.includes(id)&&!medium.includes(id))

export const PROMPT_MS=20_000
export const MAX_ANSWER=64
export const PRIOR_WEIGHT=200
export const NOBODY_VERSION='2026-12-28.1'
const lengths={daily:5,war:3,duel:3,endless:1}
type Counts=Readonly<Record<string,number>>
export type NobodySnapshot=Readonly<{
  locale:Locale
  cutoffMs:number
  counts:Readonly<Record<string,Counts>>
}>
export type NobodyObservation={participant:string,locale:Locale,prompt:string,qid:string,atMs:number}
export type NobodyRound=Readonly<{
  seed:number,difficulty:Difficulty,mode:Mode,locale:Locale,version:string
  ids:readonly string[],snapshot?:NobodySnapshot
}>
export type NobodyMove={id:string,text:string|null,ms:number}
export type NobodyMoves={answers:NobodyMove[]}
type Input=RoundInput<NobodyRound,NobodyMoves>
export type NobodyPick={qid:string,name:string,hands:number}
export type NobodyResult={pick:NobodyPick|null,missed:NobodyPick[],score:number,corrected:boolean,sample:number}

const serbian:Record<string,string>={}
const latin='a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š'.split(' ')
Array.from('абвгдђежзијклљмнњопрстћуфхцчџш').forEach((letter,i)=>{
  serbian[letter]=latin[i]
})
const locales:Locale[]=['en','bs','hr','sr']
export function foldNobody(value:string){
 return value.toLowerCase().replace(/[а-яђјљњћџ]/gu,c=>serbian[c]??c)
   .replace(/đ/g,'dj').replace(/ı/g,'i').replace(/ß/g,'ss')
   .normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'')
}
type Lookup={exact:Map<string,string|null>,byLength:Map<number,[string,string][]>,qids:Set<string>}
const lookups=new Map<string,Lookup>()
function lookup(id:string){
 const cache=lookups.get(id)
 if(cache)return cache
 const exact=new Map<string,string|null>(),byLength=new Map<number,[string,string][]>(),qids=new Set<string>()
 for(const a of bank.get(id)!.answers){
   qids.add(a.qid)
   for(const term of [...locales.map(l=>a[l]),...a.aliases??[]]){
     const key=foldNobody(term)
     exact.set(key,exact.has(key)&&exact.get(key)!==a.qid?null:a.qid)
   }
 }
 for(const [name,qid] of exact){
   if(!qid||name.length<5)continue
   const bucket=byLength.get(name.length)??[]
   bucket.push([name,qid])
   byLength.set(name.length,bucket)
 }
 const result={exact,byLength,qids}
 lookups.set(id,result)
 return result
}

// A single missing/extra character, substitution or adjacent transposition.
function oneEdit(a:string,b:string){
 if(a.length>b.length)return oneEdit(b,a)
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 if(a.length!==b.length)return a.slice(i)===b.slice(i+1)
 return a.slice(i+1)===b.slice(i+1) ||
   (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
export function matchNobody(id:string,text:string){
 if(!bank.has(id)||typeof text!=='string'||text.length>MAX_ANSWER||
    /[\u0000-\u001f\u007f]|[^\p{L}\p{M}\p{N}\p{Zs}.'’ʻ–—\-&,()/]/u.test(text))return null
 const query=foldNobody(text)
 if(!query)return null
 const {exact,byLength}=lookup(id)
 if(exact.has(query)){
   const qid=exact.get(query)
   return qid?{qid,corrected:false}:null
 }
 if(query.length<4||['congo','kongo','korea','koreja','bush','adams','johnson','roosevelt'].includes(query))return null
 let found:string|undefined
 for(let len=query.length-1;len<=query.length+1;len++){
   for(const [form,qid] of byLength.get(len)??[]){
     if(!oneEdit(query,form))continue
     if(found&&found!==qid)return null
     found=qid
   }
 }
 return found?{qid:found,corrected:true}:null
}

const record=(a:unknown):a is Record<string,unknown>=>!!a&&typeof a==='object'&&!Array.isArray(a)
const clock=(n:number)=>Number.isSafeInteger(n)&&n>=0
function validSnapshot(s:NobodySnapshot,locale:Locale){
 if(!s||!locales.includes(locale)||s.locale!==locale||!clock(s.cutoffMs)||!record(s.counts))return false
 for(const [id,counts] of Object.entries(s.counts)){
   if(!bank.has(id)||!record(counts))return false
   let total=0
   for(const [qid,n] of Object.entries(counts)){
     if(!lookup(id).qids.has(qid)||!clock(n)||(total+=n)>1_000_000_000)return false
   }
 }
 return true
}

/** Build on the trusted side only. One earliest accepted answer per person and
 * prompt in this language, strictly before the cutoff. Never ship player IDs. */
export function snapshotFromHistory(locale:Locale,cutoffMs:number,history:readonly NobodyObservation[]):NobodySnapshot{
 if(!clock(cutoffMs))throw new RangeError('Invalid snapshot cutoff')
 const first=new Map<string,NobodyObservation>()
 for(const event of history){
   if(!event||event.locale!==locale||!clock(event.atMs)||event.atMs>=cutoffMs||
      typeof event.participant!=='string'||!event.participant.trim()||
      !bank.has(event.prompt)||!lookup(event.prompt).qids.has(event.qid))continue
   const key=event.prompt+'|'+event.participant
   const previous=first.get(key)
   if(!previous||event.atMs<previous.atMs||(event.atMs===previous.atMs&&event.qid<previous.qid))first.set(key,event)
 }
 const counts:Record<string,Record<string,number>>={}
 for(const {prompt,qid} of first.values()){
   const row=counts[prompt]??={}
   row[qid]=(row[qid]??0)+1
 }
 for(const row of Object.values(counts))Object.freeze(row)
 return Object.freeze({locale,cutoffMs,counts:Object.freeze(counts)})
}

function choose(seed:number,difficulty:Difficulty,mode:Mode){
 // The same seed and level select the same questions in all four languages.
 const base=difficulty==='easy'?easy:difficulty==='medium'?medium:hard
 const first=base[(seed>>>0)%base.length]
 const pool=difficulty==='easy'?easy:difficulty==='medium'?[...easy,...medium]:[...medium,...hard]
 const rest=shuffle(pool.filter(id=>id!==first),seedFor('nobody',seed,difficulty,mode))
 return [first,...rest.slice(0,lengths[mode]-1)]
}

function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',snapshot?:NobodySnapshot):NobodyRound{
 const ids=Object.freeze(choose(seed,difficulty,mode))
 const round={seed,difficulty,locale,mode,version:NOBODY_VERSION,ids}
 if(!snapshot)return Object.freeze(round)
 if(!validSnapshot(snapshot,locale))throw new RangeError('Invalid Nobody snapshot')
 const counts=Object.freeze(Object.fromEntries(ids.map(id=>[id,Object.freeze({...snapshot.counts[id]})])))
 return Object.freeze({...round,snapshot:Object.freeze({locale,cutoffMs:snapshot.cutoffMs,counts})})
}

type Panel={question:string,picks:readonly NobodyPick[],sample:number}
const estimated=new Map<string,Panel>()
const frozen=new WeakMap<NobodyRound,Map<string,Panel>>()

// Estimate how many of the same 100 people would recognize this particular
// answer. Independent per answer, so hands across different answers can overlap.
export function nobodyHands(prior:number,same:number,total:number){
 return points(100*(PRIOR_WEIGHT*prior+same)/(PRIOR_WEIGHT+total))
}
export function nobodyPanel(round:NobodyRound,index:number):Panel{
 const id=round.ids[index],locale=round.locale
 const key=id+':'+locale
 let cache=estimated
 if(round.snapshot){
   cache=frozen.get(round)??new Map()
   frozen.set(round,cache)
 }
 const hit=cache.get(key)
 if(hit)return hit
 const prompt=bank.get(id)!
 const counts=round.snapshot?.counts[id]??{}
 const sample=Object.values(counts).reduce((s,v)=>s+v,0)
 const picks=prompt.answers.map(({qid,prior,[locale]:name})=>
   Object.freeze({qid,name,hands:nobodyHands(prior[locale],counts[qid]??0,sample)}))
 picks.sort((a,b)=>a.hands-b.hands)
 const panel=Object.freeze({question:prompt.question[locale],picks:Object.freeze(picks),sample})
 cache.set(key,panel)
 return panel
}

export function nobodyResult(round:NobodyRound,index:number,text:string|null):NobodyResult|null{
 const id=round.ids[index]
 if(!id)return null
 const match=text===null?null:matchNobody(id,text)
 if(text!==null&&!match)return null
 const {picks,sample}=nobodyPanel(round,index)
 const pick=match?picks.find(p=>p.qid===match.qid)!:null
 return {pick,sample,missed:picks.filter(p=>p!==pick).slice(0,5),score:pick?100-pick.hands:0,corrected:!!match?.corrected}
}

function evaluate(input:Input):number|null{
 if(!input||!Number.isFinite(input.elapsedMs)||input.elapsedMs<0)return null
 const {round:r,moves}=input
 if(!r||!Number.isSafeInteger(r.seed)||!locales.includes(r.locale)||!['easy','medium','hard'].includes(r.difficulty)||
   typeof r.mode!=='string'||!Object.hasOwn(lengths,r.mode)||r.version!==NOBODY_VERSION||!Array.isArray(r.ids)||!Array.isArray(moves?.answers)||
   (r.snapshot!==undefined&&!validSnapshot(r.snapshot,r.locale)))return null
 const ids=choose(r.seed,r.difficulty,r.mode)
 if(r.ids.length!==ids.length||moves.answers.length!==ids.length)return null
 let sum=0,time=0
 for(let i=0;i<ids.length;i++){
   const move=moves.answers[i]
   if(r.ids[i]!==ids[i]||!move||move.id!==ids[i]||!clock(move.ms)||move.ms>PROMPT_MS||
     (move.text!==null&&(typeof move.text!=='string'||move.ms>=PROMPT_MS)))return null
   time+=move.ms
   const result=nobodyResult(r,i,move.text)
   if(!result)return null
   sum+=result.score
 }
 return time<=input.elapsedMs?points(sum/ids.length):null
}

export const nobody={generate,validate:(input:Input)=>evaluate(input)!==null,
 score:(input:Input)=>evaluate(input)??0} satisfies Plugin<NobodyRound,NobodyMoves>
