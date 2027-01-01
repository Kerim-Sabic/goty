import assert from 'node:assert/strict'
import test from 'node:test'
import {startFriend} from '../packages/game-core/nobodyFriend.ts'
import {nobody,nobodyPanel,nobodyResult,matchNobody,PROMPT_MS} from '../packages/game-core/nobody.ts'
import {resolveNobody} from '../packages/game-core/nobodyForms.ts'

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
