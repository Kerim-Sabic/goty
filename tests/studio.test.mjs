// Studio V2: the ruler study, the scoring module packed for the page, the review
// register and the CSV rules. No browser and nothing written to disk.
// tools/studio-proof.mjs covers the page itself in real browsers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {scaleScore} from '../packages/game-core/index.ts'
import {BASE,BRIEFS,COUNTS,ISLANDS,LOOK_SETS,bundleGame,liveGame,loadBundle,provenance,runStudy} from '../tools/studio-build.mjs'
import {CALC_FIELDS,REGISTER_COLUMNS,REVIEW_FIELDS,ROUND_COLUMNS,STATUSES,STUDY,blankReview,calc,csvCell,guardCell,isBlank,matchItem,parseCsv,positionOf,prepare,readRegister,registerRows,summary,tally,toCsv,unguardCell} from '../tools/studio-core.mjs'
import {buildStudio} from '../tools/studio.mjs'

const study=runStudy(liveGame)
// The register is read from commit e0da634. A checkout without it skips those tests.
let built=null,missing=''
try{built=await buildStudio({study,now:new Date('2026-12-31T12:00:00Z')})}catch(error){missing=error.message}
const needsBuild={skip:built?false:'no build: '+missing}
// The pinned figures belong to the scoring files of e0da634. If those files are
// changed on purpose, run the study again and update the figures here.
let moved=[]
try{moved=provenance().filter(source=>!source.sameAsBase).map(source=>source.path)}catch{}
const pinned={skip:moved.length?'changed since '+BASE+': '+moved.join(', ')+'. Run the study again and update the pinned figures.':false}
const held=(i,ruler)=>summary(study.held,i,ruler,study.rounds)
const fullWidth=[0xFF1D,0xFF0B,0xFF0D,0xFF20].map(code=>String.fromCharCode(code))

test('the study freezes 48% on seeds 1 to 10,000 and holds on seeds 10,001 to 20,000',pinned,()=>{
 assert.equal(liveGame.chain.length,22)
 assert.equal(study.rounds,10000)
 assert.deepEqual(study.frozen,[48,51])
 assert.equal(summary(study.train,48,0,study.rounds).mean.toFixed(4),'95.5931')
 const a=held(48,0),b=held(48,1)
 assert.deepEqual([a.mean.toFixed(4),a.share90.toFixed(2),a.share100.toFixed(2)],['95.5740','81.72','54.17'])
 assert.deepEqual([b.mean.toFixed(4),b.share90.toFixed(2),b.share100.toFixed(2)],['67.8670','16.87','2.17'])
 assert.deepEqual([held(50,0).mean.toFixed(4),held(50,1).mean.toFixed(4)],['93.8080','68.0015'])
 // B gains almost nothing from its own best spot either.
 assert.equal(held(51,1).mean.toFixed(4),'67.9375')
 assert.equal(study.train.length,101)
 assert.equal(study.held.length,101)
})

test('the scoring module packed for the page is the real one',()=>{
 const packed=loadBundle(bundleGame())
 assert.equal(JSON.stringify(packed.chain),JSON.stringify(liveGame.chain))
 const range=[10001,10400],mine=prepare(liveGame,range),theirs=prepare(packed,range)
 assert.deepEqual(theirs.map(entry=>entry.round),mine.map(entry=>entry.round))
 for(const i of [0,48,50,51,100])assert.deepEqual(tally(packed,theirs,positionOf(i)),tally(liveGame,mine,positionOf(i)))
 for(const [guess,truth] of [[28,30],[3.9,3.47],[9.75,10],[200,100],[0,5],[NaN,5]])assert.equal(packed.scaleScore(guess,truth),scaleScore(guess,truth))
})

test('every row of the rounds file can be scored again from its own columns',needsBuild,()=>{
 const rows=parseCsv(built.files['ruler-rounds-p48.csv']),at=name=>ROUND_COLUMNS.indexOf(name),two=x=>Number(x.toFixed(2))
 assert.deepEqual(rows[0],ROUND_COLUMNS)
 assert.equal(rows.length,20001)
 const total=[0,0,0,0,0,0]
 for(const row of rows.slice(1)){
  const n=name=>Number(row[at(name)]),truth=n('truth'),step=n('step'),p=n('position')
  const a=two(Math.round((n('lo')+p*(n('hi')-n('lo')))/step)*step)
  const b=two(Math.max(step,Math.round(truth*2**((1.75+.75*n('b_v'))*(p-(.2+.6*n('b_u'))))/step)*step))
  assert.equal(p,.48)
  assert.equal(n('a_guess'),a,'A guess, seed '+row[0])
  assert.equal(n('b_guess'),b,'B guess, seed '+row[0])
  assert.equal(n('a_score'),n('a_valid')?scaleScore(a,truth):0,'A score, seed '+row[0])
  assert.equal(n('b_score'),scaleScore(b,truth),'B score, seed '+row[0])
  if(row[at('split')]!=='held-out')continue
  total[0]+=n('a_score');if(n('a_score')>=90)total[1]++;if(n('a_score')===100)total[2]++
  total[3]+=n('b_score');if(n('b_score')>=90)total[4]++;if(n('b_score')===100)total[5]++
 }
 assert.deepEqual(total,study.held[48])
 assert.equal(STUDY.elapsedMs,1200)
})

test('the 101-spot file carries both rulers and both sets of rounds',needsBuild,()=>{
 const rows=parseCsv(built.files['ruler-sweep.csv'])
 assert.equal(rows.length,1+101*2*2)
 const row=rows.find(r=>r[0]==='0.48'&&r[1]==='held-out'&&r[2]==='A'),[sum,high,exact]=study.held[48]
 assert.deepEqual(row.slice(3),['10000',String(sum),String(Number((sum/10000).toFixed(4))),String(high),String(Number((high/100).toFixed(2))),String(exact),String(Number((exact/100).toFixed(2)))])
 if(!pinned.skip)assert.deepEqual(row.slice(3),['10000','955740','95.574','8172','81.72','5417','54.17'])
})


test('no CSV cell can start a formula, and every value comes back unchanged',()=>{
 const marks=['=','+','-','@','\t','\r','\n',...fullWidth]
 for(const mark of marks){
  assert.equal(guardCell(mark+'1+1'),"'"+mark+'1+1')
  assert.equal(guardCell('  '+mark+'1+1'),"'  "+mark+'1+1','after leading spaces')
  assert.ok(csvCell(mark+'1+1').startsWith('"\''))
 }
 assert.equal(guardCell('plain text - with = signs + inside @ later'),'plain text - with = signs + inside @ later')
 assert.equal(guardCell("'quoted"),"''quoted")
 assert.equal(guardCell(null),'')
 assert.equal(csvCell(12.5),'12.5')
 assert.equal(csvCell(0),'0')
 assert.equal(csvCell(-5),'"\'-5"')
 assert.equal(csvCell(NaN),'"NaN"')
 assert.equal(csvCell('say "hi", twice'),'"say ""hi"", twice"')
 const values=['=1+1','+1','-1','@x','\ttab',"'apostrophe","''two",'  =spaced','plain','','multi\nline, with "quotes"; and more',fullWidth[0]+'1','čćžšđ']
 for(const value of values)assert.equal(unguardCell(guardCell(value)),value)
 const text=toCsv([['id','notes'],...values.map((value,i)=>[String(i),value])])
 assert.equal(text.charCodeAt(0),0xFEFF)
 assert.ok(text.endsWith('\r\n'))
 const back=parseCsv(text)
 assert.equal(back.length,values.length+1)
 assert.ok(!back.flat().some(cell=>marks.some(mark=>cell.startsWith(mark)||cell.trimStart().startsWith(mark))))
 assert.deepEqual(back.slice(1).map(row=>unguardCell(row[1])),values)
})

test('a file saved again by a spreadsheet still reads',()=>{
 assert.deepEqual(parseCsv('a;b;c\r\n1;"x;y";3\r\n'),[['a','b','c'],['1','x;y','3']])
 assert.deepEqual(parseCsv('a\tb\n1\t"two\nlines"'),[['a','b'],['1','two\nlines']])
 assert.deepEqual(parseCsv('a,b\r1,2\r'),[['a','b'],['1','2']])
 assert.deepEqual(parseCsv('a,b\n"",""\n'),[['a','b'],['','']])
 assert.deepEqual(parseCsv(''),[])
})

test('the register has 742 fixed IDs in the agreed order, all Unreviewed',needsBuild,()=>{
 const {items,counts,scanAgrees}=built.data.register
 const input=JSON.parse(readFileSync(new URL('../docs/studio/v2-input.json',import.meta.url),'utf8'))
 assert.deepEqual(counts,COUNTS)
 assert.equal(items.length,742)
 assert.deepEqual(items.map(item=>item.id),Array.from({length:742},(_,i)=>String(i+1).padStart(3,'0')))
 assert.deepEqual([items[0],items[211],items[526],items[664],items[712],items[741]].map(item=>item.type),['Control','Art','Sound','Look','Brief','Brief'])
 assert.deepEqual([items[210],items[525],items[663],items[711]].map(item=>item.type),['Control','Art','Sound','Look'])
 assert.ok(scanAgrees,'the supplied control list is the line scan of '+BASE)
 assert.deepEqual(items.slice(0,211).map(item=>item.source),input.controls.map(place=>'src/'+place))
 assert.deepEqual(items.slice(664,712).map(item=>item.name),input.looks.map(entry=>entry.split('|')[0].trim()))
 assert.deepEqual(items.slice(664,712).map(item=>item.group),LOOK_SETS.flatMap(set=>[set,set,set,set]))
 assert.deepEqual(items.slice(712).map(item=>item.name),ISLANDS.flatMap(island=>BRIEFS.map(brief=>island+' · '+brief)))
 assert.equal(items[741].name,'Sunken Crown · Score (Music)')
 for(const item of items){
  assert.ok(item.name&&item.type&&item.diag.state&&item.diag.lines.length,'entry '+item.id)
  assert.ok(!('status' in item),'a machine check never carries a status')
 }
 const rows=parseCsv(built.files['review-register.csv'])
 assert.deepEqual(rows[0],REGISTER_COLUMNS)
 assert.equal(rows.length,743)
 for(const row of rows.slice(1)){
  assert.equal(row[REGISTER_COLUMNS.indexOf('status')],'Unreviewed')
  assert.equal(row[REGISTER_COLUMNS.indexOf('revision')],BASE)
  assert.ok(REVIEW_FIELDS.every(field=>row[REGISTER_COLUMNS.indexOf(field)]===''))
 }
 // Machine checks live in their own file with their own columns.
 const checks=parseCsv(built.files['review-diagnostics.csv'])
 assert.deepEqual(checks[0],['id','type','name','source','check','details'])
 assert.equal(checks.length,743)
})

test('a register file reads back by ID, and says what it could not use',()=>{
 const items=['001','002','003'].map(id=>({id,type:'Control',name:'Entry '+id,group:'A.tsx',source:'src/A.tsx:'+Number(id),detail:''}))
 const typed={status:'Approved',owner:'=SUM(A1)',reviewer:'+1',build:'-2',device:'@x',steps:'\tone\ntwo',before:'  =3',after:"'four",notes:'a, "b"; c',decision:'ship'}
 const text=toCsv(registerRows(items,{'002':typed},BASE))
 const read=readRegister(text,items)
 assert.equal(read.error,undefined)
 assert.deepEqual(read.reviews['002'],typed)
 assert.ok(isBlank(read.reviews['001'])&&isBlank(read.reviews['003']))
 assert.deepEqual({...read.report},{rows:3,applied:3,edited:1,missing:0,unknown:[],repeated:[],badStatus:[],renamed:[],absentColumns:[]})

 const sheet=readRegister(['id;status;owner;notes','1;approved;Ana;"line one\r\nline two"','2;Maybe;;','2;Retired;;','9;Approved;;'].join('\r\n'),items)
 assert.equal(sheet.reviews['001'].status,'Approved')
 assert.equal(sheet.reviews['001'].notes,'line one\nline two')
 assert.equal(sheet.reviews['002'].status,'Unreviewed')
 assert.deepEqual([sheet.report.applied,sheet.report.edited,sheet.report.missing],[2,1,1])
 assert.deepEqual([sheet.report.unknown,sheet.report.repeated,sheet.report.badStatus],[['9'],['002'],['002']])
 assert.deepEqual(sheet.report.absentColumns,REVIEW_FIELDS.filter(field=>field!=='owner'&&field!=='notes'))

 assert.match(readRegister('a,b\n1,2\n',items).error,/not a review register/)
 assert.match(readRegister('',items).error,/empty/)
 assert.deepEqual(readRegister('id,status,name\n1,Retired,Another name\n',items).report.renamed,['001'])
 assert.deepEqual(STATUSES,['Unreviewed','Needs work','Approved','Retired'])
 assert.deepEqual(blankReview(),{status:'Unreviewed',owner:'',reviewer:'',build:'',device:'',steps:'',before:'',after:'',notes:'',decision:''})
})

test('entries filter by type, status and every word typed',()=>{
 const item={id:'665',type:'Look',name:'Knight · Reed Marshal',group:'Canal Keepers',source:'docs/studio/v2-input.json',detail:'Flat woven rain cape'}
 const review={...blankReview(),status:'Approved',owner:'Ana'}
 assert.ok(matchItem(item,review,{type:'',status:'',text:''}))
 assert.ok(matchItem(item,review,{type:'Look',status:'Approved',text:'reed CANAL'}))
 assert.ok(matchItem(item,review,{type:'',status:'',text:'ana 665'}))
 assert.ok(!matchItem(item,review,{type:'Art',status:'',text:''}))
 assert.ok(!matchItem(item,review,{type:'',status:'Retired',text:''}))
 assert.ok(!matchItem(item,review,{type:'',status:'',text:'reed harbour'}))
})

test('the starting figures of the 90-day sum leave €500 and a ceiling of €0.17',()=>{
 const start=Object.fromEntries(CALC_FIELDS.map(field=>[field.key,field.value]))
 assert.deepEqual(start,{players:10000,payShare:3,purchases:2,price:6,deductions:25,variable:.05,blended:.12,fixed:500})
 const r=calc(start),near=(value,want)=>assert.ok(Math.abs(value-want)<1e-9,value+' is not '+want)
 near(r.payers,300);near(r.sales,600);near(r.gross,3600);near(r.deducted,900);near(r.net,2700)
 near(r.variable,500);near(r.acquisition,1200);near(r.costs,2200);near(r.result,500);near(r.ceiling,.17)
 near(r.breakEvenShare,2200/900)
 // At the ceiling the result is zero; one cent above it is a loss.
 near(calc({...start,blended:.17}).result,0)
 assert.ok(calc({...start,blended:.18}).result<0)
 assert.ok(Number.isNaN(calc({...start,players:0}).ceiling))
 assert.ok(Number.isNaN(calc({...start,price:0}).breakEvenShare))
})

test('the page is one offline file that only its own script can run in',needsBuild,()=>{
 const html=built.files['index.html']
 const policy=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1]
 const script=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'))
 assert.ok(policy.includes("default-src 'none'")&&policy.includes("connect-src 'none'")&&policy.includes("form-action 'none'"))
 assert.ok(policy.includes("script-src 'sha256-"+createHash('sha256').update(script).digest('base64')+"'"),'the policy names this exact script')
 assert.ok(!policy.includes("script-src 'unsafe-inline'")&&!policy.includes('unsafe-eval'))
 assert.ok(!script.includes('\r'),'line endings are the ones the browser hashes')
 const data=html.match(/<script type="application\/json" id="studio-data">([\s\S]*?)<\/script>/)[1]
 const rest=html.replace(data,'')
 assert.deepEqual([...new Set(rest.match(/https?:\/\/[^\s"'<>)\\]+/g))],['http://www.w3.org/2000/svg'],'no address but the SVG namespace name')
 for(const word of ['fetch(','XMLHttpRequest','WebSocket','EventSource','sendBeacon','importScripts','document.cookie','<link','@import','<iframe',' src="http','eval('])assert.ok(!rest.includes(word),word)
 assert.ok(!/[A-Za-z]:[\\/]+(Users|Projects)/.test(html),'no path from this computer')
 assert.equal(JSON.parse(data).register.items.length,742)
 assert.deepEqual(Object.keys(built.files),['index.html','ruler-rounds-p48.csv','ruler-rounds-p50.csv','ruler-sweep.csv','review-register.csv','review-diagnostics.csv','build.json'])
})
