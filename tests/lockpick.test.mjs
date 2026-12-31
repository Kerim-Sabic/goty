import test from 'node:test'
import assert from 'node:assert/strict'
import {lockpick,lockpickView,lockpickRefusal,lockpickLetters,lockpickAlphabet,lockpickKeys,lockpickKey,lockpickJoin,lockpickGlyph,
  LOCKPICK_LADDER,LOCKPICK_VERSION} from '../packages/game-core/lockpick.ts'
import {dailySeed} from '../packages/game-core/common.ts'
import words from '../content/lockpick/words.json' with {type:'json'}
import {build} from '../content/lockpick/build.mjs'

const locales=['en','bs','hr','sr'],levels=['easy','medium','hard'],modes=['daily','endless','duel','war']
const pool=locale=>levels.flatMap(level=>words[locale][level])
const input=(round,guesses,elapsedMs=30000)=>({round,moves:{guesses},elapsedMs})
const spell=(word,locale='en')=>lockpickLetters(word,locale)
const custom=(secrets,locale='en')=>({seed:0,difficulty:'easy',mode:'endless',locale,version:LOCKPICK_VERSION,
  locks:secrets.length,tries:secrets.length===1?6:9,secrets})

// Written separately from the plugin on purpose: the solver below trusts this,
// and every board checks that both agree.
function oracle(secret,guess,locked){
 const marks=Array(5).fill('none'),left=[]
 for(let i=0;i<5;i++){
  if(locked[i]||guess[i]===secret[i])marks[i]='lock'
  else left.push(secret[i])
 }
 for(let i=0;i<5;i++){
  if(marks[i]==='lock')continue
  const at=left.indexOf(guess[i])
  if(at>=0){marks[i]='rattle';left.splice(at,1)}
 }
 return marks.join(' ')
}
// The guess that leaves the fewest words standing in the worst case.
function sharpest(options,candidates,locked){
 let best=options[0],least=Infinity
 for(const guess of options){
  const sizes=new Map()
  let worst=0
  for(const word of candidates){
   const key=oracle(word,guess,locked),n=(sizes.get(key)??0)+1
   sizes.set(key,n)
   if(n>worst&&(worst=n)>=least)break
  }
  if(worst<least){least=worst;best=guess}
 }
 return best
}
const openers=new Map()
const shapes=(left,guess,locked)=>{
 const sizes=new Map()
 let worst=0
 for(const word of left){
  const key=oracle(word,guess,locked),n=(sizes.get(key)??0)+1
  sizes.set(key,n)
  if(n>worst)worst=n
 }
 return worst
}
// Four locks share every word: pick the one that narrows all shut locks most.
function together(shut,all,left){
 const sure=shut.filter(b=>b.left.length===1)
 if(sure.length===shut.length||left<=shut.length)return (sure[0]??shut.toSorted((a,b)=>a.left.length-b.left.length)[0]).left[0]
 const total=shut.reduce((sum,b)=>sum+b.left.length,0)
 const options=[...new Set([...shut.flatMap(b=>b.left),...(total<=40?all:[])])]
 let best=options[0],least=Infinity
 for(const guess of options){
  let cost=0
  for(const bench of shut){
   cost+=bench.left.length===1&&bench.left[0]===guess?0:shapes(bench.left,guess,bench.locked)
   if(cost>=least)break
  }
  if(cost<least){least=cost;best=guess}
 }
 return best
}
/** Plays a generated round from the dial feedback alone. It never reads round.secrets. */
function solve(round){
 const all=pool(round.locale).map(word=>spell(word,round.locale))
 const key=round.locale
 if(!openers.has(key))openers.set(key,sharpest(all,all,Array(5).fill(false)))
 const benches=Array.from({length:round.locks},()=>({left:all,locked:Array(5).fill(false),open:false}))
 const guesses=[]
 let view=lockpickView(round,guesses)
 while(!view.over){
  let guess
  const shut=benches.filter(b=>!b.open)
  if(!guesses.length)guess=openers.get(key)
  else if(round.locks>1)guess=together(shut,all,view.left)
  else{
   const bench=shut[0]
   // With one lock a probe keeps the locked dials and borrows letters for the rest.
   const probe=word=>word.map((x,i)=>bench.locked[i]?bench.left[0][i]:x)
   const options=bench.left.length<3?bench.left.slice(0,1):
     bench.left.length<25?[...bench.left,...all.map(probe)]:bench.left
   guess=sharpest(options,bench.left,bench.locked)
  }
  assert.equal(lockpickRefusal(round,guesses,guess),null)
  guesses.push(guess)
  view=lockpickView(round,guesses)
  assert.ok(view,'a legal word must replay')
  benches.forEach((bench,n)=>{
   const lock=view.locks[n]
   if(bench.open){assert.equal(lock.marks,null);return}
   const seen=lock.marks.join(' ')
   bench.left=bench.left.filter(word=>oracle(word,guess,bench.locked)===seen)
   bench.locked=lock.dials.map(d=>d!==null)
   bench.open=lock.opened>0
   assert.ok(bench.left.length>0,'the feedback must fit a word in the pool')
  })
 }
 return {guesses,view}
}

test('word pools: at least 90 everyday answers per language, five dials each, no repeats',()=>{
 assert.deepEqual(words,build(),'words.json is out of date: run node content/lockpick/build.mjs')
 for(const locale of locales){
  const list=pool(locale),letters=lockpickAlphabet(locale)
  assert.ok(list.length>=90,locale+' '+list.length)
  assert.equal(new Set(list).size,list.length)
  for(const level of levels)assert.ok(words[locale][level].length>=30,locale+' '+level)
  for(const word of list){
   const dials=spell(word,locale)
   assert.equal(dials.length,5,word)
   assert.ok(dials.every(x=>letters.includes(x)),word)
   assert.equal(word,word.normalize('NFC').toLowerCase())
  }
 }
 assert.ok(pool('sr').every(word=>/^[Ѐ-ӿ]{5}$/u.test(word)),'Serbian is stored in Cyrillic')
 assert.ok(pool('bs').includes('ljekar')&&pool('hr').includes('tanjur')&&pool('sr').includes('тањир'))
})

test('alphabets, keyboards and the one-dial letters lj, nj and dž',()=>{
 assert.equal(lockpickAlphabet('en').length,26)
 for(const locale of ['bs','hr','sr'])assert.equal(lockpickAlphabet(locale).length,30)
 for(const locale of locales){
  const keys=lockpickKeys(locale)
  assert.equal(keys.length,3)
  assert.deepEqual(keys.flat().toSorted(),[...lockpickAlphabet(locale)].toSorted())
  assert.ok(keys.every(row=>row.length<=10))
 }
 assert.deepEqual(spell('ljubav','bs'),['lj','u','b','a','v'])
 assert.deepEqual(spell('knjiga','hr'),['k','nj','i','g','a'])
 assert.deepEqual(spell('džezva','bs'),['dž','e','z','v','a'])
 assert.deepEqual(spell('koplje','hr'),['k','o','p','lj','e'])
 assert.deepEqual(spell('књига','sr'),['к','њ','и','г','а'])
 assert.deepEqual(spell('jelly'),['j','e','l','l','y'])
 assert.deepEqual(['lj','dž','č','a','џ','њ'].map(lockpickGlyph),['LJ','DŽ','Č','A','Џ','Њ'])
})

test('physical keys: case, diacritics, digraph joins and Latin typing for Serbian',()=>{
 assert.equal(lockpickKey('en','A'),'a')
 assert.equal(lockpickKey('en','č'),null)
 assert.equal(lockpickKey('bs','Š'),'š')
 assert.equal(lockpickKey('hr','č'),'č')
 assert.equal(lockpickKey('hr','q'),null)
 assert.equal(lockpickKey('bs','ǆ'),'dž')
 assert.equal(lockpickKey('sr','Љ'),'љ')
 assert.equal(lockpickKey('sr','z'),'з')
 assert.equal(lockpickKey('sr','đ'),'ђ')
 assert.equal(lockpickKey('sr','w'),null)
 for(const key of ['Enter','Backspace','Shift',' ','1','-','',null,undefined,7])assert.equal(lockpickKey('en',key),null)
 assert.equal(lockpickJoin('bs','l','j'),'lj')
 assert.equal(lockpickJoin('hr','n','J'),'nj')
 assert.equal(lockpickJoin('bs','d','ž'),'dž')
 assert.equal(lockpickJoin('bs','l','a'),null)
 assert.equal(lockpickJoin('bs',null,'j'),null)
 assert.equal(lockpickJoin('en','l','j'),null)
 assert.equal(lockpickJoin('sr','л','j'),'љ')
 assert.equal(lockpickJoin('sr','н','j'),'њ')
 assert.equal(lockpickJoin('sr','д','ž'),'џ')
 assert.equal(lockpickJoin('sr','л','ј'),null,'a Cyrillic ј stays its own letter')
})

test('gold locks stay, violet rattles count spare letters only',()=>{
 const round=custom(['crown'])
 let view=lockpickView(round,[spell('crane')])
 assert.deepEqual(view.locks[0].marks,['lock','lock','none','rattle','none'])
 assert.deepEqual(view.locks[0].dials,['c','r',null,null,null])
 assert.deepEqual(view.locks[0].tags,[[],[],[],['n'],[]])
 assert.deepEqual(view.locks[0].loose,['n'])
 assert.deepEqual(view.locks[0].keys,{a:'none',e:'none',c:'lock',r:'lock',n:'rattle'})
 assert.deepEqual([view.tried,view.left,view.count,view.score,view.worth,view.over],[1,5,2,10,95,false])
 assert.equal(lockpickRefusal(round,[spell('crane')],spell('stone')),'locked')
 assert.equal(lockpickView(round,[spell('crane'),spell('stone')]),null)
 view=lockpickView(round,[spell('crane'),spell('cronw')])
 assert.deepEqual(view.locks[0].marks,['lock','lock','lock','rattle','rattle'])
 assert.deepEqual(view.locks[0].tags,[[],[],[],['n'],['w']])
 view=lockpickView(round,[spell('crane'),spell('cronw'),spell('crown')])
 assert.deepEqual([view.solved,view.over,view.score,view.count,view.locks[0].opened],[true,true,85,5,3])
 assert.deepEqual(view.locks[0].tags,[[],[],[],[],[]])
 assert.deepEqual(view.locks[0].keys,{a:'none',e:'none',c:'lock',r:'lock',o:'lock',w:'lock',n:'lock'})
 assert.equal(lockpickRefusal(round,[spell('crane'),spell('cronw'),spell('crown')],spell('crown')),'over')

 const twins=custom(['sheep'])
 view=lockpickView(twins,[spell('eerie')])
 assert.deepEqual(view.locks[0].marks,['rattle','rattle','none','none','none'],'two spare e, the third finds none')
 assert.deepEqual(view.locks[0].loose,['e','e'])
 view=lockpickView(twins,[spell('eerie'),spell('sleet')])
 assert.deepEqual(view.locks[0].marks,['lock','none','lock','lock','none'])
 assert.deepEqual(view.locks[0].keys.e,'lock','both e are placed, nothing still rattles')
 assert.deepEqual(view.locks[0].loose,[])
 const level=custom(['level'])
 view=lockpickView(level,[spell('lilac')])
 assert.deepEqual(view.locks[0].marks,['lock','none','rattle','none','none'],'one spare l is left after the first locks')
 assert.equal(lockpickRefusal(level,[],['l','e','v','e']),'length')
 assert.equal(lockpickRefusal(level,[],['l','e','v','e','L']),'letter')
 assert.equal(lockpickRefusal(level,[],'level'),'length')
 assert.equal(lockpickRefusal(custom(['ljubav'],'bs'),[],['l','j','u','b','a']),null,'l and j may also be tried as two letters')
 assert.deepEqual(lockpickView(custom(['ljubav'],'bs'),[['l','j','u','b','a']]).locks[0].marks,['none','none','none','none','none'].with(2,'rattle').with(3,'rattle').with(4,'rattle'))
})

test('four locks take the same word, keep their own gold dials and can open piece by piece',()=>{
 const round=custom(['crown','cream','bread','stone'])
 let view=lockpickView(round,[spell('crane')])
 assert.deepEqual(view.locks.map(l=>l.marks.join(' ')),[
  'lock lock none rattle none','lock lock rattle none rattle','none lock rattle none rattle','none none none lock lock'])
 assert.equal(view.count,7)
 const tries=[spell('crane'),spell('stone'),spell('brown')]
 assert.equal(lockpickRefusal(round,tries.slice(0,1),tries[1]),null,'four locks never force a letter')
 view=lockpickView(round,tries)
 assert.deepEqual(view.locks.map(l=>l.opened),[3,0,0,2])
 assert.deepEqual(view.locks[0].dials,spell('crown'),'crown opened without ever being typed')
 assert.equal(view.locks[3].marks,null,'an open lock ignores later words')
 assert.deepEqual(view.locks[2].dials,['b','r',null,null,null])
 assert.deepEqual([view.tried,view.left,view.solved,view.over],[3,6,false,false])
 const done=[...tries,spell('cream'),spell('bread')]
 view=lockpickView(round,done)
 assert.deepEqual([view.solved,view.score,view.count],[true,95,20])
 assert.equal(lockpickView(round,[...done,spell('bread')]),null)
 const lost=Array(9).fill(spell('fuzzy'))
 view=lockpickView(round,lost)
 assert.deepEqual([view.over,view.solved,view.score],[true,false,0])
 // 19 of 20 dials: still below the worst win.
 const near=custom(['crown','cream','bread','stone'])
 view=lockpickView(near,[spell('crown'),spell('cream'),spell('bread'),spell('stonx'),...Array(5).fill(spell('fuzzy'))])
 assert.deepEqual([view.count,view.score,view.solved],[19,24,false])
 assert.ok(view.score<LOCKPICK_LADDER.at(-1))
})

test('score ladder 100 95 85 70 55 40, otherwise five per locked dial',()=>{
 assert.deepEqual([...LOCKPICK_LADDER],[100,95,85,70,55,40])
 const round=lockpick.generate(25,'easy','en','endless')
 const secret=spell(round.secrets[0])
 const miss=lockpickAlphabet('en').filter(x=>!secret.includes(x)).slice(0,5)
 for(let n=1;n<=6;n++){
  const guesses=[...Array(n-1).fill(miss),secret]
  assert.equal(lockpick.validate(input(round,guesses)),true)
  assert.equal(lockpick.score(input(round,guesses)),LOCKPICK_LADDER[n-1])
 }
 for(let locked=0;locked<5;locked++){
  const partial=secret.map((x,i)=>i<locked?x:miss[i])
  const guesses=Array(6).fill(partial)
  assert.equal(lockpick.validate(input(round,guesses)),true)
  assert.equal(lockpick.score(input(round,guesses)),5*locked)
 }
 const four=lockpick.generate(25,'easy','en','endless','four')
 const answers=four.secrets.map(word=>spell(word))
 const spare=lockpickAlphabet('en').filter(x=>!answers.flat().includes(x)).slice(0,5)
 for(let n=4;n<=9;n++){
  const guesses=[...Array(n-4).fill(spare),...answers]
  assert.equal(lockpick.score(input(four,guesses)),LOCKPICK_LADDER[n-4])
 }
 const short=[...Array(6).fill(spare),...answers.slice(0,3)]
 const dials=lockpickView(four,short).count
 assert.ok(dials>=15&&dials<20)
 assert.equal(lockpick.score(input(four,short)),Math.round(5*dials/4))
})

test('10,000 reproducible boards in four languages, each opened from the feedback alone',t=>{
 const seen=new Map(locales.map(l=>[l,new Set()])),spread={}
 let fours=0
 for(let seed=0;seed<10000;seed++){
  const locale=locales[seed%4],difficulty=levels[seed%3],mode=modes[Math.floor(seed/4)%4]
  const variant=seed%5===4?'four':undefined
  const round=lockpick.generate(seed,difficulty,locale,mode,variant)
  assert.deepEqual(round,lockpick.generate(seed,difficulty,locale,mode,variant))
  assert.equal(round.locks,variant?4:1)
  assert.equal(round.tries,variant?9:6)
  assert.equal(round.version,LOCKPICK_VERSION)
  assert.equal(new Set(round.secrets).size,round.locks)
  for(const word of round.secrets){
   assert.ok(words[locale][difficulty].includes(word))
   seen.get(locale).add(word)
  }
  const {guesses,view}=solve(round)
  assert.ok(view.solved,`${locale} ${difficulty} ${round.secrets} not opened in ${round.tries}`)
  assert.equal(view.count,5*round.locks)
  const play=input(JSON.parse(JSON.stringify(round)),guesses)
  assert.equal(lockpick.validate(play),true)
  assert.equal(lockpick.score(play),LOCKPICK_LADDER[Math.max(0,guesses.length-round.locks)])
  // One word short is not a finished round, one word more is not allowed.
  assert.equal(lockpick.validate(input(round,guesses.slice(0,-1))),false)
  assert.equal(lockpick.validate(input(round,[...guesses,guesses.at(-1)])),false)
  const tag=(variant??'one')+' '+guesses.length
  spread[tag]=(spread[tag]??0)+1
  fours+=variant?1:0
 }
 for(const locale of locales)assert.equal(seen.get(locale).size,pool(locale).length,locale+' has an answer no seed reached')
 assert.equal(fours,2000)
 t.diagnostic('tries used: '+Object.keys(spread).sort().map(k=>k+' × '+spread[k]).join(', '))
})

test('reject doctored rounds, illegal words, unfinished and overlong play',()=>{
 const round=lockpick.generate(7,'medium','hr','daily')
 const secret=spell(round.secrets[0],'hr')
 const letters=lockpickAlphabet('hr')
 const miss=letters.filter(x=>!secret.includes(x)).slice(0,5)
 const win=[miss,secret]
 assert.equal(lockpick.validate(input(round,win)),true)
 assert.equal(lockpick.score(input(round,win)),95)
 const other=words.hr.medium.find(word=>word!==round.secrets[0])
 const four=lockpick.generate(7,'medium','hr','daily','four')
 const bad=[null,undefined,{},{round},input(round,[]),input(round,[miss]),input(round,[secret,secret]),
  input(round,[miss,miss,miss,miss,miss,miss,secret]),input(round,Array(7).fill(miss)),
  input(round,win,NaN),input(round,win,-1),input(round,win,Infinity),
  input(round,[miss,secret.slice(0,4)]),input(round,[miss,[...secret,secret[0]]]),
  input(round,[miss,secret.join('')]),input(round,[miss,secret.with(0,secret[0].toUpperCase())]),
  input(round,[miss,secret.with(1,'x')]),input(round,[miss,secret.with(1,7)]),input(round,[miss,secret.with(1,null)]),
  input(round,[miss.with(0,secret[0]),secret.with(0,miss[0]),secret]),
  input(round,'crown'),{round,moves:null,elapsedMs:10},{round,moves:{guesses:{0:secret,length:1}},elapsedMs:10},
  input({...round,version:'old'},win),input({...round,locale:'en'},win),input({...round,locale:'xx'},win),
  input({...round,difficulty:'easy'},win),input({...round,difficulty:'brutal'},win),input({...round,mode:'solo'},win),
  input({...round,seed:8},win),input({...round,seed:7.5},win),input({...round,seed:'7'},win),
  input({...round,secrets:[other]},[miss,spell(other,'hr')]),input({...round,secrets:[]},win),input({...round,secrets:'x'},win),
  input({...round,tries:9},win),input({...round,locks:4},win),input({...round,locks:2},win),
  input({...four,locks:1,tries:6},[spell(four.secrets[0],'hr')]),input({...four,secrets:four.secrets.toReversed()},four.secrets.map(w=>spell(w,'hr')))]
 for(const invalid of bad){
  assert.equal(lockpick.validate(invalid),false)
  assert.equal(lockpick.score(invalid),0)
 }
 // Extra fields earn nothing, and a mode change alone keeps the same word.
 assert.equal(lockpick.score({...input(round,win),score:100,moves:{guesses:win,score:100,solved:true}}),95)
 assert.deepEqual(lockpick.generate(7,'medium','hr','war').secrets,round.secrets)
 assert.equal(lockpick.validate(input(lockpick.generate(7,'medium','hr','war'),win)),true)
 assert.throws(()=>lockpick.generate(1,'easy','de'),RangeError)
 assert.throws(()=>lockpick.generate(1,'brutal','en'),RangeError)
})

test('daily round is the same for everyone that day and differs by language and variant',()=>{
 const seed=dailySeed('lockpick','2026-12-31')
 assert.deepEqual(lockpick.generate(seed,'easy','bs','daily'),lockpick.generate(seed,'easy','bs','daily'))
 const next=dailySeed('lockpick','2027-01-01')
 const days=new Set(Array.from({length:60},(_,i)=>lockpick.generate(dailySeed('lockpick','2027-01-'+String(1+i%30).padStart(2,'0')+(i<30?'':'x')),'easy','en','daily').secrets[0]))
 assert.ok(days.size>20,'sixty days should not repeat a handful of words')
 assert.notEqual(seed,next)
 const single=lockpick.generate(seed,'easy','en','daily'),four=lockpick.generate(seed,'easy','en','daily','four')
 assert.equal(single.secrets.length,1)
 assert.equal(four.secrets.length,4)
 assert.ok(Object.isFrozen(single)&&Object.isFrozen(single.secrets))
 assert.equal(lockpick.generate(seed,'easy','en','daily','anything-else').locks,1)
})
