// Offline gameplay benchmark. Deals every board through server/registry.ts and scores it
// with the shipped plugins. No tickets, users, timers, network or writes except --out.
// Usage: node --max-old-space-size=256 tools/gameplay-audit.mjs [--boards 1000] [--out dir]
// Second editions: audit({registry:{...registry,perfect:{...entry,edition,editionPlugin}},edition:{perfect:'<id>'}})
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {dailySeed,ids,seedFor,rng,utcDate,clamp} from '../packages/game-core/common.ts'
import {registry as shipped,deal,pluginOf} from '../server/registry.ts'
import {chain,meters,scaleScore} from '../packages/game-core/scale.ts'
import {band,tick,fraction,usesScalePractice,scalePractice} from '../packages/game-core/scalePresentation.ts'
import {lassoView,lassoSolution} from '../packages/game-core/lasso.ts'
import {lockpickAlphabet,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'
import {solveLine,stepDirection} from '../packages/game-core/line.ts'
import {solveRound,polygonCentroid} from '../packages/game-core/perfect.ts'
import {touchdownPlace,wrap} from '../packages/game-core/touchdown.ts'
import {nobodyResult,nobodyPanel,matchNobody,reviewedRoster} from '../packages/game-core/nobody.ts'
import {topTurns} from '../packages/game-core/top.ts'
import {createEndlessSpacing} from '../packages/game-core/endlessSpacing.ts'

const epoch=Date.UTC(2026,11,31)
const digits=n=>+n.toFixed(2)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const pick=(arr,r)=>arr[Math.floor(r()*arr.length)]

export function summary(xs,cut=42){
 const a=[...xs].sort((p,q)=>p-q)
 if(!a.length)return {n:0}
 const pct=f=>digits(a.filter(f).length*100/a.length)
 return {n:a.length,mean:digits(sum(a)/a.length),min:a[0],p10:a[Math.floor(.1*a.length)],median:a[Math.floor(.5*a.length)],
  p90:a[Math.floor(.9*a.length)],max:a.at(-1),['above'+cut+'Pct']:pct(x=>x>cut),atLeast80Pct:pct(x=>x>=80),hundredPct:pct(x=>x===100)}
}

// Routes as launched. Sources: src/Game.tsx launch/battle, server/engine.ts start, packages/game-core/world.ts issue.
export const ROUTES={
 'endless-easy':{mode:'endless',difficulty:'easy',why:'guest and backend Endless, map practice'},
 'daily-medium':{mode:'daily',difficulty:'medium',why:'Daily, dailySeed(game,day)'},
 'duel-medium':{mode:'duel',difficulty:'medium',why:'duel default'},
 'war-medium':{mode:'war',difficulty:'medium',why:'issued war attack ticket'},
 'war-hard':{mode:'war',difficulty:'hard',why:'local battle without an issued attack'},
}
export function dealFor(game,route,i,{locale='en',variant=null,edition=null,scaleRev=null}={}){
 const r=ROUTES[route]
 const seed=r.mode==='daily'?dailySeed(game,utcDate(epoch+i*86400000)):seedFor('gameplay-audit',game,route,variant??'',i)
 const d={game,seed,difficulty:r.difficulty,locale,mode:r.mode,variant}
 if(edition!=null)d.edition=edition
 if(scaleRev!=null)d.scaleRev=scaleRev
 return d
}
function scoreOf(entry,d,round,moves,elapsedMs){
 const p=pluginOf(entry,d),input={round,moves,elapsedMs}
 return p.validate(input)?p.score(input):null
}

// ---------- Nobody
export function nobodyPools({registry=shipped,boards=1000,edition=null}={}){
 const entry=registry.nobody,out={}
 for(const route of Object.keys(ROUTES))for(const locale of ['en','bs']){
  const first=new Map(),sets=new Set()
  for(let i=0;i<boards;i++){
   const round=deal(entry,dealFor('nobody',route,i,{locale,edition}))
   first.set(round.ids[0],(first.get(round.ids[0])??0)+1)
   sets.add(round.ids.join('|'))
  }
  out[route+'/'+locale]={boards,promptsPerBoard:deal(entry,dealFor('nobody',route,0,{locale,edition})).ids.length,
   distinctFirstPrompts:first.size,distinctBoards:sets.size,firstPrompts:Object.fromEntries([...first].sort((a,b)=>b[1]-a[1]))}
 }
 return out
}
export const NOBODY_PROBES=[
 ['kitchen','en',['air fryer','airfryer','tablespoon','salt','olive oil','plate','plane','spoon','spook','fork']],
 ['kitchen','bs',['džezva','dzezva','fildžan','fildzan','tava','lonac']],
 ['instruments','bs',['saz','frula','diple','šargija','sargija','gusle']],
 ['instruments','en',['saz','flute','frula','diple','gusle']],
]
export function nobodyMatches(day='2027-01-02',probes=NOBODY_PROBES){
 const rows=[]
 for(const [prompt,locale,texts] of probes){
  const roster=reviewedRoster(prompt,locale,day)
  for(const text of texts){
   const m=matchNobody(prompt,text,locale,day)
   const a=m&&roster.find(x=>x.qid===m.qid)
   rows.push({prompt,locale,text,accepted:!!m,as:a?a[locale]:null,qid:m?.qid??null,corrected:!!m?.corrected})
  }
 }
 return {day,rosterSizes:Object.fromEntries(probes.map(([p,l])=>[p+'/'+l,reviewedRoster(p,l,day).length])),rows}
}

// ---------- Perfect. error = uniform noise amplitude; fixed = identical gesture every board.
function craft(t,{aim,error},r){
 const {kind}=t,noise=()=>error*(2*r()-1)
 if(kind==='circle'){
  const radius=.27
  return {kind,points:Array.from({length:73},(_,i)=>{const a=i*Math.PI/36,d=radius+.095*noise();return {x:.5+d*Math.cos(a),y:.5+d*Math.sin(a)}})}
 }
 if(kind==='slice'){const y=(aim?polygonCentroid(t.vertices).y:.5)+.22*noise();return {kind,a:{x:0,y},b:{x:1,y}}}
 if(kind==='stopwatch')return {kind,stoppedMs:Math.round(7000+noise()*2600)}
 if(kind==='angle')return {kind,angleDeg:Math.round(clamp((aim?t.targetDeg:90)+89*noise(),1,179))}
 const c=aim?t.target:{h:180,s:50,l:50},ch=(n,span)=>Math.round(clamp(n+span*noise(),0,span*2))
 return {kind,guess:{h:ch(c.h,179.5),s:ch(c.s,50),l:ch(c.l,50)}}
}
export const PERFECT_TIERS={
 random:{aim:false,error:1},
 default:null, // untouched controls: a dot for circle, centre line, 0 ms, mid dial
 fixed:{aim:false,error:0},
 fixedJitter:{aim:false,error:.14},
 approximate:{aim:true,error:.32},
 expert:{aim:true,error:.04},
 supplied:'solve',
}
function perfectMoves(round,tier,r){
 const s=PERFECT_TIERS[tier]
 if(s==='solve')return solveRound(round)
 if(s===null)return {tests:round.tests.map(t=>t.kind==='circle'?{kind:'circle',points:Array(8).fill({x:.5,y:.5})}:
  t.kind==='stopwatch'?{kind:'stopwatch',stoppedMs:0}:craft(t,{aim:false,error:0},r))}
 return {tests:round.tests.map(t=>craft(t,s,r))}
}
export function perfectRoutes({registry=shipped,boards=1000,edition=null,tiers=Object.keys(PERFECT_TIERS)}={}){
 const entry=registry.perfect,out={}
 const routes=[...Object.keys(ROUTES).map(k=>[k,null]),['endless-easy','calm']]
 for(const [route,variant] of routes){
  const scores=Object.fromEntries(tiers.map(t=>[t,[]])),invalid=Object.fromEntries(tiers.map(t=>[t,0]))
  const kinds=new Map()
  for(let i=0;i<boards;i++){
   const d=dealFor('perfect',route,i,{variant,edition}),round=deal(entry,d)
   const k=round.tests.map(t=>t.kind).join('/');kinds.set(k,(kinds.get(k)??0)+1)
   for(const tier of tiers){
    const s=scoreOf(entry,d,round,perfectMoves(round,tier,rng(seedFor('perfect-hand',tier,i))),30000)
    if(s===null)invalid[tier]++
    scores[tier].push(s??0) // rejected submissions score 0, as on the server
   }
  }
  out[route+(variant?'/'+variant:'')]={boards,distinctTestSets:kinds.size,invalid,
   tiers:Object.fromEntries(tiers.map(t=>[t,summary(scores[t])]))}
 }
 return out
}

// ---------- Scale. Three rule sets, each with the control the player sees.
// legacy: per-item slider lo..hi mapped linearly (src/ScaleView.tsx). sight-1 and practice: unit band, log slider.
function scaleControl(round,rules){
 const t=chain[round.piece]
 if(rules==='legacy')return {lo:t.lo,hi:t.hi,step:t.step,at:p=>t.lo+p*(t.hi-t.lo),log:p=>t.lo*(t.hi/t.lo)**p,start:round.start}
 const {lo,hi,step}=band(t.unit)
 return {lo,hi,step,at:p=>lo*(hi/lo)**p,log:p=>lo*(hi/lo)**p,start:round.start}
}
const SCALE_RULES={
 legacy:{scaleRev:null,plugin:'registry'},
 'sight-1':{scaleRev:'sight-1',plugin:'registry'},
 practice:{scaleRev:null,plugin:'practice'},
}
export function scaleRoutes({registry=shipped,boards=1000}={}){
 const entry=registry.scale,out={}
 for(const route of Object.keys(ROUTES))for(const [rules,cfg] of Object.entries(SCALE_RULES)){
  if(rules==='practice'&&route!=='endless-easy')continue
  const s={}
  const add=(k,v)=>(s[k]??=[]).push(v)
  let invalid=0,leak=0
  for(let i=0;i<boards;i++){
   const d=dealFor('scale',route,i,{scaleRev:cfg.scaleRev})
   const round=cfg.plugin==='practice'?scalePractice.generate(d.seed,d.difficulty,d.locale,d.mode):deal(entry,d)
   const t=chain[round.piece],c=scaleControl(round,rules),r=rng(seedFor('scale-hand',route,i))
   const snap=x=>rules==='legacy'?+clamp(Math.round(x/c.step)*c.step,c.lo,c.hi).toFixed(2):tick(x,c.lo,c.hi,c.step)
   const score=g=>{
    const input={round,moves:{guess:snap(g)},elapsedMs:5000}
    const p=cfg.plugin==='practice'?scalePractice:pluginOf(entry,d)
    if(!p.validate(input)){invalid++;return 0}
    return p.score(input)
   }
   add('random',score(c.at(r())))
   add('default',score(c.start))
   add('fixedMidpoint',score(c.at(.5)))
   add('logMidpoint',score(c.log(.5)))
   add('approximate',score(t.truth*2**(.5*(2*r()-1))))
   add('expert',score(t.truth*2**(.05*(2*r()-1))))
   add('supplied',score(t.truth))
   if(rules!=='legacy')add('truthReachable',t.truth>=c.lo&&t.truth<=c.hi?100:0)
   // A truth leak: the midpoint of the control tracks the answer.
   leak+=Math.abs(Math.log2(c.at(.5)/t.truth))<.25?1:0
  }
  out[route+'/'+rules]={boards,invalid,midpointWithinQuarterOctavePct:digits(leak*100/boards),
   tiers:Object.fromEntries(Object.entries(s).map(([k,v])=>[k,summary(v)]))}
 }
 return out
}

// ---------- Normalized skill table, all 8 games. Memory tiers learn only from practice boards (skill-lab.mjs method).
const TIER_LEVEL={random:0,default:'default',fixed:1,approximate:3,expert:5,supplied:6}
const training=[0,0,4,16,64,512]
const point=(lat,lon)=>({lat:clamp(lat,-90,90),lon:wrap(lon)})
const ans=(moves,elapsedMs=12000)=>({moves,elapsedMs})
const positions=Array.from({length:16},(_,i)=>i)
function rope(round,level,mem,r){
 if(level===6)return ans(lassoSolution(round))
 const pulls=[];let view=lassoView(round,pulls)
 while(!view.over){
  const open=positions.filter(i=>!view.taken[i]),cand=[]
  if(level>=2){
   const groups=new Map()
   for(const i of open)for(const key of mem.get(round.words[i])||[]){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i)}
   cand.push(...[...groups.values()].filter(g=>g.length===4))
  }
  if(level===1)for(let i=0;i<16;i+=4)cand.push(positions.slice(i,i+4))
  for(let tries=0;;tries++){
   if(tries>100)throw Error('no legal pull')
   const pull=cand.shift()??open.map(i=>[r(),i]).sort((a,b)=>a[0]-b[0]).slice(0,4).map(x=>x[1])
   const next=lassoView(round,[...pulls,pull])
   if(next){view=next;pulls.push(pull);break}
  }
 }
 return ans({pulls},[90,90,90,65,45,25][level]*1000)
}
function lock(round,level,mem,r){
 const letters=lockpickAlphabet(round.locale),guesses=[]
 let pool=[...mem.values()]
 if(level===6)return ans({guesses:[lockpickLetters(round.secrets[0],round.locale)]})
 for(;;){
  const view=lockpickView(round,guesses)
  if(view.over)break
  const {dials,marks}=view.locks[0]
  if(marks&&pool.length){const last=guesses.at(-1);pool=pool.filter(({word})=>lockpickView({...round,secrets:[word]},[last]).locks[0].marks.join()===marks.join())}
  guesses.push(pool[0]?.letters??dials.map((d,i)=>d??(level===1?letters[i]:pick(letters,r))))
 }
 return ans({guesses},3500*guesses.length)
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
 return ans({path},Math.round(round.parTimeMs*[4,4,3,2,1.3,1,1][level]))
}
function comparison(round,level,mem,r){
 const picks=[],known=new Map()
 for(const {pair,winner} of topTurns(round)){
  const [a,b]=pair.map(f=>known.get(f.qid)??mem.get(f.qid))
  const side=level===6?winner:level===1?0:a===undefined||b===undefined?Number(r()<.5):Number(round.kind==='birth'?a>b:a<b)
  picks.push(side)
  if(side!==winner)break
  for(const f of pair)known.set(f.qid,f.value)
 }
 return ans({picks},picks.length*2200)
}
// Untouched submissions, where the game has one. null: the first action is a choice, not a preset value.
function untouched(game,round){
 if(game==='scale')return ans({guess:round.start},5000)
 if(game==='touchdown')return ans(round.start)
 if(game==='perfect')return ans(perfectMoves(round,'default',()=>.5),30000)
 if(game==='nobody')return ans({answers:round.ids.map(id=>({id,text:null,ms:20000}))},20000*round.ids.length)
 return null
}
function attempt(game,round,l,mem,r){
 if(l==='default')return untouched(game,round)
 switch(game){
  case 'top':return comparison(round,l,mem,r)
  case 'lasso':return rope(round,l,mem,r)
  case 'line':return draw(round,l,r)
  case 'lockpick':return lock(round,l,mem,r)
  case 'perfect':return ans(perfectMoves(round,['random','fixed','fixed','approximate','approximate','expert','supplied'][l],r),30000)
  case 'scale':{
   const t=chain[round.piece]
   const unit=round.start!==undefined&&!(round.start>=t.lo&&round.start<=t.hi)?band(t.unit):null
   const lo=unit?unit.lo:t.lo,hi=unit?unit.hi:t.hi,step=unit?unit.step:t.step
   const x=l===6?t.truth:l===0?lo+(hi-lo)*r():l===1?lo+(hi-lo)*.5:mem.get(round.piece)??round.start
   return ans({guess:+clamp(Math.round(x/step)*step,lo,hi).toFixed(2)},5000)
  }
  case 'touchdown':{
   const loc=l===6?touchdownPlace(round):mem.get(round.qid)
   if(!loc)return ans(l===0?point(Math.asin(2*r()-1)*180/Math.PI,r()*360-180):l===1?point(0,0):round.start)
   const grid=[0,0,20,10,5,1,0][l],q=x=>grid?Math.round(x/grid)*grid:x
   return ans(point(q(loc.lat),q(loc.lon)))
  }
  case 'nobody':{
   const answers=round.ids.map((id,i)=>{
    const options=mem.get(id)
    const guess=l===6?nobodyPanel(round,i).picks.find(p=>p.name.length<=64)?.name:l===0?pick([...mem.values()].flat(),r):l===1?'Paris':options?.[0]
    const text=guess&&nobodyResult(round,i,guess)?guess:null
    return {id,text,ms:text?4000:20000}
   })
   return ans({answers},sum(answers.map(a=>a.ms)))
  }
 }
}
function learn(mem,game,b){
 if(game==='lockpick'){const w=b.secrets[0];mem.set(w,{word:w,letters:lockpickLetters(w,b.locale)})}
 else if(game==='top'){for(const f of topTurns(b)[0].pair)mem.set(f.qid,f.value)}
 else if(game==='lasso'){for(const g of b.groups)for(const i of g.members){const w=b.words[i];mem.set(w,new Set([...(mem.get(w)||[]),g.name]))}}
 else if(game==='nobody'){for(const [i,id] of b.ids.entries())mem.set(id,nobodyResult(b,i,null).missed.map(p=>p.name).filter(n=>n.length<=64))}
 else if(game==='scale')mem.set(b.piece,chain[b.piece].truth)
 else if(game==='touchdown')mem.set(b.qid,touchdownPlace(b))
}
// Practice boards are Endless Easy, the route the app actually offers for practice.
function book(registry,game,locale){
 const mem=training.map(()=>new Map())
 if(game==='line'||game==='perfect')return mem
 for(let i=0;i<training.at(-1);i++){
  const b=deal(registry[game],{game,seed:seedFor('practice',game,i),difficulty:'easy',locale,mode:'endless',variant:null})
  training.forEach((n,l)=>{if(i<n||game==='nobody'&&!l&&i<64)learn(mem[l],game,b)})
 }
 return mem
}
export function skillTable({registry=shipped,boards=1000,routes=['endless-easy','daily-medium','war-medium'],games=ids,edition={}}={}){
 const out={}
 for(const game of games){
  const entry=registry[game];if(!entry)continue
  const mem=book(registry,game,'en')
  for(const route of routes){
   const s={},invalid={}
   for(let i=0;i<boards;i++){
    const d=dealFor(game,route,i,{edition:edition[game]??null}),round=deal(entry,d)
    for(const [tier,l] of Object.entries(TIER_LEVEL)){
     const a=attempt(game,round,l,l==='default'?null:mem[l===6?5:l],rng(seedFor('skill-hand',game,tier,i)))
     if(!a){s[tier]=null;continue}
     const v=scoreOf(entry,d,round,a.moves,a.elapsedMs)
     if(v===null)invalid[tier]=(invalid[tier]??0)+1
     ;(s[tier]??=[]).push(v??0)
    }
   }
   out[game+'/'+route]={boards,invalid,tiers:Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v?summary(v):null]))}
  }
 }
 return out
}

// ---------- Guest versus backend deals.
// Guest: src/Arcade.tsx generateRound. Backend: registry deal. Both call the same generator except where listed.
export function launchDifferences({registry=shipped,boards=1000}={}){
 const scale={boards,guestPractice:0,startDiffers:0,pieceDiffers:0,defaultScoreGuest:[],defaultScoreBackend:[]}
 for(let i=0;i<boards;i++){
  const d=dealFor('scale','endless-easy',i)
  // Guest tickets have no key, kind or challenge; a backend Endless ticket carries its key.
  const guest={id:'scale',seed:d.seed,mode:'endless',difficulty:'easy',locale:'en'}
  if(!usesScalePractice(guest))continue
  scale.guestPractice++
  const g=scalePractice.generate(d.seed,'easy','en','endless'),b=deal(registry.scale,d)
  if(g.start!==b.start)scale.startDiffers++
  if(g.piece!==b.piece||g.reference!==b.reference)scale.pieceDiffers++
  scale.defaultScoreGuest.push(scalePractice.score({round:g,moves:{guess:g.start},elapsedMs:5000}))
  scale.defaultScoreBackend.push(scoreOf(registry.scale,d,b,{guess:b.start},5000)??0)
 }
 scale.backendKeyedUsesPractice=usesScalePractice({id:'scale',seed:dealFor('scale','endless-easy',0).seed,mode:'endless',key:'issued'})
 scale.defaultScoreGuest=summary(scale.defaultScoreGuest);scale.defaultScoreBackend=summary(scale.defaultScoreBackend)
 // Guest Endless for lasso and perfect also reorders seeds four at a time (endlessSpacing.ts).
 const spacing={}
 for(const game of ['lasso','perfect']){
  const space=createEndlessSpacing(),unit=s=>game==='lasso'
   ?deal(registry.lasso,{game,seed:s,difficulty:'easy',locale:'en',mode:'endless',variant:null}).groups.map(g=>g.id)
   :[deal(registry.perfect,{game,seed:s,difficulty:'easy',locale:'en',mode:'endless',variant:null}).tests.map(t=>t.kind).sort().join('/')]
  const n=Math.min(boards,400)
  let raw=0,spaced=0,prevRaw=null,prevSpaced=null
  for(let i=0;i<n;i++){
   const seed=dealFor(game,'endless-easy',i).seed
   const a=unit(seed),b=unit(space(game,'en',seed))
   if(prevRaw)raw+=a.filter(x=>prevRaw.includes(x)).length
   if(prevSpaced)spaced+=b.filter(x=>prevSpaced.includes(x)).length
   prevRaw=a;prevSpaced=b
  }
  spacing[game]={boards:n,sharedUnitsWithPreviousBackend:raw,sharedUnitsWithPreviousGuest:spaced}
 }
 return {scale,spacing}
}

export function audit({boards=1000,registry=shipped,edition={},sections=['nobodyPools','nobodyMatches','perfect','scale','skill','launch']}={}){
 if(!Number.isInteger(boards)||boards<1||boards>20000)throw RangeError('Use 1–20000 boards')
 const result={boards,node:process.version,edition,sections:{}}
 const run={
  nobodyPools:()=>nobodyPools({registry,boards,edition:edition.nobody??null}),
  nobodyMatches:()=>nobodyMatches(),
  perfect:()=>perfectRoutes({registry,boards,edition:edition.perfect??null}),
  scale:()=>scaleRoutes({registry,boards}),
  skill:()=>skillTable({registry,boards,edition}),
  launch:()=>launchDifferences({registry,boards}),
 }
 for(const s of sections){const t=Date.now();result.sections[s]=run[s]();result.sections[s].ms=Date.now()-t}
 return result
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(k,d)=>{const i=process.argv.indexOf(k);return i<0?d:process.argv[i+1]}
 const boards=+arg('--boards',1000),out=arg('--out',null),only=arg('--sections',null)
 const result=audit({boards,...(only?{sections:only.split(',')}:{})})
 const text=JSON.stringify(result,null,1)
 if(out){mkdirSync(out,{recursive:true});writeFileSync(out+'/audit-'+boards+'.json',text)}
 else console.log(text)
}
