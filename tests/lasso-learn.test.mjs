import test from 'node:test'
import assert from 'node:assert/strict'
import {lasso,lassoNear,lassoRefusal,lassoView} from '../packages/game-core/lasso.ts'
import {lassoRecall} from '../packages/game-core/lassoLearn.ts'
import bank from '../content/lasso/groups.json' with {type:'json'}

test('only an open committed near miss is recallable',()=>{
  for(const mode of ['daily','duel','war','endless']){
    const r=lasso.generate(29,'hard','en',mode)
    const [a,b,c,d]=r.groups.map(g=>g.members)
    const near=[b[0],...a.slice(0,3)],second=[a[3],...c.slice(0,3)]
    assert.equal(lassoRecall(r,[]),null)
    assert.equal(lassoRecall(r,[near],0),null)
    assert.equal(lassoRecall(r,[near,near]),null)
    assert.equal(lassoRecall(r,[near,a]),null)
    assert.equal(lassoRecall(r,[near,b]),null)
    assert.equal(lassoRecall(r,[[a[0],a[1],b[0],b[1]]]),null)
    assert.equal(lassoRecall(r,[near,second,a,b,c,d]),null)
    assert.equal(lassoRecall(r,b.map(n=>[n,...a.slice(0,3)])),null)
    if(mode!=='endless'){assert.equal(lassoRecall(r,[near]),null);continue}
    assert.deepEqual(lassoRecall(r,[near,second]),[...second].sort((x,y)=>x-y))
    assert.deepEqual(lassoRecall(r,[near,second,c]),[...near].sort((x,y)=>x-y))
    assert.equal(lassoRefusal(r,[near],lassoRecall(r,[near])),'repeat')
  }
})

test('hard boards, same-domain distractors, fixed decisions and unchanged scoring',()=>{
  let boards=0,repeated=0,prior=new Set()
  const taps=[0,0,0,0]
  for(const locale of ['en','bs','hr','sr']){
    const domains=new Map(bank[locale].map(g=>[g.id,g.domain]))
    prior=new Set()
    for(let seed=1;seed<=100;seed++){
      const r=lasso.generate(seed,'hard',locale,'endless',seed%2?'calm':undefined)
      const a=r.groups.find(x=>r.groups.some(y=>x!==y&&domains.get(x.id)===domains.get(y.id)))
      const b=r.groups.find(y=>y!==a&&domains.get(y.id)===domains.get(a.id))
      const [c,d]=r.groups.filter(x=>x!==a&&x!==b).map(x=>x.members)
      repeated+=r.groups.filter(g=>prior.has(g.id)).length
      prior=new Set(r.groups.map(g=>g.id))
      const miss=b.members.slice(0,2).map(n=>[...a.members.slice(0,3),n])
      const paths=[[miss[0],a.members],[miss[0],c],[miss[0],c,a.members],[...miss,a.members]]
      for(const path of paths){
        const prefix=path.slice(0,-1),next=path.at(-1)
        const last=lassoNear(r,prefix.at(-1))===3?prefix.at(-1):null
        const recall=lassoRecall(r,prefix)
        const distance=p=>p?2*next.filter(n=>!p.includes(n)).length:4
        taps[0]+=4
        taps[1]+=Math.min(5,distance(last))
        taps[2]+=Math.min(4,1+distance(last))
        taps[3]+=Math.min(4,1+distance(recall))
        assert.equal(lassoRefusal(r,prefix,next),null)
        assert.equal(lassoRefusal(r,prefix,recall),'repeat')
      }
      const pulls=[...miss,c,a.members,b.members,d]
      const input={round:r,moves:{pulls},elapsedMs:75000}
      assert.equal(lassoView(r,pulls).ropes,2)
      assert.ok(lasso.validate(input))
      assert.equal(lasso.score(input),r.timed?80:90)
      boards++
    }
  }
  console.log({boards,repeated,taps})
  assert.deepEqual(taps,[6400,5200,5600,5200])
})
test('every four-word pull exposes only its previously announced near miss',()=>{
  let near=0,total=0
  for(const locale of ['en','bs','hr','sr']){
    const r=lasso.generate(29,'hard',locale)
    for(let i=0;i<13;i++)for(let j=i+1;j<14;j++)for(let k=j+1;k<15;k++)for(let l=k+1;l<16;l++){
      const pull=[i,j,k,l],record=[...pull].reverse()
      const recall=lassoRecall(r,[record])
      total++
      if(lassoNear(r,pull)!==3){assert.equal(recall,null);continue}
      near++
      assert.deepEqual(recall,pull)
      assert.deepEqual(record,[l,k,j,i])
      assert.equal(lassoRefusal(r,[record],recall),'repeat')
      const edits=pull.flatMap(n=>r.words.flatMap((_,x)=>pull.includes(x)?[]:[[...pull.filter(y=>y!==n),x]]))
      assert.equal(edits.length,48)
      assert.equal(edits.filter(p=>lassoView(r,[record,p]).bundled.length===1).length,1)
    }
  }
  assert.equal(total,7280)
  assert.equal(near,768)
  console.log({total,near})
})
