// Offline audit of medium Dailies, optionally stamping Nobody. No services or writes.
import {dailySeed,ids,seedFor,utcDate} from '../packages/game-core/common.ts'
import {registry,deal} from '../server/registry.ts'
import words from '../content/lockpick/words.json' with {type:'json'}
import groups from '../content/lasso/groups.json' with {type:'json'}
import cities from '../content/touchdown/places.json' with {type:'json'}
import {TEST_KINDS} from '../packages/game-core/perfect.ts'
import additions from '../content/nobody/almanac/cards.json' with {type:'json'}
import {almanacCards} from '../packages/game-core/almanac.ts'
import {FIRST_DAY,LAST_DAY} from '../packages/game-core/dailyRevision.ts'
import {ALMANAC_VERSION,nobody,nobodyPanel,nobodyResult,PROMPT_MS} from '../packages/game-core/nobody.ts'
import {lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'
import {chain,scaleScore} from '../packages/game-core/scale.ts'
import {greatCircleKm,touchdownPlace,wrap} from '../packages/game-core/touchdown.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {solveLine} from '../packages/game-core/line.ts'

const dayMs=86400000
export const languages=['en','bs','hr','sr']
// Audit labels, not a production taxonomy. The first slot draws from medium only.
const medium=new Set('eu_capitals south_america constellations actor actress direction croatia germany italy spain state_capitals peace literature'.split(' '))
const topics={
 geography:'countries capitals eu states africa eu_capitals south_america croatia germany italy spain state_capitals',
 awards:'actor actress direction peace literature',
 science:'constellations elements flightless',
 everyday:'instruments kitchen zodiac_animals months',
 history:'presidents'
}
const topic=new Map(Object.entries(topics).flatMap(([key,ids])=>ids.split(' ').map(id=>[id,key])))
const catalog=new Map([...almanacCards,...additions].map(c=>[c.id,c]))
const pools={
 nobody:()=>topic.size,lockpick:l=>words[l].medium.length,lasso:l=>groups[l].length,
 scale:()=>chain.length,touchdown:()=>cities.filter(x=>x.level==='medium').length,
 perfect:()=>TEST_KINDS.length
}
const lassoDomain=new Map(languages.map(l=>[l,new Map(groups[l].map(g=>[g.id,g.domain]))]))

// First timeout example only, from earlier days. Do not learn from today's other slots.
function recall(round,memory,day){
 const answers=round.ids.map(id=>{
   const remembered=memory.get(id)
   return {id,text:remembered??null,ms:remembered?3000:PROMPT_MS}
 })
 const moves={answers},elapsedMs=sum(answers.map(a=>a.ms))
 const input={round,moves,elapsedMs}
 if(elapsedMs<registry.nobody.floor(moves)||!nobody.validate(input))throw Error('Illegal recall replay')
 const score=nobody.score(input)
 for(const [i,{id,text}] of answers.entries())if(!text)memory.set(id,nobodyResult(round,i,null).missed[0].name)
 return {recallPoints:[score],afterMonth:day>=30?[score]:[]}
}
// Every medium target as a possible first guess, weighted uniformly. Compare
// actual mark vectors within the medium bank, never an unrestricted dictionary.
function firstGuess(locale){
 const pool=words[locale].medium
 const totals=new Map(pool.map(word=>[word,0]))
 for(const opener of pool){
   const guess=lockpickLetters(opener,locale),counts=new Map()
   const keys=pool.map(secret=>{
     const view=lockpickView({locale,locks:1,tries:6,secrets:[secret]},[guess])
     const key=view.locks[0].marks.join(',')
     counts.set(key,(counts.get(key)??0)+1)
     return key
   })
   pool.forEach((word,i)=>totals.set(word,totals.get(word)+counts.get(keys[i])))
 }
 return word=>totals.get(word)/pool.length
}

function exhaustion(rows,size){
 const seen=new Set()
 let day90=null,day100=null
 for(const [i,row] of rows.entries()){
   for(const item of row.items)seen.add(item)
   if(seen.size>size)throw Error('Recheck Daily bank definition')
   if(seen.size>=size*.9)day90??=i+1
   if(seen.size===size)day100??=i+1
 }
 // Check start-date sensitivity with every complete 30-day arrival window.
 const counts=new Map(),months=[]
 for(const [i,row] of rows.entries()){
   for(const item of row.items)counts.set(item,(counts.get(item)??0)+1)
   if(i>=30)for(const item of rows[i-30].items){
     if(counts.get(item)===1)counts.delete(item)
     else counts.set(item,counts.get(item)-1)
   }
   if(i>=29)months.push(counts.size)
 }
 return {size,day90,day100,rolling30:distribution(months),completeMonths:months.filter(x=>x===size).length}
}

const sorted=values=>JSON.stringify([...values].sort())
const rate=(n,d)=>d?Number((100*n/d).toFixed(3)):null
const sum=xs=>xs.reduce((a,b)=>a+b,0)
function distribution(values){
 if(!values.length)return null
 const a=[...values].sort((x,y)=>x-y)
 const q=p=>a[Math.ceil(a.length*p)-1]
 return {min:a[0],p10:q(.1),median:q(.5),p90:q(.9),max:a.at(-1),mean:+(sum(a)/a.length).toFixed(3)}
}
function stamp(day){
 if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||!(Date.parse(day)>=0)||utcDate(Date.parse(day))!==day)
   throw RangeError('Expected a valid UTC date from 1970 onwards')
 return Date.parse(day)
}
export function calendar(first,last){
 const start=stamp(first),days=(stamp(last)-start)/dayMs+1
 if(days<1||days>1830)throw RangeError('Use an inclusive range of 1–1830 days')
 return Array.from({length:days},(_,i)=>utcDate(start+i*dayMs))
}

// Each row is one day. The clock advances once per row, never once per slot.
export function measure(rows,lookback=7){
 if(!Number.isSafeInteger(lookback)||lookback<1||!rows.length)throw RangeError('Invalid exposure window')
 const last=new Map(),counts=new Map(),sets=new Set(),orders=new Set(),gaps=[]
 let slots=0,repeats=0,fullSlots=0,fullRepeats=0,adjacent=0,any=0,all=0,newSetHits=0,known=0
 let longest=0,lastDiscovery=0,oldSetSlots=0
 for(const [day,row] of rows.entries()){
   if(!Array.isArray(row)||!row.length||row.some(x=>typeof x!=='string'&&!Number.isFinite(x)))throw TypeError('Expected nonempty daily IDs')
   const set=sorted(row),fresh=!sets.has(set)
   let hits=0
   for(const item of row){
     const prior=last.get(item)
     if(prior!==undefined){
       if(day-prior<=lookback)hits++
       if(day-prior===1)adjacent++
       known++
     }else lastDiscovery=day+1
     counts.set(item,(counts.get(item)??0)+1)
   }
   for(const item of new Set(row)){
     if(last.has(item)){
       const gap=day-last.get(item)-1
       gaps.push(gap)
       longest=Math.max(longest,gap)
     }else longest=Math.max(longest,day)
     last.set(item,day)
   }
   sets.add(set);orders.add(JSON.stringify(row))
   slots+=row.length;repeats+=hits
   if(day>=lookback){fullSlots+=row.length;fullRepeats+=hits}
   if(hits)any++
   if(hits===row.length)all++
   if(fresh)newSetHits+=hits
   else oldSetSlots+=row.length
 }
 for(const t of last.values())longest=Math.max(longest,rows.length-1-t)
 const frequencies=[...counts.values()]
 return {days:rows.length,slots,unique:counts.size,sets:sets.size,orders:orders.size,
   lookback,repeats,pct:rate(repeats,slots),fullSlots,fullRepeats,fullPct:rate(fullRepeats,fullSlots),
   any,all,newSetHits,oldSetSlots,oldSetRepeats:repeats-newSetHits,oldSetPct:rate(repeats-newSetHits,oldSetSlots),
   adjacent,known,lastDiscovery,frequency:distribution(frequencies),
   effective:+(slots**2/sum(frequencies.map(n=>n*n))).toFixed(2),
   gaps:distribution(gaps),longest}
}

export function dailyRound(game,date,locale,{almanac=false}={}){
 if(!ids.includes(game)||!languages.includes(locale))throw RangeError('Unknown game or locale')
 const cutoffMs=stamp(date)
 const ticket={game,seed:dailySeed(game,date),mode:'daily',difficulty:'medium',variant:null,locale}
 if(almanac&&game==='nobody'){
   ticket.day=date
   ticket.dailyRev='almanac-1'
 }
 return deal(registry[game],ticket,game==='nobody'?{locale,cutoffMs,counts:{}}:undefined)
}

// Square symmetries and simultaneous clue reversal. One verified route, no uniqueness claim.
function lineShape(b){
 const path=solveLine(b,15000),n=b.cols
 if(!path||n!==b.rows)throw Error('Unexpected One Line board')
 const boards=[],routes=[]
 for(let sym=0;sym<8;sym++){
   const transform=i=>{
     let x=i%n,y=Math.floor(i/n)
     if(sym&1)[x,y]=[y,x]
     return (sym&2?n-1-x:x)+n*(sym&4?n-1-y:y)
   }
   const walls=sorted(b.walls.map(edge=>sorted(edge.map(transform))))
   for(const reverse of [false,true]){
     const key=xs=>JSON.stringify((reverse?[...xs].reverse():xs).map(transform))
     boards.push(walls+key(b.waypoints));routes.push(key(path))
   }
 }
 const steps=path.slice(1).map((x,i)=>x-path[i])
 return {items:[boards.sort()[0]],layers:{route:[routes.sort()[0]],layout:[JSON.stringify([b.walls,b.waypoints])]},
   signals:{turns:[steps.slice(1).filter((s,i)=>s!==steps[i]).length],walls:[b.walls.length]}}
}

// The first timeout example may differ from the panel minimum.
function stampedDescription(round,panels){
 const cards=round.ids.map(id=>catalog.get(id))
 if(cards.length!==5||cards.some(c=>!c))throw Error('Recheck Almanac catalog')
 const shown=panels.map((_,i)=>nobodyResult(round,i,null).missed)
 return {items:round.ids,eligible:panels.map(p=>p.picks.map(x=>x.qid)),
   layers:{opening:[round.ids[0]],topic:cards.map(c=>c.topic),tier:cards.map(c=>c.tier),
     family:cards.map(c=>c.family),
     easyPrompts:cards.filter(c=>c.tier==='easy').map(c=>c.id),
     mediumPrompts:cards.filter(c=>c.tier==='medium').map(c=>c.id),
     hardPrompts:cards.filter(c=>c.tier==='hard').map(c=>c.id),
     firstExample:shown.map(list=>list[0].qid),
     examples:shown.map(list=>JSON.stringify(list.map(x=>x.qid))),
     shownQid:shown.flatMap(list=>list.map(x=>x.qid))},
   signals:{choices:panels.map(p=>p.picks.length),examplePoints:shown.map(list=>100-list[0].hands),
     showsMinimum:shown.map((list,i)=>Number(list[0].hands===panels[i].picks[0].hands))}}
}

// Eligible answers include those never displayed. Advance history once per date.
function overlap(rows){
 const last=new Map()
 let memberships=0,recent=0,familyCollisions=0,qidCollisions=0
 for(const [day,row] of rows.entries()){
   const today=new Set()
   familyCollisions+=row.items.length-new Set(row.layers.family).size
   for(const panel of row.eligible)for(const qid of panel){
     memberships++
     if(today.has(qid))qidCollisions++
     today.add(qid)
     if(day-last.get(qid)<=7)recent++
   }
   for(const qid of today)last.set(qid,day)
 }
 return {memberships,unique:last.size,recent,pct:rate(recent,memberships),familyCollisions,qidCollisions}
}

export function describe(game,b){
 switch(game){
   case 'nobody':{
     const panels=b.ids.map((_,i)=>nobodyPanel(b,i))
     if(b.version===ALMANAC_VERSION)return stampedDescription(b,panels)
     const roster=b.ids.map(id=>topic.get(id))
     if(roster.includes(undefined)||!medium.has(b.ids[0]))throw Error('Recheck Nobody bank definition')
     return {items:b.ids,layers:{opening:[b.ids[0]],topic:roster,
       tier:b.ids.map(id=>medium.has(id)?'medium':'easy'),bestExample:panels.map(p=>p.picks[0].qid),
       examples:panels.map(p=>JSON.stringify(p.picks.slice(0,5).map(x=>x.qid)))},
       signals:{choices:panels.map(p=>p.picks.length),examplePoints:panels.map(p=>100-p.picks[0].hands)}}
   }
   case 'lockpick':{
     const letters=lockpickLetters(b.secrets[0],b.locale)
     return {items:b.secrets,layers:{pattern:[letters.map(x=>letters.indexOf(x)).join('')]},
       signals:{repeatedDial:[Number(new Set(letters).size<letters.length)]}}
   }
   case 'lasso':return {items:b.groups.map(g=>g.id),
     layers:{domain:b.groups.map(g=>lassoDomain.get(b.locale).get(g.id)),quartet:b.groups.map(g=>sorted(g.members.map(i=>b.words[i]))),word:b.words}}
   case 'scale':return {items:[b.piece],layers:{pair:[JSON.stringify([b.piece,b.reference])],
     dimension:[chain[b.piece].axis]},signals:{startPoints:[scaleScore(b.start,chain[b.piece].truth)]}}
   case 'touchdown':{
     const goal=touchdownPlace(b)
     const approach=(b.start.lat<goal.lat?'S':'N')+(wrap(b.start.lon-goal.lon)<0?'W':'E')
     return {items:[b.qid],layers:{approach:[b.qid+approach]},
       signals:{startKm:[Math.round(greatCircleKm(b.start,goal))]}}
   }
   case 'perfect':return {items:b.tests.map(t=>t.kind),layers:{task:b.tests.map(t=>JSON.stringify(t))},
     signals:{timer:[Number(b.tests.some(t=>t.kind==='stopwatch'))]}}
   case 'top':{
     const turns=topTurns(b)
     const pairs=turns.map(t=>b.kind+sorted(t.pair.map(x=>x.qid)))
     return {items:pairs,layers:{opening:pairs.slice(0,1),fact:b.sequence.map(q=>b.kind+q),
       category:[b.kind],winningSides:[turns.map(t=>t.winner).join('')]},
       signals:{leftWins:[turns.filter(t=>t.winner===0).length]}}
   }
   case 'line':return lineShape(b)
   default:throw RangeError('Unknown game')
 }
}

export function summarize(rows){
 const items=rows.map(r=>r.items),primary=measure(items)
 const layers={},signals={},mix={}
 for(const name of Object.keys(rows[0].layers)){
   const days=rows.map(r=>r.layers[name])
   layers[name]=measure(days)
   if(['topic','tier','domain','category','dimension'].includes(name)){
     const counts={}
     for(const labels of days)for(const key of labels)counts[key]=(counts[key]??0)+1
     mix[name]=counts
   }
 }
 for(const name of Object.keys(rows[0].signals??{}))signals[name]=distribution(rows.flatMap(r=>r.signals[name]))
 const warnings=[]
 if(primary.pct>=50)warnings.push('majority-recent')
 if(primary.all>=rows.length/2)warnings.push('majority-days-all-recent')
 if(primary.frequency.max>2*primary.slots/primary.unique)warnings.push('peak-over-double-mean')
 if(primary.gaps?.max>=90&&primary.unique<rows.length/2)warnings.push('internal-gap-90')
 if(signals.afterMonth?.mean>=90)warnings.push('recall-90')
 const summary={primary,layers,signals,mix,warnings}
 if(rows[0].eligible){
   summary.overlap=overlap(rows)
   if(layers.family.pct>=50)warnings.push('majority-family-recent')
   if(primary.unique===catalog.size&&primary.lastDiscovery<=30)warnings.push('full-bank-within-month')
   if(summary.overlap.familyCollisions||summary.overlap.qidCollisions)warnings.push('same-day-collision')
 }
 return summary
}

export function simulate(first='2027-01-01',last='2031-12-31',games=ids,locales=languages,{almanac=false}={}){
 const dates=calendar(first,last),result=[]
 if(almanac&&(first<FIRST_DAY||last>=LAST_DAY))throw RangeError('Outside Almanac UTC window')
 const horizons=[...new Set([7,30,365,dates.length].filter(d=>d<=dates.length))]
 for(const game of games)for(const locale of locales){
   const stamped=almanac&&game==='nobody'
   const memory=new Map(),remaining=game==='lockpick'?firstGuess(locale):null
   const rows=dates.map((date,day)=>{
     const round=dailyRound(game,date,locale,{almanac})
     if(stamped&&round.version!==ALMANAC_VERSION)throw Error('Expected stamped Nobody')
     const row=describe(game,round)
     if(remaining)row.signals.meanCandidates=[remaining(round.secrets[0])]
     if(game==='nobody')Object.assign(row.signals,recall(round,memory,day))
     return row
   })
   const windows={}
   for(const n of horizons)windows[n]=summarize(rows.slice(0,n))
   const size=stamped?catalog.size:pools[game]?.(locale)
   const coverage=size?exhaustion(rows,size):null
   const entry={game,locale,coverage,windows}
   if(stamped)entry.sequenceHash=seedFor(...rows.map(row=>row.items.join(',')))
   result.push(entry)
 }
 return {first,last,days:dates.length,result}
}

if(import.meta.main){
 const json=process.argv.includes('--json')
 const almanac=process.argv.includes('--almanac')
 const args=process.argv.slice(2).filter(x=>x!=='--json'&&x!=='--almanac')
 if(args.length!==0&&args.length!==2)throw Error('Expected [first last] [--almanac] [--json]')
 const report=simulate(args[0],args[1],ids,languages,{almanac})
 if(json)console.log(JSON.stringify(report))
 else{
   console.log(report.first,report.last,'UTC | game locale | days:unique/recent-slots/slots | %7d sets adjacent drought warnings')
   for(const {game,locale,windows,coverage,sequenceHash} of report.result){
     const {primary:p,warnings}=windows[report.days]
     console.log(game,locale,...Object.values(windows).map(({primary:m})=>m.days+':'+[m.unique,m.repeats,m.slots].join('/')),
       p.pct,p.sets,p.adjacent,p.longest,warnings.join(','))
     if(sequenceHash!==undefined){
       const {overlap:o,layers,signals}=windows[report.days]
       console.log('almanac-1',locale,'hash',sequenceHash,'day90/100',coverage.day90,coverage.day100,
         'family/QID collisions',o.familyCollisions,o.qidCollisions,'recent % family/QID',layers.family.pct,o.pct,
         'timeout lists',layers.examples.unique,'recall after month',signals.afterMonth?.mean??'n/a')
     }
   }
 }
}
