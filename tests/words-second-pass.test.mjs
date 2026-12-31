// Second pass on the word games. In Nobody Said That a rare answer is worth the most, so an
// answer that belongs to a sister question must never be read as a misspelling of a rare one here.
import test from 'node:test'
import assert from 'node:assert/strict'
import {foldNobody,matchNobody,nobody,nobodyPanel,PROMPT_MS} from '../packages/game-core/nobody.ts'
import prompts from '../content/nobody/prompts.json' with {type:'json'}

const locales=['en','bs','hr','sr']
// Questions that ask for the same kind of thing and so share their wrong answers.
const kinds=[['countries','eu','africa','south_america'],['capitals','eu_capitals'],
 ['actor','actress','support_actor','support_actress','direction'],
 ['literature','peace','physics','chemistry','medicine','economics']]
const list=id=>prompts.find(p=>p.id===id)
const names=a=>[...locales.map(l=>a[l]),...a.aliases??[]]
const qid=(id,en)=>list(id).answers.find(a=>a.en===en).qid
const withoutInitials=name=>foldNobody(name.split(/\s+/u).filter(word=>!/^\p{L}\.?$/u.test(word)).join(' '))
const surname=name=>foldNobody(name.trim().split(/\s+/u).pop())

test('a real answer from a sister list is another answer, never a misspelling',()=>{
 // Iceland is not in the EU, Mandela and Churchill hold other prizes, Halle Berry is not a Best Actor.
 for(const [id,text] of [['eu','Iceland'],['eu','Republic of Iceland'],['economics','Mandela'],['peace','Черчил'],
   ['medicine','Eliot'],['actor','Berry'],['chemistry','George E. Smith']])assert.equal(matchNobody(id,text),null,id+': '+text)
 for(const [id,text,en] of [['countries','Iceland','Iceland'],['peace','Mandela','Nelson Mandela'],
   ['literature','Черчил','Winston Churchill'],['actress','Berry','Halle Berry']])
   assert.deepEqual(matchNobody(id,text),{qid:qid(id,en),corrected:false},id+': '+text)

 let checked=0,short=0
 for(const kind of kinds)for(const id of kind){
   const own=new Map(list(id).answers.map(a=>[a.qid,a]))
   for(const sister of kind)if(sister!==id)for(const a of list(sister).answers)for(const text of names(a)){
     checked++
     const m=matchNobody(id,text)
     if(!m||!m.corrected||m.qid===a.qid)continue
     // Only the listed answer's own name, without its initials or as a surname alone, survives a namesake next door.
     assert.ok(names(own.get(m.qid)).some(name=>withoutInitials(name)===foldNobody(text)||surname(name)===foldNobody(text)),
       `${id}: "${text}" from ${sister} was read as ${own.get(m.qid).en}`)
     short++
   }
 }
 assert.ok(checked>20000,'every sister name in all four languages')
 // Nine today: Robert Wilson, and the surnames Smit, Frank, Lorenc and Samuelson in their own lists.
 assert.ok(short<=20,'own short forms are the rare exception: '+short)
})

test('slips of the hand still reach the answer, 10,000 times',()=>{
 for(const [id,text,en] of [['south_america','Columbia','Colombia'],['eu','Irelnad','Ireland'],['countries','Frnace','France'],
   // A name from another kind of question stays a slip, and a name without its initial stays that person.
   ['economics','Hackman','James Heckman'],['direction','Hoover','Tom Hooper'],
   ['economics','Robert Wilson','Robert B. Wilson'],['economics','Роберт Вилсон','Robert B. Wilson'],
   // A surname alone, as Serbian and Bosnian write it, is still this list's own laureate.
   ['physics','Смит','George E. Smith'],['medicine','Смит','Hamilton Smith'],['economics','Smit','Vernon L. Smith'],
   ['physics','Frank','James Franck'],['medicine','Samuelson','Bengt I. Samuelsson']])
   assert.deepEqual(matchNobody(id,text),{qid:qid(id,en),corrected:true},id+': '+text)

 let seed=20261231
 const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
 const pick=items=>items[Math.floor(random()*items.length)]
 let slips=0,reached=0,other=0
 while(slips<10000){
   const p=pick(prompts),a=pick(p.answers),name=pick(names(a))
   const chars=[...name],spots=chars.map((c,i)=>foldNobody(c).length===1?i:-1).filter(i=>i>=0)
   if(foldNobody(name).length<6||spots.length<4)continue
   const i=pick(spots),how=Math.floor(random()*3)
   let typed
   if(how===0)typed=chars.filter((_,k)=>k!==i)                       // a letter left out
   else if(how===1){                                                 // two letters swapped
     if(!spots.includes(i+1)||foldNobody(chars[i])===foldNobody(chars[i+1]))continue
     typed=chars.with(i,chars[i+1]).with(i+1,chars[i])
   }else typed=[...chars.slice(0,i),chars[i],...chars.slice(i)]      // a letter typed twice
   if(foldNobody(typed.join(''))===foldNobody(name))continue
   slips++
   const m=matchNobody(p.id,typed.join(''))
   if(m?.qid===a.qid)reached++
   else if(m)other++
 }
 // Measured 9,965 before and after the sister rule; the rest have two answers one letter away.
 assert.ok(reached>=9900,'reached '+reached)
 assert.ok(other<=5,'read as another answer '+other)
})

test('an answer counts until the last millisecond and never with the bell',()=>{
 const round=nobody.generate(25,'easy','en','daily')
 const answers=round.ids.map((id,i)=>({id,text:nobodyPanel(round,i).picks[0].name,ms:1000}))
 const verified=(list,elapsedMs=list.reduce((sum,a)=>sum+a.ms,0))=>nobody.validate({round,moves:{answers:list},elapsedMs})
 assert.equal(verified(answers),true)
 assert.equal(verified(answers.with(0,{...answers[0],ms:PROMPT_MS-1})),true)
 assert.equal(verified(answers.with(0,{...answers[0],ms:PROMPT_MS})),false)
 assert.equal(verified(answers.with(0,{...answers[0],text:null,ms:PROMPT_MS})),true)
 assert.equal(verified(answers.with(0,{...answers[0],text:null,ms:PROMPT_MS+1})),false)
 assert.equal(verified(answers,4999),false)
 // The run of the clock test in the browser ends on these times: 19.9 s, time up, a miss then 17.9 s, a late miss.
 const edge=[answers[0],{...answers[1],ms:19900},{...answers[2],text:null,ms:20000},{...answers[3],ms:17900},{...answers[4],text:null,ms:18500}]
 assert.equal(verified(edge),true)
 assert.equal(nobody.score({round,moves:{answers:edge},elapsedMs:120000}),
   Math.round([0,1,3].reduce((sum,i)=>sum+100-nobodyPanel(round,i).picks[0].hands,0)/5))
})
