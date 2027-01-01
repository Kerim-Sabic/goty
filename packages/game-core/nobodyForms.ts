// Nobody Said That: recognise a roster name typed in another grammatical form.
//
// matchNobody stays the only judge. This module is consulted only after it has
// rejected a text. It derives a fixed set of forms from the names already on
// the list (Njemačku, Njemačkoj, zmaja, a fork, knives) and, when the typed
// text is exactly one of them, names the single answer it belongs to. The
// player then chooses whether to submit that answer's own name, which
// matchNobody accepts as it always has. Nothing here reads counts, priors or
// hands, and a form is only known when the player typed all of it.
import prompts from '../../content/nobody/prompts.json' with {type:'json'}
import {foldNobody,matchNobody,reviewedRoster,MAX_ANSWER} from './nobody.ts'
import type {Locale} from './common.ts'

export const NOBODY_FORMS_VERSION='2027-01-01.2'
export const MIN_FORM=4

const people=new Set(['actor','actress','support_actor','support_actress','direction','presidents',
 'literature','peace','physics','chemistry','medicine','economics'])
const animate=new Set(['zodiac_animals','flightless'])
const plural=new Set(['zodiac_animals','flightless','kitchen','instruments'])
const slavic:Locale[]=['bs','hr','sr']
// Words that end the part of a name that declines: Daska | za rezanje.
const stops=new Set(['za','s','sa','iz','od','u','na','i','o','sa','kod','po','pri','de','del','da','do','la','el'])

type Case='acc'|'gen'|'dat'|'ins'|'pl'
// Folded (lower case, no diacritics, Latin) word endings. Folding turns š, ž, č, ć into s, z, c.
function feminine(word:string,c:Case):string|null{
 if(word.length<3||!word.endsWith('a'))return null
 const stem=word.slice(0,-1)
 if(c==='acc')return stem+'u'
 if(c==='gen'||c==='pl')return stem+'e'
 if(c==='ins')return stem+'om'
 if(/(ska|cka|zka)$/.test(word))return stem+'oj'
 if(word.endsWith('ja'))return stem+'i'
 return null
}
const vowel=/[aeiou]$/
function masculine(word:string,c:Case,adjective:boolean):string[]{
 if(word.length<2)return []
 if(adjective)return word.endsWith('i')&&(c==='acc'||c==='gen')?[word.slice(0,-1)+'og']:c==='pl'&&word.endsWith('i')?[word]:[]
 if(vowel.test(word)){
   // pijetao, petao -> pijetla, petla
   if(/ao$/.test(word)&&(c==='acc'||c==='gen'))return [word.slice(0,-2)+'la']
   return []
 }
 const out:string[]=[]
 if(c==='acc'||c==='gen'){
   out.push(word+'a')
   // tigar -> tigra, jarac -> jarca, pas -> psa: a fleeting a before the last consonant.
   if(/[^aeiou]a[^aeiouj]$/.test(word))out.push(word.slice(0,-2)+word.slice(-1)+'a')
 }
 if(c==='pl'){
   out.push(word+'i')
   if(word.length<=4)out.push(word+'ovi',word+'evi')
 }
 return out
}

function slavicForms(id:string,name:string):string[]{
 const words=name.trim().split(/\s+/u)
 let head=words.findIndex((w,i)=>i>0&&stops.has(foldNobody(w)))
 if(head<0)head=words.length
 const out:string[]=[]
 for(const c of ['acc','gen','dat','ins','pl'] as Case[]){
   let changed=false,ok=true
   const next=words.map((w,i)=>{
     if(i>=head||!ok)return w
     // Only the last part of a hyphenated word declines: Bjelovarsko-bilogorska.
     const parts=w.split('-'),last=foldNobody(parts[parts.length-1])
     if(!last)return w
     let form:string|null=null
     if(last.endsWith('a'))form=feminine(last,c)
     else if(animate.has(id)){
       const noun=i===head-1
       if(c==='pl'&&!plural.has(id))form=null
       else form=masculine(last,c,!noun)[0]??null
       if(noun&&form===null&&!vowel.test(last))ok=false
     }else if(c==='pl'&&plural.has(id)&&i===head-1&&!vowel.test(last))form=last+'i'
     if(form===null)return w
     changed=true
     return [...parts.slice(0,-1).map(p=>foldNobody(p)),form].join('')
   })
   if(changed&&ok)out.push(foldNobody(next.join(' ')))
   // Extra masculine variants (fleeting a, -ovi/-evi) for one-word animate names.
   if(animate.has(id)&&words.length===1){
     const last=foldNobody(words[0])
     if(!last.endsWith('a'))for(const f of masculine(last,c,false).slice(1))out.push(f)
   }
 }
 return out
}

function englishPlural(word:string):string[]{
 if(/(s|x|z|ch|sh)$/.test(word))return [word+'es']
 if(/[^aeiou]y$/.test(word))return [word.slice(0,-1)+'ies']
 if(/fe$/.test(word))return [word.slice(0,-2)+'ves',word+'s']
 if(/[^f]f$/.test(word))return [word.slice(0,-1)+'ves',word+'s']
 return [word+'s']
}
// Keep the article boundary in the lookup key. Folding the whole answer
// merges "an Dy" with "Andy" and "an Akra" with a typo for Ankara.
const articlePrefix=/^(the|a|an)\p{Zs}+/iu
function formKey(text:string,locale:Locale){
 const article=locale==='en'&&articlePrefix.exec(text.trim())
 return article?article[1].toLowerCase()+' '+foldNobody(text.trim().slice(article[0].length)):foldNobody(text)
}
function englishForms(id:string,name:string):string[]{
 const out:string[]=[]
 const bare=name.trim().replace(articlePrefix,'')
 if(id==='elements'&&foldNobody(bare).length<=2)return []
 for(const article of ['the ','a ','an '])out.push(article+foldNobody(bare))
 if(plural.has(id)){
   const words=bare.split(/\s+/u),last=words.pop()!.toLowerCase()
   for(const p of englishPlural(last)){
     const form=[...words,p].join(' ')
     out.push(foldNobody(form),'the '+foldNobody(form))
   }
 }
 return out
}

// Every real name on any list, in any language. A form that is a real name
// somewhere else is that answer, never a form of this one.
let everywhere:Set<string>|undefined
function realNames(){
 if(everywhere)return everywhere
 everywhere=new Set()
 for(const p of prompts as {answers:Record<string,unknown>[]}[])for(const a of p.answers){
   for(const l of ['en','bs','hr','sr'])everywhere.add(foldNobody(String(a[l])))
   for(const alias of (a.aliases as string[]|undefined)??[])everywhere.add(foldNobody(alias))
 }
 return everywhere
}

/** Forms derived from one name, for measurement. */
export function nobodyFormsOf(id:string,locale:Locale,name:string):string[]{
 if(people.has(id))return []
 return (slavicLocale(locale)?slavicForms(id,name):englishForms(id,name)).filter(f=>foldNobody(f).length>=MIN_FORM)
}

export type NobodyForms=ReadonlyMap<string,string|null>
const cache=new Map<string,Map<string,string|null>>()
const slavicLocale=(l:Locale)=>slavic.includes(l)

/** Known forms for one list in one language family: form key -> qid, or
 * null where two answers share a form. */
export function nobodyForms(id:string,locale:Locale,day=''):NobodyForms{
 const key=[id,slavicLocale(locale)?'bcs':'en',day].join('/')
 const hit=cache.get(key)
 if(hit)return hit
 let roster:ReturnType<typeof reviewedRoster>=[]
 try{roster=reviewedRoster(id,locale,day)}catch{roster=[]}
 const forms=formsFromRoster(id,locale,roster)
 cache.set(key,forms)
 return forms
}

type Entry={qid:string,en:string,bs:string,hr:string,sr:string,aliases?:readonly string[]}
/** The form table for a given roster. Exported for tests. */
export function formsFromRoster(id:string,locale:Locale,roster:readonly Entry[]):Map<string,string|null>{
 const forms=new Map<string,string|null>()
 const real=new Set(realNames())
 for(const a of roster)for(const name of [a.en,a.bs,a.hr,a.sr,...a.aliases??[]])real.add(foldNobody(name))
 if(!people.has(id))for(const a of roster){
   // Aliases mix languages. Decline only localized names, so the English
   // alias Ram cannot generate Rami. Exact aliases still belong to matchNobody.
   const names=slavicLocale(locale)?slavic.map(l=>a[l]):[a.en,...a.aliases??[]]
   for(const name of names){
     if(typeof name!=='string'||!name.trim())continue
     const derived=slavicLocale(locale)?slavicForms(id,name):englishForms(id,name)
     for(const form of derived){
       const folded=foldNobody(form)
       if(folded.length<MIN_FORM||real.has(folded))continue
       forms.set(form,forms.has(form)&&forms.get(form)!==a.qid?null:a.qid)
     }
   }
 }
 return forms
}

// A single missing/extra character, substitution or adjacent transposition.
function oneEdit(a:string,b:string):boolean{
 if(a.length>b.length)return oneEdit(b,a)
 if(b.length-a.length>1)return false
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 if(a.length!==b.length)return a.slice(i)===b.slice(i+1)
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}

export type NobodySuggestion=Readonly<{qid:string,name:string,typed:string,relation?:'narrower'}>

function ownName(id:string,qid:string,locale:Locale,day:string):string|null{
 let roster:ReturnType<typeof reviewedRoster>
 try{roster=reviewedRoster(id,locale,day)}catch{return null}
 const own=roster.find(a=>a.qid===qid)
 if(!own)return null
 for(const name of [own[locale],...own.aliases??[]])if(matchNobody(id,name,locale,day)?.qid===qid)return name
 return null
}

export type NobodyResolution=
 |Readonly<{kind:'accept'}>
 |Readonly<{kind:'reject'}>
 |Readonly<{kind:'form',options:readonly [NobodySuggestion]}>
 |Readonly<{kind:'choose',options:readonly [NobodySuggestion,NobodySuggestion]}>

/** What the entry should do with a text before anything is committed.
 * accept: matchNobody takes it as typed. reject: an ordinary miss.
 * form: a known form of one answer that matchNobody rejects; offer that answer.
 * choose: a known form of one answer that the typo rule would credit to a
 * different answer (Zmaja, dragon, read as Zmija, snake); let the player pick. */
export function resolveNobody(id:string,text:string,locale:Locale,day=''):NobodyResolution{
 const match=matchNobody(id,text,locale,day)
 if(match&&!match.corrected)return Object.freeze({kind:'accept'})
 if(match){
   const owner=nobodyForms(id,locale,day).get(formKey(text,locale))
   if(!owner||owner===match.qid)return Object.freeze({kind:'accept'})
   const a=ownName(id,owner,locale,day),b=ownName(id,match.qid,locale,day)
   if(!a||!b)return Object.freeze({kind:'accept'})
   const typed=text.trim()
   return Object.freeze({kind:'choose',options:Object.freeze([Object.freeze({qid:owner,name:a,typed}),Object.freeze({qid:match.qid,name:b,typed})] as const)})
 }
 const s=suggestNobody(id,text,locale,day)
 return s?Object.freeze({kind:'form',options:Object.freeze([s] as const)}):Object.freeze({kind:'reject'})
}

/** The single answer a rejected text is a known form of, with the name to
 * submit in its place. Null whenever matchNobody accepts the text itself, the
 * text is short, shared between answers or close to another answer. */
export function suggestNobody(id:string,text:string,locale:Locale,day=''):NobodySuggestion|null{
 if(typeof text!=='string'||text.length>MAX_ANSWER||/[\u0000-\u001f\u007f]/u.test(text))return null
 if(matchNobody(id,text,locale,day))return null
 const query=foldNobody(text)
 if(query.length<MIN_FORM)return null
 const qid=nobodyForms(id,locale,day).get(formKey(text,locale))
 if(!qid)return null
 let roster:ReturnType<typeof reviewedRoster>
 try{roster=reviewedRoster(id,locale,day)}catch{return null}
 // A text one edit away from a different answer's name could be that answer misspelt.
 for(const a of roster){
   if(a.qid===qid)continue
   for(const name of [a.en,a.bs,a.hr,a.sr,...a.aliases??[]])if(oneEdit(query,foldNobody(name)))return null
 }
 const name=ownName(id,qid,locale,day)
 return name?Object.freeze({qid,name,typed:text.trim()}):null
}
