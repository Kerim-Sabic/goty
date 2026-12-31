// Offline daily replay only. No tickets, users, timers or writes.
import {pathToFileURL} from 'node:url'
import {dailySeed,ids,seedFor,rng,utcDate,clamp} from '../packages/game-core/common.ts'
import {registry,deal} from '../server/registry.ts'
import {chain,meters,scaleScore} from '../packages/game-core/scale.ts'
import {lassoView,lassoSolution} from '../packages/game-core/lasso.ts'
import {lockpickAlphabet,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'
import {solveLine,stepDirection} from '../packages/game-core/line.ts'
import {solveRound,polygonCentroid,evaluateTest} from '../packages/game-core/perfect.ts'
import {touchdownPlace,wrap} from '../packages/game-core/touchdown.ts'
import {nobodyResult,nobodyPanel} from '../packages/game-core/nobody.ts'
import {topTurns} from '../packages/game-core/top.ts'

const levels=['random','fixed','novice','improving','informed','expert','supplied']
const training=[0,0,4,16,64,512]
const locales=['en','bs','hr','sr']
const epoch=Date.UTC(2026,11,31)
const pick=(arr,r)=>arr[Math.floor(r()*arr.length)]
const digits=n=>+n.toFixed(2)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
function summary(xs){
 const a=[...xs].sort((a,b)=>a-b)
 if(!a.length)return {n:0}
 const pct=f=>digits(a.filter(f).length*100/a.length)
 return {n:a.length,mean:digits(sum(a)/a.length),p10:a[Math.floor(.1*a.length)],median:a[Math.floor(.5*a.length)],
  p90:a[Math.floor(.9*a.length)],hundredPct:pct(x=>x===100),atLeast80Pct:pct(x=>x>=80)}
}
function add(map,k,v){
 if(!map[k])map[k]=[]
 map[k].push(v)
}
const summaries=map=>Object.fromEntries(Object.entries(map).map(([k,v])=>[k,summary(v)]))

// Only the displayed reference in metres and a public unit label enter the prototype.
// A full sweep of the control is 8 octaves. Negative drags shrink.
export function relative(ref,unit){
 if(!Number.isFinite(ref)||ref<=0||!['cm','m','km'].includes(unit))throw RangeError('bad reference')
 const anchor=ref*(unit==='km'?10000:1)
 const drag=octaves=>anchor*2**clamp(octaves,-4,4)
 return {lo:drag(-4),hi:drag(4),start:anchor,drag,at:p=>drag(8*(p-.5)),fine:(x,px)=>drag(Math.log2(x/anchor)+px/164)}
}
const factor={cm:.01,m:1,km:1000}
const snap=(t,x)=>digits(clamp(Math.round(x/t.step)*t.step,t.lo,t.hi))
// Control for the current dealer choosing comparably sized references.
// Unit is the only category. Physical bounds and reset ignore the pair entirely.
export function category(unit){
 const bounds={cm:[.05,3.2],m:[1,512],km:[100000,6400000]}[unit]
 if(!bounds)throw RangeError('bad unit')
 const [lo,hi]=bounds,at=p=>lo*(hi/lo)**p
 return {lo,hi,start:at(.5),at}
}
function ruler(round,prev,stats){
 const item=chain[round.piece],ref=meters(chain[round.reference]),f=factor[item.unit]
 const truth=meters(item),alt=relative(ref,item.unit),cat=category(item.unit)
 const linear=p=>alt.lo+(alt.hi-alt.lo)*p
 const current=p=>snap(item,item.lo+p*(item.hi-item.lo))*f
 const input=guess=>({round,moves:{guess:digits(guess/f)},elapsedMs:5000})
 for(const [name,at,start] of [['shipped',current,round.start*f],['relative',alt.at,alt.start],['category',cat.at,cat.start],['linearRef',linear,alt.start]]){
  const guesses={low:at(0),high:at(1),blind48:at(.48),midpoint:at(.5),unchanged:start,
   repeatDrag:at(.625),repeatMetres:clamp(prev[name]??start,at(0),at(1))}
  for(let [k,x] of Object.entries(guesses)){
   let score
   if(name==='shipped'){
    const a=input(snap(item,x/f)*f)
    if(!registry.scale.plugin.validate(a))throw Error('bad scale input '+JSON.stringify(a))
    score=registry.scale.plugin.score(a)
   }else score=scaleScore(x,truth)
   add(stats,name+'.'+k,score)
  }
  prev[name]=at(.48)
 }
 // Supplied centre plus a two-pixel error on the 164px track at width 320.
 add(stats,'linearRef.plusOne',scaleScore(2*alt.start,truth))
 add(stats,'linearRef.twoPixelOvershoot',scaleScore(clamp(truth+2*(alt.hi-alt.lo)/164,alt.lo,alt.hi),truth))
 const ideal=Math.log2(truth/alt.start)
 add(stats,'category.reachable',truth>=cat.lo&&truth<=cat.hi?100:0)
 add(stats,'relative.fineTwoPixelOvershoot',scaleScore(alt.fine(truth,2),truth))
 add(stats,'relative.reachable',Math.abs(ideal)<=4?100:0)
 add(stats,'relative.twoPixelOvershoot',scaleScore(alt.drag(ideal+16/164),truth))
 add(stats,'shipped.twoPixelOvershoot',registry.scale.plugin.score(input(snap(item,item.truth+2*(item.hi-item.lo)/164)*f)))
}
const point=(lat,lon)=>({lat:clamp(lat,-90,90),lon:wrap(lon)})
const answer=(moves,elapsedMs=12000)=>({moves,elapsedMs})
const positions=Array.from({length:16},(_,i)=>i)
function rope(round,level,mem,r){
 if(level===6)return answer(lassoSolution(round))
 const pulls=[]
 let view=lassoView(round,pulls)
 while(!view.over){
  const open=positions.filter(i=>!view.taken[i])
  const candidates=[]
  if(level>=2){
   const groups=new Map()
   for(const i of open)for(const key of mem.get(round.words[i])||[]){
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(i)
   }
   candidates.push(...[...groups.values()].filter(group=>group.length===4))
  }
  if(level===1)for(let i=0;i<16;i+=4)candidates.push(positions.slice(i,i+4))
  for(let tries=0;;tries++){
   if(tries>100)throw Error('no legal pull')
   const pull=candidates.shift()??open.map(i=>[r(),i]).sort((a,b)=>a[0]-b[0]).slice(0,4).map(x=>x[1])
   const next=lassoView(round,[...pulls,pull])
   if(next){view=next;pulls.push(pull);break}
  }
 }
 return answer({pulls},[90,90,90,65,45,25][level]*1000)
}
function lock(round,level,mem,r){
 const letters=lockpickAlphabet(round.locale)
 const guesses=[]
 let pool=[...mem.values()]
 for(;;){
  const view=lockpickView(round,guesses)
  if(view.over)break
  const {dials,marks}=view.locks[0]
  if(level===6)return answer({guesses:[lockpickLetters(round.secrets[0],round.locale)]})
  // Reproduce the visible feedback on hypotheses. Never read the current secret.
  if(marks&&pool.length){
   const last=guesses.at(-1)
   pool=pool.filter(({word})=>lockpickView({...round,secrets:[word]},[last]).locks[0].marks.join()===marks.join())
  }
  const guess=pool[0]?.letters??dials.map((d,i)=>d??(level===1?letters[i]:pick(letters,r)))
  guesses.push(guess)
 }
 return answer({guesses},3500*guesses.length)
}
function draw(round,level,r){
 let path=[round.waypoints[0]]
 if(level<2){
  const dirs=[[0,1],[1,0],[0,-1],[-1,0]]
  for(let i=0;i<round.cols*round.rows;i++){
   const next=stepDirection(round,path,...(level?dirs[0]:pick(dirs,r)))
   if(next.path.length<=path.length)break
   path=next.path
  }
 }else path=solveLine(round,[0,0,40,100,400,40000,1000000][level])??[]
 return answer({path},Math.round(round.parTimeMs*[4,4,3,2,1.3,1,1][level]))
}
function craft(t,level,r){
 const {kind}=t
 const error=[1,0,.65,.32,.14,.04][level]
 const noise=()=>error*(2*r()-1)
 if(kind==='circle'){
  const radius=.27
  const points=Array.from({length:73},(_,i)=>{
   const a=i*Math.PI/36,d=radius+.095*noise()
   return {x:.5+d*Math.cos(a),y:.5+d*Math.sin(a)}
  })
  return {kind,points}
 }
 if(kind==='slice'){
  const y=(level>=2?polygonCentroid(t.vertices).y:.5)+.22*noise()
  return {kind,a:{x:0,y},b:{x:1,y}}
 }
 if(kind==='stopwatch')return {kind,stoppedMs:Math.round(7000+noise()*2600)}
 if(kind==='angle')return {kind,angleDeg:Math.round(clamp((level>=2?t.targetDeg:90)+89*noise(),1,179))}
 const color=level>=2?t.target:{h:180,s:50,l:50}
 const channel=(n,span)=>Math.round(clamp(n+span*noise(),0,span*2))
 return {kind,guess:{h:channel(color.h,179.5),s:channel(color.s,50),l:channel(color.l,50)}}
}
function comparison(round,level,mem,r){
 const picks=[],known=new Map()
 for(const {pair,winner} of topTurns(round)){
  const [a,b]=pair.map(f=>known.get(f.qid)??mem.get(f.qid))
  const side=level===6?winner:level===1?0:a===undefined||b===undefined?Number(r()<.5):
    Number(round.kind==='birth'?a>b:a<b)
  picks.push(side)
  if(side!==winner)break
  for(const f of pair)known.set(f.qid,f.value)
 }
 return answer({picks},picks.length*2200)
}
function attempt(game,round,l,mem,r){
 switch(game){
  case 'top':return comparison(round,l,mem,r)
  case 'lasso':return rope(round,l,mem,r)
  case 'line':return draw(round,l,r)
  case 'lockpick':return lock(round,l,mem,r)
  case 'perfect':return answer(l===6?solveRound(round):{tests:round.tests.map(t=>craft(t,l,r))},30000)
  case 'scale':{
   const t=chain[round.piece],ref=meters(chain[round.reference])/factor[t.unit]
   const x=l===6?t.truth:l<2?t.lo+(t.hi-t.lo)*(l ? .48 : r()):mem.get(round.piece)??ref
   return answer({guess:snap(t,x)})
  }
  case 'touchdown':{
   const loc=l===6?touchdownPlace(round):mem.get(round.qid)
   if(!loc)return answer(l===0?point(Math.asin(2*r()-1)*180/Math.PI,r()*360-180):l===1?point(0,0):round.start)
   const grid=[0,0,20,10,5,1,0][l],q=x=>grid?Math.round(x/grid)*grid:x
   return answer(point(q(loc.lat),q(loc.lon)))
  }
  case 'nobody':{
   const answers=round.ids.map((id,i)=>{
    const options=mem.get(id)
    const guess=l===6?nobodyPanel(round,i).picks.find(p=>p.name.length<=64)?.name:
      l===0?pick([...mem.values()].flat(),r):l===1?'Paris':options?.[0]
    const text=guess&&nobodyResult(round,i,guess)?guess:null
    return {id,text,ms:text?4000:20000}
   })
   return answer({answers},sum(answers.map(a=>a.ms)))
  }
 }
}
function learn(mem,game,b){
 if(game==='lockpick'){
  const word=b.secrets[0]
  mem.set(word,{word,letters:lockpickLetters(word,b.locale)})
 }else if(game==='top'){
  // Only the opening pair is guaranteed to be revealed.
  for(const f of topTurns(b)[0].pair)mem.set(f.qid,f.value)
 }else if(game==='lasso'){
  for(const g of b.groups)for(const i of g.members){
   const w=b.words[i]
   mem.set(w,new Set([...(mem.get(w)||[]),g.name]))
  }
 }else if(game==='nobody'){
  for(const [i,id] of b.ids.entries())mem.set(id,nobodyResult(b,i,null).missed.map(p=>p.name).filter(n=>n.length<=64))
 }else if(game==='scale')mem.set(b.piece,chain[b.piece].truth)
 else if(game==='touchdown')mem.set(b.qid,touchdownPlace(b))
}
function book(game,locale){
 const memories=levels.map(()=>new Map())
 if(game==='line'||game==='perfect')return memories
 for(let i=0;i<training.at(-1);i++){
  const b=registry[game].plugin.generate(seedFor('practice',game,i),'medium',locale,'endless')
  training.forEach((n,l)=>{if(i<n||game==='nobody'&&!l&&i<64)learn(memories[l],game,b)})
 }
 return memories
}
function topics(game,b){
 switch(game){
  case 'line':return [JSON.stringify([b.waypoints,b.walls])]
  case 'lockpick':return b.secrets
  case 'nobody':return b.ids
  case 'touchdown':return [b.qid]
  case 'lasso':return b.groups.map(g=>g.id).sort()
  case 'top':return b.sequence
  case 'perfect':return b.tests.map(t=>t.kind)
  case 'scale':return [b.piece,b.reference]
 }
}
function probes(game,b,m){
 switch(game){
  case 'line':return {repeatedCell:{path:m.path.map(()=>m.path[0])}}
  case 'lasso':return {repeatedPull:{pulls:Array(4).fill(m.pulls[0])}}
  case 'lockpick':return {sameWord:{guesses:Array(b.tries).fill(Array(5).fill(lockpickAlphabet(b.locale)[0]))}}
  case 'nobody':return {deadline:{answers:m.answers.map(a=>({...a,ms:20000}))},instant:{answers:m.answers.map(a=>({...a,ms:0}))}}
  case 'touchdown':return {outside:{lat:91,lon:0},antimeridian:{lat:0,lon:-180}}
  case 'scale':return {halfStep:{guess:m.guess+chain[b.piece].step/2},nonfinite:{guess:Infinity}}
  case 'top':return {excess:{picks:[...m.picks,0]},prefix:{picks:m.picks.slice(0,1)}}
  case 'perfect':return {missing:{tests:m.tests.slice(1)},neutral:{tests:b.tests.map(t=>t.kind==='circle'?{kind:'circle',points:Array(8).fill({x:.5,y:.5})}:craft(t,1,()=>.5))}}
 }
}
export function study(days=1024){
 if(!Number.isInteger(days)||days<1||days>10000)throw RangeError('Use 1–10000 days')
 const result={days,start:utcDate(epoch),end:utcDate(epoch+(days-1)*86400000),node:process.version,games:{}}
 for(const game of ids){
  const entry=registry[game],{plugin}=entry
  const langs=['lockpick','lasso','nobody'].includes(game)?locales:['en']
  const scores={},ranges={},rulers={},fixedCraft={},edge={},content={},versions=new Set(),prev={}
  const misses={},samples={},retention={}
  for(const locale of langs){
   const mem=book(game,locale),distinct=new Set(),boards=new Set(),counts=new Map()
   const local={},seenDaily=new Map(),recall={}
   for(let i=0;i<days;i++){
    const stamp=epoch+i*86400000,seed=dailySeed(game,utcDate(stamp))
    const ticket={game,locale,seed,difficulty:'medium',mode:'daily',variant:null}
    const round=deal(entry,ticket,
     game==='nobody'?{locale,cutoffMs:stamp,counts:{}}:undefined)
    if(round.version)versions.add(round.version)
    const tags=topics(game,round)
    for(const t of game==='scale'?tags.slice(0,1):tags){
     distinct.add(t)
     counts.set(t,(counts.get(t)||0)+1)
    }
    boards.add(JSON.stringify(tags))
    if(game==='nobody'){
     // Use only earlier daily reveals. The first time a question appears,
     // time out and record its five visible misses. No changing crowd in this study.
     const moves=attempt(game,round,5,seenDaily,()=>0)
     const replay={...moves,round}
     if(!plugin.validate(replay)||moves.elapsedMs<entry.floor(moves.moves))throw Error('invalid recall')
     add(recall,i<7?'week1':i<28?'days8to28':'later',plugin.score(replay))
     // Paired sensitivity probe only. Concentrate one prior's weight of
     // hypothetical previous observations on each replayed answer.
     const counts={}
     moves.moves.answers.forEach(({id,text},j)=>{
      if(text)counts[id]={[nobodyResult(round,j,text).pick.qid]:200}
     })
     const stressed={...moves,round:deal(entry,ticket,{locale,cutoffMs:stamp,counts})}
     if(!plugin.validate(stressed))throw Error('invalid sensitivity replay')
     if(i>=28)add(recall,'laterConcentrated200',plugin.score(stressed))
     for(let j=0;j<round.ids.length;j++){
      const id=round.ids[j]
      if(!seenDaily.has(id))seenDaily.set(id,nobodyResult(round,j,null).missed.map(p=>p.name).filter(n=>n.length<=64))
     }
    }
    if(game==='scale')ruler(round,prev,rulers)
    for(const [l,name] of levels.entries()){
     const input={round,...attempt(game,round,l,mem[l],rng(seedFor('play',game,seed,name)))}
     const valid=plugin.validate(input),score=plugin.score(input)
     if(!valid){
      if(game!=='line'||l===6||score!==0)throw Error([game,locale,name,i,JSON.stringify(input.moves).slice(0,150)].join(' '))
      misses[name]=(misses[name]||0)+1
     }
     if(!Number.isInteger(score)||score<0||score>100||valid&&input.elapsedMs<entry.floor(input.moves))throw Error('unexpected score or clock '+game)
     add(scores,name,score);add(local,name,score)
     if(l===1&&game==='perfect')round.tests.forEach((t,j)=>add(fixedCraft,t.kind,evaluateTest(t,input.moves.tests[j],round.difficulty).score))
     if(l===6&&locale==='en'){
      const test=(key,moves,elapsedMs)=>{
       const sample={round,moves,elapsedMs}
       const ok=plugin.validate(sample)
       const item=edge[key]??={accepted:0,aboveFloor:0,highest:0}
       if(ok){
        item.accepted++
        if(elapsedMs>=entry.floor(moves))item.aboveFloor++
        item.highest=Math.max(item.highest,plugin.score(sample))
       }
      }
      test('zeroTime',input.moves,0)
      test('negativeTime',input.moves,-1)
      for(const [k,m] of Object.entries(probes(game,round,input.moves)))test(k,m,120000)
     }
    }
   }
   if(game==='nobody')retention[locale]=summaries(recall)
   content[locale]={items:distinct.size,patterns:boards.size,mostOccurrences:Math.max(...counts.values())}
   samples[locale]=Object.fromEntries(Object.entries(local).map(([k,a])=>[k,digits(sum(a)/a.length)]))
  }
  for(const [name,values] of Object.entries(scores)){
   const diff=values.map((v,i)=>v-scores.fixed[i])
   ranges[name]={wins:diff.filter(x=>x>0).length,ties:diff.filter(x=>x===0).length,losses:diff.filter(x=>x<0).length}
  }
  result.games[game]={versions:[...versions],scores:summaries(scores),vsFixed:ranges,unfinished:misses,content,localeMeans:samples,edge}
  if(game==='nobody')result.recall=retention
  if(game==='scale')result.rulers=summaries(rulers)
  if(game==='perfect')result.fixedCraft=summaries(fixedCraft)
 }
 return result
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=study(Number(process.argv[2]??1024))
 console.log(JSON.stringify(report,null,2))
}
