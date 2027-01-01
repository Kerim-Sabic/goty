import assert from 'node:assert/strict'
import test from 'node:test'
import {almanac,almanacCards,createAlmanac} from '../packages/game-core/almanac.ts'
import {dailySeed,rng,utcDate,seedFor} from '../packages/game-core/common.ts'
import {nobody} from '../packages/game-core/nobody.ts'

const dates=Array.from({length:1826},(_,i)=>utcDate(Date.UTC(2027,0,1+i)))
const byId=new Map(almanacCards.map(c=>[c.id,c]))
const tiers=['easy','medium','hard']
const rounded=x=>Math.round(x*100)/100
const pct=(n,d)=>d?rounded(100*n/d):null
const rows=dates.map(almanac)

// Same slot rule as daily-exposure, kept local to avoid importing other games.
function measure(days){
 const last=new Map(),counts=new Map(),sets=new Set(),orders=new Set()
 let repeats=0,any=0,all=0,longest=0,lastDiscovery=0
 for(const [day,row] of days.entries()){
   const hits=row.filter(x=>day-last.get(x)<=7).length
   repeats+=hits
   if(hits)any++
   if(hits===row.length)all++
   for(const x of row){
     if(!last.has(x))lastDiscovery=day+1
     longest=Math.max(longest,day-(last.get(x)??-1)-1)
     last.set(x,day)
     counts.set(x,(counts.get(x)??0)+1)
   }
   sets.add([...row].sort().join('|'))
   orders.add(row.join('|'))
 }
 for(const d of last.values())longest=Math.max(longest,days.length-1-d)
 const values=[...counts.values()]
 return {unique:counts.size,slots:days.length*5,sets:sets.size,orders:orders.size,repeats,pct:pct(repeats,days.length*5),
   any,all,longest,lastDiscovery,frequency:[Math.min(...values),Math.max(...values)]}
}

// Membership counts weight a long answer list more heavily. Also measure
// the average fraction shared per prompt to give small lists equal weight.
function audit(days,catalog){
 const map=new Map(catalog.map(c=>[c.id,c]))
 const families=days.map(row=>row.map(id=>map.get(id).family))
 const questions=measure(days),family=measure(families)
 const qids=c=>c.answers.map(a=>a.qid)
 const last=new Map(),lastId=new Map(),exposed=new Set()
 const mix={},loads={},position=[0,0,0,0,0]
 let shared=0,memberships=0,cross=0,novel=0,common=0,adjacent=0,sibling=0,sameDay=0
 let slotFraction=0,crossFraction=0,geoDays=0
 const lags=Array(29).fill(0),cold=[]
 for(const [i,row] of days.entries()){
   const panel=row.map(id=>map.get(id))
   const pool=new Set(),today=new Set(),prior=new Set(families.slice(Math.max(0,i-7),i).flat())
   if(panel.filter(c=>c.topic==='geography').length>2)geoDays++
   for(const [j,c] of panel.entries()){
     mix[c.topic]=(mix[c.topic]??0)+1
     loads[c.tier]=(loads[c.tier]??0)+1
     if(c.tier==='hard')position[j]++
     if(today.has(c.family))sameDay++
     today.add(c.family)
     const age=i-lastId.get(c.id)
     if(age>0&&age<=28)lags[age]++
     const ids=qids(c)
     let known=0
     for(const q of ids){
       if(pool.has(q))common++
       pool.add(q)
       if(i-last.get(q)<=7)known++
       if(i-last.get(q)===1)adjacent++
     }
     memberships+=ids.length
     shared+=known
     slotFraction+=known/ids.length
     if(!(age<=7)){
       novel++
       if(known)cross++
       crossFraction+=known/ids.length
       if(prior.has(c.family))sibling++
     }
   }
   for(const q of pool){last.set(q,i);exposed.add(q)}
   for(const id of row)lastId.set(id,i)
   if(i>=29)cold.push(new Set(days.slice(i-29,i+1).flat()).size)
 }
 const streak=new Map(),runs={}
 for(const familyRow of families){
   for(const f of streak.keys())if(!familyRow.includes(f))streak.delete(f)
   for(const f of new Set(familyRow)){
     const n=(streak.get(f)??0)+1
     streak.set(f,n);runs[f]=Math.max(n,runs[f]??0)
   }
 }
 const echoes=Array.from({length:28},(_,k)=>days.reduce((s,row,i)=>
   s+Number(row.filter(x=>days[i-1-k]?.includes(x)).length>=4),0))
 return {unique:questions.unique,complete:questions.lastDiscovery,sets:questions.sets,orders:questions.orders,
   repeats:questions.repeats,rate:questions.pct,all:questions.all,any:questions.any,
   drought:questions.longest,frequency:questions.frequency,first30:measure(days.slice(0,30)).repeats,
   rolling30:[Math.min(...cold),Math.max(...cold),cold.filter(n=>n===catalog.length).length],
   family:[family.unique,family.repeats,family.pct,sameDay],
   qids:[exposed.size,shared,memberships,pct(shared,memberships),pct(slotFraction,questions.slots),common,adjacent],
   fresh:[novel,sibling,cross,pct(crossFraction,novel)],geoDays,mix,loads,position,runs,
   lags:lags.slice(1,13),peakEcho:Math.max(...echoes),peakLag:echoes.indexOf(Math.max(...echoes))+1}
}

test('calendar validity, immutable outputs, arbitrary cold lookup and catalog order independence',()=>{
 assert.equal(dates.length,1826)
 assert.equal(dates[424],'2028-02-29')
 assert.strictEqual(almanac(dates[424]),almanac(dates[424]))
 assert.notStrictEqual(almanac(dates[424]),almanac(dates[425]))
 for(const day of ['2026-12-31','2032-01-01','2027-02-29','2028-02-30','2028-2-29','2027-01-01T00:00:00Z',null,0])
   assert.throws(()=>almanac(day),RangeError)
 assert.ok(Object.isFrozen(almanacCards)&&almanacCards.every(c=>Object.isFrozen(c)&&Object.isFrozen(c.answers)&&c.answers.every(Object.isFrozen)))
 assert.throws(()=>rows[0].reverse(),TypeError)
 const cold=createAlmanac([...almanacCards].reverse())
 const random=rng(381)
 for(const index of [1825,424,47,48,0,...Array.from({length:60},()=>Math.floor(random()*dates.length))]){
   assert.deepEqual(cold(dates[index]),rows[index])
   assert.deepEqual(almanac(dates[index]),rows[index])
 }
})

test('all 1,826 dates have five distinct ids, no sibling or QID conflicts, and a balanced opening',()=>{
 assert.equal(byId.size,37)
 assert.deepEqual(tiers.map(t=>almanacCards.filter(c=>c.tier===t).length),[12,13,12])
 for(const [i,row] of rows.entries()){
   assert.ok(Object.isFrozen(row))
   const cards=row.map(id=>byId.get(id))
   assert.equal(row.length,5)
   assert.equal(new Set(row).size,5)
   assert.deepEqual(tiers.map(t=>cards.filter(c=>c.tier===t).length),[2,2,1])
   assert.notEqual(cards[0].tier,'hard')
   assert.equal(new Set(cards.map(c=>c.family)).size,5)
   for(const c of cards)assert.ok(cards.filter(d=>c.topic===d.topic).length<=2)
   for(const [a,b] of [['eu','eu_capitals'],['states','state_capitals']])assert.ok(!row.includes(a)||!row.includes(b))
   const answers=cards.flatMap(c=>c.answers.map(a=>a.qid))
   assert.equal(new Set(answers).size,answers.length,dates[i])
   assert.ok(!row.some(x=>rows[i-1]?.includes(x)))
 }
})

test('prior-week exposure versus unchanged legacy medium Daily',()=>{
 const old=dates.map(day=>nobody.generate(dailySeed('nobody',day),'medium','en','daily').ids)
 const base=audit(old,almanacCards),candidate=audit(rows,almanacCards)
 console.log('legacy',JSON.stringify(base))
 console.log('candidate',JSON.stringify(candidate))
 assert.deepEqual([base.unique,base.repeats],[25,7214])
 assert.deepEqual([candidate.unique,candidate.repeats,candidate.sets,candidate.orders],[37,4344,1699,1822])
 assert.equal(candidate.qids[5],0)
 assert.equal(candidate.geoDays,0)
 // Family recurrence remains high. Pin it independently of within-day conflicts.
 assert.equal(candidate.family[3],0)
 assert.equal(Math.max(...Object.values(candidate.runs)),6)
 assert.deepEqual(candidate.family.slice(0,2),[13,8522])
 assert.ok(candidate.peakEcho<15)
 assert.ok(candidate.position.slice(1).every(n=>n>=400&&n<500))
 assert.deepEqual(candidate.rolling30,[36,37,1784])
 assert.equal(seedFor(...rows.map(row=>row.join(','))),1771520984)
 assert.ok(candidate.qids[4]<base.qids[4])
 assert.ok(candidate.drought<=35&&candidate.lags[1]<=3)
 assert.ok(candidate.all<base.all/10)
})

// Capacity fixtures only. No question text, names, marks or production cards.
function extra(perTier){
 return tiers.flatMap((tier,k)=>Array.from({length:perTier[k]},(_,i)=>{
   const id='fixture-'+tier+'-'+i
   return {id,tier,topic:'fixture-'+i%4,family:id,answers:[{qid:id}]}
 }))
}

test('expanded editions use new ids, cannot mutate or perturb base, and report capacity sensitivity',()=>{
 const snapshot=rows.map(row=>[...row])
 for(const config of [[4,3,0],[8,7,0],[16,15,2],[28,27,8]]){
   const additions=extra(config),catalog=[...almanacCards,...additions]
   const select=createAlmanac(catalog)
   const days=dates.map(select),m=audit(days,catalog)
   console.log('capacity',catalog.length,m.unique,m.rate,m.complete,m.rolling30,m.drought,m.peakEcho)
   assert.equal(m.unique,catalog.length)
   assert.equal(m.family[3]+m.qids[5]+m.geoDays+m.lags[0],0)
   assert.ok(m.rate<(catalog.length>=52?10:25))
   const before=days[0]
   additions[0].id='changed'
   additions[0].answers[0].qid='changed'
   assert.deepEqual(select(dates[0]),before)
 }
 assert.deepEqual(dates.map(almanac),snapshot)
})

test('overlap guard reads additional answer ids, independently of family labels',()=>{
 const original=byId.get('countries')
 const [other]=extra([0,1,0])
 other.answers=[...original.answers]
 const select=createAlmanac([...almanacCards,other])
 const days=dates.map(select)
 assert.ok(days.some(row=>row.includes(other.id)))
 assert.equal(audit(days,[...almanacCards,other]).qids[5],0)
})

test('bounded cache on repeated cold reads',{skip:!global.gc},()=>{
 const select=createAlmanac(almanacCards)
 const heap=()=>{global.gc();return process.memoryUsage().heapUsed}
 const random=rng(381)
 for(let i=0;i<dates.length;i+=48)select(dates[i])
 const before=heap()
 for(let i=0;i<300;i++){
   const day=Math.floor(random()*dates.length)
   assert.deepEqual(select(dates[day]),rows[day])
 }
 const growth=heap()-before
 console.log('post-GC heap change (bytes)',growth)
 // Smoke check for large retained batches. Exact heap deltas vary across Node builds.
 assert.ok(growth<4*1024*1024)
})

test('reject ambiguous or incompatible editions',()=>{
 assert.throws(()=>createAlmanac([...almanacCards,almanacCards[0]]),RangeError)
 assert.throws(()=>createAlmanac([]),RangeError)
 for(const patch of [{answers:[]},{answers:[{qid:'x'},{qid:'x'}]},{topic:''},{tier:'unknown'},{family:''}]){
   assert.throws(()=>createAlmanac([{...almanacCards[0],...patch},...almanacCards.slice(1)]),RangeError)
 }
 const impossible=createAlmanac(almanacCards.map(c=>({...c,family:'one'})))
 assert.throws(()=>impossible(dates[0]),RangeError)
})
