import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {utcDate} from '../packages/game-core/common.ts'
import {EVENT_LOCALES,validateEventSchedule} from '../packages/game-core/events.ts'

const REPO_ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const DEFAULT_SCHEDULE=path.join(REPO_ROOT,'content','events','schedule.json')

export async function readArtKeys(repoRoot=REPO_ROOT){
 const artSource=await readFile(path.join(repoRoot,'src','art.ts'),'utf8')
 const keys=new Set()
 const re=/^\s*'([^']+)'\s*:\s*require\(/gm
 let match
 while((match=re.exec(artSource)))keys.add(match[1])
 return keys
}

function collectReferencedAssets(schedule){
 const refs=new Set(['icons/seal','icons/crown'])
 for(const d of schedule?.distinctions??[]){
  for(const k of [d?.art,d?.skyArt,d?.tileArt])if(typeof k==='string')refs.add(k)
 }
 for(const s of schedule?.seasons??[]){
  for(const sp of s?.spotlights??[])if(typeof sp?.art==='string')refs.add(sp.art)
 }
 for(const c of schedule?.campaigns??[]){
  for(const sp of c?.spotlights??[])if(typeof sp?.art==='string')refs.add(sp.art)
  for(const r of c?.featuredRoles??[])if(typeof r==='string')refs.add(`wardrobe/${r}-0`)
 }
 return [...refs].sort()
}

function escapeHtml(text){
 return String(text??'')
  .replaceAll('&','&amp;')
  .replaceAll('<','&lt;')
  .replaceAll('>','&gt;')
  .replaceAll('"','&quot;')
  .replaceAll("'",'&#39;')
}

function collectLocaleMetrics(schedule){
 const stats=Object.fromEntries(EVENT_LOCALES.map(loc=>[loc,{count:0,maxChars:0,longest:''}]))
 const visit=(obj,label)=>{
  if(!obj||typeof obj!=='object')return
  for(const loc of EVENT_LOCALES){
   const val=obj[loc]
   if(typeof val==='string'){
    const len=val.trim().length
    stats[loc].count++
    if(len>stats[loc].maxChars){
     stats[loc].maxChars=len
     stats[loc].longest=`${label}: "${val.trim()}" (${len})`
    }
   }
  }
 }
 for(const d of schedule?.distinctions??[]){visit(d.title,`dist.${d.id}.title`);visit(d.summary,`dist.${d.id}.summary`)}
 for(const s of schedule?.seasons??[]){
  visit(s.title,`season.${s.id}.title`)
  visit(s.subtitle,`season.${s.id}.subtitle`)
  for(const g of s.goals??[])visit(g.title,`season.${s.id}.${g.id}`)
  for(const g of s.postCapGoals??[])visit(g.title,`season.${s.id}.${g.id}`)
  for(const sp of s.spotlights??[]){visit(sp.title,`spot.${sp.id}.title`);visit(sp.note,`spot.${sp.id}.note`)}
 }
 for(const c of schedule?.campaigns??[]){
  visit(c.title,`camp.${c.id}.title`)
  visit(c.summary,`camp.${c.id}.summary`)
  for(const o of c.objectives??[])visit(o.title,`camp.${c.id}.${o.id}`)
  for(const sp of c.spotlights??[]){visit(sp.title,`spot.${sp.id}.title`);visit(sp.note,`spot.${sp.id}.note`)}
 }
 for(const w of schedule?.weeks??[]){
  visit(w.title,`week.${w.id}.title`)
  for(const o of w.objectives??[])visit(o.title,`week.${w.id}.${o.id}`)
 }
 return stats
}

export async function auditEventSchedule({
 filePath=DEFAULT_SCHEDULE,
 repoRoot=REPO_ROOT,
 now=Date.now(),
 minRunwayDays=14
}={}){
 const raw=await readFile(filePath,'utf8')
 let schedule
 try{
  schedule=JSON.parse(raw)
 }catch(error){
  return {
   valid:false,
   filePath,
   evaluatedAtUtc:utcDate(now),
   errors:[`Invalid JSON: ${error.message}`],
   warnings:[],
   missingAssets:[],
   assetsChecked:0,
   localeMetrics:{},
   summary:{version:'',publishedThroughUtc:'',seasons:0,campaigns:0,weeks:0,distinctions:0,gamesCovered:[],runwayDays:null},
   schedule:null
  }
 }
 const artKeys=await readArtKeys(repoRoot)
 const result=validateEventSchedule(schedule,{artKeys,now,minRunwayDays})
 const referenced=collectReferencedAssets(schedule)
 const missingAssets=[]
 for(const key of referenced){
  const diskPath=path.join(repoRoot,'assets',...key.split('/'))+'.webp'
  if(!existsSync(diskPath)){
   missingAssets.push(key)
   result.errors.push(`Missing asset file on disk: assets/${key}.webp`)
  }
 }
 const valid=result.errors.length===0
 return {
  valid,
  filePath,
  evaluatedAtUtc:utcDate(now),
  errors:result.errors,
  warnings:result.warnings,
  missingAssets,
  assetsChecked:referenced.length,
  localeMetrics:collectLocaleMetrics(schedule),
  summary:result.summary,
  schedule
 }
}

export function renderEventsAuditHtml(audit){
 const s=audit.summary
 const badgeClass=audit.valid?(audit.warnings.length?'warn':'pass'):'fail'
 const badgeLabel=audit.valid?(audit.warnings.length?'PASS WITH WARNINGS':'PASS'):'FAIL'
 const seasonsRows=(audit.schedule?.seasons??[]).map(x=>
  `<tr><td><code>${escapeHtml(x.sku)}</code></td><td>${escapeHtml(x.arc)}</td><td>${escapeHtml(x.startDay)} &rarr; ${escapeHtml(x.endDay)}</td><td>${escapeHtml(x.title.en)}</td><td>${escapeHtml(x.postCapCapXp)} XP</td><td>${escapeHtml(x.spotlights.length)}</td></tr>`
 ).join('')
 const campaignRows=(audit.schedule?.campaigns??[]).map(x=>
  `<tr><td><code>${escapeHtml(x.id)}</code></td><td><span class="tag ${escapeHtml(x.arc)}">${escapeHtml(x.arc)}</span></td><td>${escapeHtml(x.startDay)} &rarr; ${escapeHtml(x.endDay)}</td><td>${escapeHtml(x.title.en)}</td><td>${escapeHtml(x.featuredGames.join(', '))}</td><td>${escapeHtml(x.featuredRoles.join(', '))}</td></tr>`
 ).join('')
 const weekRows=(audit.schedule?.weeks??[]).map(x=>
  `<tr><td><code>${escapeHtml(x.id)}</code></td><td>${escapeHtml(x.startDay)} &rarr; ${escapeHtml(x.endDay)}</td><td>${escapeHtml(x.title.en)}</td><td>${escapeHtml(x.games.join(', '))}</td><td>${escapeHtml(x.requiredObjectives)}/${escapeHtml(x.objectives.length)}</td></tr>`
 ).join('')
 const localeRows=Object.entries(audit.localeMetrics??{}).map(([loc,m])=>
  `<tr><td><strong>${escapeHtml(loc.toUpperCase())}</strong></td><td>${escapeHtml(m.count)}</td><td>${escapeHtml(m.maxChars)}</td><td>${escapeHtml(m.longest)}</td></tr>`
 ).join('')
 const errorsList=audit.errors.length
  ?audit.errors.map(e=>`<li class="err">${escapeHtml(e)}</li>`).join('')
  :'<li class="ok">Zero validation errors.</li>'
 const warningsList=audit.warnings.length
  ?audit.warnings.map(w=>`<li class="warn">${escapeHtml(w)}</li>`).join('')
  :'<li class="ok">Zero warnings.</li>'
 return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; script-src 'none';">
<title>Witlands Events Schedule Audit</title>
<style>
:root{color-scheme:dark light;--bg:#0D203B;--card:#142E52;--ink:#F5F8FC;--muted:#B6D0EB;--line:#2D517C;--gold:#FFC21A;--mint:#17B890;--coral:#FF6B57}
@media(prefers-color-scheme:light){:root{--bg:#EEF3FA;--card:#FFFFFF;--ink:#101A2B;--muted:#455A74;--line:#CAD6E5;--gold:#B87800;--mint:#0E7D61;--coral:#C81E3A}}
*{box-sizing:border-box}
body{margin:0;padding:24px;font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--ink)}
main{max-width:1120px;margin:0 auto;display:grid;gap:18px}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid var(--line);padding-bottom:14px}
h1{margin:0;font-size:24px}h2{margin:0 0 10px;font-size:18px}
.sub{color:var(--muted);margin:4px 0 0;font-size:13px}
.badge{padding:6px 12px;border-radius:999px;font-weight:700;font-size:13px;border:1px solid currentColor}
.badge.pass{color:var(--mint)}.badge.warn{color:var(--gold)}.badge.fail{color:var(--coral)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.kpi,.panel{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}
.kpi strong{display:block;font-size:22px;color:var(--gold)}
.kpi span{font-size:12px;color:var(--muted)}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600}
code{font-family:ui-monospace,Consolas,monospace;font-size:12px}
ul{margin:0;padding-left:18px}li{margin:4px 0}.err{color:var(--coral)}.warn{color:var(--gold)}.ok{color:var(--mint)}
.tag{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--line)}
.tag.dragonfall{color:#FF8A3D}.tag.frost{color:#6FE6FF}.tag.clockwork{color:#FFE07A}
</style>
</head>
<body>
<main>
<header>
  <div>
    <h1>Witlands Events Schedule Audit</h1>
    <p class="sub">Offline static check · Zero external requests · Version ${escapeHtml(s.version)} · Evaluated ${escapeHtml(audit.evaluatedAtUtc)} UTC</p>
  </div>
  <span class="badge ${badgeClass}">${badgeLabel}</span>
</header>
<section class="grid">
  <div class="kpi"><strong>${escapeHtml(s.seasons)}</strong><span>28-Day Seasons</span></div>
  <div class="kpi"><strong>${escapeHtml(s.campaigns)}</strong><span>14-Day Campaigns</span></div>
  <div class="kpi"><strong>${escapeHtml(s.weeks)}</strong><span>Weekly Trials (Mon–Sun)</span></div>
  <div class="kpi"><strong>${escapeHtml(s.distinctions)}</strong><span>Earned Distinctions</span></div>
  <div class="kpi"><strong>${escapeHtml(audit.assetsChecked)}</strong><span>Blender Assets Checked</span></div>
  <div class="kpi"><strong>${escapeHtml(s.runwayDays??'—')}d</strong><span>Runway to ${escapeHtml(s.publishedThroughUtc)}</span></div>
</section>
<section class="panel">
  <h2>Validation Errors (${audit.errors.length})</h2>
  <ul>${errorsList}</ul>
  <h2 style="margin-top:14px">Warnings (${audit.warnings.length})</h2>
  <ul>${warningsList}</ul>
</section>
<section class="panel"><h2>Seasons (UTC 28-Day Windows)</h2><div class="scroll"><table><thead><tr><th>SKU</th><th>Arc</th><th>Window (end excl.)</th><th>Title</th><th>Post-Cap</th><th>Spotlights</th></tr></thead><tbody>${seasonsRows}</tbody></table></div></section>
<section class="panel"><h2>Themed Campaigns (UTC 14-Day Windows)</h2><div class="scroll"><table><thead><tr><th>ID</th><th>Arc</th><th>Window (end excl.)</th><th>Title</th><th>Games</th><th>Heroes</th></tr></thead><tbody>${campaignRows}</tbody></table></div></section>
<section class="panel"><h2>Weekly Challenges (UTC Mon–Sun)</h2><div class="scroll"><table><thead><tr><th>ID</th><th>Window (end excl.)</th><th>Title</th><th>Games</th><th>Stamp</th></tr></thead><tbody>${weekRows}</tbody></table></div></section>
<section class="panel"><h2>Localization Coverage &amp; Max Length</h2><div class="scroll"><table><thead><tr><th>Locale</th><th>Strings</th><th>Max Chars</th><th>Longest Sample</th></tr></thead><tbody>${localeRows}</tbody></table></div></section>
</main>
</body>
</html>`
}

function parseArgs(argv){
 const opts={filePath:DEFAULT_SCHEDULE,now:Date.now(),minRunwayDays:14,strict:false,json:false,htmlPath:null}
 for(let i=0;i<argv.length;i++){
  const arg=argv[i]
  if(arg==='--file'&&argv[i+1])opts.filePath=path.resolve(argv[++i])
  else if(arg==='--now'&&argv[i+1]){
   const val=argv[++i]
   const parsed=Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(val)?val+'T00:00:00Z':val)
   if(!Number.isFinite(parsed))throw new Error(`Invalid --now date: ${val}`)
   opts.now=parsed
  }else if(arg==='--min-runway'&&argv[i+1]){
   const val=Number(argv[++i])
   if(!Number.isInteger(val)||val<0)throw new Error(`Invalid --min-runway: ${val}`)
   opts.minRunwayDays=val
  }else if(arg==='--html'&&argv[i+1])opts.htmlPath=path.resolve(argv[++i])
  else if(arg==='--strict')opts.strict=true
  else if(arg==='--json')opts.json=true
  else throw new Error(`Unknown or incomplete flag: ${arg}`)
 }
 return opts
}

async function main(){
 const opts=parseArgs(process.argv.slice(2))
 const audit=await auditEventSchedule({
  filePath:opts.filePath,
  repoRoot:REPO_ROOT,
  now:opts.now,
  minRunwayDays:opts.minRunwayDays
 })
 if(opts.htmlPath){
  await mkdir(path.dirname(opts.htmlPath),{recursive:true})
  await writeFile(opts.htmlPath,renderEventsAuditHtml(audit),'utf8')
 }
 const ok=audit.valid&&(!opts.strict||audit.warnings.length===0)
 if(opts.json){
  const {schedule:_omit,...rest}=audit
  console.log(JSON.stringify({...rest,ok,htmlPath:opts.htmlPath},null,2))
 }else{
  console.log(`[events] ${ok?'PASS':'FAIL'} · v${audit.summary.version} · ${audit.summary.seasons} seasons, ${audit.summary.campaigns} campaigns, ${audit.summary.weeks} weeks, ${audit.assetsChecked} assets checked`)
  console.log(`[events] horizon ${audit.summary.publishedThroughUtc} UTC · runway ${audit.summary.runwayDays??'n/a'}d · games ${audit.summary.gamesCovered.length}/8`)
  for(const err of audit.errors)console.error(`  ERROR: ${err}`)
  for(const warn of audit.warnings)console.warn(`  WARN: ${warn}`)
  if(opts.htmlPath)console.log(`[events] HTML report written to ${opts.htmlPath}`)
 }
 if(!ok)process.exitCode=1
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 await main()
}
