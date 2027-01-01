import assert from 'node:assert/strict'
import test from 'node:test'
import {plotSuggestion} from '../src/plotSuggestion.ts'
import {ids} from '../packages/game-core/common.ts'
import {goals,takeIsland,frontierScore} from '../packages/game-core/achievements.ts'
import {earnedCollections,newBook,routeRound,addSection,surveyProgress} from '../packages/game-core/expedition.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {translate} from '../src/words.ts'

// FirstMap rows in reading order. The gameplay helper receives land from the
// caller instead. These fixtures model recorded finishes, not player skill.
const lands=[2,6,3,1,7,4,5,2,0,3,6,4,7,1]
function map(preview={}){
 return lands.map((land,id)=>({id,land,capital:id===8,
   owner:id===7||id===8||preview[id]>goals[id]?0:undefined,score:frontierScore(id,preview)}))
}
const finish=(s,game,score=0)=>reward(s,{game,score,day:'2027-01-01',ms:1000,seed:s.rounds,mode:'endless'})
const start=(locale='en')=>finish({...init(locale),started:true},'scale',62)
const play=(s,...games)=>games.reduce((a,g)=>finish(a,g),s)
const openOnly=(...allow)=>map().map(p=>allow.includes(p.id)?p:{...p,owner:0})

test('first personal map, both openings and Previous from the grove',()=>{
 const s=start()
 assert.equal(plotSuggestion(init(),map()),undefined)
 assert.equal(plotSuggestion({...s,started:false},map()),undefined)
 const bridge=addSection(newBook('en'),0,routeRound(0).start,true,true)
 assert.equal(bridge.steps.length,1)
 for(const save of [s,{...s,bridge},play(s,'scale','scale')]){
   const tip=plotSuggestion(save,map())
   assert.equal(tip.id,6)
   assert.equal(tip.game,'line')
   assert.equal(tip.details,'>61 · Games 1/4')
 }
 assert.equal(plotSuggestion(s,map({6:62})).id,3)
 assert.equal(plotSuggestion(finish({...init(),started:true},'top'),map()).id,3)
})

test('read actual land and score, skip special, owned, capped and invalid plots',()=>{
 const s=start()
 const a=map()
 a[6].land=2
 a[3].land=4
 a[3].score=42
 const tip=plotSuggestion(s,a)
 assert.equal(tip.game,'lasso')
 assert.equal(tip.id,3)
 assert.match(tip.details,/42/)
 for(const patch of [{owner:0},{owner:2},{score:100},{score:undefined},{score:NaN},{score:-1},{cloud:true},{capital:true},{land:9}]){
   const tiles=openOnly(6)
   Object.assign(tiles[6],patch)
   assert.equal(plotSuggestion(s,tiles),undefined)
 }
 const special=openOnly()
 for(const id of [7,8])Object.assign(special[id],{owner:undefined,capital:false,land:4})
 assert.equal(plotSuggestion(s,special),undefined)
 assert.equal(plotSuggestion(s,a.slice(1)),undefined)
})

test('Ridge before Survey, earned sets stop and the remaining path can stand alone',()=>{
 const three=play(start(),'line','line','lasso','lasso')
 assert.equal(plotSuggestion(three,map()).kind,'ridge')
 const four=play(three,'top')
 assert.ok(earnedCollections(four).includes(0))
 assert.equal(plotSuggestion(four,map()).game,'lasso')
 assert.equal(plotSuggestion(four,openOnly(2)),undefined)
 const surveyed=play(three,'scale','scale','line','lasso')
 assert.deepEqual(earnedCollections(surveyed),[4])
 assert.equal(plotSuggestion(surveyed,map()).kind,'ridge')
 assert.equal(plotSuggestion(play(surveyed,'top'),map()),undefined)
 assert.equal(plotSuggestion(three,openOnly(5)).kind,'survey')
 assert.equal(plotSuggestion(three,openOnly()),undefined)
})

test('two plays before one, then retain a second unclaimed plot if possible',()=>{
 const s=play(start(),'perfect','line','nobody')
 const harder=map()
 harder[10].score=70
 assert.equal(plotSuggestion(s,harder).id,10)
 assert.equal(plotSuggestion(play(s,'scale'),map()).id,0)
 assert.equal(plotSuggestion(s,map({10:99})).id,6)
 assert.equal(plotSuggestion(s,openOnly(0)).game,'scale')
 const tied=map().map(t=>({...t,score:59}))
 assert.deepEqual(plotSuggestion(s,tied),plotSuggestion(s,[...tied].reverse()))
})

for(const [locale,ridge,winter] of [
 ['en','Ridge Post','Winter Survey'],['hr','Gorska pošta','Zimska ophodnja'],
 ['bs','Gorska pošta','Zimska patrola'],['sr','Горска пошта','Зимска патрола']
])test(locale+' uses current counts and a strict capture threshold',()=>{
 const s=start(locale),played=play(s,'lockpick','top','line','line','scale','scale')
 for(const world of [0,1,2,3,4,5]){
   const a=Object.freeze(map().map(Object.freeze))
   for(const [save,collection,count,score] of [[s,ridge,'1/4',61],[played,winter,'2/3',61]]){
     const original=structuredClone(save)
     const tip=plotSuggestion({...save,world,history:[]},a)
     assert.ok(tip.details.length<=17&&tip.details.includes(count)&&tip.details.includes(String(score)),tip.details)
     const labels={en:['Games','Rounds'],bs:['Igre','Runde'],hr:['Igre','Runde'],sr:['Игре','Рунде']}
     assert.equal(tip.details,'>61 · '+labels[locale][collection===ridge?0:1]+' '+count)
     assert.ok(tip.hint.includes(translate(locale,'Beat '+score))&&tip.hint.includes(collection)&&tip.hint.includes(count))
     if(collection===winter)assert.ok(tip.hint.endsWith('1/3.'))
     assert.deepEqual(save,original)
   }
 }
})

test('compare the next two wins after Ridge across every trio of other games',()=>{
 const totals=[0,0,0],thresholds=[0,0,0]
 let states=0
 // Each initial game was finished in Play or claimed at one of its plots.
 // Weight each concrete history once. Scale and the starting capital are held.
 const others=ids.filter(g=>g!=='scale')
 function compare(save,preview){
   states++
   for(const policy of [0,1,2]){
     let s=save,v=preview
     for(let turn=0;turn<2;turn++){
       const tiles=map(v)
       const count=t=>s.stats[ids[t.land]]?.count
       const options=tiles.filter(t=>t.owner==null&&count(t)>0&&count(t)<3)
       const pick=policy===2?plotSuggestion(s,tiles):options.sort((a,b)=>
         (policy===1?count(b)-count(a):0)||a.score-b.score||a.id-b.id)[0]
       if(!pick)break
       const {score,land,id}=tiles[pick.id]
       if(!turn)thresholds[policy]+=score
       v=takeIsland(id,v,score+1)
       s=finish(s,ids[land],score+1)
     }
     totals[policy]+=surveyProgress(s.stats)
   }
 }
 function visit(index,left,s,v){
   if(!left)return compare(s,v)
   for(let i=index;i<=others.length-left;i++){
     const game=others[i]
     visit(i+1,left-1,finish(s,game),v)
     for(const t of map(v).filter(p=>p.owner==null&&ids[p.land]===game)){
       visit(i+1,left-1,finish(s,game,t.score+1),takeIsland(t.id,v,t.score+1))
     }
   }
 }
 visit(0,3,start(),{})
 console.log({states,totals,meanFirstTarget:thresholds.map(x=>+(x/states).toFixed(2))})
 assert.equal(states,570)
 assert.deepEqual(totals,[86,225,350])
})
