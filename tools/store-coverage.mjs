// Store coverage: an offline release check that every dated Season Pass and each Witlands Plus plan
// reaches the player through an entitlement of its own. Run it before a purchase can enter a store release.
//
// Why: rights() (packages/game-core/receipts.ts) learns what a player owns only from each v1 entitlement's
// single product_identifier. If two products share one entitlement and the player owns both, the store names
// one of them, and the other one silently disappears: an older pass, and every premium tier earned with it,
// or one of two overlapping Plus terms. Extra shared entitlements are fine as long as each product also has
// an entitlement to itself.
//
// Pure local: reads only the files named on the command line. No network, no store, no credentials,
// no environment variables, no writes. Node 24. Usage and verdicts: docs/store-coverage.md.
import {readFileSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {rights} from '../packages/game-core/receipts.ts'
import {passWindow} from '../packages/game-core/catalog.ts'
import {SEASON_MS,DAY_MS,seasonDates,seasonSku} from '../packages/game-core/seasons.ts'

export const SCHEMA='witlands.store-coverage.v1'
export const PLANS={'plus-month':'P1M','plus-year':'P1Y'}
export const MAX_SEASONS=160
const MAX_BYTES=8*1024*1024
// RevenueCat REST API v2 field names, from https://www.revenuecat.com/docs/api-v2/entitlement (read 2027-01-01).
// Any other field is unknown evidence: the check stays unverified until this list is reviewed.
const FIELDS={
 list:['object','items','next_page','url'],
 entitlement:['object','id','project_id','lookup_key','display_name','created_at','state','products'],
 product:['object','id','store_identifier','type','state','subscription','one_time','created_at','app_id','app','indicative_price','display_name'],
 subscription:['duration','grace_period_duration','trial_duration'],
 one_time:['is_consumable']
}
const TYPES=['subscription','one_time','consumable','non_consumable','non_renewing_subscription']
const STATES=['active','inactive']
// Sanitized means no keys, tokens or people. Matching input is refused and never echoed.
const SECRET_KEY=/secret|token|authori[sz]ation|api[_-]?key|password|passwd|credential|bearer|private[_-]?key|app_user_id|email/i
const SECRET_VALUE=/(?:^|[^A-Za-z0-9])(?:sk|rcb|strp|goog|appl|amzn|pk|rk)_[A-Za-z0-9]{8,}|Bearer\s|eyJ[A-Za-z0-9_-]{10,}\.|-----BEGIN|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/

const isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const DAY=/^\d{4}-\d{2}-\d{2}$/
function day(value){
 if(typeof value!=='string'||!DAY.test(value))return NaN
 const t=Date.parse(value)
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?t:NaN
}
const iso=ms=>new Date(ms).toISOString()

function finder(){
 const findings=[]
 const add=(level,code,message,extra={})=>findings.push({level,code,message,...extra})
 return {findings,add}
}

function scan(value,path,add,budget={nodes:0}){
 if(budget.nodes>500000)return
 if(++budget.nodes>500000){add('unverified','input-too-large',`${path}: too many values to scan`);return}
 if(typeof value==='string'){
  if(SECRET_VALUE.test(value))add('fail','unsanitized',`${path}: a value looks like a key, token or address; it was not printed`)
  return
 }
 if(Array.isArray(value)){value.forEach((v,i)=>scan(v,`${path}[${i}]`,add,budget));return}
 if(isObj(value))for(const [k,v] of Object.entries(value)){
  if(SECRET_KEY.test(k)||SECRET_VALUE.test(k)){
   add('fail','unsanitized',`${path}: a private field is not allowed in sanitized input`)
   continue
  }
  scan(v,`${path}.*`,add,budget)
 }
}

function unknownFields(obj,allowed,path,add){
 for(const k of Object.keys(obj))if(!allowed.includes(k))add('unverified','unknown-field',`${path}: unexpected field in export`)
}

// The identifier a v1 subscriber uses for this product. Google Play subscriptions created after
// February 2023 are stored as "<subscription_id>:<base_plan_id>"; the v1 Get Customer `subscriptions`
// key drops the suffix (https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields).
function v1Id(p){
 const id=p.store_identifier
 return p.type==='subscription'&&id.includes(':')?id.slice(0,id.indexOf(':')):id
}
const scoped=id=>!!passWindow(id)||Object.hasOwn(PLANS,id)

/** Reads one export: a v2 list object, or an array of its pages in order. */
export function readExport(input,label,add){
 const out=[]
 const pages=Array.isArray(input)?input:[input]
 if(!pages.length){add('unverified','empty-export',`${label}: no pages`);return out}
 pages.forEach((page,i)=>{
  const at=`${label}.pages[${i}]`
  if(!isObj(page)||page.object!=='list'||!Array.isArray(page.items)){add('unverified','not-a-list',`${at}: not a RevenueCat v2 list of entitlements`);return}
  unknownFields(page,FIELDS.list,at,add)
  if(i===pages.length-1){
   if(page.next_page!==null)add('unverified','incomplete-export',`${at}: next_page is ${page.next_page===undefined?'absent':'set'}, so entitlements may be missing`)
  }else{
   const last=page.items.at(-1)?.id
   if(typeof page.next_page!=='string'||typeof last!=='string'||!page.next_page.includes('starting_after='+encodeURIComponent(last)))
    add('unverified','page-chain',`${at}: next_page does not continue after this page's last entitlement`)
  }
  page.items.forEach((e,j)=>{const x=readEntitlement(e,`${at}.items[${j}]`,add);if(x)out.push(x)})
 })
 const ids=new Set(),keys=new Set()
 for(const e of out){
  if(ids.has(e.id)||keys.has(e.key))add('unverified','duplicate-entitlement',`${label}: entitlement "${e.key}" appears twice; the export may mix projects or pages`)
  ids.add(e.id);keys.add(e.key)
 }
 return out
}

function readEntitlement(e,at,add){
 if(!isObj(e)||e.object!=='entitlement'){add('unverified','not-an-entitlement',`${at}: not an entitlement`);return}
 unknownFields(e,FIELDS.entitlement,at,add)
 if(typeof e.id!=='string'||!e.id||typeof e.lookup_key!=='string'||!e.lookup_key){add('unverified','entitlement-id',`${at}: id or lookup_key missing`);return}
 const key=e.lookup_key.slice(0,80)
 if(!STATES.includes(e.state))add('unverified','state-unknown',`entitlement "${key}": state is ${JSON.stringify(e.state)??'absent'}`)
 const x={id:e.id,key,state:e.state,products:[],complete:true}
 if(!isObj(e.products)||e.products.object!=='list'||!Array.isArray(e.products.items)){
  add('unverified','products-not-expanded',`entitlement "${key}": products were not exported (list with expand=items.product)`)
  x.complete=false;return x
 }
 unknownFields(e.products,FIELDS.list,`${at}.products`,add)
 if(e.products.next_page!==null){add('unverified','incomplete-products',`entitlement "${key}": more attached products than exported`);x.complete=false}
 e.products.items.forEach((p,k)=>{const y=readProduct(p,`entitlement "${key}" product ${k}`,add);if(y)x.products.push(y)})
 return x
}

function readProduct(p,at,add){
 if(!isObj(p)||p.object!=='product'){add('unverified','not-a-product',`${at}: not a product`);return}
 unknownFields(p,FIELDS.product,at,add)
 if(typeof p.store_identifier!=='string'||!p.store_identifier){add('unverified','store-identifier',`${at}: store_identifier missing`);return}
 const name=p.store_identifier.slice(0,80)
 if(!TYPES.includes(p.type))add('unverified','type-unknown',`${name}: type is ${JSON.stringify(p.type)??'absent'}`)
 if(!STATES.includes(p.state))add('unverified','state-unknown',`${name}: state is ${JSON.stringify(p.state)??'absent'}`)
 if(typeof p.app_id!=='string'||!p.app_id)add('unverified','app-unknown',`${name}: app_id missing, so coverage per store cannot be checked`)
 if(isObj(p.subscription))unknownFields(p.subscription,FIELDS.subscription,`${name}.subscription`,add)
 if(isObj(p.one_time))unknownFields(p.one_time,FIELDS.one_time,`${name}.one_time`,add)
 const y={store_identifier:p.store_identifier,type:p.type,state:p.state,app:typeof p.app_id==='string'?p.app_id:'?',
  duration:isObj(p.subscription)?p.subscription.duration:undefined,consumable:isObj(p.one_time)?p.one_time.is_consumable:undefined}
 y.sku=v1Id(y)
 return y
}

// What a product must be for rights() to keep it: a pass is bought once and kept (v1 expires_date null),
// a plan is a subscription with the exact billing period the storefront card advertises.
function kindProblems(sku,p){
 if(passWindow(sku)){
  if(p.type==='non_consumable')return
  if(p.type==='one_time')return p.consumable===false?undefined:p.consumable===true?['fail','pass-type','is consumable']:['unverified','pass-type','one_time without is_consumable']
  if(TYPES.includes(p.type))return ['fail','pass-type',`is ${p.type}; a pass must be non-consumable so the entitlement never expires`]
  return
 }
 if(p.type!=='subscription')return TYPES.includes(p.type)?['fail','plan-type',`is ${p.type}, not a subscription`]:undefined
 if(p.duration===PLANS[sku])return
 return typeof p.duration==='string'?['fail','plan-period',`bills ${p.duration}, the card says ${PLANS[sku]}`]:['unverified','plan-period','subscription.duration absent']
}

/** Every season that overlaps [from, until). */
export function seasonsIn(from,until){
 const out=[]
 for(let s=seasonDates(from).start;s<until;s+=SEASON_MS)out.push(seasonSku(s))
 return out
}

function index(entitlements){
 // independent: active, fully exported, every attached product (any state) names one v1 identifier.
 const bySku=new Map()
 const at=sku=>bySku.get(sku)??bySku.set(sku,{apps:new Map(),products:[]}).get(sku)
 for(const e of entitlements){
  const ids=new Set(e.products.map(p=>p.sku))
  const independent=e.state==='active'&&e.complete&&ids.size===1
  for(const p of e.products){
   const s=at(p.sku)
   s.products.push({...p,entitlement:e.key})
   const app=s.apps.get(p.app)??s.apps.set(p.app,{independent:[],shared:[],inactive:[]}).get(p.app)
   if(e.state!=='active'||p.state!=='active')app.inactive.push(e.key)
   else if(independent)app.independent.push(e.key)
   else app.shared.push(e.key)
  }
 }
 return bySku
}

/** The v1 subscriber a player who owns `owned` could receive, with each entitlement naming the
 * attached product worst for `target`. Shape from https://www.revenuecat.com/reference/subscribers.
 * entitlements: parsed with readExport. Products outside the pass and plan scope count as owned too. */
export function worstSubscriber(entitlements,owned,target,now,refunded=new Set()){
 const planEnd=now+29*DAY_MS
 const recurring=new Set(entitlements.flatMap(e=>e.products).filter(p=>p.type==='subscription').map(p=>p.sku))
 const s={entitlements:{},subscriptions:{},non_subscriptions:{}}
 for(const sku of owned){
  const row={store_transaction_id:'synthetic-'+sku,is_sandbox:false,refunded_at:refunded.has(sku)?iso(now-DAY_MS):null}
  const window=passWindow(sku)
  if(Object.hasOwn(PLANS,sku)||recurring.has(sku)&&!window)s.subscriptions[sku]={...row,purchase_date:iso(now-DAY_MS),expires_date:iso(planEnd)}
  else s.non_subscriptions[sku]=[{...row,purchase_date:iso(window?window.start+3600000:now-DAY_MS)}]
 }
 for(const e of entitlements){
  if(e.state!=='active')continue
  const ids=[...new Set(e.products.filter(p=>p.state==='active'&&owned.has(p.sku)).map(p=>p.sku))].sort()
  if(!ids.length)continue
  const named=ids.find(id=>id!==target)??target
  s.entitlements[e.key]={product_identifier:named,expires_date:s.subscriptions[named]?iso(planEnd):null,
   grace_period_expires_date:null,purchase_date:iso(now-DAY_MS)}
 }
 return s
}

/**
 * current, previous: parsed RevenueCat v2 entitlement exports (list or pages); previous is optional.
 * window: {from,until} as YYYY-MM-DD, until exclusive. plans: which Plus plans this release sells.
 */
export function checkCoverage({current,previous,window,plans=Object.keys(PLANS)}={}){
 const {findings,add}=finder()
 const report={schema:SCHEMA,verdict:'unverified',window:null,required:[],coverage:[],proof:null,findings}
 if(current===undefined){add('unverified','export-absent','no current entitlement export was given');return finish(report)}
 scan(current,'current',add)
 if(previous!==undefined)scan(previous,'previous',add)
 if(findings.length)return finish(report)
 const from=day(window?.from),until=day(window?.until)
 if(!Number.isFinite(from)||!Number.isFinite(until)||from>=until){
  add('unverified','window',`the date window must be two real YYYY-MM-DD days, from before until`)
  return finish(report)
 }
 const seasons=seasonsIn(from,until)
 if(seasons.length>MAX_SEASONS){add('unverified','window',`${seasons.length} seasons is more than ${MAX_SEASONS}`);return finish(report)}
 report.window={from:window.from,until:window.until,seasons:seasons.length}
 if(!Array.isArray(plans)||plans.some(p=>!Object.hasOwn(PLANS,p))){add('unverified','plans',`plans must be a subset of ${Object.keys(PLANS).join(', ')}`);return finish(report)}

 const now=readExport(current,'current',add)
 const before=previous===undefined?[]:readExport(previous,'previous',add)
 const cur=index(now),old=index(before)

 // Near misses: products a player could buy that rights() would never recognise.
 for(const e of now)for(const p of e.products){
  if(p.state!=='active')continue
  const id=p.store_identifier
  if(!scoped(p.sku)&&/^(?:season|plus)/i.test(id)&&id!=='season')
   add('fail','unrecognised-identifier',`${id.slice(0,80)} in "${e.key}" looks like a pass or plan but is not one rights() recognises (dated season start or plus-month/plus-year)`,{sku:id.slice(0,80)})
  if(scoped(p.sku)&&id!==p.sku)
   add('unverified','play-base-plan',`${id.slice(0,80)}: RevenueCat documents that v1 subscriptions drop the base plan suffix, but not what an entitlement's product_identifier carries; confirm "${p.sku}" in a sandbox`,{sku:p.sku})
 }

 const required=new Set([...seasons,...plans])
 for(const map of [cur,old])for(const sku of map.keys())if(scoped(sku))required.add(sku)
 report.required=[...required].sort()

 for(const sku of report.required){
  const c=cur.get(sku),o=old.get(sku)
  const row={sku,kind:passWindow(sku)?'pass':'plan',apps:{}}
  const apps=new Set([...(c?.apps.keys()??[]),...(o?.apps.keys()??[])])
  if(!apps.size){
   add('fail','not-configured',`${sku}: no store product in the export${seasons.includes(sku)?' although its season is inside the window':''}`,{sku})
   row.apps['-']='absent'
  }
  for(const app of [...apps].sort()){
   const a=c?.apps.get(app),was=o?.apps.get(app)
   if(a?.independent.length){row.apps[app]='independent';continue}
   const state=a?.shared.length?'shared-only':a?.inactive.length?'inactive':'absent'
   row.apps[app]=state
   const lost=was?.independent.length?' It had its own entitlement in the previous export.':''
   add('fail',lost?'historical-loss':state==='shared-only'?'shared-only':'no-independent-entitlement',
    `${sku} (${app}): ${state==='shared-only'?`only in shared entitlement(s) ${a.shared.map(k=>'"'+k+'"').join(', ')}; a player who owns another product there loses this one`:state==='inactive'?'attached only where the entitlement or product is inactive':'not in this export'}.${lost}`,{sku,app})
  }
  for(const p of c?.products??[]){
   if(p.state!=='active')continue
   const bad=kindProblems(sku,p)
   if(bad)add(bad[0],bad[1],`${p.store_identifier.slice(0,80)} in "${p.entitlement}" ${bad[2]}`,{sku})
  }
  report.coverage.push(row)
 }

 // Exercise the real rights(): for every required product, a player who owns all of them, with every
 // shared entitlement naming some other product, must still be granted it. Then a refund of the oldest
 // pass must remove exactly that pass, and a restore years later must still return every pass.
 // The player owns every product in the export, so a shared entitlement can name any of them.
 const targets=report.required.filter(sku=>cur.has(sku))
 const owned=new Set([...targets,...now.filter(e=>e.state==='active').flatMap(e=>e.products.filter(p=>p.state==='active').map(p=>p.sku))])
 const passes=targets.filter(s=>passWindow(s))
 const at=Math.max(until,...passes.map(s=>passWindow(s).start+2*3600000))
 const proof={at:iso(at),missing:[],refund:null,restore:null}
 for(const target of targets){
  if(!rights(worstSubscriber(now,owned,target,at),at).includes(target))proof.missing.push(target)
 }
 proof.missing.sort()
 for(const sku of proof.missing){
  if(report.coverage.find(r=>r.sku===sku&&Object.values(r.apps).includes('independent')))
   add('fail','rights-proof',`${sku}: the check found an entitlement of its own, yet rights() did not grant it`,{sku})
 }
 if(passes.length){
  const oldest=passes[0],expect=targets.filter(s=>s!==oldest&&!proof.missing.includes(s)).sort()
  const got=rights(worstSubscriber(now,owned,'',at,new Set([oldest])),at)
  proof.refund={refunded:oldest,granted:got.includes(oldest)}
  if(got.includes(oldest))add('fail','refund-not-honoured',`rights() still granted ${oldest} after its refund`,{sku:oldest})
  // With target '' each shared entitlement names its first owned product, often the refunded oldest pass.
  const spill=expect.filter(s=>!got.includes(s))
  if(spill.length)add('fail','refund-overreach',`refunding ${oldest} also removed ${spill.join(', ')}`,{sku:oldest})
  const later=at+3*365*DAY_MS
  const kept=rights(worstSubscriber(now,new Set(passes),'',later),later)
  proof.restore={at:iso(later),kept:passes.filter(s=>kept.includes(s)).length,of:passes.length}
  const gone=passes.filter(s=>!kept.includes(s)&&!proof.missing.includes(s))
  if(gone.length)add('fail','restore-loss',`a restore three years later no longer grants ${gone.join(', ')}`)
 }
 report.proof=proof
 return finish(report)
}

const GAPS=['incomplete-export','page-chain','products-not-expanded','incomplete-products','not-a-list','not-an-entitlement','entitlement-id','not-a-product','store-identifier','empty-export','state-unknown','app-unknown','duplicate-entitlement']
const CURABLE=['not-configured','shared-only','no-independent-entitlement','historical-loss','rights-proof','refund-overreach','restore-loss']
function finish(report){
 if(report.findings.some(f=>GAPS.includes(f.code)))for(const f of report.findings)
  if(f.level==='fail'&&CURABLE.includes(f.code)){f.level='unverified';f.message+=' (the export is incomplete, so this may be missing data)'}
 const order={fail:0,unverified:1,info:2}
 report.findings.sort((a,b)=>order[a.level]-order[b.level]||a.code.localeCompare(b.code)||(a.sku??'').localeCompare(b.sku??'')||a.message.localeCompare(b.message))
 const seen=new Set()
 report.findings=report.findings.filter(f=>{const k=f.level+f.code+f.message;if(seen.has(k))return false;seen.add(k);return true})
 report.verdict=report.findings.some(f=>f.level==='fail')?'fail':report.findings.some(f=>f.level==='unverified')?'unverified':'pass'
 return report
}

function load(path,label){
 const size=statSync(path).size
 if(size>MAX_BYTES)throw Error(`${label} is larger than ${MAX_BYTES} bytes`)
 return JSON.parse(readFileSync(path,'utf8'))
}

export function parseArgs(argv){
 const a={plans:Object.keys(PLANS)}
 for(let i=0;i<argv.length;i++){
  const k=argv[i],v=argv[i+1]
  if(k==='--json'){a.json=true;continue}
  if(!['--current','--previous','--from','--until','--plans'].includes(k)||v===undefined||v.startsWith('--'))throw Error('unknown or incomplete argument')
  a[k.slice(2)]=k==='--plans'?(v==='none'?[]:v.split(',')):v
  i++
 }
 return a
}

export function main(argv=process.argv.slice(2),out=console.log){
 let report
 try{
  const a=parseArgs(argv)
  const current=a.current===undefined?undefined:load(a.current,'current')
  const previous=a.previous===undefined?undefined:load(a.previous,'previous')
  report=checkCoverage({current,previous,window:{from:a.from,until:a.until},plans:a.plans})
  if(a.json){out(JSON.stringify(report,null,1));return code(report)}
 }catch{
  // Parser and filesystem errors can quote private text from the export or file name.
  report=finish({schema:SCHEMA,verdict:'unverified',window:null,required:[],coverage:[],proof:null,
   findings:[{level:'unverified',code:'input-unreadable',message:'Check the arguments, file size and JSON syntax of the sanitized exports.'}]})
 }
 out(`store coverage: ${report.verdict.toUpperCase()}`)
 if(report.window)out(`window ${report.window.from} to ${report.window.until} (${report.window.seasons} seasons), ${report.required.length} products required`)
 for(const r of report.coverage)out(`  ${r.sku.padEnd(18)} ${Object.entries(r.apps).map(([k,v])=>k+':'+v).join(' ')}`)
 if(report.proof)out(`rights() proof at ${report.proof.at}: ${report.proof.missing.length} lost${report.proof.refund?`, refund of ${report.proof.refund.refunded} ${report.proof.refund.granted?'IGNORED':'honoured'}, restore kept ${report.proof.restore.kept}/${report.proof.restore.of} passes`:''}`)
 for(const f of report.findings)out(`${f.level.toUpperCase()} ${f.code}: ${f.message}`)
 if(report.verdict!=='pass')out('Only PASS clears a release. This check reads a sanitized export; it does not prove store behaviour.')
 return code(report)
}
const code=r=>r.verdict==='pass'?0:r.verdict==='fail'?1:2

if(import.meta.url===pathToFileURL(process.argv[1]??'').href)process.exitCode=main()
