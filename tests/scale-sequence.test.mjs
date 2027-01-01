import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chain} from '../packages/game-core/scale.ts'
import {
  scaleModes,scaleSequence,sequenceLength,solveSequence,specimenCm,sequenceScore,
  freshSequence,sequenceStep,sequenceAverage,
} from '../packages/game-core/scaleSequence.ts'
import {translate} from '../src/words.ts'
import benchmarks from '../art/benchmarks/sizes.json' with {type:'json'}
import anchors from '../art/scale/anchors.json' with {type:'json'}

const cm=i=>Math.round(chain[i].truth*({cm:1,m:100,km:100000})[chain[i].unit])
const permutations=a=>a.length===0?[[]]:a.flatMap((v,i)=>permutations(a.filter((_,j)=>i!==j)).map(p=>[v,...p]))

test('10,000 seeds, distinct comparisons, exact gap geometry and all four label sets',t=>{
  const used=new Set(),slots=[0,0,0,0],pairLeft=Array(5).fill(0)
  for(let seed=0;seed<10000;seed++){
    for(const mode of scaleModes){
      const deck=scaleSequence(seed,mode)
      assert.equal(deck.length,sequenceLength)
      if(seed<100)assert.deepEqual(deck,scaleSequence(seed,mode))
      const signatures=new Set()
      let previous=Infinity
      for(const [turn,q] of deck.entries()){
        const sizes=q.pieces.map(cm)
        assert.equal(new Set(sizes).size,sizes.length)
        q.pieces.forEach(i=>used.add(i))
        signatures.add([...q.pieces].sort((a,b)=>a-b).join())
        const solution=solveSequence(q)
        assert.equal(sequenceScore(q,solution),100)
        if(q.mode==='gap'){
          assert.equal(q.options.length,4)
          assert.equal(new Set(q.options).size,4)
          assert.ok(q.options.every(v=>Number.isInteger(v)&&v>0&&v<2.6*sizes[0]))
          assert.equal(q.options[solution[0]],q.span)
          assert.ok(['length','diameter'].includes(chain[q.pieces[0]].axis))
          slots[solution[0]]++
        }else{
          assert.ok(q.pieces.every(i=>chain[i].axis===q.axis))
          if(q.mode==='pair'){
            assert.equal(sizes.length,2)
            const ratio=Math.max(...sizes)/Math.min(...sizes)
            assert.ok(ratio<previous)
            previous=ratio
            assert.equal(sizes[solution[0]],Math.max(...sizes))
            if(solution[0]===0)pairLeft[turn]++
          }else{
            assert.equal(sizes.length,turn<2?3:4)
            assert.deepEqual(solution.map(i=>sizes[i]),sizes.slice().sort((a,b)=>a-b))
          }
        }
      }
      assert.equal(signatures.size,sequenceLength)
    }
  }
  t.diagnostic(JSON.stringify({pieces:used.size,pairLeft,slots}))
  assert.ok(pairLeft.every(n=>n>4700&&n<5300))
  assert.ok(slots.every(n=>n>12000&&n<13000))
  assert.equal(used.size,20)
  for(const i of used){
    const p=chain[i]
    assert.equal(specimenCm(i),cm(i))
    const model=benchmarks.find(b=>b.id===p.id)
    if(model){
      assert.equal(model.axis,p.axis)
      assert.equal(Math.round(model.meters*100),cm(i))
    }else if(p.id==='cat')assert.equal(Math.round(anchors.cat.real.earTipUnits*anchors.cat.real.metersPerUnit*100),cm(i))
    else if(p.id==='fridge')assert.equal(cm(i),180)
    else assert.equal(Math.round(100*(anchors[p.id].real.lengthM??anchors[p.id].real.heightM)),cm(i))
    const image=readFileSync(new URL('../assets/scale/'+p.id+'.webp',import.meta.url))
    assert.equal(image.toString('ascii',8,12),'WEBP')
    for(const locale of ['en','hr','bs','sr']){
      const name=translate(locale,p.name)
      assert.ok(name.length)
      if(locale!=='en')assert.notEqual(name,p.name)
      if(locale==='sr')assert.doesNotMatch(name,/[A-Za-z]/)
    }
  }
})

test('only one perfect answer, pairwise order credit and invalid input rejection',()=>{
  for(const mode of scaleModes)for(const q of scaleSequence(19,mode)){
    const correct=solveSequence(q)
    const options=q.options??q.pieces
    const all=mode==='order'?permutations(correct):options.map((_,i)=>[i])
    assert.deepEqual(all.filter(m=>sequenceScore(q,m)===100),[correct])
    if(mode==='order'){
      assert.equal(sequenceScore(q,correct.slice().reverse()),0)
      const [a,b,...rest]=correct
      assert.equal(sequenceScore(q,[b,a,...rest]),rest.length===1?67:83)
      assert.equal(sequenceScore(q,[a,a,...rest]),null)
    }
    for(const invalid of [null,'1',[],[...correct,0],new Array(correct.length),...[NaN,0.5,-1,options.length,'0'].map(x=>[x,...correct.slice(1)])]){
      assert.equal(sequenceScore(q,invalid),null)
    }
  }
})

test('five independent checks, edit an order, hold each reveal, restart on a fresh deterministic set',()=>{
  for(const mode of scaleModes){
    let game=freshSequence()
    assert.equal(sequenceAverage(game),null)
    const deck=scaleSequence(77,mode)
    for(const [index,q] of deck.entries()){
      assert.equal(game.index,index)
      assert.equal(sequenceStep(game,q,'next'),game)
      assert.equal(sequenceStep(game,q,'check'),game)
      assert.equal(sequenceStep(game,q,-1),game)
      if(mode==='order'){
        const partial=sequenceStep(sequenceStep(game,q,2),q,1)
        assert.deepEqual(sequenceStep(partial,q,2).move,[1])
        assert.deepEqual(sequenceStep(partial,q,'undo').move,[2])
        assert.equal(sequenceStep(partial,q,'check'),partial)
      }
      const answer=solveSequence(q)
      if(index===0){
        if(mode==='order')answer.reverse()
        else answer[0]=1-answer[0]%2
      }
      for(const i of answer)game=sequenceStep(game,q,i)
      game=sequenceStep(game,q,'check')
      assert.equal(game.scores.length,index+1)
      for(const action of [0,'undo','check'])assert.equal(sequenceStep(game,q,action),game)
      if(index===4)assert.equal(sequenceAverage(game),80)
      game=sequenceStep(game,q,'next')
    }
    assert.deepEqual(game,freshSequence(1))
    assert.notDeepEqual(scaleSequence(77,mode,game.run),deck)
  }
})
