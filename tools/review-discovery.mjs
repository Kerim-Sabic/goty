// Local, read-only editorial triage. Never serialize the supplied record.
import {readSync} from 'node:fs'
import {answerKey,knownWords} from '../packages/game-core/answerKnowledge.ts'
import {decide,DISCOVERY,discoveryCatalog,discoveryOffer} from '../packages/game-core/rare.ts'
import {fieldCatalog} from '../packages/game-core/fieldLexicon.ts'
import {fieldBase} from '../packages/game-core/fieldVariant.ts'
import {readDiscoveryReport} from '../packages/game-core/playEdition.ts'

const fields=new Set(['prompt','text','locale','time','edition','variant'])
const languages=['en','bs','hr','sr']
const people=new Set(['presidents','oscars','nobels','spaceflight','tudors'])
const limit=512*1024

// These keys shortlist categories only. The actual matcher resolves every hit.
function compact(s){
 return /\p{N}/u.test(s)?s:s.replace(/[ .'\-]/gu,'')
}
function tokens(s){
 return new Set(answerKey(s).split(/[^\p{L}]+/u).filter(t=>t.length>=4))
}
function add(map,key,value){
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(value)
}
// Never build alternative spellings or contextual hints from a later vocabulary.
const shared=new Map(discoveryCatalog.map(p=>[p.id,p]))
const indexes=new Map()
function vocabulary(field){
 if(indexes.has(field))return indexes.get(field)
 const catalog=field?fieldCatalog(shared,field):shared
 const terms=new Map(),parts=new Map()
 for(const p of catalog.values()){
  for(const key of knownWords([p]))add(terms,key,p)
  for(const a of p.answers){
   const entry={p,a}
   for(const name of [a.en,a.bs,a.hr,a.sr,...a.aliases??[],...a.forms??[]]){
    for(const token of tokens(name))add(parts,token,entry)
   }
  }
 }
 const index={catalog,terms,parts}
 indexes.set(field,index)
 return index
}

function reference(p,a,locale){
 return {category:p.id,qid:a.qid,...(people.has(p.family)?{}:{label:a[locale]})}
}

function related(target,text,locale,parts){
 const counts=new Map()
 for(const word of tokens(text)){
  for(const entry of parts.get(word)??[])counts.set(entry,(counts.get(entry)??0)+1)
 }
 // Prefer overlapping words, then the prompt and sibling prompts. Stable ties
 // follow catalog order. No inferred synonym or automatic substitution.
 const seen=new Set(),result=[]
 const proximity=p=>p===target?2:p.family===target.family?1:0
 for(const [{p,a},overlap] of [...counts].sort(([x,n],[y,m])=>m-n||proximity(y.p)-proximity(x.p))){
  if(seen.has(a.qid)||people.has(p.family))continue
  seen.add(a.qid)
  result.push({...reference(p,a,locale),overlap})
  if(result.length===4)break
 }
 return result
}

function reviewRow(row,index){
 const skip=reason=>({index,reason})
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!fields.has(k))||
    !languages.includes(row.locale)||!Number.isSafeInteger(row.time)||row.time<=0||row.time>8640000000000000||
    typeof row.prompt!=='string'||typeof row.text!=='string'||
    ('edition' in row&&typeof row.edition!=='string'))return skip('malformed')
 // A device queue carries explicit tags. The SQL export carries them in its
 // prompt key, without a user id. Reject conflicting or incomplete stamps.
 const saved=readDiscoveryReport(row.prompt)
 if(saved&&('edition' in row||'variant' in row))return skip('malformed')
 if(!saved&&!('edition' in row))return skip('unstamped')
 if(!saved&&row.edition!==DISCOVERY)return skip('other-edition')
 const {prompt,variant}=saved??row
 // Oddsea keeps its own stamp for decisions and output, but shares Field 3's index.
 const field=fieldBase(variant)
 if(variant!==undefined&&!field)return skip('other-variant')
 const {text,locale}=row
 const {catalog,terms,parts}=vocabulary(field)
 const target=catalog.get(prompt)
 if(!target)return skip('unknown-prompt')
 // A deliberately narrow subset for sanitized vocabulary fixtures.
 if(text.length>64||!/^[\p{L}\p{M} ’'\-]+$/u.test(text)||!/\p{L}/u.test(text))return skip('filtered')
 const local=decide(prompt,text,locale,variant)
 const base={index,prompt:target.id,locale,matcher:local.kind,...(variant?{variant}:{})}
 if(variant){
  const offer=discoveryOffer(prompt,text,locale,variant)
  if(offer.kind==='form'){
   const answer=target.answers.find(a=>a.qid===offer.options[0].qid)
   if(answer)return {...base,reason:'confirmation-only',entry:reference(target,answer,locale)}
  }
 }
 const raw=answerKey(text)
 const keys=new Set([compact(raw),compact(raw.replace(/^(?:an?|the) /,''))])
 if(target.exclude?.some(x=>keys.has(compact(answerKey(x)))))return {...base,reason:'excluded'}
 if(local.kind==='ambiguous')return {...base,reason:'ambiguous'}
 const candidates=new Set()
 for(const key of keys)for(const p of terms.get(key)??[])candidates.add(p)
 const hits=[]
 let conflict=false
 for(const p of candidates){
  if(p===target)continue
  const hit=decide(p.id,text,locale,variant)
  if(hit.confidence==='verified')hits.push({...reference(p,hit.options[0],locale),via:hit.kind})
  if(hit.kind==='ambiguous')conflict=true
 }
 const ids=new Set(hits.map(x=>x.qid))
 if(local.confidence==='verified'){
  const a=local.options[0]
  return {...base,reason:'listed',entry:reference(target,a,locale),
   conflictingElsewhere:conflict||hits.some(x=>x.qid!==a.qid)}
 }
 if(hits.length&&(people.has(target.family)||hits.some(hit=>!hit.label)))return {...base,reason:'identity-review'}
 if(conflict||ids.size>1)return {...base,reason:'conflict',hits}
 if(hits.length){
  const shared=target.answers.find(a=>ids.has(a.qid))
  return shared?{...base,reason:'check-wording',entry:reference(target,shared,locale),hits}:
   {...base,reason:'outside-prompt',hits}
 }
 if(local.confidence==='suggest')return {...base,reason:'confirmation-only',entry:reference(target,local.options[0],locale)}
 if(local.kind==='invalid')return {...base,reason:'blocked'}
 return {...base,reason:'unlisted',context:related(target,text,locale,parts)}
}

export function reviewDisputes(rows){
 if(!Array.isArray(rows)||rows.length>500)throw Error('Expected at most 500 disputes')
 return rows.map(reviewRow)
}

export function reviewJson(input){
 if(typeof input!=='string'||Buffer.byteLength(input)>limit)throw Error('Invalid fixture size')
 let rows
 try{rows=JSON.parse(input.replace(/^\uFEFF/,''))}
 catch{throw Error('Invalid fixture JSON')}
 return reviewDisputes(rows)
}

if(import.meta.main){
 if(process.argv.length!==3||process.argv[2]!=='--stdin'||process.stdin.isTTY){
  console.error('Pipe a sanitized JSON fixture to review-discovery.mjs --stdin')
  process.exitCode=2
 }else try{
  const bytes=Buffer.alloc(limit+1)
  let n=0
  while(n<bytes.length){
   const count=readSync(0,bytes,n,bytes.length-n,null)
   if(!count)break
   n+=count
  }
  if(n>limit)throw Error()
  console.log(JSON.stringify(reviewJson(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n))),null,2))
 }catch{
  console.error('Invalid fixture. Supply a UTF-8 JSON array of up to 500 rows and 512 KiB.')
  process.exitCode=1
 }
}
