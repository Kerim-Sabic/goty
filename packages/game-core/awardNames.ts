import {answerKey,type Category,type Entity,type Recognition} from './answerKnowledge.ts'

// These readings are attested in the localized full names on the prize
// lists. Include both people when a spelling is genuinely shared.
// Keep the s/š contrast here. Смит and Шмит both fold to "smit" elsewhere.
const reviewed:Readonly<Record<string,Readonly<Record<string,readonly string[]>>>>={
 physics:{
   smit:['Q76373'],šmit:['Q201452'],
   frank:['Q192703','Q57066'],lorenc:['Q169577','Q41688']
 },
 chemistry:{
   smit:['Q56868017','Q232289'],smith:['Q56868017','Q232289'],stajn:['Q156492']
 },
 medicine:{smit:['Q108896'],samuelson:['Q295768'],keler:['Q77160'],mari:['Q192282']},
 economics:{smit:['Q295717'],šiler:['Q338151'],siler:['Q338151']}
}
const prize=(p:Category)=>p.family==='nobels'||p.family==='oscars'
const exactKey=(v:string)=>answerKey(v.normalize('NFKC').toLowerCase().replace(/[шš]/gu,'§')).replace(/§/g,'š')
const familyNames=new WeakMap<Category,Map<string,Entity[]>>()
const siblingNames=new WeakMap<ReadonlyMap<string,Category>,Set<string>>()
const single=/^[\p{L}\p{M}]{4,36}$/u

// The last word in a display name is not always a family name. Index
// endings only to prevent a bad correction or suggest a name the player
// can confirm. Never turn an inferred token into a verified answer.
function index(categories:ReadonlyMap<string,Category>){
 const cached=siblingNames.get(categories)
 if(cached)return cached
 const all=new Set<string>()
 for(const p of categories.values())if(prize(p)){
   const names=new Map<string,Entity[]>()
   for(const person of p.answers){
     const last=person.en.trim().split(/\s+/).at(-1)!
     const conventional=person.aliases?.some(s=>answerKey(s)===answerKey(last))
     for(const name of [person.en,person.bs,person.hr,person.sr]){
       const parts=name.trim().split(/\s+/),end=parts.at(-1)!
       if(parts.length<2||!single.test(end))continue
       const k=answerKey(end)
       all.add(k)
       if(!conventional)continue
       const found=names.get(k)??[]
       if(!found.includes(person))found.push(person)
       names.set(k,found)
     }
   }
   familyNames.set(p,names)
 }
 siblingNames.set(categories,all)
 return all
}

export function prizeReading(categories:ReadonlyMap<string,Category>,p:Category,text:string,verdict:Recognition):Recognition{
 if(!prize(p)||typeof text!=='string'||text.length>64)return verdict
 const token=text.normalize('NFKC').trim()
 const bare=token.replace(/^(?:the|an?) +/i,'')
 if(!single.test(bare))return verdict
 const group=reviewed[p.id],key=exactKey(bare)
 const ids=group&&Object.hasOwn(group,key)?group[key]:undefined
 if(ids){
   const options=ids.map(id=>p.answers.find(a=>a.qid===id)!)
   if(options.some(a=>!a))throw Error('Unknown prize reading '+p.id)
   if(options.length>1)return {kind:'ambiguous',confidence:'suggest',options}
   if(bare!==token)return {kind:'form',confidence:'suggest',options}
   return {kind:'alias',confidence:'verified',options}
 }
 const names=index(categories),k=answerKey(bare)
 const local=familyNames.get(p)?.get(k)??[]
 if(verdict.confidence==='verified'){
   if(!local.some(x=>x.qid!==verdict.options[0].qid))return verdict
   // An existing shorthand also ends another person's name.
   const options=[verdict.options[0],...local.filter(x=>x.qid!==verdict.options[0].qid)]
   return options.length===2?{kind:'ambiguous',confidence:'suggest',options}:{kind:'ambiguous',confidence:'none',options:[]}
 }
 if(local.length===1)return {kind:'form',confidence:'suggest',options:local}
 if(local.length===2)return {kind:'ambiguous',confidence:'suggest',options:local}
 if(local.length>2)return {kind:'ambiguous',confidence:'none',options:[]}
 if(names.has(k))return {kind:'invalid',confidence:'none',options:[]}
 return verdict
}
