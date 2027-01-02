import assert from 'node:assert/strict'
import test from 'node:test'
import {startFriend} from '../packages/game-core/nobodyFriend.ts'
import {nobody,nobodyPanel,nobodyResult,matchNobody,PROMPT_MS} from '../packages/game-core/nobody.ts'
import {resolveNobody} from '../packages/game-core/nobodyForms.ts'
import {dealDiscovery,discovery,weighTries} from '../packages/game-core/rare.ts'
import {sessionPanel,sessionResult} from '../packages/game-core/answerSession.ts'
import {DIVE,FIRST_DIVE} from '../packages/game-core/fieldVariant.ts'

const locales=['en','bs','hr','sr']
function finish(round,text){
  const {seed,locale,difficulty,mode}=round
  const ticket={id:'nobody',seed,locale,difficulty,mode,day:undefined,variant:undefined}
  const moves={answers:[{id:round.ids[0],text,ms:900}]}
  const input={round,ticket,moves,elapsedMs:1200}
  assert.ok(nobody.validate(input))
  return {...input,score:nobody.score(input),plot:undefined,plotBest:false,
    newCards:1,priorCollections:[0,4],scoutMap:'Practice'}
}
const round=nobody.generate(0,'easy','en','endless')
const local=finish(round,'France')
const serial=value=>JSON.parse(JSON.stringify(value))

test('reject passes, mismatched settlement, invalid replay and nonlocal contexts',()=>{
  const reject=r=>assert.equal(startFriend(r,11),undefined)
  for(const r of [null,{},finish(round,null),{...local,score:local.score+1},{...local,elapsedMs:899},
    {...local,plot:0},{...local,plotBest:true},{...local,captured:true}])reject(r)
  for(const seed of [null,NaN,Infinity,.5,'0',Number.MAX_SAFE_INTEGER+1])assert.equal(startFriend(local,seed),undefined)
  for(const patch of [{id:'line'},{seed:1},{locale:'sr'},{mode:'daily'},{mode:'duel'},{mode:'war'},
    {difficulty:'hard'},{variant:'four'},{target:0},{hex:0},{key:''},{duel:'test'},{kind:'endless'},
    {issuedAt:0},{expiresAt:0},{challenge:true},{archive:true},{visit:true},{day:'2027-01-01'},
    {incompatible:true},{snapshot:{}},{scaleRev:'sight-1'}])reject({...local,ticket:{...local.ticket,...patch}})
  for(const patch of [{ids:[]},{ids:['months']},{ids:['countries','countries']},{version:'wrong'},
    {mode:'daily'},{locale:'bs'},{day:123},{snapshot:{}},{seed:1}])reject({...local,round:{...round,...patch}})
  const answer=local.moves.answers[0]
  for(const answers of [[],[answer,answer],[null],...[{ms:-1},{ms:PROMPT_MS},{id:'other'},{text:'Korea'},
    {text:'France\n'},{text:'invalid personal draft'},{text:123}].map(p=>[{...answer,...p}])])
    reject({...local,elapsedMs:PROMPT_MS,moves:{answers}})
  for(const level of ['medium','hard']){
    const r=nobody.generate(5,level,'en','endless')
    reject(finish(r,nobodyPanel(r,0).picks[0].name))
  }
  const day={...local,ticket:{...local.ticket,variant:'day'}}
  assert.deepEqual(serial(startFriend(day,0)),serial(startFriend(local,0)))
  assert.ok(startFriend(day,0))
})

test('canonical typo, multilingual alias and confirmed form only, no echo or hidden guess metadata',()=>{
  assert.ok(matchNobody('countries','Frnace').corrected)
  for(const [text,canonical] of [['Frnace','France'],['Hrvatska','Croatia'],['frAncE','France']]){
    const result=finish(round,text)
    const first=startFriend(result,91)
    assert.equal(first.original,canonical)
    const turn=first.choose(0)
    for(const view of [first,turn,turn.guess,turn.reveal(0)])assert.ok(!JSON.stringify(view).includes(text))
    assert.deepEqual(Reflect.ownKeys(turn.guess).sort(),['names','question'])
    assert.deepEqual(Reflect.ownKeys(turn.guess.names),['0','1','length'])
    assert.equal(Object.getPrototypeOf(turn.guess),Object.prototype)
    assert.ok(Object.isFrozen(turn.guess)&&Object.isFrozen(turn.guess.names))
  }
  const r=nobody.generate(4,'easy','en','endless')
  const form=resolveNobody(r.ids[0],'the knives','en')
  assert.equal(form.kind,'form')
  const confirmed=finish(r,form.options[0].name)
  assert.equal(startFriend(confirmed,15).original,'Knife')
  assert.equal(startFriend({...confirmed,moves:{answers:[{...confirmed.moves.answers[0],text:'the knives'}]}},15),undefined)
})

test('safe indices, independent private seed and repeatable replay',()=>{
  const a=startFriend(local,0),turn=a.choose(0)
  for(const i of [-1,1.5,NaN,'0',null,undefined,Infinity]){
    assert.equal(a.choose(i),undefined)
    assert.equal(turn.reveal(i),undefined)
  }
  assert.equal(a.choose(a.alternatives.length),undefined)
  assert.equal(turn.reveal(2),undefined)
  assert.throws(()=>{turn.guess.names[0]='changed'})
  assert.throws(()=>{a.alternatives.push('changed')})
  const sides=new Set()
  for(let seed=0;seed<32;seed++){
    const b=startFriend(local,seed)
    sides.add(b.choose(b.alternatives.indexOf(a.alternatives[0])).reveal(0).original)
  }
  assert.equal(sides.size,2)
  assert.deepEqual(turn.reveal(0),startFriend(serial(local),0).choose(0).reveal(0))
})

for(const locale of locales)test(locale+' all local prompts, every original, foil, tie and friend choice',()=>{
  const ids=new Set(),counts=[0,0,0],lengths=[]
  let nearestBound=0,groupBound=0
  let pairs=0,near=0,ties=0,maxGap=0,firstLeft=0,moreCommon=0,over20=0
  for(let seed=0;seed<12;seed++){
    const r=nobody.generate(seed,'easy',locale,'endless')
    ids.add(r.ids[0])
    const {picks,question}=nobodyPanel(r,0)
    const byName=new Map(picks.map(p=>[p.name,p]))
    assert.equal(byName.size,picks.length)
    // Independent minimax bound for contiguous 3–5 answer groups.
    const limit=[0]
    for(let end=1;end<=picks.length;end++){
      const groupCosts=[3,4,5].filter(size=>size<=end).map(size=>
        Math.max(limit[end-size],picks[end-1].hands-picks[end-size].hands))
      limit.push(Math.min(...groupCosts))
    }
    groupBound=Math.max(groupBound,limit.at(-1))
    const owners=new Map()
    for(const p of picks){
      const result=finish(r,p.name),old=structuredClone(result)
      const a=startFriend(result,903+seed)
      assert.equal(a.locale,locale)
      assert.equal(a.question,question)
      assert.equal(a.original,p.name)
      assert.equal(result.score,100-p.hands)
      // Even a non-reciprocal picker would have to include a second foil.
      const second=picks.filter(q=>q!==p).map(q=>Math.abs(q.hands-p.hands)).sort((a,b)=>a-b)[1]
      nearestBound=Math.max(nearestBound,second)
      lengths.push([...p.name].length)
      assert.ok(a.alternatives.length>=2&&a.alternatives.length<=4)
      counts[a.alternatives.length-2]++
      assert.equal(new Set([p.name,...a.alternatives]).size,a.alternatives.length+1)
      assert.deepEqual(result,old)
      owners.set(p.name,a)
    }
    for(const [name,a] of owners){
      for(const [i,alt] of a.alternatives.entries()){
        const turn=a.choose(i),other=owners.get(alt)
        const reverse=other.choose(other.alternatives.indexOf(name))
        assert.deepEqual(turn.guess,reverse.guess)
        assert.equal(turn.guess.question,question)
        const {names}=turn.guess
        assert.deepEqual([...names].sort(),[name,alt].sort())
        const hands=names.map(n=>byName.get(n).hands)
        const original=names.indexOf(name)
        assert.equal(reverse.reveal(0).original,1-original)
        for(const chosen of [0,1])
          assert.deepEqual(turn.reveal(chosen),{question,names,hands,original,chosen})
        const gap=Math.abs(hands[0]-hands[1])
        maxGap=Math.max(maxGap,gap)
        pairs++
        if(i===0&&original===0)firstLeft++
        if(gap<=5)near++
        if(gap>20)over20++
        if(!gap)ties++
        moreCommon+=gap===0 ? .5 : Number(hands[original]>hands[1-original])
      }
    }
  }
  assert.equal(ids.size,12)
  assert.equal(lengths.length,838)
  assert.equal(moreCommon,pairs/2)
  assert.ok(ties>0)
  assert.equal(maxGap,groupBound)
  assert.ok(near/pairs>.94)
  assert.ok(firstLeft>lengths.length*.45&&firstLeft<lengths.length*.55)
  assert.deepEqual([Math.min(...lengths),Math.max(...lengths)],{en:[2,32],bs:[3,35],hr:[3,35],sr:[2,34]}[locale])
  console.log({locale,nearestBound,groupBound,counts,pairs,near,ties,maxGap,over20,firstLeft,min:Math.min(...lengths),max:Math.max(...lengths)})
})

// ---------------------------------------------------------------- Oddsea dive and vocabulary guests
const dive=(seed,locale,variant)=>dealDiscovery({seed,difficulty:'easy',locale,mode:'endless',variant})
function settleDiscovery(round,answers,more={}){
  const {seed,locale,difficulty,mode,variant}=round
  const ticket={id:'nobody',seed,locale,difficulty,mode,variant,edition:'discovery-1',...more}
  const moves={answers}
  const input={round,ticket,moves,elapsedMs:answers.reduce((n,a)=>n+(a.tries?a.tries.reduce((m,x)=>m+x.ms,0):a.ms),0)+500}
  assert.ok(discovery.validate(input),'valid settlement')
  return {...input,score:discovery.score(input),plot:undefined,plotBest:false}
}
const says=(round,texts)=>round.ids.map((id,i)=>({id,text:texts[i],ms:texts[i]===null?PROMPT_MS:900}))
/** The prompt a dive must hand over: best single score, earliest on a tie, never a pass. */
function expectedBest(round,answers){
  let best=-1,score=-1
  answers.forEach((a,i)=>{
    const hit=a.text===null?null:sessionResult(round,i,a.text)
    if(hit?.pick&&hit.score>score){best=i;score=hit.score}
  })
  return best
}

test('the same five answers hand over different finds under their original stamps',()=>{
  const texts=['plate','barium','oryx','gabon','anise']
  for(const [variant,drops,mean,original] of [
    [FIRST_DIVE,[46,65,74,88,84],71,'Gabon'],
    [DIVE,[30,50,70,85,100],67,'Anise']
  ]){
    const r=dive(96,'en',variant)
    assert.equal(r.variant,variant)
    const done=settleDiscovery(r,says(r,texts))
    assert.deepEqual(texts.map((text,i)=>sessionResult(r,i,text).score),drops)
    assert.equal(done.score,mean)
    const a=startFriend(done,1)
    assert.equal(a.original,original)
    assert.equal(Object.hasOwn(a,'tiered'),variant===DIVE)
    const turn=a.choose(0)
    assert.deepEqual(Object.keys(turn.guess).sort(),['names','question'])
    const review=turn.reveal(turn.guess.names.indexOf(original))
    assert.equal(100-review.hands[review.original],Math.max(...drops))
    const other=variant===DIVE?FIRST_DIVE:DIVE
    assert.equal(startFriend({...done,ticket:{...done.ticket,variant:other}},1),undefined)
    assert.equal(startFriend({...done,round:{...r,variant:other}},1),undefined)
    assert.equal(startFriend({...done,score:variant===DIVE?71:67},1),undefined)
  }
})

for(const variant of [FIRST_DIVE,DIVE])for(const locale of locales)test(locale+' '+variant+' hands over the best of five answers from its own panel',()=>{
  let owners=0,passes=0,offset=0
  for(let seed=0;seed<24;seed++){
    const r=dive(seed,locale,variant)
    assert.equal(r.ids.length,5)
    assert.equal(new Set(r.ids).size,5)
    const texts=r.ids.map((_,i)=>{
      if((seed+i)%4===3){passes++;return null}
      const picks=sessionPanel(r,i).picks
      return picks[(seed*7+i*5)%picks.length].name
    })
    const result=settleDiscovery(r,says(r,texts))
    const scores=r.ids.map((_,i)=>texts[i]===null?0:sessionResult(r,i,texts[i]).score)
    assert.equal(result.score,Math.round(scores.reduce((a,b)=>a+b,0)/5),'normal average')
    const old=structuredClone(result)
    const a=startFriend(result,seed+offset)
    assert.deepEqual(result,old,'the result is untouched')
    const at=expectedBest(r,result.moves.answers)
    if(!a)continue
    owners++
    assert.equal(a.tiered,variant===DIVE?true:undefined)
    const panel=sessionPanel(r,at),names=new Set(panel.picks.map(p=>p.name))
    assert.equal(a.locale,locale)
    assert.equal(a.question,panel.question)
    assert.equal(a.original,sessionResult(r,at,texts[at]).pick.name)
    assert.ok(a.alternatives.length>=2&&a.alternatives.length<=4)
    assert.ok(a.alternatives.every(n=>names.has(n)&&n!==a.original))
    const turn=a.choose(0)
    assert.equal(turn.guess.question,panel.question)
    assert.deepEqual([...turn.guess.names].sort(),[a.original,a.alternatives[0]].sort())
    // Nothing from the other four prompts is offered: every name belongs to the chosen panel.
    assert.ok(turn.guess.names.every(n=>names.has(n)))
  }
  assert.ok(owners>=20,'owners '+owners)
  assert.ok(passes>0)
  // Earliest wins a tie across prompts.
  let tied=0
  for(let seed=100;seed<160&&tied<3;seed++){
    const r=dive(seed,locale,variant),panels=r.ids.map((_,i)=>sessionPanel(r,i).picks)
    for(let i=0;i<5&&tied<3;i++)for(let j=i+1;j<5;j++){
      const p=panels[i].find(x=>panels[j].some(y=>y.hands===x.hands&&y.qid!==x.qid))
      if(!p)continue
      const q=panels[j].find(y=>y.hands===p.hands)
      const texts=r.ids.map((_,k)=>k===i?p.name:k===j?q.name:null)
      const a=startFriend(settleDiscovery(r,says(r,texts)),3)
      if(a){assert.equal(a.question,sessionPanel(r,i).question);assert.equal(a.original,p.name);tied++}
      break
    }
  }
  assert.ok(tied>=1,'tie cases '+tied)
  // Every prompt passed: nothing to hand over.
  const passed=dive(1,locale,variant)
  assert.equal(startFriend(settleDiscovery(passed,says(passed,[null,null,null,null,null])),0),undefined)
})

const reject=x=>assert.equal(startFriend(x,1),undefined,JSON.stringify(x.ticket)+' '+x.score)
for(const variant of [FIRST_DIVE,DIVE])test(variant+' needs matching stamps, a local Easy context and the exact average',()=>{
  const r=dive(5,'en',variant),texts=r.ids.map((_,i)=>sessionPanel(r,i).picks[3].name)
  const ok=settleDiscovery(r,says(r,texts))
  assert.ok(startFriend(ok,1))
  for(const patch of [{edition:undefined},{edition:'words-1'},{variant:'field-3'},{variant:'dive-3'},{variant:undefined},{variant:'day'},
    {difficulty:'medium'},{key:'k'},{kind:'endless'},{challenge:true},{visit:true},{archive:true},{duel:'x'},{target:0},{hex:1},
    {issuedAt:0},{expiresAt:1},{day:'2027-01-01'},{incompatible:true},{snapshot:{}},{scaleRev:'sight-1'},{mode:'duel'},{seed:6}])
    reject({...ok,ticket:{...ok.ticket,...patch}})
  for(const patch of [{variant:undefined},{variant:'field-3'},{version:'nobody-1'},{ids:r.ids.slice(0,4)},{ids:[...r.ids.slice(0,4),r.ids[0]]},{snapshot:{}}])
    reject({...ok,round:{...r,...patch}})
  for(const more of [{score:ok.score+1},{score:ok.score-1},{elapsedMs:100},{captured:true},{plot:0},{plotBest:true}])reject({...ok,...more})
  const tried={...ok,moves:{answers:ok.moves.answers.map((a,i)=>i?a:{...a,tries:[{text:a.text,ms:400},{text:texts[1],ms:400}]})}}
  reject(tried)
  reject({...ok,moves:{answers:ok.moves.answers.slice(0,4)}})
  // A medium dive is dealt but never offered.
  const m=dealDiscovery({seed:5,difficulty:'medium',locale:'en',mode:'endless',variant})
  reject(settleDiscovery(m,says(m,m.ids.map((_,i)=>sessionPanel(m,i).picks[0].name))))
})

test('a one-prompt vocabulary guest cannot adopt a dive stamp',()=>{
  // Earlier vocabulary guests keep one prompt, with their own stamps.
  for(const variant of ['field-1','field-2','field-3'])for(const locale of locales){
    const f=dealDiscovery({seed:9,difficulty:'easy',locale,mode:'endless',variant})
    const done=settleDiscovery(f,says(f,[sessionPanel(f,0).picks[2].name]))
    const a=startFriend(done,4)
    assert.ok(a,variant+' '+locale)
    assert.equal(Object.hasOwn(a,'tiered'),false)
    assert.equal(a.question,sessionPanel(f,0).question)
    reject({...done,ticket:{...done.ticket,edition:undefined}})
    for(const stamp of [FIRST_DIVE,DIVE])reject({...done,ticket:{...done.ticket,variant:stamp}})
  }
  // No variant keeps the earlier rule: a plain discovery-1 guest still qualifies, a mismatched stamp does not.
  const plain=dealDiscovery({seed:9,difficulty:'easy',locale:'en',mode:'endless'})
  const done=settleDiscovery(plain,says(plain,[sessionPanel(plain,0).picks[1].name]))
  assert.ok(startFriend(done,2))
  assert.ok(startFriend({...done,ticket:{...done.ticket,edition:undefined}},2))
  reject({...local,ticket:{...local.ticket,edition:'discovery-1'}})
})

for(const locale of locales)test(locale+' a historical field-3 owner\u2019s other calls are never decoys',()=>{
  let checked=0,dropped=0
  for(let seed=0;seed<40;seed++){
    const r=dealDiscovery({seed,difficulty:'easy',locale,mode:'endless',variant:'field-3'})
    const picks=sessionPanel(r,0).picks
    for(let k=0;k<picks.length;k+=3){
      const p=picks[k]
      const solo=startFriend(settleDiscovery(r,[{id:r.ids[0],text:p.name,ms:900}]),7)
      if(!solo)continue
      const foil=solo.alternatives.map(n=>picks.find(x=>x.name===n)).find(x=>x.hands>=p.hands)
      if(!foil)continue
      const run=weighTries(r,[{text:p.name,ms:900},{text:foil.name,ms:900}])
      assert.ok(run&&run.best===0)
      const done=settleDiscovery(r,[run.move])
      assert.equal(done.score,100-p.hands)
      const a=startFriend(done,7)
      if(!a){dropped++;continue}
      assert.equal(a.original,p.name)
      assert.ok(!a.alternatives.includes(foil.name),'tried '+foil.name)
      checked++
    }
  }
  assert.ok(checked>=10,'checked '+checked+' dropped '+dropped)
})
