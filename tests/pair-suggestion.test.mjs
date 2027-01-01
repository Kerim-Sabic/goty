import assert from 'node:assert/strict'
import test from 'node:test'
import {pairSuggestion} from '../src/pairSuggestion.ts'
import {plotSuggestion} from '../src/plotSuggestion.ts'
import {translate} from '../src/words.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
import {frontierScore,goals,takeIsland} from '../packages/game-core/achievements.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {lockpick,lockpickAlphabet,lockpickLetters} from '../packages/game-core/lockpick.ts'
import {touchdown,touchdownPlace,EARTH_KM,DEG} from '../packages/game-core/touchdown.ts'
import {lasso,lassoSolution} from '../packages/game-core/lasso.ts'
import {perfect,solveRound} from '../packages/game-core/perfect.ts'

const lands=[2,6,3,1,7,4,5,2,0,3,6,4,7,1]
const pairs=[[1,10,'perfect'],[2,9,'touchdown'],[3,13,'lockpick'],[4,12,'top'],[5,11,'lasso']]
const regular=lands.map((_,i)=>i).filter(i=>i!==7&&i!==8)
const locales=['en','bs','hr','sr']
const map=(marks={})=>lands.map((land,id)=>({id,land,capital:id===8,
 score:frontierScore(id,marks),owner:id===7||id===8||marks[id]>goals[id]?0:undefined}))
const play=(save,game)=>reward(save,{game,score:80,day:'2027-01-01',ms:12000,seed:save.rounds,mode:'endless'})
const three=['scale','lasso','top']
const repeat=games=>games.reduce(play,{...init('en'),started:true})
const survey=repeat([...three,...three,...three])
const veteran=play(survey,'perfect')

test('only after both collections, even when the collection helper has no eligible land',()=>{
 const tiles=map({4:80})
 const ridge=repeat([...three,'perfect'])
 for(const [s,expected] of [[init('en'),[]],[ridge,[0]],[survey,[4]],[veteran,[0,4]]]){
   assert.deepEqual(earnedCollections(s).filter(i=>i===0||i===4),expected)
   if(s!==veteran)assert.equal(pairSuggestion(s,tiles),undefined)
 }
 assert.equal(pairSuggestion({...veteran,started:false},tiles),undefined)
 assert.equal(plotSuggestion(veteran,tiles),undefined)
 assert.equal(pairSuggestion(veteran,tiles).kind,'pair')
 const stalled=tiles.map(t=>t.id===12?t:{...t,owner:0})
 assert.equal(plotSuggestion(survey,stalled),undefined)
 assert.equal(pairSuggestion(survey,stalled),undefined)
})

test('all personal ownership masks, order independent, no mutation',()=>{
 const counts=[0,0,0,0,0,0]
 for(let mask=0;mask<4096;mask++){
   const marks=regular.reduce((m,id,i)=>mask&(1<<i)?takeIsland(id,m,100):m,{})
   const tiles=Object.freeze(map(marks).map(Object.freeze))
   const eligible=pairs.filter(([a,b])=>(a in marks)!==(b in marks))
   counts[eligible.length]++
   const tip=pairSuggestion(veteran,tiles)
   assert.deepEqual(pairSuggestion(veteran,[...tiles].reverse()),tip)
   if(!eligible.length)assert.equal(tip,undefined)
   else assert.ok(eligible.some(([a,b,game])=>tip.game===game&&tip.id===(a in marks?b:a)))
 }
 assert.deepEqual(counts,[128,640,1280,1280,640,128])
})

test('only genuine personal wins and open partners, using actual land and plot goals',()=>{
 const tiles=map({4:80})
 assert.equal(pairSuggestion(veteran,tiles.slice(1)),undefined)
 for(const [id,changes] of [[4,[{owner:undefined},{owner:-1},{score:68},{score:60},{score:101},{score:80.1},{score:NaN}]],
   [12,[{owner:0},{owner:1},{score:100},{score:79},{score:undefined},{id:4}]]]){
   for(const patch of [...changes,{capital:true},{cloud:true},{land:17}]){
     const board=map({4:80})
     Object.assign(board[id],patch)
     assert.equal(pairSuggestion(veteran,board),undefined)
   }
 }
 for(const id of [7,8]){
   const board=map({[id]:100})
   Object.assign(board[id],{land:7,capital:false})
   assert.equal(pairSuggestion(veteran,board),undefined)
 }
 tiles[4].land=tiles[12].land=4
 tiles[5].land=tiles[11].land=7
 assert.equal(pairSuggestion(veteran,tiles).game,'lasso')
})

test('stretch before easier wins, concrete cues first, nearest gap then lower id',()=>{
 const pick=marks=>pairSuggestion(veteran,map(marks)).id
 assert.equal(pick({4:80,8:99,11:100,3:55}),12)
 assert.equal(pick({4:90,11:65}),5)
 assert.equal(pick({4:90,11:75}),12)
 assert.equal(pick({4:70,3:55}),13)
})

const details={
 en:['Plot','9 right','≤4 tries','<856 km','Pair 1/2'],
 bs:['Polje','9 tačnih','≤4 pokušaja','<856 km','Par 1/2'],
 hr:['Polje','9 točnih','≤4 pokušaja','<856 km','Par 1/2'],
 sr:['Поље','9 тачних','≤4 покушаја','<856 км','Пар 1/2'],
}
function score(plugin,round,moves){
 const input={round,moves,elapsedMs:30000}
 assert.ok(plugin.validate(input))
 return plugin.score(input)
}
for(const locale of locales)test(locale+' • compact copy and actual single-plot finishes in both directions',()=>{
 const s={...veteran,locale}
 const [plot,right,tries,km,pair]=details[locale]
 for(const [i,j] of pairs)for(const [source,target] of [[i,j],[j,i]]){
   const tip=pairSuggestion(s,map({[source]:100}))
   const cue=({4:right.replace('9','7'),12:right,3:tries.replace('4','5'),13:tries,2:km.replace('856','966'),9:km})[target]??pair
   assert.equal(tip.details,'>'+goals[target]+' · '+cue)
   assert.ok(tip.details.length<=17)
   assert.ok(tip.hint.includes(plot+' '+(source+1)+' · '+translate(locale,'Best 100')))
   assert.ok(tip.hint.includes(translate(locale,'Beat '+goals[target])))
 }
 for(let seed=1;seed<=12;seed++){
   const deal=plugin=>plugin.generate(seed,'easy',locale,'endless')
   const t=deal(top),wins=topTurns(t).map(turn=>turn.winner)
   const l=deal(lockpick),secret=lockpickLetters(l.secrets[0],locale)
   assert.equal(l.locks,1)
   const blanks=lockpickAlphabet(locale).filter(x=>!secret.includes(x))
   const d=deal(touchdown),city=touchdownPlace(d)
   const land=km=>score(touchdown,d,{lon:city.lon,lat:city.lat+(city.lat>0?-1:1)*km/EARTH_KM/DEG})
   const landed=(id,n)=>id in takeIsland(id,{},n)
   for(const [id,k] of [[4,7],[12,9]])for(const n of [k-1,k]){
     const points=score(top,t,{picks:[...wins.slice(0,n),1-wins[n]]})
     assert.equal(landed(id,points),n===k)
     if(n===8)assert.equal(pairSuggestion(s,map({4:points,11:100})).id,12)
   }
   for(const [id,k] of [[3,5],[13,4]])for(const n of [k,k+1]){
     const guesses=[...blanks.slice(0,n-1).map(letter=>Array(5).fill(letter)),secret]
     assert.equal(landed(id,score(lockpick,l,{guesses})),n===k)
   }
   for(const [id,k] of [[2,966],[9,856]]){
     assert.ok(landed(id,land(k-.01)))
     assert.ok(landed(id,land(k)))
     assert.equal(landed(id,land(k+1)),false)
   }
   for(const [plugin,solve,a,b] of [[lasso,lassoSolution,11,5],[perfect,solveRound,10,1]]){
     const r=deal(plugin),points=score(plugin,r,solve(r))
     const marks=takeIsland(a,{},points)
     assert.equal(pairSuggestion(s,map(marks)).id,b)
     assert.equal(pairSuggestion(s,map(takeIsland(b,marks,points))),undefined)
   }
 }
})
