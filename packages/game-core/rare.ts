import {recallRating} from './recallRatings.ts'
import {prizeReading} from './awardNames.ts'
import {FIELD_LOCAL,type FieldVariant,isField,fieldCatalog,avoidOffer,parentOf} from './fieldLexicon.ts'
import {awardFinds} from './oddity.ts'
import {DIVE,isDive,fieldBase} from './fieldVariant.ts'
import {supplement} from './discoverySupplement.ts'
import challenge from '../../content/nobody/discovery/challenge.json' with {type:'json'}
import outdoors from '../../content/nobody/discovery/outdoors.json' with {type:'json'}
import prompts from '../../content/nobody/prompts.json' with {type:'json'}
import first from '../../content/nobody/almanac/cards.json' with {type:'json'}
import second from '../../content/nobody/almanac/next/roster.json' with {type:'json'}
import third from '../../content/nobody/almanac/third/roster.json' with {type:'json'}
import objects from '../../content/nobody/discovery/objects.json' with {type:'json'}
import {type Category,type Entity,type Names,recognize,knownWords} from './answerKnowledge.ts'
import {almanacCards,createAlmanac} from './almanac.ts'
import {almanacExamples} from './almanacExamples.ts'
import {clamp,dailySeed,points,seedFor,shuffle,utcDate,type Difficulty,type Locale,type Mode,type Plugin,type RoundInput} from './common.ts'
import {PROMPT_MS,type NobodyRound,type NobodyResult,type NobodyTry,type NobodyMove,type NobodyMoves,type NobodySnapshot} from './nobody.ts'
import type {NobodyResolution} from './nobodyForms.ts'

export const DISCOVERY='discovery-1'
const languages:Locale[]=['en','bs','hr','sr']
const sets=new Map<string,Category>()
const sources=['content/nobody/evidence.json','content/nobody/questions.tsv']
for(const {id,topic,tier,family} of almanacCards){
 sets.set(id,{...prompts.find(p=>p.id===id)!,topic,tier,family,source:sources})
}
for(const row of [...first,...second,...third]){
 sets.set(row.id,{...row,tier:row.tier as Difficulty,source:'sources' in row?row.sources:['content/nobody/almanac/README.md']})
}
for(const row of [...objects,...outdoors,...challenge]){
 const base=sets.get(row.id)
 const list=new Map((base?.answers??[]).map(a=>[a.qid,a]))
 for(const answer of row.answers as Entity[]){
   const old=list.get(answer.qid)
   const aliases=[...new Set([...old?.aliases??[],...answer.aliases??[],...(old?languages.map(l=>old[l]):[])])]
   list.set(answer.qid,{...old,...answer,aliases})
 }
 const family=({bosnian_kitchen:'kitchen',balkan_music:'music'} as Record<string,string>)[row.id]??base?.family??row.id
 sets.set(row.id,{...row,tier:row.tier as Difficulty,family,answers:[...list.values()],
   source:[...base?.source??[],...row.source],exclude:row.id==='kitchen'?['plane','spook','salt','olive oil','sol','so','maslinovo ulje']:[]})
}
supplement(sets)
const names=(en:string,bs:string,hr:string,sr:string):Names=>({en,bs,hr,sr})
function subset(id:string,base:string,question:Names,tier:Difficulty,include:(a:Entity)=>boolean,source:string){
 const group=sets.get(base)!
 const answers=group.answers.filter(include).map(a=>({...a,tags:[base,id]}))
 sets.set(id,{...group,id,question,tier,answers,source:[...group.source,source]})
}
const inland=new Set('Afghanistan|Andorra|Armenia|Austria|Azerbaijan|Belarus|Bhutan|Bolivia|Botswana|Burkina Faso|Burundi|Central African Republic|Chad|Czech Republic|Eswatini|Ethiopia|Hungary|Kazakhstan|Kyrgyzstan|Laos|Lesotho|Liechtenstein|Luxembourg|Malawi|Mali|Moldova|Mongolia|Nepal|Niger|North Macedonia|Paraguay|Rwanda|San Marino|Serbia|Slovakia|South Sudan|Switzerland|Tajikistan|Turkmenistan|Uganda|Uzbekistan|Zambia|Zimbabwe'.split('|'))
subset('inland','countries',names('Name a landlocked UN member.','Navedi članicu UN-a bez izlaza na otvoreno more.','Navedi članicu UN-a bez izlaza na otvoreno more.','Наведи чланицу УН без излаза на отворено море.'),'medium',a=>inland.has(a.en),'https://preply.com/en/blog/landlocked-countries/')
subset('one_symbol','elements',names('Which element has a one-letter symbol?','Koji element ima simbol od jednog slova?','Koji element ima simbol od jednog slova?','Који елемент има симбол од једног слова?'),'medium',a=>!!a.aliases?.some(v=>/^[A-Z]$/.test(v)),'https://periodic-table.rsc.org/')
const strings=new Set('Balalaika|Banjo|Bass guitar|Cello|Double bass|Electric guitar|Guitar|Gusle|Harp|Lute|Mandolin|Piano|Šargija|Sitar|Tamburica|Ukulele|Viola|Violin|Saz|Gadulka|Lijerica|Cimbalom|Bouzouki|Cretan lyra|Santouri|Harpsichord'.split('|'))
subset('strings','instruments',names('Name an instrument with vibrating strings.','Navedi instrument na kojem titraju žice.','Navedi glazbalo na kojem titraju žice.','Наведи инструмент на којем трепере жице.'),'easy',a=>strings.has(a.en)||!!a.tags?.includes('strings'),'https://www.britannica.com/art/stringed-instrument')

export const discoveryCatalog:readonly Category[]=Object.freeze([...sets.values()])
// Keep recognition caches separate. Even the spelling suggestions depend
// on which words were known when a particular ticket was issued.
const fields=new Map<FieldVariant,{categories:ReturnType<typeof fieldCatalog>,words?:ReadonlySet<string>}>()
function editionField(version:FieldVariant){
 let cached=fields.get(version)
 if(!cached){
   cached={categories:fieldCatalog(sets,version)}
   fields.set(version,cached)
 }
 return cached
}
let words:ReadonlySet<string>|undefined
function category(id:string,variant?:string|null){
 const v=fieldBase(variant)
 if(v)return editionField(v).categories.get(id)
 return sets.get(id)
}
export function discoveryRoster(id:string,variant?:string|null){
 const p=category(id,variant)
 if(!p)throw RangeError('Unknown discovery')
 return p.answers
}
export function decide(id:string,text:string,locale:Locale,edition?:string|null){
 const variant=fieldBase(edition)
 const p=category(id,variant)
 if(!p)return {kind:'invalid',options:[],confidence:'none'} as const
 if(!isField(variant))return recognize(p,text,locale,words??=knownWords(discoveryCatalog))
 const cache=editionField(variant)
 const raw=recognize(p,text,locale,cache.words??=knownWords([...cache.categories.values()]))
 const verdict=variant===FIELD_LOCAL?prizeReading(cache.categories,p,text,raw):raw
 if(verdict.confidence==='suggest'&&avoidOffer(text))return {kind:'unlisted',options:[],confidence:'none'} as const
 // Case-folded symbols are fine candidates but can also be everyday words.
 // Accept the official symbol directly. Otherwise ask for its full name.
 if(verdict.confidence==='verified'&&(id==='elements'||id==='one_symbol')&&text.trim().length<=2&&
   !verdict.options[0].aliases?.includes(text.trim()))return {...verdict,confidence:'suggest' as const}
 return verdict
}
export function discoveryMatch(id:string,text:string,locale:Locale,variant?:string|null){
 const found=decide(id,text,locale,variant)
 return found.confidence==='verified'?{qid:found.options[0].qid,corrected:false}:null
}
export function discoveryOffer(id:string,text:string,locale:Locale,edition?:string|null):NobodyResolution{
 const variant=fieldBase(edition)
 const found=decide(id,text,locale,variant)
 if(found.confidence==='verified')return {kind:'accept'}
 if(isField(variant)){
   const parent=parentOf(id,text)
   const a=parent&&category(id,variant)?.answers.find(x=>x.qid===parent)
   if(a)return {kind:'form',options:[{qid:a.qid,name:a[locale],typed:text,relation:'narrower'}]}
 }
 if(found.kind==='ambiguous'&&found.confidence==='suggest'&&found.options.length===2){
   const [a,b]=found.options
   return {kind:'choose',options:[{qid:a.qid,name:a[locale],typed:text},{qid:b.qid,name:b[locale],typed:text}]}
 }
 if(found.confidence==='suggest'&&found.options.length===1){
   const a=found.options[0]
   return {kind:'form',options:[{qid:a.qid,name:a[locale],typed:text}]}
 }
 return {kind:'reject'}
}

// Short closed lists stay readable for old Dailies. Choose an actual theme
// before shuffling its alternatives so that narrow variants cannot dominate.
const general=new Set('eu_capitals south_america state_capitals bosnian_kitchen balkan_music constellations one_symbol inland'.split(' '))
export const discoveryBank=discoveryCatalog.filter(c=>c.answers.length>=12&&c.id!=='months')
const easy=discoveryBank.filter(c=>c.tier==='easy'||general.has(c.id))
const extensive=discoveryBank.filter(c=>c.tier!=='hard')
const lengths={endless:1,duel:3,war:3,daily:5}
const DIVE_PROMPTS=5
let calendar:ReturnType<typeof createAlmanac>|undefined
type Deal={seed:number,difficulty:Difficulty,locale:Locale,mode:Mode,day?:string|null,variant?:string|null}
export function discoveryIds({seed,difficulty,mode,day,variant}:Deal):readonly string[]{
 if(mode==='daily'&&day&&day>='2027-01-01'&&day<'2032-01-01'){
   calendar??=createAlmanac(discoveryBank)
   return calendar(day)
 }
 const want=isDive(variant)&&mode==='endless'?DIVE_PROMPTS:lengths[mode]
 const bank=difficulty==='easy'?easy:difficulty==='medium'?extensive:discoveryBank
 const picks:Category[]=[]
 const qids=new Set<string>()
 for(const c of shuffle(bank,seedFor(DISCOVERY,seed,mode,difficulty))){
   if(picks.some(x=>x.family===c.family)||c.answers.some(a=>qids.has(a.qid)))continue
   if(picks.filter(x=>x.topic===c.topic).length>=2)continue
   picks.push(c)
   for(const a of c.answers)qids.add(a.qid)
   if(picks.length===want)break
 }
 if(picks.length!==want)throw RangeError('Incomplete round')
 return picks.map(p=>p.id)
}
const validInt=(time:number)=>Number.isSafeInteger(time)&&time>=0&&time<8640000000000000
function freezeSnapshot(snapshot:NobodySnapshot,ids:readonly string[],locale:Locale,day?:string,variant?:string|null){
 if(!snapshot||!validInt(snapshot.cutoffMs)||snapshot.locale!==locale||!snapshot.counts||
   Array.isArray(snapshot.counts)||typeof snapshot.counts!=='object'||day&&Date.parse(day+'T00:00:00Z')!==snapshot.cutoffMs)
   throw RangeError('Invalid discovery snapshot')
 const counts:Record<string,Record<string,number>>={}
 for(const id of ids){
   const data=snapshot.counts[id]??{}
   if(Array.isArray(data)||typeof data!=='object')throw RangeError('Invalid counts')
   const keys=new Set(discoveryRoster(id,variant).map(a=>a.qid))
   let total=0
   for(const [qid,n] of Object.entries(data))
     if(!keys.has(qid)||!validInt(n)||(total+=n)>1e9)throw RangeError('Invalid discovery vote')
   counts[id]=Object.freeze({...data})
 }
 return Object.freeze({locale,cutoffMs:snapshot.cutoffMs,counts:Object.freeze(counts)})
}
export function dealDiscovery(d:Deal,snapshot?:NobodySnapshot):NobodyRound{
 const {seed,mode,difficulty,locale}=d,day=d.day??undefined
 if(!Number.isSafeInteger(seed)||!languages.includes(locale)||!Object.hasOwn(lengths,mode)||!['easy','medium','hard'].includes(difficulty)||
    day!==undefined&&(mode!=='daily'||!/^\d{4}-\d\d-\d\d$/.test(day)||utcDate(Date.parse(day))!==day||
    dailySeed('nobody',day)!==seed||difficulty!=='medium'))throw RangeError('Invalid discovery deal')
 if(typeof d.variant==='string'&&/^(field|dive)-/.test(d.variant)&&!fieldBase(d.variant))throw RangeError('Unsupported field')
 const variant=isDive(d.variant)||isField(d.variant)?d.variant:undefined
 if(variant&&mode!=='endless')throw RangeError('Field applies only to Endless')
 const ids=Object.freeze(discoveryIds(d))
 return Object.freeze({version:DISCOVERY,seed,difficulty,locale,mode,ids,...variant?{variant}:{},...day?{day}:{},...snapshot?{snapshot:freezeSnapshot(snapshot,ids,locale,day,variant)}:{}})
}
export const PRIOR_ANSWERS=120
// Wikipedia visibility is weak evidence of spontaneous recall. Shrink
// per-answer choices toward one uniform draw. Never display survey percentages.
export function discoveryPoints(x:Entity,locale:Locale,n:number,same:number,total:number,recall?:number){
 const tier=x.regional?.[locale]??x.familiarity
 const familiarity=tier==null?.5:clamp((tier-1)/2,0,1)
 const visibility=x.prior?.[locale]??.5
 const weight=(tier==null?.52:.24)*(visibility-.5)+(tier==null?0:.54)*(familiarity-.5)
 const baseline=.5+weight*Math.min(1,n/28)
 const ratio=(same*n+PRIOR_ANSWERS)/(total+PRIOR_ANSWERS)
 const adjusted=baseline+Math.min(1,total/40)*.21*Math.log2(ratio)
 if(recall!==undefined){
   // A page popular for unrelated reasons cannot reverse adjacent editorial
   // bands. Actual frozen first choices can, once enough have accumulated.
   const estimate=64+(4-recall)*10-8*(visibility-.5)
   return points(clamp(estimate-76*(adjusted-baseline),30,99))
 }
 return points(clamp(68-76*(adjusted-.5),30,99))
}
export function discoveryPanel(r:NobodyRound,index:number){
 const id=r.ids[index],c=category(id,r.variant)!
 const counts=r.snapshot?.counts[id]??{}
 const sample=Object.values(counts).reduce((sum,v)=>sum+v,0)
 const picks=c.answers.map(x=>({qid:x.qid,name:x[r.locale],hands:100-discoveryPoints(x,r.locale,c.answers.length,counts[x.qid]??0,sample,
   fieldBase(r.variant)===FIELD_LOCAL?recallRating(id,x.qid,r.locale):undefined)}))
 picks.sort((a,b)=>a.hands-b.hands)
 return {question:c.question[r.locale],picks:r.variant===DIVE?awardFinds(picks):picks,sample}
}
export function discoveryResult(r:NobodyRound,index:number,text:string|null):NobodyResult|null{
 const id=r.ids[index]
 if(!sets.has(id))return null
 const matched=text===null?null:discoveryMatch(id,text,r.locale,r.variant)
 if(text!==null&&!matched)return null
 const {picks,sample}=discoveryPanel(r,index)
 const pick=matched?picks.find(a=>a.qid===matched.qid)??null:null
 const missed=almanacExamples(String(r.seed),id,picks,pick)
 return {pick,missed,score:pick?100-pick.hands:0,sample,corrected:false}
}
// Only the unranked local vocabulary offers up to two more calls. Keep the
// winning call in the normal summary for archives, bind every call to this
// question, and count the first one only for future familiarity evidence.
export function weighTries(round:NobodyRound,tries:readonly NobodyTry[]){
 if(round.variant!==FIELD_LOCAL||round.version!==DISCOVERY||round.mode!=='endless'||
    round.ids.length!==1||!Array.isArray(tries)||!tries.length||tries.length>3)return null
 const seen=new Set<string>()
 let elapsed=0,best=0
 const hits:NobodyResult[]=[]
 for(const trial of tries){
   if(!trial||typeof trial.text!=='string'||!validInt(trial.ms)||trial.ms>=PROMPT_MS)return null
   const hit=discoveryResult(round,0,trial.text)
   if(!hit?.pick||seen.has(hit.pick.qid))return null
   seen.add(hit.pick.qid)
   if(hits.length&&hit.score>hits[best].score)best=hits.length
   hits.push(hit)
   elapsed+=trial.ms
 }
 const tried=hits.map(x=>x.pick!)
 const result={...hits[best],tried}
 const choices=discoveryPanel(round,0).picks.filter(p=>!seen.has(p.qid))
 if(tries.length>1)result.missed=almanacExamples(String(round.seed),round.ids[0],choices,null)
 const move:NobodyMove={id:round.ids[0],text:tries[best].text,ms:tries[best].ms}
 if(tries.length>1)move.tries=tries.map(({ms,text})=>({ms,text}))
 return {move,result,best,elapsed,canBeat:tries.length<3&&choices.some(p=>p.hands<result.pick!.hands)}
}

export function discoveryRecap(round:NobodyRound,move:NobodyMove){
 return move.tries?weighTries(round,move.tries)?.result:discoveryResult(round,0,move.text)
}

type Input=RoundInput<NobodyRound,NobodyMoves>
function evaluate(input:Input){
 try{
  const {round:r,moves,elapsedMs}=input
  if(r.version!==DISCOVERY||r.variant!==undefined&&!fieldBase(r.variant)||!Number.isFinite(elapsedMs)||elapsedMs<0||!Array.isArray(r.ids)||!Array.isArray(moves.answers))return null
  const expected=dealDiscovery(r,r.snapshot)
  if(expected.ids.length!==r.ids.length||moves.answers.length!==r.ids.length)return null
  let total=0,time=0
  for(let i=0;i<expected.ids.length;i++){
    const m=moves.answers[i]
    if(expected.ids[i]!==r.ids[i]||m.id!==r.ids[i]||!validInt(m.ms)||m.ms>PROMPT_MS||m.text!==null&&m.ms>=PROMPT_MS)return null
    const hit=discoveryResult(expected,i,m.text)
    if(!hit)return null
    if(m.tries!==undefined){
      if(isDive(r.variant))return null
      if(!Array.isArray(m.tries)||m.tries.length<2)return null
      const run=weighTries(expected,m.tries)
      if(!run||run.result.pick?.qid!==hit.pick?.qid||run.move.ms!==m.ms)return null
      time+=run.elapsed
    }else time+=m.ms
    total+=hit.score
  }
  return time<=elapsedMs?points(total/moves.answers.length):null
 }catch{return null}
}
export const discovery:Plugin<NobodyRound,NobodyMoves>={
 generate:(seed,difficulty,locale='en',mode='endless',variant?:string)=>dealDiscovery({seed,difficulty,locale,mode,variant}),
 validate:input=>evaluate(input)!==null,score:input=>evaluate(input)??0
}

// The last prompts seen are unranked hints only. The issuer chooses a fresh
// seed, with no player-provided seed or score and no retry of a shared board.
export function spacedDiscovery(seed:number,difficulty:Difficulty,locale:Locale,recent:unknown,variant?:string|null){
 if(!Array.isArray(recent)||!recent.length)return seed
 if(isDive(variant))return spacedDive(seed,difficulty,locale,recent)
 const used=new Set(recent.slice(0,20).filter(x=>typeof x==='string'&&x.length<=64))
 const families=new Set(recent.slice(0,2).map(id=>sets.get(id)?.family))
 let spared:number|undefined
 for(let n=0;n<64;n++){
   const candidate=n?seedFor('discovery-next',seed,n):seed
   const id=discoveryIds({seed:candidate,difficulty,locale,mode:'endless'})[0]
   if(used.has(id))continue
   if(!families.has(sets.get(id)?.family))return candidate
   spared??=candidate
 }
 return spared??seed
}

// A dive deals five prompts: prefer a seed whose prompts avoid the recent list
// and whose first family differs from the last two, else the least repeated.
function spacedDive(seed:number,difficulty:Difficulty,locale:Locale,recent:readonly unknown[]){
 const used=new Set(recent.slice(0,20).filter(x=>typeof x==='string'&&x.length<=64))
 const families=new Set(recent.slice(0,2).map(id=>sets.get(id as string)?.family))
 let best=seed,low=Infinity
 for(let n=0;n<64;n++){
   const candidate=n?seedFor('discovery-next',seed,n):seed
   const ids=discoveryIds({seed:candidate,difficulty,locale,mode:'endless',variant:DIVE})
   const cost=ids.filter(id=>used.has(id)).length*2+(families.has(sets.get(ids[0])?.family)?1:0)
   if(cost===0)return candidate
   if(cost<low){low=cost;best=candidate}
 }
 return best
}
