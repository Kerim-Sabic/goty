// Content runway: an editorial health check of how fast players can exhaust the Daily content.
// Input: reports written by tools/daily-exposure.mjs --json (baseline, and --almanac for the opt-in
// stamped Nobody bank). It re-deals a short prefix through the same imports to detect stale reports,
// and checks bank sizes against the current content. No network, services, writes or selector changes.
// Usage and caveats: docs/content-runway.md.
import {readFileSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {ids} from '../packages/game-core/common.ts'
import {dailyRound,describe,summarize,calendar,languages,simulate} from './daily-exposure.mjs'
import words from '../content/lockpick/words.json' with {type:'json'}
import groups from '../content/lasso/groups.json' with {type:'json'}
import cities from '../content/touchdown/places.json' with {type:'json'}
import evidence from '../content/nobody/evidence.json' with {type:'json'}
import additions from '../content/nobody/almanac/cards.json' with {type:'json'}
import {almanacCards} from '../packages/game-core/almanac.ts'
import {chain} from '../packages/game-core/scale.ts'
import {TEST_KINDS} from '../packages/game-core/perfect.ts'
import {LAST_DAY} from '../packages/game-core/dailyRevision.ts'

export const SCHEMA='witlands.content-runway.v1'
const DAY=86400000,MAX_BYTES=64*1024*1024
// Editorial policy thresholds, not facts. Change them on the command line.
export const POLICY={fullHorizon:1826,recheckDays:30,absenceDays:365,priorsAgeDays:365,almanacNoticeDays:180}
// Audit labels used as "semantic family" per game (daily-exposure layer names). Not a production taxonomy.
// Lockpick's letter pattern is structural, not semantic, so it is left out.
const FAMILY={nobody:'topic',lasso:'domain',top:'category',scale:'dimension'}
const FAMILY_ALMANAC='family'
// Spaces whose size no one has counted: observed distinct items only, never an exhaustion date.
const PROCEDURAL={line:'generated boards (wall and waypoint layouts); capacity not enumerated',
 top:'pairs drawn from category facts along a ten-turn path; capacity not enumerated'}
// Items that state facts about the world, which can change while unseen. Long absence matters only here.
const FACTUAL=new Set(['nobody','top','touchdown','scale'])
// Items that are the game's own mechanics: repetition is by design, so exhaustion is information, not a defect.
const MECHANIC=new Set(['perfect'])
const CAVEAT={perfect:'5 test kinds are finite; the generated parameters inside each kind are not counted',
 lasso:'groups are finite; boards combine them, and the same group can ask for a new combination',
 nobody:'prompts are finite; answers and crowd counts change with real submissions, which this report does not include'}

const almanacSize=new Set([...almanacCards,...additions].map(c=>c.id)).size
/** Bank sizes as the current content defines them. null: not independently checkable here. */
export function currentSize(game,locale,almanac){
 switch(game){
  case 'nobody':return almanac?almanacSize:null
  case 'lockpick':return words[locale]?.medium?.length??null
  case 'lasso':return groups[locale]?.length??null
  case 'scale':return chain.length
  case 'touchdown':return cities.filter(c=>c.level==='medium').length
  case 'perfect':return TEST_KINDS.length
  default:return null
 }
}
const addDays=(day,n)=>new Date(Date.parse(day)+n*DAY).toISOString().slice(0,10)
const isDay=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&new Date(Date.parse(v)).toISOString().slice(0,10)===v

function issue(list,level,code,message,extra={}){list.push({level,code,message,...extra})}

/** Reads and checks one daily-exposure report. Problems make the verdict unverified or stale, never healthy. */
export function checkReport(report,label,{almanac=false,recheckDays=POLICY.recheckDays}={}){
 const problems=[]
 if(!report||typeof report!=='object'||!Array.isArray(report.result)){issue(problems,'bad-input','not-a-report',`${label}: not a daily-exposure --json report`);return {problems,entries:[]}}
 const {first,last,days}=report
 if(!isDay(first)||!isDay(last)||!Number.isSafeInteger(days)||(Date.parse(last)-Date.parse(first))/DAY+1!==days){
  issue(problems,'bad-input','dates',`${label}: first/last/days do not agree`);return {problems,entries:[]}
 }
 if(days<POLICY.fullHorizon)issue(problems,'partial','short-horizon',`${label}: ${days} days, not the ${POLICY.fullHorizon}-day five-year window; exhaustion dates beyond day ${days} are unknown`)
 const seen=new Set(),entries=[]
 let rechecked=null
 for(const e of report.result){
  const key=e?.game+'/'+e?.locale
  if(!ids.includes(e?.game)||!languages.includes(e?.locale)||seen.has(key)){issue(problems,'bad-input','entry',`${label}: unknown or duplicate entry ${String(key).slice(0,40)}`);continue}
  seen.add(key)
  const full=e.windows?.[days]?.primary
  if(!full||!Number.isSafeInteger(full.slots)||!Number.isSafeInteger(full.unique)){issue(problems,'bad-input','window',`${label}: ${key} has no full-window measure`);continue}
  if(almanac&&e.game==='nobody'&&!Number.isSafeInteger(e.sequenceHash))issue(problems,'bad-input','not-almanac',`${label}: ${key} carries no almanac sequenceHash; was --almanac used?`)
  if(!almanac&&e.sequenceHash!==undefined)issue(problems,'bad-input','is-almanac',`${label}: ${key} is a stamped almanac entry in the baseline slot`)
  const size=currentSize(e.game,e.locale,almanac&&e.game==='nobody')
  if(e.coverage&&size!==null&&e.coverage.size!==size)issue(problems,'stale','bank-size',`${label}: ${key} report counts ${e.coverage.size} items, current content has ${size}`)
  entries.push(e)
 }
 for(const g of ids)for(const l of languages)if(!seen.has(g+'/'+l))issue(problems,'bad-input','missing',`${label}: no entry for ${g}/${l}`)
 // Re-deal the first days through the same registry and compare. Cheap, and catches reports from another checkout.
 if(recheckDays>0&&!problems.some(p=>p.level==='bad-input')){
  // Compare against a window the report stores: 30 days, else 7.
  const n=[30,7].find(d=>d<=recheckDays&&d<=days)??Math.min(days,recheckDays)
  const dates=calendar(first,addDays(first,n-1))
  rechecked={days:n,entries:0,deals:0}
  for(const e of entries){
   rechecked.entries++;rechecked.deals+=n
   const rows=dates.map(d=>describe(e.game,dailyRound(e.game,d,e.locale,{almanac})))
   const now=summarize(rows).primary,then=e.windows?.[n]?.primary
   if(!then){issue(problems,'partial','recheck-window',`${label}: ${e.game}/${e.locale} has no ${n}-day window to compare`);continue}
   for(const k of ['unique','slots','repeats','sets','orders'])if(now[k]!==then[k]){
    issue(problems,'stale','recheck',`${label}: ${e.game}/${e.locale} first ${n} days re-deal to ${k}=${now[k]}, report says ${then[k]}`);break
   }
  }
 }
 return {problems,entries,first,last,days,rechecked}
}

const pct=(a,b)=>b?Math.round(1000*a/b)/10:null
/** The runway of one game/locale: dates, rolling measures, renewal bounds and editorial warnings. */
export function runway(e,{first,days},{almanac=false,policy=POLICY}={}){
 const full=e.windows[days],p=full.primary,perDay=p.slots/days
 const familyName=almanac&&e.game==='nobody'?FAMILY_ALMANAC:FAMILY[e.game]
 const fam=familyName?full.layers?.[familyName]:undefined
 const size=e.coverage?.size??null
 const bound=(n,L)=>Math.ceil(n*(L+1))
 const out={game:e.game,locale:e.locale,source:almanac&&e.game==='nobody'?'almanac-1':'baseline',
  kind:PROCEDURAL[e.game]?'procedural':MECHANIC.has(e.game)?'mechanic':'finite',caveat:PROCEDURAL[e.game]??CAVEAT[e.game]??null,
  slotsPerDay:Math.round(perDay*100)/100,
  bank:size,seen:p.unique,neverReached:size!==null?Math.max(0,size-p.unique):null,
  fullDate:e.coverage?.day100?addDays(first,e.coverage.day100-1):null,
  date90:e.coverage?.day90?addDays(first,e.coverage.day90-1):null,
  rolling7:{repeatPct:p.fullPct??p.pct,firstWeekUnique:e.windows['7']?.primary?.unique??null},
  rolling30:e.coverage?.rolling30?{min:e.coverage.rolling30.min,median:e.coverage.rolling30.median,max:e.coverage.rolling30.max,
   wholeBankWindows:e.coverage.completeMonths,windows:days-29}:null,
  maxAbsenceDays:p.gaps?.max??null,
  // Distinct items a day's slots need so that nothing repeats within the last L days: a lower bound.
  renewal:{items:{bank:size??p.unique,need7:bound(perDay,7),need30:bound(perDay,30)},
   families:fam?{label:familyName,seen:fam.unique,perDay:Math.round(fam.slots/days*100)/100,repeatPct:fam.fullPct??fam.pct,need7:bound(fam.slots/days,7),need30:bound(fam.slots/days,30)}:null},
  warnings:[]}
 const w=(priority,code,message)=>out.warnings.push({priority,code,message})
 const have=out.renewal.items.bank
 if(out.kind!=='procedural'){
  const top=out.kind==='mechanic'?3:1
  if(e.coverage?.day100&&e.coverage.day100<=30)w(top,'exhausted-within-month',`every one of ${size} items is exposed by ${out.fullDate} (day ${e.coverage.day100}); a daily player sees the whole bank within a month`)
  if(have<out.renewal.items.need7)w(top,'no-7-day-slack',`${have} items for ${out.slotsPerDay} slots a day: at least ${out.renewal.items.need7} are needed to avoid any repeat within 7 days (add ${out.renewal.items.need7-have} or more)`)
  else if(have<out.renewal.items.need30)w(out.kind==='mechanic'?3:2,'no-30-day-slack',`at least ${out.renewal.items.need30} items avoid repeats within 30 days; ${have} exist (reserve ${out.renewal.items.need30-have} or more)`)
  if(out.neverReached)w(3,'never-reached',`${out.neverReached} of ${size} items never appear in ${days} days: dead inventory under this selector`)
 }
 const f=out.renewal.families
 if(f&&f.seen<f.need7)w(2,'family-repeats',`${f.seen} ${f.label} labels for ${f.perDay} a day repeat within a week ${f.repeatPct}% of slots; ${f.need7} are needed for none (new IDs in old families do not reduce this)`)
 if((p.fullPct??p.pct)>=50)w(out.kind==='mechanic'?3:2,'majority-recent',`${p.fullPct??p.pct}% of slots repeat an item from the previous 7 days`)
 if(FACTUAL.has(e.game)&&out.maxAbsenceDays!==null&&out.maxAbsenceDays>=policy.absenceDays)w(3,'long-absence',`an item returns after ${out.maxAbsenceDays} days unseen; check it is still current before it reappears`)
 if(out.kind==='procedural')w(3,'capacity-unknown',`${p.unique} distinct of ${p.slots} slots seen; no exhaustion date can be given (${PROCEDURAL[e.game]})`)
 out.warnings.sort((a,b)=>a.priority-b.priority||a.code.localeCompare(b.code))
 return out
}

/** Dated facts that do expire: the Almanac revision window and the age of Nobody's popularity priors. */
export function expiry({last},{almanac=false,policy=POLICY}={}){
 const out=[]
 const retrieved=Array.isArray(evidence.retrievedUTC)?evidence.retrievedUTC.filter(isDay).sort().at(-1):undefined
 if(retrieved){
  const age=Math.round((Date.parse(last)-Date.parse(retrieved))/DAY)
  out.push({priority:age>=policy.priorsAgeDays?2:3,code:'priors-age',
   message:`Nobody popularity priors were retrieved ${retrieved} (traffic to ${evidence.end}); by ${last} they are ${age} days old. No refresh policy exists in the repo; threshold ${policy.priorsAgeDays} days is this tool's.`})
 }else out.push({priority:1,code:'priors-undated',message:'content/nobody/evidence.json has no retrieval date'})
 if(almanac){
  const left=Math.round((Date.parse(LAST_DAY)-Date.parse(last))/DAY)
  out.push({priority:left<=policy.almanacNoticeDays?1:3,code:'almanac-window-ends',
   message:`almanac-1 can be scheduled only before ${LAST_DAY} (packages/game-core/dailyRevision.ts): ${left} day(s) after ${last}. A successor revision and bank are needed before then.`})
 }
 return out
}

/** Baseline and optional Almanac reports in; one prioritized report out. */
export function buildRunway({baseline,almanac,policy=POLICY,recheckDays=policy.recheckDays}={}){
 const problems=[],rows=[],expiries=[],rechecked={}
 if(baseline===undefined)issue(problems,'bad-input','baseline-absent','no baseline report given')
 const inputs=[['baseline',baseline,false],['almanac',almanac,true]]
 for(const [label,report,stamped] of inputs){
  if(report===undefined)continue
  const r=checkReport(report,label,{almanac:stamped,recheckDays})
  problems.push(...r.problems)
  rechecked[label]=r.rechecked??null
  if(r.problems.some(p=>p.level==='bad-input'))continue
  if(!r.rechecked)issue(problems,'partial','not-rechecked',`${label}: not re-dealt against the current checkout (recheck off)`)
  for(const e of r.entries){
   if(stamped&&e.game!=='nobody')continue                 // the other games are identical to the baseline
   rows.push(runway(e,r,{almanac:stamped,policy}))
  }
  expiries.push(...expiry(r,{almanac:stamped,policy}).map(x=>({...x,source:label})))
 }
 if(almanac===undefined&&baseline!==undefined)issue(problems,'partial','almanac-absent','no --almanac report: the opt-in stamped Nobody bank was not assessed')
 const seenExp=new Set(),exp=expiries.filter(x=>!seenExp.has(x.code)&&seenExp.add(x.code))
 const verdict=problems.some(p=>p.level==='bad-input')?'bad-input':problems.some(p=>p.level==='stale')?'stale':
  problems.some(p=>p.level==='partial')?'partial':rows.some(r=>r.warnings.some(w=>w.priority===1))||exp.some(x=>x.priority===1)?'attention':'ok'
 // Priority list: one line per game and warning, locales folded together.
 const folded=new Map()
 for(const r of rows)for(const w of r.warnings){
  const k=r.source+'|'+r.game+'|'+w.code
  const f=folded.get(k)??folded.set(k,{priority:w.priority,source:r.source,game:r.game,code:w.code,locales:[],message:w.message}).get(k)
  f.locales.push(r.locale)
 }
 const priorities=[...folded.values(),...exp.map(x=>({...x,game:'-',locales:[]}))].sort((a,b)=>a.priority-b.priority||a.game.localeCompare(b.game)||a.code.localeCompare(b.code))
 return {schema:SCHEMA,verdict,policy,rechecked,problems,priorities,rows}
}

function load(path,label){
 if(statSync(path).size>MAX_BYTES)throw Error(`${label} is larger than ${MAX_BYTES} bytes`)
 const text=readFileSync(path,'utf8').replace(/^﻿/,'')
 return JSON.parse(text)
}
const CODE={ok:0,attention:1,partial:2,stale:3,'bad-input':3}
export function main(argv=process.argv.slice(2),out=console.log){
 let result
 try{
  const a={},policy={...POLICY}
  for(let i=0;i<argv.length;i++){
   const k=argv[i],v=argv[i+1]
   if(k==='--json'){a.json=true;continue}
   if(k==='--fresh'){a.fresh=true;continue}
   if(k==='--baseline'||k==='--almanac'){if(!v)throw Error(k+' needs a file');a[k.slice(2)]=v;i++;continue}
   const name={'--recheck-days':'recheckDays','--absence-days':'absenceDays','--priors-age-days':'priorsAgeDays','--almanac-notice-days':'almanacNoticeDays'}[k]
   if(name&&/^\d+$/.test(v??'')){policy[name]=Number(v);i++;continue}
   throw Error(`unknown or incomplete argument ${String(k).slice(0,40)}`)
  }
  if(a.fresh&&(a.baseline||a.almanac))throw Error('Use --fresh alone or pass saved reports')
  const baseline=a.fresh?simulate('2027-01-01','2031-12-31'):a.baseline&&load(a.baseline,'baseline')
  const almanac=a.fresh?simulate('2027-01-01','2031-12-31',undefined,undefined,{almanac:true}):a.almanac&&load(a.almanac,'almanac')
  result=buildRunway({baseline,almanac,policy,recheckDays:policy.recheckDays})
  if(a.json){out(JSON.stringify(result,null,1));return CODE[result.verdict]}
 }catch(e){
  result={schema:SCHEMA,verdict:'bad-input',problems:[{level:'bad-input',code:'unreadable',message:String(e?.message??e).slice(0,200)}],priorities:[],rows:[]}
 }
 out(`content runway: ${result.verdict.toUpperCase()}`)
 for(const [k,v] of Object.entries(result.rechecked??{}))if(v)out(`rechecked ${k}: first ${v.days} days of ${v.entries} entries re-dealt (${v.deals} deals) and matched`)
 for(const p of result.problems)out(`${p.level.toUpperCase()} ${p.code}: ${p.message}`)
 for(const p of result.priorities)out(`P${p.priority} ${p.game}${p.locales.length?' ['+p.locales.join(',')+']':''} ${p.source} ${p.code}: ${p.message}`)
 if(result.rows.length){
  out('game      locale source     bank seen  full-date   7d-rep% 30d-unique(min-max) need7/30 families(seen need7)')
  for(const r of result.rows)out([r.game.padEnd(9),r.locale.padEnd(6),r.source.padEnd(10),String(r.bank??'?').padStart(4),String(r.seen).padStart(5),
   (r.fullDate??(r.kind==='procedural'?'procedural':'not reached')).padEnd(11),String(r.rolling7.repeatPct).padStart(7),
   (r.rolling30?`${r.rolling30.min}-${r.rolling30.max}`:'-').padStart(19),`${r.renewal.items.need7}/${r.renewal.items.need30}`.padStart(8),
   r.renewal.families?`${r.renewal.families.label} ${r.renewal.families.seen} ${r.renewal.families.need7}`:'-'].join(' '))
 }
 if(result.verdict!=='ok')out('Not healthy until the problems above are fixed and the P1 items are reviewed. Bounds are capacity minimums, not forecasts.')
 return CODE[result.verdict]
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)process.exitCode=main()
