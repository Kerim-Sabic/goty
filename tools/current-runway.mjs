// Five-year runway of the Dailies people actually get: every UTC day 2027-01-01..2031-12-31, every locale,
// dealt through server/registry.ts deal() with the edition the local schedule (currentPlay.ts localSchedule)
// stamps, To Scale under localScaleSchedule and One Line on its legacy rules. Medium, no variant, no Daily revision
// (almanac-1 is an opt-in experiment and is not what players get). Offline and pure: no network, services,
// store, writes or workers. Usage and caveats: docs/current-runway.md.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {dirname,join,relative,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dailySeed,seedFor,utcDate} from '../packages/game-core/common.ts'
import {registry,deal,pluginOf} from '../server/registry.ts'
import {editionOn} from '../packages/game-core/playEdition.ts'
import {revisionOn} from '../packages/game-core/scaleRevision.ts'
import {localSchedule,localScaleSchedule} from '../packages/game-core/currentPlay.ts'
import {discoveryBank,discoveryPanel} from '../packages/game-core/rare.ts'
import {wordEditionPool} from '../packages/game-core/wordEdition.ts'
import {lockpickLetters} from '../packages/game-core/lockpick.ts'
import {sharedInstruments} from '../packages/game-core/instinct.ts'
import {compareTurns} from '../packages/game-core/compareEdition.ts'
import {catalog,families} from '../content/top/compare-v1/catalog.ts'
import {chain} from '../packages/game-core/scale.ts'
import atlas from '../content/touchdown/atlas/places.json' with {type:'json'}
import links from '../content/lasso/links-v1/groups.json' with {type:'json'}
import {attempt} from './gameplay-calibration.mjs'
import {measure,describe} from './daily-exposure.mjs'

export const SCHEMA='witlands.current-runway.v1'
export const FIRST='2027-01-01',LAST='2031-12-31'
export const LOCALES=['en','bs','hr','sr']
export const GAMES=['nobody','lockpick','scale','touchdown','lasso','line','perfect','top']
const DAY=86400000
// Seeds for the reachability sweep: medium Daily deals at seeds no calendar uses, to ask whether an item a
// five-year calendar never shows can be dealt at all. A bound, not a proof, unless the bank is fully covered.
export const SWEEP=20000

export function calendar(first=FIRST,last=LAST){
 const a=Date.parse(first),b=Date.parse(last)
 if(utcDate(a)!==first||utcDate(b)!==last||b<a||(b-a)/DAY>=1830)throw RangeError('Use an inclusive UTC range of 1–1830 days')
 return Array.from({length:(b-a)/DAY+1},(_,i)=>utcDate(a+i*DAY))
}

/** The Daily a player gets on this UTC day: the engine's dealOf() for a daily ticket of the current client. */
export function currentDeal(game,day,locale,seed=dailySeed(game,day)){
 const edition=editionOn(localSchedule,game,day)??null
 return {game,seed,difficulty:'medium',locale,mode:'daily',variant:null,day,dailyRev:null,edition,
  scaleRev:game==='scale'?revisionOn(localScaleSchedule,day)??null:null}
}
export function currentRound(game,day,locale,seed){
 const d=currentDeal(game,day,locale,seed)
 // Nobody is dealt with the day's frozen crowd counts; offline there are none, so the panel shows priors.
 const round=deal(registry[game],d,game==='nobody'?{locale,cutoffMs:Date.parse(day),counts:{}}:undefined)
 pluginOf(registry[game],d)                                  // throws if the stamp has no plugin
 return {deal:d,round}
}
/** What rules a game's Daily runs on in this window. */
function rulesIn(game,first,last){
 const start=rulesOf(game,first),finish=rulesOf(game,last)
 return start===finish?start:start+' → '+finish
}
export function rulesOf(game,day=FIRST){
 const d=currentDeal(game,day,'en')
 return d.edition??(d.scaleRev?'scale:'+d.scaleRev:'legacy')
}

const sorted=xs=>JSON.stringify([...xs].sort())
const nobodyCard=new Map(discoveryBank.map(c=>[c.id,c]))
const family5=new Map(families.flatMap((f,i)=>f.map(t=>[t,'family'+i])))
const linkDomain=new Map(LOCALES.map(l=>[l,new Map(links[l].map(g=>[g.id,g.domain]))]))
const atlasById=new Map(atlas.map(p=>[p.qid,p]))

/**
 * One day's Daily reduced to three layers. content: what the player is shown (prompt, word, place, group, fact
 * pair, piece, board). family: its semantic label, or null where the bank has none. solution: the answer that
 * wins the round, taken from the round alone. Nothing is scored; no player is simulated.
 */
export function layers(game,round){
 switch(game){
  case 'nobody':{
   const cards=round.ids.map(id=>nobodyCard.get(id))
   if(cards.some(c=>!c))throw Error('Recheck discovery bank')
   return {content:[...round.ids],family:cards.map(c=>c.family),
    // The lowest-hands answer of each prompt (the best score). Offline counts are empty, so this is the prior.
    solution:round.ids.map((id,i)=>id+':'+discoveryPanel(round,i).picks[0].qid),
    answers:cards.map(c=>c.answers.map(a=>a.qid))}
  }
  case 'lockpick':{
   const letters=lockpickLetters(round.secrets[0],round.locale)
   return {content:[...round.secrets],family:null,solution:[...round.secrets],
    structure:[letters.map(x=>letters.indexOf(x)).join('')]}
  }
  case 'scale':{
   const piece=chain[round.piece]
   return {content:[piece.id],family:[piece.axis],solution:[piece.id+'='+piece.truth+piece.unit],
    pair:[piece.id+'/'+chain[round.reference].id]}
  }
  case 'touchdown':{
   const p=atlasById.get(round.qid)
   if(!p)throw Error('Recheck atlas bank')
   return {content:[round.qid],family:[p.region],solution:[p.lat+','+p.lon],kind:[p.kind]}
  }
  case 'lasso':return {content:round.groups.map(g=>g.id),family:round.groups.map(g=>linkDomain.get(round.locale).get(g.id)),
   solution:round.groups.map(g=>sorted(g.members.map(i=>round.words[i]))),words:[...round.words]}
  case 'line':{
   const d=describe('line',round)
   return {content:d.items,family:null,solution:d.layers.route,layout:d.layers.layout}
  }
  case 'perfect':{
   const group=k=>({split:'split-center',center:'split-center',count:'count-memory-rotation',memory:'count-memory-rotation',
    rotation:'count-memory-rotation',tempo:'tempo-duration',duration:'tempo-duration',landing:'landing'})[k]??'angle'
   return {content:round.trials.map(t=>t.kind),family:round.trials.map(t=>group(t.kind)),
    solution:round.trials.map(t=>t.kind+':'+JSON.stringify(attempt(t,'perfect')))}
  }
  case 'top':{
   const turns=compareTurns(round)
   // Family: the day's five topics, one drawn from each of the five families (a topic carries several turns).
   return {content:turns.map(t=>sorted(t.pair.map(x=>x.qid))),family:[...round.groups],
    solution:[turns.map(t=>t.winner).join('')],facts:[...round.sequence],group:[...new Set(turns.map(t=>family5.get(t.topic)))]}
  }
  default:throw RangeError('Unknown game')
 }
}

/** The bank each game's Daily draws from, as the current content defines it. null: procedural, no finite bank. */
export function bankOf(game,locale){
 switch(game){
  case 'nobody':return discoveryBank.map(c=>c.id)
  case 'lockpick':return [...wordEditionPool(locale,'medium',5)]
  case 'scale':return chain.map(c=>c.id)
  case 'touchdown':return atlas.filter(p=>p.level==='medium').map(p=>p.qid)
  case 'lasso':return links[locale].map(g=>g.id)
  case 'perfect':return [...sharedInstruments]
  case 'top':return [...new Set(Object.values(catalog).flatMap(p=>p.facts.map(f=>f.qid)))]
  default:return null
 }
}
// Content items that carry the bank's ids directly (Compare pairs are checked through their facts).
const bankItems=(game,l)=>game==='top'?l.facts:l.content
// Daily selectors that read the day itself, not the seed: the calendar is the whole input space in the window.
const BY_DAY=new Set(['nobody','lockpick'])

const pct=(n,d)=>d?Math.round(10000*n/d)/100:null
function compact(m){
 return {unique:m.unique,slots:m.slots,effective:m.effective,
  return7:m.pct,                             // % of slots whose item was shown in the previous 7 days
  returnAdjacent:m.adjacent,                 // slots repeating yesterday's item
  gapMax:m.gaps?.max??null,                  // longest absence between two showings
  gapMedian:m.gaps?.median??null,
  gapMin:m.gaps?.min??null,                  // shortest absence between two showings (0: the next day)
  longest:m.longest,                         // longest run without an item, including before its first and after its last showing
  lastDiscovery:m.lastDiscovery}             // day a never-seen item last appeared
}
function layerReport(rows){
 const seven=measure(rows,7),thirty=measure(rows,30)
 let dup=0
 for(const r of rows)dup+=r.length-new Set(r).size
 return {...compact(seven),return30:thirty.pct,sameDayDuplicates:dup}
}

/** knowledgeExposure()'s definitions (tools/gameplay-calibration.mjs), applied to the registry's Nobody Dailies. */
export function knowledgeOf(rows){
 const history=[],familyHistory=[],cards=new Set()
 let repeat=0,familyRepeat=0,sameDay=0
 for(const l of rows){
  const answers=l.answers.flat()
  if(new Set(answers).size!==answers.length||new Set(l.family).size!==l.content.length)sameDay++
  repeat+=l.content.filter(id=>history.flat().includes(id)).length
  familyRepeat+=l.family.filter(id=>familyHistory.flat().includes(id)).length
  history.push(l.content);familyHistory.push(l.family)
  l.content.forEach(id=>cards.add(id))
  if(history.length>7){history.shift();familyHistory.shift()}
 }
 return {days:rows.length,dailyCards:cards.size,sameDay,sevenDayRepeat:pct(repeat,rows.length*5),sevenDayFamily:pct(familyRepeat,rows.length*5)}
}

/**
 * compare-1 facts a medium deal can ever show, from the structure of compareEdition.generate rather than a sample:
 * the opening is rows[floor(q*len)] of the topic's sorted opening pool with q in [(60-11i)/100,(84-11i)/100) for
 * slot i=0..4 (any topic can take any slot), and the challenger is rematches[floor((.45q+.55r)*len)] for either
 * defence. Random draws are treated as continuous, so this is an upper bound on what the PRNG reaches; every
 * fact actually dealt must fall inside it, which runGame checks.
 */
export function compareReach(){
 const wins=(p,a,b)=>p.unit==='year'?a.value<b.value:a.value>b.value
 const eligible=(topic,p,a,b)=>{
  if(topic==='capsule'&&(a.source==='cinema')===(b.source==='cinema'))return false
  const gap=Math.abs(a.value-b.value)
  return gap>=(p.minGap??1)&&gap*100>=Math.min(a.value,b.value)*(p.minPercent??0)
 }
 const reach=new Set(),topics={}
 for(const [topic,p] of Object.entries(catalog)){
  const rows=[]
  for(const winner of p.facts){
   const weaker=[]
   let closestWin=Infinity,closestLoss=Infinity
   for(const loser of p.facts){
    if(!eligible(topic,p,winner,loser))continue
    const gap=Math.abs(winner.value-loser.value)
    if(wins(p,winner,loser)){closestWin=Math.min(closestWin,gap);weaker.push({winner,loser,gap,spread:p.unit==='year'?gap:gap/winner.value})}
    else closestLoss=Math.min(closestLoss,gap)
   }
   for(const o of weaker)if(o.gap>Math.max(closestWin,closestLoss))rows.push(o)
  }
  rows.sort((a,b)=>a.spread-b.spread)
  const mine=new Set(),n=rows.length
  for(let i=0;i<5;i++){
   const lo=(60-11*i)/100,hi=(84-11*i)/100
   for(let j=Math.floor(lo*n);j<n&&j/n<hi;j++){
    const qlo=Math.max(lo,j/n),qhi=Math.min(hi,(j+1)/n)
    if(qhi<=qlo)continue
    const {winner,loser,gap}=rows[j]
    mine.add(winner.qid);mine.add(loser.qid)
    for(const defend of [true,false]){
     const list=p.facts.filter(b=>eligible(topic,p,winner,b)&&wins(p,winner,b)===defend&&Math.abs(winner.value-b.value)<gap)
     list.sort((a,b)=>Math.abs(winner.value-a.value)-Math.abs(winner.value-b.value))
     const m=list.length
     for(let k=Math.floor(.45*qlo*m);k<m&&k/m<.45*qhi+.55;k++)mine.add(list[k].qid)
    }
   }
  }
  for(const q of mine)reach.add(q)
  topics[topic]={facts:p.facts.length,openings:n,reachable:mine.size}
 }
 return {reach,topics}
}

// What the deals read, fingerprinted so a report can be tied to the exact content and rules it measured.
// Relative paths only. Read-only; nothing is written.
// The files are the static import graph of this tool (relative imports only, type-only imports included), so an
// edit elsewhere in the tree never counts. Grouped by content folder; code is 'rules'.
const ROOT=fileURLToPath(new URL('..',import.meta.url))
const rel=abs=>relative(ROOT,abs).split(sep).join('/')
export function inputFiles(){
 const seen=new Set(),todo=[fileURLToPath(import.meta.url)]
 while(todo.length){
  const abs=todo.pop()
  if(seen.has(abs))continue
  seen.add(abs)
  if(!/\.(ts|mjs|js)$/.test(abs))continue
  const text=readFileSync(abs,'utf8')
  for(const [,spec] of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g))todo.push(join(dirname(abs),spec))
 }
 return [...seen].map(rel).sort()
}
const groupOf=f=>f.startsWith('content/')?f.split('/')[1]:f.startsWith('art/')?'scale':'rules'
export function fingerprint(list=inputFiles()){
 const groups={}
 for(const f of list){
  const g=groups[groupOf(f)]??={files:0,h:createHash('sha256')}
  g.files++
  g.h.update(f+'\0'+createHash('sha256').update(readFileSync(join(ROOT,f))).digest('hex')+'\n')
 }
 return Object.fromEntries(Object.keys(groups).sort().map(k=>[k,{files:groups[k].files,sha256:groups[k].h.digest('hex')}]))
}
const LOADED=fingerprint()

function hash(){
 const h=createHash('sha256')
 return {add:v=>h.update(JSON.stringify(v)+'\n'),hex:()=>h.digest('hex')}
}

/** Bank items a medium Daily deal can still reach, beyond the calendar. */
function sweep(game,locale,missing,n){
 const left=new Set(missing)
 let tried=0
 for(;tried<n&&left.size;tried++){
  const {round}=currentRound(game,FIRST,locale,seedFor('current-runway-sweep',game,tried))
  for(const id of bankItems(game,layers(game,round)))left.delete(id)
 }
 return {tried,left:[...left].sort()}
}

export function runGame(game,locale,days=calendar(),{sweepSeeds=SWEEP}={}){
 const h=hash(),content=[],family=[],solution=[],extra={},knowledge=[]
 const seen=new Set()
 let day100=null
 const bank=bankOf(game,locale)
 for(const [i,day] of days.entries()){
  const {round}=currentRound(game,day,locale)
  h.add(round)
  const l=layers(game,round)
  content.push(l.content);solution.push(l.solution)
  if(l.family)family.push(l.family)
  for(const k of ['structure','pair','kind','words','facts','group','layout'])if(l[k])(extra[k]??=[]).push(l[k])
  if(game==='nobody')knowledge.push(l)
  if(bank){
   for(const id of bankItems(game,l))seen.add(id)
   if(day100===null&&seen.size===bank.length)day100=i+1
  }
 }
 const out={game,locale,rules:rulesIn(game,days[0],days.at(-1)),days:days.length,sequenceHash:h.hex(),
  content:layerReport(content),family:family.length?layerReport(family):null,solution:layerReport(solution),
  extra:Object.fromEntries(Object.entries(extra).map(([k,rows])=>[k,{unique:measure(rows).unique,return7:measure(rows).pct}]))}
 if(bank){
  const unseen=bank.filter(id=>!seen.has(id)).sort()
  if(seen.size>new Set(bank).size||[...seen].some(id=>!bank.includes(id)))throw Error(game+': dealt items outside the bank')
  let structure=null
  if(game==='top'){
   const {reach:can,topics}=compareReach()
   const outside=[...seen].filter(q=>!can.has(q))
   if(outside.length)throw Error('compareReach misses dealt facts '+outside.slice(0,5))
   structure={unreachable:bank.filter(q=>!can.has(q)).sort(),topics}
  }
  const reach=BY_DAY.has(game)?{by:'calendar',tried:0,left:unseen}:{by:'seed sweep',...sweep(game,locale,unseen,unseen.length?sweepSeeds:0)}
  out.bank={size:bank.length,seen:seen.size,fullCoverageDay:day100,
   unseen:unseen.length,unseenIds:unseen.slice(0,40),
   // Calendar-selected games: unseen items are unreachable as a Daily in this window (every day was dealt).
   // Seed-selected games: unseen items the sweep also never dealt are potential unreachables.
   unreachable:reach.left.length,unreachableIds:reach.left.slice(0,40),reachCheck:reach.by,sweepSeeds:reach.tried,
   fullCoverage:reach.left.length===0,
   ...(structure?{structural:{unreachable:structure.unreachable.length,ids:structure.unreachable.slice(0,40),
     sweepLeftoversReachable:reach.left.filter(q=>!structure.unreachable.includes(q)),topics:structure.topics}}:{})}
 }else out.bank=null
 if(game==='nobody')out.knowledge=knowledgeOf(knowledge)
 return out
}

// Editorial thresholds of this report, not facts. Each flag states its measure.
export const POLICY={return7:5,familyReturn7:50,gap:365,solutionShare:.9}
// Repetition the rules themselves build in, with where the code says so. Still reported, never hidden.
const DESIGN={
 'perfect/content-returns-within-week':'instinct.ts instinctDeal: 12 instruments, one per discipline, five a day',
 'perfect/next-day-repeat':'instinct.ts instinctDeal: 12 instruments, one per discipline, five a day',
 'perfect/family-returns-within-week':'instinct.ts instinctDeal: every Daily has all five disciplines',
 'lasso/family-twice-same-day':'linkEdition.ts generate: medium picks a second group linked to or in the domain of the first',
 'top/family-returns-within-week':'compareEdition.ts generate: one topic from each of the five families every day',
 'top/fewer-solutions-than-contents':'a solution is the left/right order of 10 turns, at most 1024 strings',
}
export function flags(r){
 const f=[],add=(code,message)=>{
  const why=DESIGN[r.game+'/'+code]
  f.push({code,level:why?'design':'limit',message,...why?{why}:{}})
 }
 const b=r.bank,built=b?.structural?.unreachable??0
 if(built)add('unreachable-by-construction',`${built} of ${b.size} facts can never be dealt on a medium Daily: ${b.structural.ids.join(', ')}`)
 if(b&&b.unreachable>built)add('unreachable',`${b.unreachable-built} of ${b.size} bank items never dealt (${b.sweepSeeds?`5-year calendar plus ${b.sweepSeeds} extra seeds`:'every day of the window'})${b.structural?': '+b.structural.sweepLeftoversReachable.join(', ')+' is structurally reachable but rare':''}`)
 if(b&&b.unseen>b.unreachable)add('unseen-in-window',`${b.unseen-b.unreachable} of ${b.size} bank items are reachable but not dealt in ${r.days} days`)
 if(r.content.return7>=POLICY.return7)add('content-returns-within-week',`${r.content.return7}% of content slots repeat an item from the previous 7 days (${r.content.return30}% within 30)`)
 if(r.content.returnAdjacent)add('next-day-repeat',`${r.content.returnAdjacent} content slots repeat the previous day's item`)
 if(r.extra.layout&&r.extra.layout.unique<r.days)add('exact-board-repeat',`${r.days-r.extra.layout.unique} Dailies repeat an earlier board exactly (${r.days-r.content.unique} including mirror and rotation)`)
 if(r.family&&r.family.return7>=POLICY.familyReturn7)add('family-returns-within-week',`${r.family.return7}% of family slots repeat a family from the previous 7 days (${r.family.unique} families, longest family absence ${r.family.gapMax} days)`)
 if(r.family&&r.family.sameDayDuplicates)add('family-twice-same-day',`${r.family.sameDayDuplicates} same-day family duplicates in ${r.days} days`)
 if(r.content.gapMax!==null&&r.content.gapMax>=POLICY.gap&&['nobody','touchdown','top','scale'].includes(r.game))
  add('long-absence',`an item returns after ${r.content.gapMax} days unseen; recheck factual content before it reappears`)
 if(r.solution.unique<POLICY.solutionShare*r.content.unique)add('fewer-solutions-than-contents',`${r.solution.unique} distinct solutions for ${r.content.unique} distinct contents`)
 if(r.knowledge&&r.knowledge.sameDay)add('nobody-same-day-collision',`${r.knowledge.sameDay} days share an answer or family across prompts`)
 return f
}

export function runway({first=FIRST,last=LAST,games=GAMES,locales=LOCALES,sweepSeeds=SWEEP}={}){
 const days=calendar(first,last),rows=[]
 for(const locale of locales)for(const game of games){
  const r=runGame(game,locale,days,{sweepSeeds})
  r.flags=flags(r)
  rows.push(r)
 }
 const localeHash=Object.fromEntries(locales.map(l=>{
  const h=hash()
  for(const r of rows)if(r.locale===l)h.add([r.game,r.sequenceHash])
  return [l,h.hex()]
 }))
 // Content is read once, when the modules load. Fingerprint then and now: files edited since would make the
 // report describe no single checkout state.
 const before=LOADED
 const report={schema:SCHEMA,first,last,days:days.length,schedule:Object.fromEntries(games.map(g=>[g,rulesIn(g,first,last)])),
  policy:POLICY,sweepSeeds,inputs:before,localeHash,rows}
 const after=fingerprint()
 report.inputsChangedDuringRun=Object.keys(after).filter(k=>after[k].sha256!==before[k].sha256)
 return report
}

export function table(report,out=console.log){
 out(`current runway ${report.first}..${report.last} (${report.days} UTC days), Daily medium, current rules`)
 for(const [l,h] of Object.entries(report.localeHash))out(`sequence ${l} ${h}`)
 out('inputs '+Object.entries(report.inputs).map(([k,v])=>`${k}:${v.sha256.slice(0,12)}(${v.files})`).join(' '))
 if(report.inputsChangedDuringRun.length)out(`WARNING inputs changed during the run: ${report.inputsChangedDuringRun.join(', ')}; measure again`)
 out('game      loc rules        bank seen full-day unreach | content uniq ret7% ret30% gapMax | family uniq ret7% | solution uniq ret7%')
 for(const r of report.rows){
  const b=r.bank
  out([r.game.padEnd(9),r.locale.padEnd(3),r.rules.padEnd(12),String(b?.size??'-').padStart(4),String(b?.seen??'-').padStart(4),
   String(b?.fullCoverageDay??'-').padStart(8),String(b?.unreachable??'-').padStart(7),'|',
   String(r.content.unique).padStart(12),String(r.content.return7).padStart(5),String(r.content.return30).padStart(6),String(r.content.gapMax).padStart(6),'|',
   String(r.family?.unique??'-').padStart(11),String(r.family?.return7??'-').padStart(5),'|',
   String(r.solution.unique).padStart(13),String(r.solution.return7).padStart(5)].join(' '))
 }
 // One line per game, flag and message; locales with the same finding are folded together.
 const folded=new Map()
 for(const r of report.rows)for(const f of r.flags){
  const k=r.game+'|'+f.code+'|'+f.message
  if(!folded.has(k))folded.set(k,{...f,game:r.game,locales:[]})
  folded.get(k).locales.push(r.locale)
 }
 for(const e of folded.values())out(`${e.level==='design'?'NOTE':'FLAG'} ${e.game} [${e.locales.join(',')}] ${e.code}: ${e.message}${e.why?' (by design: '+e.why+')':''}`)
}

if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 const args=process.argv.slice(2),json=args.includes('--json'),rest=args.filter(a=>a!=='--json')
 if(rest.length!==0&&rest.length!==2)throw Error('Usage: node tools/current-runway.mjs [first last] [--json]')
 const report=runway(rest.length?{first:rest[0],last:rest[1]}:{})
 if(json)console.log(JSON.stringify(report))
 else table(report)
}
