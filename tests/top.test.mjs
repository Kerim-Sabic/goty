import {test} from 'node:test'
import assert from 'node:assert/strict'
import {top,topCards,topKinds,topMark,topName,topScope,topTurns,topValue} from '../packages/game-core/top.ts'
import panels from '../content/top/panels.json' with {type:'json'}
import sources from '../content/top/sources.json' with {type:'json'}
import traffic from '../content/nobody/evidence.json' with {type:'json'}

const languages=['en','bs','hr','sr']
const byId=new Map(Object.values(panels).flat().map(o=>[o.qid,o]))
const result=(round,picks,elapsedMs=50_000)=>({round,moves:{picks},elapsedMs})
const solve=round=>topTurns(round).map(t=>t.winner)
const miss=(moves,i)=>[...moves.slice(0,i),1-moves[i]]

test('10,000 playable, narrowing, deterministic runs across four languages and modes',()=>{
 const coverage=new Set(),lines=new Set()
 for(let seed=0;seed<10_000;seed++){
   const locale=languages[(seed>>2)%4]
   const difficulty=['easy','medium','hard'][seed%3]
   const mode=['daily','endless','duel','war'][(seed>>4)%4]
   const round=top.generate(seed,difficulty,locale,mode)
   const {kind,sequence}=round
   coverage.add([kind,locale,mode,difficulty].join())
   lines.add(sequence.join())
   assert.deepEqual(top.generate(seed,difficulty,'en',mode).sequence,sequence)
   assert.equal(new Set(sequence).size,11)
   const turns=topTurns(round),picks=[]
   const pair=sequence.slice(0,2)
   let gap=Infinity,streak=0,swaps=0
   assert.equal(turns.length,10)
   for(const [i,t] of turns.entries()){
     assert.deepEqual(t.pair.map(o=>o.qid),pair)
     const [a,b]=pair.map(id=>byId.get(id))
     assert.notEqual(topName(a,locale),topName(b,locale))
     assert.notEqual(topMark(a,locale),topMark(b,locale))
     assert.notEqual(topValue(kind,a.value),topValue(kind,b.value))
     assert.equal(t.gap,Math.abs(a.value-b.value))
     assert.ok(t.gap>0&&t.gap<gap)
     gap=t.gap
     const winner=kind==='birth'?Number(a.value>b.value):Number(a.value<b.value)
     assert.equal(t.winner,winner)
     if(i&&picks[i-1]!==winner){streak=0;swaps++}
     assert.ok(++streak<=4)
     picks.push(winner)
     if(i<9)pair[1-winner]=sequence[i+2]
   }
   assert.ok(swaps>=3&&swaps<=6)
   const input=result(round,picks)
   assert.ok(top.validate(input))
   assert.equal(top.score(input),100)
 }
 assert.equal(coverage.size,4*4*4*3)
 assert.ok(lines.size>9500)
})

test('each miss ends immediately, the retained winner scores ten per comparison',()=>{
 for(const kind of topKinds){
   const round=top.generate(topKinds.indexOf(kind),'hard','hr','war')
   const picks=solve(round)
   for(let i=0;i<10;i++){
     const lost=miss(picks,i)
     assert.ok(top.validate(result(round,lost)))
     assert.equal(top.score(result(round,lost)),10*i)
     assert.equal(top.validate(result(round,[...lost,0])),false)
     assert.equal(top.validate(result(round,picks.slice(0,i))),false)
   }
 }
})

test('replay rejects invalid moves, time and tampered rounds without returning a score',()=>{
 const r=top.generate(26,'medium','bs','duel')
 const p=solve(r)
 const reject=input=>{
   assert.equal(top.validate(input),false)
   assert.equal(top.score(input),0)
 }
 for(const moves of [[],null,{},'01',Array(10),[...p,0],['0'],[true],[2],[-1],[0.5],[null]])reject(result(r,moves))
 for(const ms of [NaN,Infinity,-1,599,undefined,'900',null])reject({...result(r,p),elapsedMs:ms})
 for(const changes of [{seed:12},{seed:1.2},{difficulty:'bogus'},{locale:'fr'},{mode:'time'},
   {version:'past'},{kind:'area'},{sequence:[]},{sequence:[...r.sequence].reverse()},{sequence:Array(11)}]){
   reject(result({...r,...changes},p))
 }
 for(const value of [null,{},undefined,{round:r,moves:null,elapsedMs:3000}])reject(value)
 assert.ok(top.validate(result(JSON.parse(JSON.stringify(r)),p,86_400_000)))
})

test('Atlas awards unique revealed entities only, including both sides of the lost pair',()=>{
 for(const locale of languages){
   const r=top.generate(27,'easy',locale)
   const p=solve(r)
   for(let i=0;i<=10;i++){
     const cards=topCards(r,{picks:i===10?p:miss(p,i)})
     assert.equal(cards.length,Math.min(i+2,11))
     assert.equal(new Set(cards.map(c=>c.id)).size,cards.length)
     for(const [j,c] of cards.entries()){
       const f=byId.get(r.sequence[j])
       assert.equal(c.id,'top-views-'+f.qid)
       assert.equal(c.name,topName(f,locale))
       assert.equal(c.art,'games/scales')
       assert.ok(c.description.includes(topValue('views',f.value)))
       assert.ok(c.description.includes(topScope.views[locale]))
     }
   }
   assert.deepEqual(topCards(r,{picks:p.slice(0,5)}),[])
   assert.deepEqual(topCards(r,{picks:[...miss(p,0),1]}),[])
 }
})

test('370 scoped facts have a Wikidata revision and dated evidence, no traffic substitutions',()=>{
 assert.equal(traffic.windowDays,28)
 assert.equal(traffic.end,'2026-12-28')
 assert.equal(byId.size,370)
 assert.equal(Object.keys(sources).length,byId.size)
 for(const kind of topKinds){
   const group=panels[kind]
   for(const locale of languages){
     assert.equal(new Set(group.map(x=>x[locale])).size,group.length)
   }
   for(const f of group){
     assert.match(f.qid,/^Q[1-9]\d*$/)
     assert.ok(languages.every(l=>f[l]&&f[l]===f[l].trim()))
     assert.doesNotMatch(f.sr,/[A-Za-z]/)
     assert.ok(Number.isInteger(f.value)&&f.value>0)
     const [revision,datum,source]=sources[f.qid]
     assert.ok(Number.isInteger(revision)&&revision>0)
     if(kind==='area')assert.ok(Math.abs(f.value-datum)<=f.value*.01)
     if(kind==='mass'){
       assert.ok(Math.abs(datum-source)<.08)
       assert.equal(Math.round(datum),f.value)
       assert.equal(Math.round(source),f.value)
     }
     if(kind==='birth')assert.equal(String(f.value),datum.slice(0,4))
     if(kind==='views'){
       const article=traffic.items[f.qid]
       assert.equal(article.page[0],datum)
       assert.equal(article.days[0],28)
       assert.equal(article.sum[0],f.value)
     }
   }
 }
})
