import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {checkCoverage,seasonsIn,worstSubscriber,readExport,main,PLANS} from '../tools/store-coverage.mjs'
import {rights,mirrorRights} from '../packages/game-core/receipts.ts'
import {ledger,mayWear} from '../packages/game-core/achievements.ts'
import {init} from '../packages/game-core/progress.ts'
import {seasonDates,seasonSku,DAY_MS} from '../packages/game-core/seasons.ts'

// Synthetic, sanitized RevenueCat v2 exports. Shape from https://www.revenuecat.com/docs/api-v2/entitlement.
const IOS='app-ios',PLAY='app-play'
const window={from:'2026-12-17',until:'2027-03-11'}          // three seasons: Dec 17, Jan 14, Feb 11
const SEASONS=['season-2026-12-17','season-2027-01-14','season-2027-02-11']
let n=0
const product=(store_identifier,app_id=IOS,extra={})=>({object:'product',id:'prod'+(n++),store_identifier,app_id,state:'active',
 ...(store_identifier.startsWith('plus-')?{type:'subscription',subscription:{duration:store_identifier.includes('year')?'P1Y':'P1M',grace_period_duration:null,trial_duration:null}}
  :{type:'non_consumable',one_time:{is_consumable:false}}),...extra})
const ent=(lookup_key,products,extra={})=>({object:'entitlement',id:'entl'+(n++),project_id:'proj1',lookup_key,display_name:lookup_key,created_at:0,state:'active',
 products:{object:'list',items:products,next_page:null,url:'/v2/projects/proj1/entitlements/x/products'},...extra})
const list=items=>({object:'list',items,next_page:null,url:'/v2/projects/proj1/entitlements'})
const SKUS=[...SEASONS,'plus-month','plus-year']
// One entitlement per product, with both stores attached to it.
const clean=(skus=SKUS)=>skus.map(s=>ent(s,[product(s,IOS),product(s,PLAY)]))
const run=(current,more={})=>checkCoverage({current,window,...more})
const parsed=x=>readExport(x,'fixture',(level,code,message)=>{throw Error(code+': '+message)})
const codes=r=>[...new Set(r.findings.filter(f=>f.level!=='info').map(f=>f.code))].sort()

test('window: every season overlapping [from, until) is required, a partial first season included',()=>{
 assert.deepEqual(seasonsIn(Date.parse('2026-12-17'),Date.parse('2027-03-11')),SEASONS)
 assert.deepEqual(seasonsIn(Date.parse('2026-12-20'),Date.parse('2027-01-15')),['season-2026-12-17','season-2027-01-14'])
})

test('PASS: one entitlement per dated pass and per Plus plan, across both stores; the real rights() keeps all five',()=>{
 const r=run(list(clean()))
 assert.equal(r.verdict,'pass',JSON.stringify(r.findings))
 assert.deepEqual(r.required,[...SEASONS,'plus-month','plus-year'].sort())
 for(const row of r.coverage)assert.deepEqual(row.apps,{[IOS]:'independent',[PLAY]:'independent'})
 assert.deepEqual(r.proof.missing,[])
 assert.deepEqual(r.proof.refund,{refunded:SEASONS[0],granted:false})
 assert.deepEqual(r.proof.restore.kept,3)
})

test('PASS with additional shared entitlements (a "season" family and a "plus" group) next to the one-to-one ones',()=>{
 const r=run(list([...clean(),ent('season',SEASONS.map(s=>product(s))),ent('plus',[product('plus-month'),product('plus-year')]),
  ent('premium',[product('plus-year'),product(SEASONS[2])])]))
 assert.equal(r.verdict,'pass',JSON.stringify(r.findings))
 assert.deepEqual(r.proof.missing,[])
})

test('FAIL S1: every pass behind one shared "season" entitlement; the real rights() and tiers lose the older season',()=>{
 const current=list([ent('season',SEASONS.map(s=>product(s))),...clean(['plus-month','plus-year'])])
 const r=run(current)
 assert.equal(r.verdict,'fail')
 assert.deepEqual(codes(r),['shared-only'])
 assert.deepEqual(r.proof.missing,SEASONS)
 // The same loss, measured directly: a player owning the two older passes, the store naming the newer.
 const at=Date.parse('2027-01-20'),owned=new Set(SEASONS.slice(0,2))
 const got=rights(worstSubscriber(parsed(current),owned,SEASONS[0],at),at)
 assert.deepEqual(got,[SEASONS[1]])
 const save={...init(),keepsakes:{start:seasonDates(at).start,xp:0,earned:[],goldDays:[],past:{[SEASONS[0]]:2400}}}
 const paid=owned=>ledger(mirrorRights(save,owned,at),at).find(p=>p.sku===SEASONS[0])?.paid.length??0
 assert.equal(paid(got),0)
 // With its own entitlement the same player keeps all 30 paid tiers of the older season.
 const fixed=list(clean())
 assert.equal(paid(rights(worstSubscriber(parsed(fixed),owned,SEASONS[0],at),at)),30)
})

test('FAIL: Plus monthly and yearly only through one shared "plus" entitlement',()=>{
 const r=run(list([...clean(SEASONS),ent('plus',[product('plus-month'),product('plus-year')])]))
 assert.equal(r.verdict,'fail')
 assert.deepEqual(codes(r),['shared-only'])
 assert.deepEqual(r.proof.missing,['plus-month','plus-year'])
 assert.ok(r.findings.every(f=>!f.sku||f.sku.startsWith('plus-')))
})

test('FAIL: an "own" entitlement that also carries another product is not independent',()=>{
 const items=clean().map(e=>e.lookup_key===SEASONS[1]?ent(SEASONS[1],[product(SEASONS[1]),product(SEASONS[1],PLAY),product('divine-mage')]):e)
 const r=run(list(items))
 assert.equal(r.verdict,'fail')
 assert.deepEqual(codes(r),['shared-only'])
 assert.deepEqual(r.proof.missing,[SEASONS[1]])
})

test('FAIL per store: the pass has its own entitlement on iOS but Google Play attaches it only to a shared one',()=>{
 const items=clean().map(e=>e.lookup_key===SEASONS[0]?ent(SEASONS[0],[product(SEASONS[0],IOS)]):e)
 items.push(ent('season',[product(SEASONS[0],PLAY),product(SEASONS[1],PLAY)]))
 const r=run(list(items))
 assert.equal(r.verdict,'fail')
 assert.deepEqual(r.coverage.find(c=>c.sku===SEASONS[0]).apps,{[IOS]:'independent',[PLAY]:'shared-only'})
})

test('FAIL historical retention: an older pass detached, deleted or made inactive since the previous export',()=>{
 const older='season-2026-11-19'                          // before the window, restored by players who bought it
 const previous=list(clean([older,...SKUS]))
 assert.equal(checkCoverage({current:previous,window}).verdict,'pass')
 const variants={
  deleted:clean(),
  detached:[...clean(),ent('season',[product(older),product(SEASONS[0])])],
  inactive:[...clean(),ent(older,[product(older),product(older,PLAY)],{state:'inactive'})],
  productInactive:[...clean(),ent(older,[product(older,IOS,{state:'inactive'}),product(older,PLAY)])]
 }
 for(const [name,items] of Object.entries(variants)){
  const r=checkCoverage({current:list(items),previous,window})
  assert.equal(r.verdict,'fail',name)
  assert.ok(r.required.includes(older),name)
  assert.ok(r.findings.some(f=>f.code==='historical-loss'&&f.sku===older),name+JSON.stringify(r.findings))
 }
 // Without the previous export, an older pass that is still configured anywhere is still required.
 const r=run(list([...clean(),ent('season',[product(older),product(SEASONS[0])])]))
 assert.equal(r.verdict,'fail');assert.ok(r.findings.some(f=>f.code==='shared-only'&&f.sku===older))
})

test('FAIL: a season inside the window with no product, and a plan the release sells with none',()=>{
 const r=run(list(clean([SEASONS[0],SEASONS[2],'plus-month'])))
 assert.equal(r.verdict,'fail')
 assert.deepEqual(r.findings.filter(f=>f.code==='not-configured').map(f=>f.sku).sort(),[SEASONS[1],'plus-year'].sort())
 assert.equal(checkCoverage({current:list(clean([...SEASONS,'plus-month'])),window,plans:['plus-month']}).verdict,'pass')
})

test('FAIL product kinds that rights() would drop or the card would misstate; UNVERIFIED when the kind is not exported',()=>{
 const swap=(sku,over)=>list(clean().map(e=>e.lookup_key===sku?ent(sku,[product(sku,IOS,over),product(sku,PLAY)]):e))
 const cases=[
  [SEASONS[0],{type:'consumable',one_time:{is_consumable:true}},'fail','pass-type'],
  [SEASONS[0],{type:'one_time',one_time:{is_consumable:true}},'fail','pass-type'],
  [SEASONS[0],{type:'non_renewing_subscription'},'fail','pass-type'],
  [SEASONS[0],{type:'subscription',subscription:{duration:'P1M'}},'fail','pass-type'],
  [SEASONS[0],{type:'one_time',one_time:{is_consumable:null}},'unverified','pass-type'],
  [SEASONS[0],{type:'one_time',one_time:{is_consumable:false}},'pass',null],
  ['plus-month',{subscription:{duration:'P1Y'}},'fail','plan-period'],
  ['plus-year',{subscription:{duration:'P1M'}},'fail','plan-period'],
  ['plus-month',{type:'non_consumable'},'fail','plan-type'],
  ['plus-month',{subscription:{duration:null}},'unverified','plan-period'],
  ['plus-month',{subscription:null},'unverified','plan-period'],
  ['plus-month',{type:'lifetime'},'unverified','type-unknown'],
 ]
 for(const [sku,over,verdict,code] of cases){
  const r=run(swap(sku,over))
  assert.equal(r.verdict,verdict,sku+JSON.stringify(over)+JSON.stringify(r.findings))
  if(code)assert.ok(codes(r).includes(code),code)
 }
})

test('FAIL near misses a player could pay for that rights() never recognises',()=>{
 for(const id of ['season-2027-01-15','season-2027-02-30','Season-2027-01-14','plus-monthly','plus'])
  assert.ok(codes(run(list([...clean(),ent('x-'+id,[product(id)])]))).includes('unrecognised-identifier'),id)
 // A legacy undated "season" product may remain in history; it is not a dated pass and is not flagged.
 assert.equal(run(list([...clean(),ent('legacy',[product('season')])])).verdict,'pass')
})

test('UNVERIFIED: Google Play base plans are normalised like v1 subscriptions, but the entitlement identifier is not documented',()=>{
 const items=clean(SEASONS).concat(['plus-month','plus-year'].map(s=>ent(s,[product(s),product(s+':base',PLAY)])))
 const r=run(list(items))
 assert.equal(r.verdict,'unverified',JSON.stringify(r.findings))
 assert.deepEqual(codes(r),['play-base-plan'])
 assert.deepEqual(r.coverage.find(c=>c.sku==='plus-month').apps,{[IOS]:'independent',[PLAY]:'independent'})
 // Two base plans of one Play subscription cannot be two plans: one bills the wrong period.
 const one=clean(SEASONS).concat([ent('plus-month',[product('plus-month'),product('plus-month:yearly',PLAY,{subscription:{duration:'P1Y'}})]),...clean(['plus-year'])])
 assert.ok(codes(run(list(one))).includes('plan-period'))
})

test('UNVERIFIED: absent or unknown evidence never passes',()=>{
 const base=()=>list(clean())
 const mutate=f=>{const x=structuredClone(base());f(x);return run(x)}
 const cases={
  'no export':checkCoverage({window}),
  'no window':checkCoverage({current:base()}),
  'bad window day':checkCoverage({current:base(),window:{from:'2026-02-30',until:'2027-01-01'}}),
  'reversed window':checkCoverage({current:base(),window:{from:'2027-03-11',until:'2026-12-17'}}),
  'huge window':checkCoverage({current:base(),window:{from:'2000-01-01',until:'2030-01-01'}}),
  'bad plans':checkCoverage({current:base(),window,plans:['plus-week']}),
  'more pages':mutate(x=>{x.next_page='/v2/projects/proj1/entitlements?starting_after=z'}),
  'next_page absent':mutate(x=>{delete x.next_page}),
  'products not expanded':mutate(x=>{x.items[0].products=null}),
  'products paginated':mutate(x=>{x.items[0].products.next_page='/more'}),
  'state absent':mutate(x=>{delete x.items[1].state}),
  'product state odd':mutate(x=>{x.items[1].products.items[0].state='archived'}),
  'app absent':mutate(x=>{delete x.items[2].products.items[1].app_id}),
  'unknown field':mutate(x=>{x.items[0].granted_forever=true}),
  'unknown product field':mutate(x=>{x.items[0].products.items[0].bundle='x'}),
  'duplicate entitlement':mutate(x=>{x.items.push(structuredClone(x.items[0]))}),
  'not a list':checkCoverage({current:{items:[]},window}),
  'empty pages':checkCoverage({current:[],window}),
 }
 for(const [name,r] of Object.entries(cases)){
  assert.notEqual(r.verdict,'pass',name)
  assert.equal(r.verdict,'unverified',name+JSON.stringify(r.findings))
 }
})

test('pages: a correctly chained export passes, a broken chain is unverified',()=>{
 const items=clean()
 const page=(part,next)=>({object:'list',items:part,next_page:next,url:'/v2/projects/proj1/entitlements'})
 const chained=[page(items.slice(0,2),'/v2/projects/proj1/entitlements?starting_after='+items[1].id+'&limit=2'),page(items.slice(2),null)]
 assert.equal(run(chained).verdict,'pass')
 assert.equal(run([page(items.slice(0,2),'/v2/projects/proj1/entitlements?starting_after='+items[0].id),page(items.slice(2),null)]).verdict,'unverified')
 assert.equal(run([page(items.slice(0,2),null),page(items.slice(2),null)]).verdict,'unverified')
})

test('sanitized input only: keys, tokens and addresses fail and are never echoed',()=>{
 const secrets=['sk_'+'a1B2c3D4e5F6g7H8','Bearer '+'abc.def','appl_'+'AbCdEfGhIjKl','eyJ'+'hbGciOiJIUzI1NiJ9.e30.x','someone'+'@'+'example.com']
 for(const s of secrets){
  const x=list(clean());x.items[0].display_name=s
  const r=run(x)
  assert.equal(r.verdict,'fail');assert.deepEqual(codes(r),['unsanitized'])
  assert.equal(JSON.stringify(r).includes(s),false)
  const keyed=run({...list(clean()),[s]:{value:1}})
  assert.equal(keyed.verdict,'fail')
  assert.equal(JSON.stringify(keyed).includes(s),false)
 }
 const y=list(clean());y.items[0].products.items[0].api_key='x'
 assert.equal(run(y).verdict,'fail')
})

test('deterministic and read-only: identical reports, inputs untouched',()=>{
 const current=list([...clean(),ent('season',SEASONS.map(s=>product(s)))]),before=JSON.stringify(current)
 const a=JSON.stringify(run(current)),b=JSON.stringify(run(structuredClone(current)))
 assert.equal(a,b);assert.equal(JSON.stringify(current),before)
})

test('CLI: exit 0 only for PASS, 1 for FAIL, 2 for absent, unreadable or unknown evidence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'store-coverage-'))
 try{
  const file=(name,value)=>{const p=join(dir,name);writeFileSync(p,typeof value==='string'?value:JSON.stringify(value));return p}
  const good=file('good.json',list(clean())),shared=file('shared.json',list([ent('season',SEASONS.map(s=>product(s))),...clean(PLANS_LIST)]))
  const cli=(...args)=>spawnSync(process.execPath,['tools/store-coverage.mjs',...args],{encoding:'utf8',timeout:60000})
  const w=['--from',window.from,'--until',window.until]
  let r=cli('--current',good,...w);assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/store coverage: PASS/)
  r=cli('--current',shared,...w);assert.equal(r.status,1);assert.match(r.stdout,/FAIL shared-only/)
  r=cli('--current',good,...w,'--json');assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).verdict,'pass')
  for(const args of [[],w,['--current',good],['--current',join(dir,'missing.json'),...w],['--current',file('bad.json','{nope'),...w],['--current',good,'--bogus','1',...w],['--current']]){
   r=cli(...args);assert.equal(r.status,2,args.join(' ')+r.stdout+r.stderr);assert.match(r.stdout,/UNVERIFIED/)
  }
  const marker='someone'+'@'+'example.com'
  const broken=file('partial.json','{"broken":'+marker)
  for(const args of [['--current',broken,...w],['--current',good,'--from',marker,'--until',window.until],[marker],['--current',join(dir,marker),...w]]){
   const logs=[]
   assert.equal(main(args,line=>logs.push(line)),2)
   assert.ok(!logs.join('').includes(marker))
  }
  // The exported main() gives the same answer without a process.
  const lines=[];assert.equal(main(['--current',good,...w],l=>lines.push(l)),0);assert.equal(lines[0],'store coverage: PASS')
 }finally{rmSync(dir,{recursive:true,force:true})}
})
const PLANS_LIST=Object.keys(PLANS)

test('rights are not weakened: the proof uses the shipped rules, refunds still remove a pass, sandbox rows never count',()=>{
 const items=parsed(list(clean())),at=Date.parse('2027-03-11'),owned=new Set(SKUS)
 const s=worstSubscriber(items,owned,SEASONS[0],at)
 assert.deepEqual(rights(s,at),[...SKUS].sort())
 const sandbox=structuredClone(s);for(const rows of Object.values(sandbox.non_subscriptions))rows[0].is_sandbox=true
 for(const row of Object.values(sandbox.subscriptions))row.is_sandbox=true
 assert.deepEqual(rights(sandbox,at),[])
 assert.deepEqual(rights(worstSubscriber(items,owned,'',at,new Set([SEASONS[1]])),at),[...SKUS].filter(x=>x!==SEASONS[1]).sort())
 // A pass row dated outside its own season is still refused (passWindow), even with its own entitlement.
 const moved=structuredClone(s);moved.non_subscriptions[SEASONS[0]][0].purchase_date=new Date(Date.parse(SEASONS[1].slice(7))).toISOString()
 assert.equal(rights(moved,at).includes(SEASONS[0]),false)
 assert.equal(mayWear({...init(),owned:[]},1),false)
 void seasonSku;void DAY_MS
})
