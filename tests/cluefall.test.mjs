import test from 'node:test'
import assert from 'node:assert/strict'
import {clueCards} from '../packages/game-core/clueCards.ts'
import {dealClue,playClue,CLUE_SET,CLUE_VALUES} from '../packages/game-core/cluefall.ts'

const answer=(turn,id=turn.card.answer)=>playClue(turn,{type:'answer',id})
const more=turn=>playClue(turn,{type:'more'})
const next=turn=>playClue(turn,{type:'next'})
const panel=options=>options.slice().sort().join(',')
const approved=new Set(clueCards.map(c=>panel([c.answer,...c.others])))
test('Each picture leads its own riddle once per pass and all four roles rotate without changing panels',()=>{
 const n=clueCards.length
 for(let seed=0;seed<256;seed++){
  const answers=new Map()
  let prev
  for(let pass=0;pass<4;pass++){
   const pictures=new Set(),sets=new Set()
   for(let j=0;j<n;j++){
    const t=dealClue(seed,n*pass+j),key=panel(t.options)
    assert.equal(t.options.length,4)
    assert.equal(new Set(t.options).size,4)
    assert.ok(t.options.includes(t.card.answer))
    assert.ok(approved.has(key))
    assert.notEqual(prev,t.card.id)
    prev=t.card.id
    pictures.add(t.card.id)
    sets.add(key)
    if(!answers.has(key))answers.set(key,new Set())
    answers.get(key).add(t.card.answer)
   }
   assert.equal(sets.size,n)
   assert.equal(pictures.size,n)
  }
  for(const [key,ids] of answers)assert.equal(panel([...ids]),key)
 }
})
test('Set lookup cannot predict the initial answer for other seeds',()=>{
 const bank=Array.from({length:clueCards.length},(_,i)=>dealClue(19,i))
 const lookup=new Map(bank.map(t=>[panel(t.options),t.card.answer]))
 const hits=[],slots=[0,0,0,0]
 for(let seed=0;seed<256;seed++){
  for(let i=0;i<bank.length;i++){
   const t=dealClue(seed,i)
   hits.push(lookup.get(panel(t.options))===t.card.answer)
   slots[t.options.indexOf(t.card.answer)]++
  }
 }
 // Sanity check against the original fixed groups, where every lookup won.
 const pct=hits.filter(Boolean).length/hits.length
 assert.ok(pct>.19&&pct<.31)
 for(const n of slots)assert.ok(n>hits.length*.20&&n<hits.length*.30)
})
test('Three choices of stake, one answer, no free turn or duplicate award',()=>{
 assert.deepEqual(CLUE_VALUES,[100,70,40])
 assert.equal(CLUE_SET,3)
 for(let hints=0;hints<3;hints++){
  let turn=dealClue(0)
  for(let i=0;i<hints;i++)turn=more(turn)
  assert.equal(turn.step,hints)
  if(hints===2)assert.equal(more(turn),turn)
  assert.equal(next(turn),turn)
  assert.equal(answer(turn,'missing'),turn)
  for(const id of turn.options){
   const expected=id===turn.card.answer?[100,70,40][hints]:0
   const review=answer(turn,id)
   assert.equal(review.score,expected)
   assert.equal(review.total,expected)
   assert.equal(answer(review),review)
   assert.equal(more(review),review)
   assert.equal(next(review).total,expected)
   assert.deepEqual(next(review),dealClue(0,1,expected))
  }
 }
})
test('Starting a new set clears points and continues through the deck, including uint32 seeds',()=>{
 for(const seed of [0,19,4294967295]){
  let t=dealClue(seed)
  for(let i=0;i<120;i++){
   assert.deepEqual(t,dealClue(seed,i,100*(i%3)))
   const result=answer(t)
   assert.equal(result.total,100*((i%3)+1))
   t=next(result)
  }
 }
})
test('Malformed seeds, turns and point totals do not enter practice',()=>{
 for(const args of [[-1],[2**32],[1.9],[NaN],[0,-1],[0,1.1],[0,0,1],[0,1,101],[0,2,-100],[0,2,NaN],[0,3,300]]){
  assert.throws(()=>dealClue(...args),RangeError)
 }
})
