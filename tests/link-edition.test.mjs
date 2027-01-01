import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dailySeed} from '../packages/game-core/common.ts'
import {lasso,lassoScore,lassoSolution,lassoView,LASSO_VERSION} from '../packages/game-core/lasso.ts'
import {lassoBoard,isLassoBoard,matchesLassoBoard} from '../packages/game-core/lassoReceipt.ts'
import {linkAudit,linkEdition,LINK_EDITION,LINK_EDITION_VERSION} from '../packages/game-core/linkEdition.ts'
import {build,DOMAINS,LOCALES,MAX_LETTERS,MAX_NAME,MIN_WORDS,VERSION} from '../content/lasso/links-v1/build.mjs'

const bank=JSON.parse(readFileSync(new URL('../content/lasso/links-v1/groups.json',import.meta.url),'utf8'))
const legacy=JSON.parse(readFileSync(new URL('../content/lasso/groups.json',import.meta.url),'utf8'))
const levels=['easy','medium','hard']
const wire=value=>JSON.parse(JSON.stringify(value))
const play=(round,pulls,elapsedMs=5000)=>({round,moves:{pulls},elapsedMs})
const untitle=w=>w.charAt(0).toLowerCase()+w.slice(1)
const SEEDS=400

// ------------------------------------------------------------ an independent incidence solver
// Built from groups.json alone, sharing no code with the plugin: every set of four board words that fits any
// category of the bank (as a home word or an `also` word) is a candidate group; count the ways to cover all
// sixteen words with four disjoint candidates.
const fitsOf=new Map(LOCALES.map(locale=>{
  const fits=new Map()
  for(const g of bank[locale])for(const w of [...g.words,...g.also])fits.set(w,[...(fits.get(w)??[]),g.id])
  return [locale,fits]
}))
function solve(round){
  const fits=fitsOf.get(round.locale),words=round.words.map(untitle),byCat=new Map()
  words.forEach((w,i)=>{for(const id of fits.get(w)??[])byCat.set(id,[...(byCat.get(id)??[]),i])})
  const sets=[]
  for(const [id,cells] of byCat){
    const k=cells.length
    for(let a=0;a<k;a++)for(let b=a+1;b<k;b++)for(let c=b+1;c<k;c++)for(let d=c+1;d<k;d++)
      sets.push({id,cells:[cells[a],cells[b],cells[c],cells[d]]})
  }
  const solutions=[]
  const walk=(used,chosen)=>{
    const free=[...Array(16).keys()].find(i=>!used.has(i))
    if(free===undefined){solutions.push(chosen.map(s=>s.cells.join(',')).sort());return}
    for(const s of sets)if(s.cells.includes(free)&&s.cells.every(i=>!used.has(i)))walk(new Set([...used,...s.cells]),[...chosen,s])
  }
  walk(new Set(),[])
  const unique=[...new Set(solutions.map(s=>s.join('|')))]
  const intended=round.groups.map(g=>[...g.members].sort((a,b)=>a-b).join(',')).sort().join('|')
  const owner=new Map(round.groups.flatMap(g=>g.members.map(i=>[i,g.id])))
  const onBoard=new Set(round.groups.map(g=>g.id))
  const lures=words.filter((w,i)=>(fits.get(w)??[]).some(id=>id!==owner.get(i)&&onBoard.has(id))).length
  const decoys=new Set(sets.map(s=>[...s.cells].sort((a,b)=>a-b).join(','))).size-round.groups.length
  return {unique,intended,lures,decoys}
}
const deals=new Map()
const dealt=(locale,level)=>{
  const key=locale+level
  if(!deals.has(key))deals.set(key,Array.from({length:SEEDS},(_,n)=>linkEdition.generate(n*104729+17,level,locale,'endless')))
  return deals.get(key)
}

// ------------------------------------------------------------ the bank

test('the bank is the checked build: 90+ hand-written categories per language, plain words, one home per word',()=>{
  assert.deepEqual(bank,build())
  assert.equal(bank.version,VERSION)
  assert.equal(LINK_EDITION,'links-1')
  assert.equal(LINK_EDITION_VERSION,'links-1.'+VERSION)
  const legacyIds=new Set(LOCALES.flatMap(l=>legacy[l].map(g=>g.id)))
  for(const locale of LOCALES){
    const groups=bank[locale],home=new Map(),names=new Set()
    assert.ok(groups.length>=90,locale+' has '+groups.length)
    for(const g of groups){
      assert.ok(!legacyIds.has(g.id),g.id+' reuses a legacy category id, and with it a legacy collection card')
      assert.ok(DOMAINS.includes(g.domain))
      assert.ok(g.name.length>0&&[...g.name].length<=MAX_NAME&&!names.has(g.name),locale+' '+g.name)
      names.add(g.name)
      assert.ok(g.words.length>=MIN_WORDS,locale+' '+g.id)
      for(const w of g.words){
        assert.equal(w,w.toLowerCase().normalize('NFC'))
        assert.ok([...w].length<=MAX_LETTERS,w)
        assert.ok(locale==='sr'?/^[абвгдђежзијклљмнњопрстћуфхцчџш]+$/.test(w):locale==='en'?/^[a-z]+$/.test(w):/^[a-zčćđšž]+$/.test(w),locale+' '+w)
        assert.ok(!home.has(w),locale+' '+w+' in '+home.get(w)+' and '+g.id)
        home.set(w,g.id)
      }
    }
    for(const g of groups){
      for(const w of g.also)assert.ok(home.has(w)&&home.get(w)!==g.id,locale+' '+g.id+' also '+w)
      for(const c of g.clash)assert.ok(groups.find(x=>x.id===c).clash.includes(g.id),locale+' clash '+g.id+'/'+c)
    }
    for(const d of DOMAINS)assert.ok(groups.filter(g=>g.domain===d).length>=3,locale+' '+d)
    assert.ok(groups.reduce((n,g)=>n+g.also.length,0)>=50,locale+' declares its lures')
  }
})

test('the regional sets: each language side keeps its own categories',()=>{
  const ids=l=>new Set(bank[l].map(g=>g.id))
  assert.ok(ids('en').has('states')&&!ids('bs').has('states'))
  for(const l of ['bs','hr','sr'])assert.ok(ids(l).has('balkan')&&ids(l).has('jela')&&!ids(l).has('dishes'),l)
  assert.ok(bank.sr.every(g=>/^[^a-z]+$/.test(g.name)),'Serbian names are Cyrillic')
  assert.ok(bank.hr.find(g=>g.id==='months').words.includes('siječanj'))
  assert.ok(bank.sr.find(g=>g.id==='months').words.includes('јануар'))
})

// ------------------------------------------------------------ one answer, misdirection by level

test('every dealt board has exactly one solution by an independent incidence solver, and it is the dealt one',()=>{
  for(const locale of LOCALES)for(const level of levels)for(const round of dealt(locale,level)){
    const {unique,intended,lures,decoys}=solve(round)
    assert.deepEqual(unique,[intended],locale+' '+level+' seed '+round.seed+' has '+unique.length+' solutions')
    const mine=linkAudit(round)
    assert.equal(mine.solutions,1)
    assert.equal(mine.lures,lures,'the plugin and the test count the same lures')
    assert.equal(mine.decoys,decoys,'and the same decoy sets')
  }
})

test('the shape of every board: sixteen distinct words, four groups of four, no finished row or column',()=>{
  for(const locale of LOCALES)for(const level of levels)for(const round of dealt(locale,level)){
    assert.equal(round.words.length,16)
    assert.equal(new Set(round.words).size,16)
    assert.deepEqual(round.groups.flatMap(g=>g.members).sort((a,b)=>a-b),[...Array(16).keys()])
    const at=i=>round.groups.findIndex(g=>g.members.includes(i))
    for(let r=0;r<4;r++){
      assert.ok(new Set([0,1,2,3].map(c=>at(r*4+c))).size>1)
      assert.ok(new Set([0,1,2,3].map(c=>at(c*4+r))).size>1)
    }
    for(const g of round.groups){
      const entry=bank[locale].find(e=>e.id===g.id)
      assert.equal(g.name,entry.name)
      for(const i of g.members)assert.ok(entry.words.includes(untitle(round.words[i])),'a word is dealt only in its home category')
    }
  }
})

test('easy, medium and hard differ in how much the board misleads',()=>{
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
  for(const locale of LOCALES){
    const by=Object.fromEntries(levels.map(l=>[l,dealt(locale,l).map(linkAudit)]))
    for(const a of by.easy){assert.equal(a.lures,0);assert.equal(a.decoys,0);assert.equal(a.domains,4)}
    for(const a of by.medium){assert.ok(a.lures>=1&&a.lures<=2,JSON.stringify(a));assert.equal(a.phantoms,0)}
    for(const a of by.hard)assert.ok(a.lures>=3||a.lures>=2&&a.phantoms>=1,JSON.stringify(a))
    const lures=levels.map(l=>mean(by[l].map(a=>a.lures))),decoys=levels.map(l=>mean(by[l].map(a=>a.decoys)))
    const domains=levels.map(l=>mean(by[l].map(a=>a.domains)))
    assert.ok(lures[0]<lures[1]&&lures[1]<lures[2],locale+' lures '+lures)
    assert.ok(decoys[0]<decoys[1]&&decoys[1]<decoys[2],locale+' decoys '+decoys)
    assert.ok(domains[2]<domains[0],locale+' hard boards draw on closer categories '+domains)
  }
})

test('a decoy is a real trap: four words that fit a category, and pulling them snaps a rope',()=>{
  let checked=0
  for(const locale of LOCALES)for(const round of dealt(locale,'hard').slice(0,60)){
    const fits=fitsOf.get(locale),words=round.words.map(untitle)
    const lure=words.findIndex((w,i)=>(fits.get(w)??[]).some(id=>round.groups.some(g=>g.id===id&&!g.members.includes(i))))
    const target=round.groups.find(g=>!g.members.includes(lure)&&fits.get(words[lure]).includes(g.id))
    const pull=[lure,...target.members.slice(0,3)]
    assert.ok(pull.every(i=>fits.get(words[i]).includes(target.id)),'every word of the decoy fits '+target.name)
    assert.deepEqual(lassoView(round,[pull]).hits,[null])
    checked++
  }
  assert.equal(checked,240)
})

test('variety: boards differ from seed to seed and draw on the whole bank',()=>{
  for(const locale of LOCALES){
    const size=bank[locale].length
    for(const level of levels){
      const boards=dealt(locale,level),used=new Set(boards.flatMap(r=>r.groups.map(g=>g.id)))
      assert.ok(new Set(boards.map(r=>r.words.join())).size>=boards.length-1,locale+' '+level+' repeats boards')
      assert.ok(used.size>=(level==='hard'?0.7:0.95)*size,locale+' '+level+' uses only '+used.size+' of '+size)
    }
    const daily=Array.from({length:60},(_,d)=>linkEdition.generate(dailySeed(Date.UTC(2027,1,1)+d*86400000),'medium',locale,'daily'))
    assert.equal(new Set(daily.map(r=>r.words.join())).size,60,'sixty days, sixty boards')
  }
})

// ------------------------------------------------------------ plugin rules, same as legacy Lasso

test('deterministic: the same seed deals the same board, mode only changes the mode, calm only in endless',()=>{
  for(const locale of LOCALES)for(const level of levels){
    const a=linkEdition.generate(42,level,locale,'daily'),b=linkEdition.generate(42,level,locale,'daily')
    assert.deepEqual(a,b)
    assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.words)&&Object.isFrozen(a.groups))
    const duel=linkEdition.generate(42,level,locale,'duel')
    assert.deepEqual({...duel,mode:'daily'},{...a})
    assert.equal(a.version,LINK_EDITION_VERSION)
    assert.equal(a.timed,true)
    assert.equal(linkEdition.generate(42,level,locale,'endless','calm').timed,false)
    assert.equal(linkEdition.generate(42,level,locale,'daily','calm').timed,true)
    assert.deepEqual(Object.keys(a).sort(),['difficulty','groups','locale','mode','seed','timed','version','words'])
  }
  assert.throws(()=>linkEdition.generate(1,'easy','de'),RangeError)
  assert.throws(()=>linkEdition.generate(1,'expert','en'),RangeError)
})

test('scoring is the legacy Lasso score, replayed from the seed, and refuses anything tampered with',()=>{
  for(const locale of LOCALES)for(const level of levels){
    const round=wire(linkEdition.generate(7,level,locale,'duel')),{pulls}=lassoSolution(round)
    assert.ok(linkEdition.validate(play(round,pulls)))
    assert.equal(linkEdition.score(play(round,pulls,5000)),lassoScore(round,lassoView(round,pulls),5000))
    assert.equal(linkEdition.score(play(round,pulls,5000)),100)
    assert.equal(linkEdition.score(play(round,pulls,200000)),80)
    const miss=[round.groups[0].members[0],round.groups[0].members[1],round.groups[1].members[0],round.groups[2].members[0]]
    assert.equal(linkEdition.score(play(round,[miss,...pulls])),lassoScore(round,lassoView(round,[miss,...pulls]),5000))
    assert.equal(linkEdition.validate(play(round,pulls.slice(0,3))),false,'an unfinished board is not a result')
    const swapped={...round,words:[round.words[1],round.words[0],...round.words.slice(2)]}
    assert.equal(linkEdition.score(play(swapped,lassoSolution(swapped).pulls)),0)
    assert.equal(linkEdition.validate(play({...round,version:LASSO_VERSION},pulls)),false)
    assert.equal(linkEdition.validate(play(round,pulls,-1)),false)
    assert.equal(lasso.validate(play(round,pulls)),false,'legacy Lasso never scores a links-1 board')
  }
})

test('legacy Lasso is untouched and its boards are never scored as links-1',()=>{
  assert.equal(LASSO_VERSION,'r1.'+legacy.version)
  for(const locale of LOCALES){
    const old=wire(lasso.generate(99,'hard',locale,'daily')),{pulls}=lassoSolution(old)
    assert.equal(old.version,LASSO_VERSION)
    assert.ok(lasso.validate(play(old,pulls)))
    assert.equal(linkEdition.validate(play(old,pulls)),false)
    assert.equal(linkEdition.score(play(old,pulls)),0)
  }
})

test('the board receipt applies unchanged',()=>{
  for(const locale of LOCALES){
    const round=linkEdition.generate(2027,'medium',locale,'daily'),digest=lassoBoard(round)
    assert.ok(isLassoBoard(digest))
    assert.ok(matchesLassoBoard(round,digest,digest))
    assert.equal(lassoBoard(wire(round)),digest)
    assert.notEqual(lassoBoard(lasso.generate(2027,'medium',locale,'daily')),digest)
    const other={...round,words:[round.words[1],round.words[0],...round.words.slice(2)]}
    assert.equal(matchesLassoBoard(other,digest,digest),false)
  }
})
