import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {clueCards} from '../packages/game-core/clueCards.ts'
import {chain} from '../packages/game-core/scale.ts'
import {objects} from '../packages/game-core/words.ts'
import {translate} from '../src/words.ts'

const locales=['en','bs','hr','sr']
const art=readFileSync(new URL('../src/art.ts',import.meta.url),'utf8')
const names=new Map(chain.map(o=>[o.id,o.name]))
const choices=c=>[c.answer,...c.others]

test('Every reviewed picture is a playable To Scale object with the same exposure',()=>{
 assert.equal(clueCards.length,14)
 assert.equal(new Set(clueCards.map(c=>c.id)).size,14)
 assert.equal(new Set(clueCards.map(c=>c.answer)).size,14)
 const all=clueCards.flatMap(choices)
 for(const c of clueCards){
  assert.equal(c.id,'clue-'+c.answer)
  assert.equal(c.others.length,3)
  assert.equal(new Set(choices(c)).size,4,c.id)
  assert.equal(all.filter(id=>id===c.answer).length,4,c.id)
  for(const id of choices(c)){
   assert.ok(names.has(id),id)
   assert.ok(art.includes("'scale/"+id+"': require('../assets/scale/"+id+".webp')"),id)
   assert.ok(statSync(new URL('../assets/scale/'+id+'.webp',import.meta.url)).size>0,id)
  }
 }
})

function* orders(ids){
 if(!ids.length){yield [];return}
 for(const id of ids)for(const rest of orders(ids.filter(other=>id!==other)))yield [id,...rest]
}

for(const [i,locale] of locales.entries())test(locale+' • localized clues, reveal and distinct labels in every order',()=>{
 const used=new Set()
 let count=0,longest=0,after=0
 const label=id=>{
  const name=names.get(id),expected=objects.find(([labels])=>labels[0]===name)?.[0][i]
  assert.ok(expected,id)
  assert.equal(translate(locale,name),expected)
  return expected
 }
 for(const c of clueCards){
  assert.deepEqual(Object.keys(c.lines).sort(),[...locales].sort())
  assert.deepEqual(Object.keys(c.why).sort(),[...locales].sort())
  const lines=c.lines[locale],why=c.why[locale]
  assert.equal(lines.length,3)
  for(const text of [...lines,why]){
   assert.ok(text.length&&text.trim()===text,c.id)
   assert.doesNotMatch(text,/[\p{N}\r\n]|\s{2}/u)
   assert.doesNotMatch(text,locale==='sr'?/\p{Script=Latin}/u:/\p{Script=Cyrillic}/u)
   assert.ok(!used.has(text),text)
   used.add(text)
  }
  for(const line of lines){
   longest=Math.max(longest,line.length)
   for(const id of choices(c))assert.ok(!line.toLowerCase().includes(label(id).toLowerCase()),line)
  }
  after=Math.max(after,why.length)
  const correct=label(c.answer)
  for(const order of orders(choices(c))){
   const labels=order.map(label)
   assert.equal(new Set(labels).size,4,c.id)
   assert.equal(order[labels.indexOf(correct)],c.answer)
   count++
  }
 }
 assert.equal(count,24*clueCards.length)
 console.log(locale,{count,longest,after})
 assert.ok(longest<=44&&after<=80)
})
