import type {Difficulty,Locale} from './common.ts'
import {nobodyFormsOf} from './nobodyForms.ts'

export type Names=Readonly<Record<Locale,string>>
export type Entity=Names&Readonly<{
 qid:string, aliases?:readonly string[], forms?:readonly string[], note?:Names
 prior?:Readonly<Record<Locale,number>>, familiarity?:number, regional?:Partial<Record<Locale,number>>
 tags?:readonly string[], from?:string, until?:string, source?:readonly string[]
}>
export type Category=Readonly<{id:string,question:Names,answers:readonly Entity[],tier:Difficulty,
 topic:string,family:string,source:readonly string[],exclude?:readonly string[]}>
export type Verdict='exact'|'alias'|'form'|'correction'|'ambiguous'|'unlisted'|'invalid'
export type Recognition={kind:Verdict,options:readonly Entity[],confidence:'verified'|'suggest'|'none'}

const languages=['en','bs','hr','sr'] as const
const latin='a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š'.split(' ')
const alphabet=new Map(Array.from('абвгдђежзијклљмнњопрстћуфхцчџш',(letter,i)=>[letter,latin[i]]))
// Preserve boundaries until after articles and numeric punctuation have been
// checked. dž and đ have different Latin spellings even with accents stripped.
export function answerKey(text:string){
 return text.normalize('NFKC').toLowerCase().trim().replace(/[а-яђјљњћџ]/gu,c=>alphabet.get(c)??c)
  .replace(/đ/gu,'dj').replace(/ı/gu,'i').replace(/ß/gu,'ss')
  .normalize('NFKD').replace(/\p{M}/gu,'').replace(/[’ʻ]/gu,"'").replace(/[–—]/gu,'-')
  .replace(/\p{Zs}+/gu,' ')
}
function key(v:string){
 const n=answerKey(v)
 return /\p{N}/u.test(n)?n:n.replace(/[ .'\-]/gu,'')
}
const blocked=new Set(('plane spook planets planet play late place slate state slate spore soon spool soap spoke spout slope '
 +'salt oliveoil stigma bus pant pants grass hair harp seal park pear fork pork lost desert turkey china chile jordan '
 +'mali male niger nigeria iran iraq sudan england britain yugoslavia ussr czechoslovakia holland america').split(' '))
const ambiguous=new Set('congo kongo korea koreja bush bus adams johnson roosevelt georgebush'.split(' '))
const typos=new Map<string,Set<string>>()
for(const rows of [['qwertyuiop','asdfghjkl','zxcvbnm'],['qwertzuiop','asdfghjkl','yxcvbnm']]){
 rows.forEach((row,y)=>[...row].forEach((c,x)=>{
   const next=typos.get(c)??new Set<string>()
   rows.forEach((other,j)=>{if(Math.abs(j-y)<=1)for(let i=x-1;i<=x+1;i++)if(other[i])next.add(other[i])})
   typos.set(c,next)
 }))
}
// Bounded Damerau-Levenshtein, only the unambiguous single-edit cases.
// A near match is always an offer. The server only scores a confirmed name.
function nearby(a:string,b:string){
 if(b.length<a.length)return nearby(b,a)
 if(b.length-a.length>1||a.length<4||/\p{N}/u.test(a+b))return false
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 if(a.length<b.length)return a.slice(i)===b.slice(i+1)&&(a.length>=5||b[i]===b[i+1]||b[i]===b[i-1])
 if(i===a.length)return false
 if(a[i+1]===b[i]&&b[i+1]===a[i]&&a.slice(i+2)===b.slice(i+2))return true
 return a.length>=6&&!!typos.get(a[i])?.has(b[i])&&a.slice(i+1)===b.slice(i+1)
}
type Term={entity:Entity,kind:'exact'|'alias'|'form'}
type Index={terms:Map<string,Term[]>,possible:Map<string,Entity|null>,excluded:Set<string>}
const indices=new WeakMap<Category,Map<string,Index>>()
function build(category:Category,locale:Locale){
 let maps=indices.get(category)
 if(!maps){maps=new Map();indices.set(category,maps)}
 const found=maps.get(locale)
 if(found)return found
 const terms=new Map<string,Term[]>(),possible=new Map<string,Entity|null>()
 const excluded=new Set(category.exclude?.map(key))
 function add(x:Entity,value:string,kind:Term['kind']){
   const k=key(value)
   if(!k)return
   const list=terms.get(k)??[]
   if(!list.some(t=>t.entity.qid===x.qid))list.push({entity:x,kind})
   terms.set(k,list)
 }
 for(const x of category.answers){
   add(x,x[locale],'exact')
   for(const l of languages)if(l!==locale)add(x,x[l],'alias')
   for(const v of x.aliases??[])add(x,v,'alias')
   for(const v of x.forms??[])add(x,v,'form')
   // Inferred inflections are useful prompts but never authoritative.
   const inflected=['workshop','bicycle','desserts','cake','bosnian_kitchen','balkan_music'].includes(category.id)?'kitchen':category.id
   for(const l of locale==='en'?['en'] as const:['bs','hr','sr'] as const)
    for(const s of nobodyFormsOf(inflected,l,x[l])){
      if(s.includes(' '))continue
      const k=key(s)
      possible.set(k,possible.has(k)&&possible.get(k)?.qid!==x.qid?null:x)
    }
 }
 const index={terms,possible,excluded}
 maps.set(locale,index)
 return index
}
function miss(kind:'unlisted'|'invalid'|'ambiguous'):Recognition{return {kind,options:[],confidence:'none'}}
export function recognize(category:Category,text:string,locale:Locale,otherWords?:ReadonlySet<string>):Recognition{
 if(typeof text!=='string'||text.length>64||!languages.includes(locale)||
    !/^[\p{L}\p{M}\p{N}\p{Zs}.'’ʻ–—\-&,()/]+$/u.test(text))return miss('invalid')
 const {terms,possible,excluded}=build(category,locale)
 const raw=answerKey(text)
 const article=/^(?:an?|the) /.test(raw)
 const k=key(raw),bare=article?key(raw.replace(/^(?:an?|the) /,'')):k
 if(!k||!bare||!/[\p{L}\p{N}]/u.test(k)||excluded.has(k)||excluded.has(bare))return miss('invalid')
 // English preferred names are available in every locale. Do not strip
 // an apparent article from regional terms (for example, the conjunction a).
 const list=terms.get(k)??(article&&locale!=='en'?terms.get(bare)?.filter(t=>key(t.entity.en)===bare):terms.get(bare))
 if(ambiguous.has(bare)&&!list||list&&list.length!==1)return miss('ambiguous')
 if(list){
   const {kind,entity}=list[0]
   return {kind:article&&!terms.has(k)?'form':kind,options:[entity],confidence:'verified'}
 }
 if(terms.has(bare)||blocked.has(bare)||otherWords?.has(bare)||/\p{N}/u.test(raw))return miss('invalid')
 const form=possible.get(bare)
 if(form)return {kind:'form',options:[form],confidence:'suggest'}
 if(form===null)return miss('ambiguous')
 if(bare.length<4||article||category.id==='decathlon'||category.id==='greek_letters')return miss('unlisted')
 let candidate:Entity|undefined
 for(const [name,items] of terms){
   if(!nearby(bare,name))continue
   for(const {entity} of items){
     if(candidate&&candidate.qid!==entity.qid)return miss('ambiguous')
     candidate=entity
   }
 }
 return candidate?{kind:'correction',options:[candidate],confidence:'suggest'}:miss('unlisted')
}

export function knownWords(categories:readonly Category[]){
 const set=new Set<string>()
 for(const {answers} of categories)for(const x of answers){
   for(const name of [x.en,x.bs,x.hr,x.sr,...x.aliases??[],...x.forms??[]])set.add(key(name))
 }
 return set
}
