// Lockpick words-1. Serial, low memory:
//   node --max-old-space-size=256 --test --test-concurrency=1 tests/word-edition.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import bank from '../content/lockpick/words-v1/words.json' with {type:'json'}
import {build,tokens,alphabets} from '../content/lockpick/words-v1/build.mjs'
import {dailySeed,rng,seedFor,utcDate} from '../packages/game-core/common.ts'
import {lockpick,lockpickLetters,lockpickView,lockpickKey,lockpickJoin,lockpickAlphabet,LOCKPICK_VERSION} from '../packages/game-core/lockpick.ts'
import {wordEdition,wordEditionPool,wordEditionClass,wordEditionMarks,wordEditionLexicon,solveWordEdition,measureWordEdition,
 WORD_EDITION,WORD_EDITION_VERSION,dailyWord,spacedWord} from '../packages/game-core/wordEdition.ts'

const locales=['en','bs','hr','sr'],levels=['easy','medium','hard'],modes=['daily','endless','duel','war']
const answers=(l,n=5)=>Object.values(bank.locales[l].answers[n]).flat()
const round=(secrets,locale='en',locks=secrets.length)=>({seed:0,difficulty:'easy',mode:'endless',locale,version:WORD_EDITION_VERSION,
 locks,tries:locks===1?6:9,secrets})
const input=(r,guesses)=>({round:r,moves:{guesses},elapsedMs:1000})

test('words.json is the build of the curated sources',()=>{
 assert.deepEqual(bank,build())
 assert.equal(bank.edition,WORD_EDITION)
 assert.equal(WORD_EDITION_VERSION,'words-1.'+bank.version)
})

test('every locale has 200+ five-dial and 80+ four-dial answers, each word in one class',()=>{
 for(const l of locales){
  const b=bank.locales[l],five=answers(l,5),four=answers(l,4)
  assert.ok(five.length>=200,l+' five '+five.length)
  assert.ok(four.length>=80,l+' four '+four.length)
  const all=[...five,...four,...b.guesses[5],...b.guesses[4],...Object.values(b.classes).flat()]
  assert.equal(new Set(all).size,all.length,l+' a word is in two classes')
  for(const [n,list] of [[5,five],[4,four],[5,b.guesses[5]],[4,b.guesses[4]]])for(const w of list){
   assert.equal(w,w.normalize('NFC').toLowerCase(),l+' '+w)
   const t=tokens(l,w)
   assert.equal(t.length,n,l+' '+w)
   assert.deepEqual(t,lockpickLetters(w,l),l+' '+w)
   assert.ok(t.every(x=>alphabets[l].includes(x)&&lockpickAlphabet(l).includes(x)),l+' '+w)
  }
  for(const d of levels){
   const p=wordEditionPool(l,d)
   assert.ok(p.length>=66,l+d)
   assert.deepEqual([...p],[...p].sort((a,b)=>a<b?-1:a>b?1:0))
  }
 }
 assert.ok(answers('sr').every(w=>/^[Ѐ-ӿ]+$/.test(w)),'sr is Cyrillic only')
 assert.ok(['bs','hr'].every(l=>answers(l).every(w=>!/[Ѐ-ӿ]/.test(w))),'bs and hr are Latin')
})

test('multigraph answers are typed dial by dial with the shipped keyboard rules',()=>{
 const LATIN='a b c č ć d dž đ e f g h i j k l lj m n nj o p r s š t u v z ž'.split(' ')
 const type=(l,keys)=>{
  const dials=[]
  for(const k of keys){
   const joined=lockpickJoin(l,dials.at(-1),k)
   if(joined)dials[dials.length-1]=joined
   else{const x=lockpickKey(l,k);assert.ok(x,l+' key '+k);dials.push(x)}
  }
  return dials
 }
 let digraphs=0
 for(const l of ['bs','hr','sr'])for(const w of [...answers(l,5),...answers(l,4)]){
  const dials=lockpickLetters(w,l)
  // bs and hr: type the characters one by one. sr: type the Latin transliteration.
  const keys=l==='sr'?dials.flatMap(c=>[...LATIN[alphabets.sr.indexOf(c)]]):[...w]
  assert.deepEqual(type(l,keys),dials,l+' '+w)
  if(dials.some(d=>d.length>1||'љњџ'.includes(d)))digraphs++
 }
 assert.ok(digraphs>=30,'multigraph answers '+digraphs)
})

test('rounds keep the legacy shape and replay only under their own edition',()=>{
 for(const l of locales)for(const d of levels)for(const m of modes)for(const v of [undefined,'four']){
  const r=wordEdition.generate(25,d,l,m,v),legacy=lockpick.generate(25,d,l,m,v)
  assert.deepEqual(Object.keys(r),Object.keys(legacy))
  assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.secrets))
  assert.deepEqual(r,wordEdition.generate(25,d,l,m,v))
  assert.equal(r.locks,v?4:1);assert.equal(r.tries,v?9:6)
  assert.equal(new Set(r.secrets).size,r.secrets.length)
  assert.ok(r.secrets.every(s=>wordEditionPool(l,d).includes(s)))
  const solution=r.secrets.map(s=>lockpickLetters(s,l))
  const won=input(r,solution)
  assert.equal(wordEdition.validate(won),true)
  assert.equal(wordEdition.score(won),lockpickView(r,solution).score)
  assert.equal(lockpick.validate(won),false,'legacy refuses a words-1 round')
  assert.equal(wordEdition.validate(input(legacy,legacy.secrets.map(s=>lockpickLetters(s,l)))),false,'words-1 refuses a legacy round')
 }
 const r=wordEdition.generate(9,'medium','en','daily')
 assert.equal(wordEdition.validate(input({...r,secrets:['xxxxx']},[[...'xxxxx']])),false)
 assert.equal(wordEdition.validate(input({...r,tries:7},[])),false)
 assert.equal(wordEdition.validate(input(r,[])),false,'an unfinished round is not a result')
 assert.equal(wordEdition.score(input(r,[])),0)
 assert.equal(wordEdition.validate({round:r,moves:{guesses:[]},elapsedMs:-1}),false)
})

test('duplicate letters and multigraphs score exactly like lockpickView',()=>{
 const marks=(r,g)=>lockpickView(r,g).locks[0].marks
 assert.deepEqual(marks(round(['sheep']),[[...'geese']]),['none','rattle','lock','rattle','none'])
 assert.deepEqual(marks(round(['llama']),[[...'lolly']]),['lock','none','rattle','none','none'])
 assert.deepEqual(marks(round(['ljiljan'],'bs'),[['lj','lj','lj','lj','lj']]),['lock','none','lock','none','none'])
 assert.deepEqual(marks(round(['ljiljan'],'bs'),[['a','lj','n','i','lj']]),['rattle','rattle','rattle','rattle','rattle'])
 // Random pairs, one and four locks, against the shipped view.
 const r=rng(20270101)
 let checked=0
 for(const l of locales){
  const words=[...answers(l),...bank.locales[l].guesses[5]].map(w=>lockpickLetters(w,l))
  const letters=lockpickAlphabet(l)
  for(let i=0;i<1500;i++){
   const secret=words[Math.floor(r()*words.length)]
   const guess=r()<.5?words[Math.floor(r()*words.length)]:Array.from({length:5},(_,k)=>r()<.4?secret[Math.floor(r()*5)]:letters[Math.floor(r()*letters.length)])
   assert.deepEqual(wordEditionMarks(secret,guess),[...marks(round([secret.join('')],l),[guess])],l+' '+secret+' '+guess)
   // Four locks: dials already locked by the first word ignore the second.
   const first=words[Math.floor(r()*words.length)],four=round([secret.join(''),'a','b','c'],l,4)
   const v=lockpickView({...four,secrets:[secret.join(''),secret.join(''),secret.join(''),secret.join('')]},[first,guess])
   if(v&&!v.locks[0].opened){
    const before=lockpickView({...four,secrets:[secret.join(''),secret.join(''),secret.join(''),secret.join('')]},[first]).locks[0].dials.map(d=>d!==null)
    if(!before.every(Boolean))assert.deepEqual(wordEditionMarks(secret,guess,before),[...v.locks[0].marks])
   }
   checked++
  }
 }
 assert.equal(checked,6000)
})

test('the solver opens every answer with feedback only and records difficulty',()=>{
 const report={}
 for(const l of locales)for(const d of levels){
  const s=measureWordEdition(l,d)
  report[l+'/'+d]=s
  assert.equal(s.solved,s.boards,l+' '+d+' '+JSON.stringify(s.tries))
  assert.ok(s.worst<=6)
 }
 for(const l of locales)assert.ok(report[l+'/easy'].mean<=report[l+'/hard'].mean+.05,l+' '+JSON.stringify(report))
})

test('the solver also opens four-lock rounds within nine tries on most boards',()=>{
 for(const l of locales){
  let open=0
  const lexicon=wordEditionLexicon(l)
  for(let seed=0;seed<40;seed++){
   const r=wordEdition.generate(seed,'medium',l,'endless','four')
   if(lockpickView(r,solveWordEdition(r,lexicon)).solved)open++
  }
  assert.ok(open>=30,l+' opened '+open+'/40')
 }
})

const DAYS=Array.from({length:1826},(_,i)=>utcDate(Date.UTC(2027,0,1)+i*86400000))
test('stamped Dailies 2027–2031 never repeat a word within 30 days, in every locale and tier',()=>{
 assert.equal(DAYS.at(-1),'2031-12-31')
 for(const l of locales)for(const d of levels){
  const last=new Map(),pool=new Set(wordEditionPool(l,d))
  let shortest=Infinity
  DAYS.forEach((day,i)=>{
   const r=wordEdition.generate(dailySeed('lockpick',day),d,l,'daily',undefined,day)
   assert.equal(r.day,day)
   const [w]=r.secrets
   assert.ok(pool.has(w))
   assert.equal(w,dailyWord(day,d,l))
   if(last.has(w))shortest=Math.min(shortest,i-last.get(w))
   last.set(w,i)
  })
  assert.equal(last.size,pool.size,l+d+' every answer is used')
  assert.ok(shortest>30,l+' '+d+' shortest gap '+shortest)
 }
})

test('a stamped day replays only with its own seed and mode; dayless dealing is unchanged',()=>{
 const day='2027-06-15',seed=dailySeed('lockpick',day)
 for(const l of locales){
  const r=wordEdition.generate(seed,'medium',l,'daily',undefined,day)
  const win=input(r,[lockpickLetters(r.secrets[0],l)])
  assert.equal(wordEdition.validate(win),true)
  assert.equal(wordEdition.score(win),100)
  assert.equal(wordEdition.validate({...win,round:{...r,day:'2027-06-16'}}),false,'forged day')
  assert.equal(wordEdition.validate({...win,round:{...r,seed:seed+1}}),false,'seed of another day')
  assert.equal(wordEdition.validate({...win,round:{...r,mode:'endless'}}),false,'day on a non-Daily')
  assert.equal(wordEdition.validate({...win,round:{...r,day:undefined}}),false,'blank stamp')
  for(const bad of ['2026-12-31','2032-01-01','2027-02-30','27-01-01',7])
   assert.equal(wordEdition.validate({...win,round:{...r,day:bad}}),false,String(bad))
 }
 assert.throws(()=>wordEdition.generate(seed,'medium','en','daily',undefined,'2027-13-01'),RangeError)
 // Elsewhere the day is ignored and the round is exactly the dayless round.
 assert.deepEqual(wordEdition.generate(5,'medium','en','endless',undefined,day),wordEdition.generate(5,'medium','en','endless'))
 assert.deepEqual(wordEdition.generate(seed,'medium','en','daily','four',day),wordEdition.generate(seed,'medium','en','daily','four'))
 assert.equal('day' in wordEdition.generate(seed,'medium','en','daily'),false)
 assert.equal('day' in wordEdition.generate(seed,'medium','en','daily',undefined,null),false)
 // Pinned dayless rounds (words.json 2027-01-01.1).
 assert.deepEqual(wordEdition.generate(5,'medium','en','endless').secrets,['nurse'])
 assert.deepEqual(wordEdition.generate(1283274486,'medium','bs','daily',undefined,'2027-03-04').secrets,['kocka'])
})

test('spacedWord steers returning practice away from the last 20 words, advisory only',()=>{
 for(const l of locales)for(const d of levels){
  const recent=[]
  let skips=0
  for(let i=0;i<300;i++){
   const s=spacedWord(seedFor('practice-test',l,d,i),d,l,recent)
   assert.deepEqual(wordEdition.generate(s.seed,d,l,'endless').secrets,[s.word])
   assert.ok(!recent.slice(-20).includes(s.word),l+d+' '+s.word)
   skips+=s.skipped
   recent.push(s.word)
  }
  assert.ok(skips<300*4,l+d+' skips '+skips)
 }
 const plain=spacedWord(9,'easy','en',[])
 assert.deepEqual(plain,{seed:9,word:wordEdition.generate(9,'easy','en').secrets[0],skipped:0})
 for(const junk of [null,'apple',{},[1,null,{}],Array(50).fill('zzzzz')])assert.deepEqual(spacedWord(9,'easy','en',junk),plain)
 assert.throws(()=>spacedWord(-1,'easy','en',[]),RangeError)
})

test('classification describes guesses without refusing any',()=>{
 for(const l of locales){
  const b=bank.locales[l]
  assert.equal(wordEditionClass(l,answers(l)[0]),'answer')
  if(b.guesses[5][0])assert.equal(wordEditionClass(l,b.guesses[5][0]),'guess')
  for(const [c,list] of Object.entries(b.classes))if(list[0])assert.equal(wordEditionClass(l,list[0]),c)
 }
 assert.equal(wordEditionClass('en','zzzzz'),null)
 assert.equal(wordEditionClass('bs',['lj','i','lj','a','n']),wordEditionClass('bs','ljiljan'))
 // Any five letters stay playable, exactly as in legacy.
 const r=wordEdition.generate(3,'easy','en','endless')
 assert.ok(lockpickView(r,[[...'zzzzz']]))
})

test('legacy Lockpick content and dealing are unchanged',()=>{
 const legacy=createHash('sha256').update(readFileSync(new URL('../content/lockpick/words.json',import.meta.url))).digest('hex')
 assert.equal(legacy,'a51074805d53460ac20e0af383a56dc65f227973af356ca74e20427905099f50')
 assert.equal(LOCKPICK_VERSION,'r1.2026-12-31.1')
 for(const [s,d,l,v,secrets] of [[0,'easy','en',null,['acorn']],[25,'medium','bs',null,['tabla']],
  [4294967295,'hard','sr',null,['звоно']],[7,'medium','hr','four',['hotel','obrok','hlače','vrtić']]])
  assert.deepEqual(lockpick.generate(s,d,l,'endless',v??undefined).secrets,secrets)
})
