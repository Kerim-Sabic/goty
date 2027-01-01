import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import second from '../content/nobody/almanac/next/roster.json' with {type:'json'}
import roster from '../content/nobody/almanac/third/roster.json' with {type:'json'}
import active from '../content/nobody/almanac/cards.json' with {type:'json'}
import {almanacCards,createAlmanac} from '../packages/game-core/almanac.ts'
import {almanacQuestions,foldNobody,matchNobody,MAX_ANSWER} from '../packages/game-core/nobody.ts'
import {utcDate,seedFor} from '../packages/game-core/common.ts'

const base=[...almanacCards,...active]
const fifty=[...base,...second]
const locales=['en','bs','hr','sr']
// A separate module instance tests exact-card matching, without touching the
// installed bank, scheduling these cards in v1 or supplying dummy priors.
async function isolatedMatcher(){
 const fixture=new URL('../packages/game-core/nobody.ts?third-test',import.meta.url).href
 const bank=new URL('../content/nobody/almanac/cards.json',import.meta.url).href
 const hook=registerHooks({
  resolve(s,context,next){
   const result=next(s,context)
   return context.parentURL===fixture&&result.url===bank?{...result,url:bank+'?third-test'}:result
  },
  load(url,context,next){
   return url===bank+'?third-test'
    ?{format:'json',shortCircuit:true,source:JSON.stringify([...active,...second,...roster])}
    :next(url,context)
  }
 })
 try{return (await import(fixture)).matchNobody}finally{hook.deregister()}
}
const lookup=await isolatedMatcher()
const reviewed={
 opera_voices:"30903 Soprano|186506 Mezzo-soprano|37137 Contralto|223166 Countertenor|27914 Tenor|31687 Baritone|27911 Bass",
 living_bears:"33602 Giant panda|144923 Sun bear|145016 Sloth bear|137641 Spectacled bear|122783 American black bear|36341 Brown bear|33609 Polar bear|124410 Asian black bear",
 china_tea:"484083 Green tea|824529 Yellow tea|2542583 Dark tea|238306 White tea|231587 Oolong|203415 Black tea",
 capital_sins:"735766 Pride|12819497 Greed|188739 Envy|79871 Wrath|6498477 Lust|181022 Gluttony|7541428 Sloth",
 sea_turtles:"120043 Leatherback|192095 Loggerhead|199458 Green sea turtle|203538 Hawksbill|301089 Kemp’s ridley|282385 Olive ridley|372997 Flatback",
 osi_layers:"192727 Physical|194134 Data link|208074 Network|209372 Transport|216292 Session|215121 Presentation|189768 Application"
}
const fields=(row,keys)=>assert.deepEqual(Object.keys(row).sort(),[...keys].sort())
test('complete dormant sets with independent families and exact identities',()=>{
 const all=[...fifty,...roster]
 assert.equal(new Set(all.map(c=>c.id)).size,56)
 const families=new Set(fifty.map(c=>c.family))
 const qids=new Set(fifty.flatMap(c=>c.answers.map(a=>a.qid)))
 assert.deepEqual(roster.map(c=>c.id).sort(),Object.keys(reviewed).sort())
 for(const c of roster){
  fields(c,['id','tier','topic','family','question','sources','answers'])
  assert.ok(c.topic&&c.family&&!families.has(c.family))
  families.add(c.family)
  assert.equal(c.tier,({osi_layers:'hard',sea_turtles:'medium'})[c.id]??'easy')
  assert.ok(c.sources.length&&c.sources.every(url=>new URL(url).protocol==='https:'))
  assert.deepEqual(c.answers.map(a=>a.qid+' '+a.en),reviewed[c.id].split('|').map(s=>'Q'+s))
  fields(c.question,locales)
  for(const row of [c.question,...c.answers])for(const l of locales){
   const s=row[l]
   assert.ok(s.trim()===s&&s.length>0&&s.length<=64,s)
   assert.match(s,l==='sr'?/^[\p{Script=Cyrillic} .?]+$/u:/^[\p{Script=Latin} .?’-]+$/u)
  }
  for(const a of c.answers){
   fields(a,['qid',...locales,...(a.aliases?['aliases']:[])])
   assert.ok(!qids.has(a.qid),a.qid)
   qids.add(a.qid)
   assert.equal(matchNobody(c.id,a.en),null)
  }
 }
})

test('the exact matcher resolves each name and alias across scripts without collisions',()=>{
 for(const c of roster)for(const a of c.answers){
  const names=locales.map(l=>a[l])
  const keys=new Set(names.map(foldNobody))
  for(const term of a.aliases??[]){
   assert.ok(!keys.has(foldNobody(term)),term)
   keys.add(foldNobody(term))
  }
  for(const term of [...names,...a.aliases??[]]){
   assert.ok(term.trim()===term&&foldNobody(term)&&term.length<=MAX_ANSWER)
   for(const l of locales)for(const input of [term,term.toUpperCase(),foldNobody(term)]){
    assert.deepEqual(lookup(c.id,input,l),{qid:a.qid,corrected:false},input)
   }
  }
 }
})

test('no folded key identifies two answers within or across new prompts',()=>{
 for(const c of roster){
  const owners=new Map()
  for(const a of c.answers)for(const s of [...locales.map(l=>a[l]),...a.aliases??[]]){
   assert.equal(s,s.normalize('NFC'))
   const k=foldNobody(s)
   assert.equal(owners.get(k)??a.qid,a.qid,k)
   owners.set(k,a.qid)
   for(const other of roster)if(other!==c)for(const l of locales){
    assert.equal(lookup(other.id,s,l),null,s)
   }
  }
 }
})

test('near misses, incomplete names and other traditions stay out',()=>{
 for(const [id,misses] of Object.entries({
  opera_voices:['bass-baritone','bas-bariton','coloratura','фалсет','soprano and tenor','tenro','choir'],
  living_bears:['black bear','crni medvjed','црни медвед','red panda','koala','cave bear','bear','Ursus'],
  china_tea:['red','red tea','crveni čaj','црвени чај','jasmine','mint','herbal tea','rooibos','tea'],
  capital_sins:['sin','despair','ubistvo','љубомора','anger and greed','vanity','wrathful'],
  sea_turtles:['ridley','ridley turtle','Lepidochelys','želva','корњача','green','snapping turtle','terrapin','hawksbil'],
  osi_layers:['OSI','Internet','TCP','IP','модел','layer 1','layer','Ethernet','link']
 }))for(const term of misses)for(const l of locales)assert.equal(lookup(id,term,l),null,term)
})

const days=Array.from({length:1826},(_,i)=>utcDate(Date.UTC(2027,0,1+i)))
function audit(cards){
 const byId=new Map(cards.map(c=>[c.id,c]))
 const select=createAlmanac(cards)
 const rows=days.map(select)
 const counts=new Map(),last=new Map(),families=new Map(),qids=new Map()
 const hits={easy:0,medium:0,hard:0}
 let familyHits=0,eligible=0,shared=0,full=0,firstFull=0
 for(const [d,row] of rows.entries()){
  const panel=row.map(id=>byId.get(id))
  assert.equal(new Set(row).size,5)
  assert.equal(new Set(panel.map(c=>c.family)).size,5)
  assert.deepEqual(panel.map(c=>c.tier).sort(),['easy','easy','hard','medium','medium'])
  const today=new Set()
  for(const c of panel){
   counts.set(c.id,(counts.get(c.id)??0)+1)
   if(d-last.get(c.id)<=7)hits[c.tier]++
   if(d-families.get(c.family)<=7)familyHits++
   for(const a of c.answers){
    assert.ok(!today.has(a.qid))
    today.add(a.qid)
    eligible++
    if(d-qids.get(a.qid)<=7)shared++
   }
  }
  for(const c of panel){last.set(c.id,d);families.set(c.family,d)}
  for(const qid of today)qids.set(qid,d)
  if(last.size===cards.length){
   if(!firstFull)firstFull=d+1
   if(d>=29&&Math.min(...last.values())>d-30)full++
  }
 }
 assert.equal(counts.size,cards.length)
 return {hash:seedFor(...rows.map(row=>row.join(','))),hits,familyHits,eligible,shared,firstFull,full,
  uses:roster.map(c=>counts.get(c.id)??0)}
}

test('five-year counterfactual is isolated from the stamped edition',()=>{
 const before=audit(base),after=audit(fifty),third=audit([...fifty,...roster])
 const repeats=x=>x.hits.easy+x.hits.medium+x.hits.hard
 const marginal=roster.map(c=>{
  const one=audit([...fifty,c])
  return [c.id,repeats(one)-repeats(after),one.familyHits-after.familyHits]
 })
 console.log(JSON.stringify({before,after,third,marginal}))
 assert.equal(before.hash,2911837580)
 assert.equal(seedFor(...days.map(day=>almanacQuestions(day).join(','))),before.hash)
 assert.deepEqual(before.hits,{easy:787,medium:982,hard:98})
 assert.equal(after.hash,2728761470)
 assert.equal(days.at(-1),"2031-12-31")
 assert.deepEqual(after.hits,{easy:452,medium:218,hard:83})
 assert.deepEqual([after.familyHits,after.shared,after.eligible,after.firstFull,after.full],[5771,70524,491508,17,1797])
 assert.deepEqual(third,{hash:3124068338,hits:{easy:213,medium:186,hard:69},familyHits:4994,
  eligible:433632,shared:41667,firstFull:16,full:1779,uses:[188,189,189,187,201,163]})
 assert.deepEqual(marginal.map(([,prompt,family])=>[prompt,family]),
  [[-161,-189],[-136,-173],[-145,-189],[-152,-195],[-24,-136],[4,-105]])
 assert.ok(marginal.every(([, ,familyDelta])=>familyDelta<0))
 assert.ok(repeats(third)<repeats(after))
 assert.ok(third.hits.easy<after.hits.easy)
 assert.ok(third.familyHits<after.familyHits)
 assert.ok(third.shared/third.eligible<after.shared/after.eligible)
 assert.ok(after.familyHits<before.familyHits)
 assert.ok(after.shared/after.eligible<before.shared/before.eligible)
})
