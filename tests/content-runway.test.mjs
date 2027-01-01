import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {simulate} from '../tools/daily-exposure.mjs'
import {buildRunway,checkReport,runway,expiry,currentSize,main,POLICY} from '../tools/content-runway.mjs'

// A real, short report from the shipped selector: every game and locale, 35 days (windows 7, 30 and 35).
const FIRST='2027-01-01',LAST='2027-02-04'
const base=simulate(FIRST,LAST)
const alm=simulate(FIRST,LAST,['nobody'],undefined,{almanac:true})
// The almanac report also carries the other games unchanged, as the CLI writes it.
const almanac={...alm,result:[...alm.result,...base.result.filter(e=>e.game!=='nobody')]}
const clone=x=>structuredClone(x)

test('a real short report: every game and locale, re-dealt and matched, but never reported healthy',()=>{
 const r=buildRunway({baseline:base,almanac})
 assert.equal(r.verdict,'partial')
 assert.ok(r.problems.some(p=>p.code==='short-horizon'))
 assert.deepEqual(r.rechecked.baseline,{days:30,entries:32,deals:960})
 assert.deepEqual(r.rechecked.almanac,{days:30,entries:32,deals:960})
 assert.equal(r.rows.length,32+4)
 for(const row of r.rows){
  const e=(row.source==='almanac-1'?almanac:base).result.find(x=>x.game===row.game&&x.locale===row.locale)
  assert.equal(row.seen,e.windows[35].primary.unique)
  assert.equal(row.renewal.items.need7,Math.ceil(e.windows[35].primary.slots/35*8))
  if(e.coverage?.day100)assert.equal(row.fullDate,new Date(Date.parse(FIRST)+(e.coverage.day100-1)*86400000).toISOString().slice(0,10))
  if(row.kind==='procedural'){assert.equal(row.fullDate,null);assert.equal(row.bank,null)}
 }
 const nobody=r.rows.find(x=>x.game==='nobody'&&x.source==='almanac-1'&&x.locale==='sr')
 assert.equal(nobody.bank,44);assert.equal(nobody.renewal.families.label,'family')
})

test('stale input is caught: a changed measure, a changed bank size, a shifted window',()=>{
 const a=clone(base);a.result[3].windows[30].primary.repeats+=1
 assert.equal(buildRunway({baseline:a,almanac}).verdict,'stale')
 const b=clone(base);b.result.find(e=>e.game==='scale').coverage.size=21
 assert.ok(checkReport(b,'baseline').problems.some(p=>p.code==='bank-size'))
 const c=clone(base);c.first='2027-01-02';c.last='2027-02-05'
 const r=buildRunway({baseline:c,almanac})
 assert.equal(r.verdict,'stale');assert.ok(r.problems.some(p=>p.code==='recheck'))
 // Switching the recheck off is reported, not silently trusted.
 assert.ok(buildRunway({baseline:base,almanac,recheckDays:0}).problems.some(p=>p.code==='not-rechecked'))
})

test('missing or bad input is never healthy',()=>{
 const cases={
  'no baseline':buildRunway({}),
  'not a report':buildRunway({baseline:{hello:1}}),
  'dates disagree':buildRunway({baseline:{...clone(base),days:34}}),
  'entry missing':buildRunway({baseline:{...clone(base),result:base.result.slice(1)}}),
  'duplicate entry':buildRunway({baseline:{...clone(base),result:[...base.result,base.result[0]]}}),
  'unknown game':buildRunway({baseline:{...clone(base),result:[...base.result.slice(1),{...base.result[0],game:'chess'}]}}),
  'no full window':buildRunway({baseline:(()=>{const x=clone(base);delete x.result[0].windows[35];return x})()}),
  'baseline given as almanac':buildRunway({baseline:base,almanac:base}),
  'almanac given as baseline':buildRunway({baseline:almanac,almanac})
 }
 for(const [name,r] of Object.entries(cases)){assert.equal(r.verdict,'bad-input',name);assert.notEqual(r.verdict,'ok')}
 const none=buildRunway({baseline:base})
 assert.equal(none.verdict,'partial');assert.ok(none.problems.some(p=>p.code==='almanac-absent'))
})

test('warnings: thresholds, families against IDs, procedural spaces and mechanics',()=>{
 const meta={first:FIRST,days:1826}
 const entry=(game,over)=>({game,locale:'en',coverage:{size:40,day90:100,day100:null,rolling30:{min:10,median:12,max:14},completeMonths:0},
  windows:{7:{primary:{unique:7}},1826:{primary:{slots:1826,unique:30,pct:12,fullPct:12,gaps:{max:400}},layers:{}}},...over})
 const never=runway(entry('touchdown'),meta)
 assert.equal(never.neverReached,10);assert.equal(never.fullDate,null)
 assert.ok(never.warnings.some(w=>w.code==='never-reached'&&w.priority===3))
 assert.ok(never.warnings.some(w=>w.code==='long-absence'),'facts can change while unseen')
 assert.ok(!runway(entry('lockpick'),meta).warnings.some(w=>w.code==='long-absence'),'words do not')
 assert.ok(!runway(entry('touchdown'),{...meta}, {policy:{...POLICY,absenceDays:500}}).warnings.some(w=>w.code==='long-absence'))
 // Five slots a day against 25 prompts: 40 needed for no repeat within a week.
 const tight=runway(entry('nobody',{coverage:{size:25,day100:23,day90:15,rolling30:{min:24,median:25,max:25},completeMonths:1756},
  windows:{7:{primary:{unique:21}},1826:{primary:{slots:9130,unique:25,pct:79,fullPct:79,gaps:{max:45}},layers:{topic:{slots:9130,unique:5,fullPct:98}}}}}),meta)
 assert.deepEqual(tight.warnings.filter(w=>w.priority===1).map(w=>w.code).sort(),['exhausted-within-month','no-7-day-slack'])
 assert.deepEqual(tight.renewal.families,{label:'topic',seen:5,perDay:5,repeatPct:98,need7:40,need30:155})
 const line=runway(entry('line',{coverage:null}),meta)
 assert.equal(line.kind,'procedural');assert.equal(line.fullDate,null);assert.equal(line.neverReached,null)
 assert.deepEqual(line.warnings.map(w=>w.code),['capacity-unknown'])
 const perfect=runway(entry('perfect',{coverage:{size:5,day100:2,day90:2,rolling30:{min:5,median:5,max:5},completeMonths:1797}}),meta)
 assert.equal(perfect.kind,'mechanic');assert.ok(perfect.warnings.every(w=>w.priority===3))
})

test('expiry only where a date exists: the almanac-1 window and the age of the Nobody priors',()=>{
 const late=expiry({last:'2031-12-31'},{almanac:true}),early=expiry({last:'2028-01-01'},{almanac:true})
 assert.equal(late.find(x=>x.code==='almanac-window-ends').priority,1)
 assert.equal(early.find(x=>x.code==='almanac-window-ends').priority,3)
 assert.match(late.find(x=>x.code==='almanac-window-ends').message,/2032-01-01/)
 assert.equal(expiry({last:'2027-06-01'}).find(x=>x.code==='priors-age').priority,3)
 assert.equal(expiry({last:'2028-06-01'}).find(x=>x.code==='priors-age').priority,2)
 assert.equal(expiry({last:'2028-06-01'}).some(x=>x.code==='almanac-window-ends'),false)
 assert.equal(currentSize('nobody','en',false),null,'the legacy prompt bank is not re-counted here')
 assert.equal(currentSize('nobody','en',true),44)
})

test('five years of current deals flag the measured shortages without cached reports',()=>{
 const lines=[]
 assert.equal(main(['--fresh','--json'],line=>lines.push(line)),1)
 const r=JSON.parse(lines.join('\n'))
 assert.equal(r.verdict,'attention')
 assert.deepEqual(r.problems,[])
 const row=(g,l,s='baseline')=>r.rows.find(x=>x.game===g&&x.locale===l&&x.source===s)
 assert.equal(row('nobody','en').fullDate,'2027-01-23')
 assert.equal(row('nobody','en','almanac-1').fullDate,'2027-01-15')
 assert.equal(row('lockpick','sr').fullDate,'2028-04-02')
 assert.equal(row('nobody','en').renewal.items.need7,40)
 assert.ok(r.priorities.some(p=>p.code==='almanac-window-ends'&&p.priority===1))
 assert.deepEqual(r.rows.filter(x=>x.neverReached).map(x=>x.game),[])
})

test('CLI: exit 0 only when healthy, 1 attention, 2 partial, 3 stale or bad input',()=>{
 const dir=mkdtempSync(join(tmpdir(),'runway-'))
 try{
  const file=(n,v)=>{const p=join(dir,n);writeFileSync(p,typeof v==='string'?v:JSON.stringify(v));return p}
  const b=file('b.json',base),a=file('a.json',almanac),bom=file('bom.json',String.fromCharCode(0xFEFF)+JSON.stringify(base))
  const cli=(...args)=>spawnSync(process.execPath,['--no-warnings','tools/content-runway.mjs',...args],{encoding:'utf8',timeout:120000})
  let r=cli('--baseline',b,'--almanac',a);assert.equal(r.status,2,r.stderr);assert.match(r.stdout,/PARTIAL/);assert.match(r.stdout,/rechecked baseline: first 30 days/)
  r=cli('--baseline',bom,'--almanac',a,'--json');assert.equal(r.status,2);assert.equal(JSON.parse(r.stdout).verdict,'partial')
  for(const args of [[],['--fresh','--baseline',b],['--baseline',join(dir,'none.json')],['--baseline',file('bad.json','{oops')],['--baseline',b,'--nope'],['--baseline']]){
   r=cli(...args);assert.equal(r.status,3,args.join(' ')+r.stdout);assert.match(r.stdout,/BAD-INPUT/)
  }
 }finally{rmSync(dir,{recursive:true,force:true})}
})
