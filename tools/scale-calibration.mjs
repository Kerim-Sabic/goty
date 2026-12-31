// To Scale calibration. Offline, deterministic, no players, accounts or services.
// Every round is dealt and scored by the shipped plugins: `scale` (legacy, every
// ranked mode today) and `scalePractice` ('sight-1', Endless only today). Both see
// the same seeds, so each comparison is paired. Strategies that pick a parameter
// pick it on TRAINING seeds and are scored on separate HELD-OUT seeds.
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {seedFor,rng,dailySeed,utcDate} from '../packages/game-core/common.ts'
import {scale,chain,meters} from '../packages/game-core/scale.ts'
import {scalePractice,band,tick,shiftSize,resetSize,fraction} from '../packages/game-core/scalePresentation.ts'
import {goals} from '../packages/game-core/achievements.ts'
import {FLOOR,BOSS} from '../packages/game-core/world.ts'

export const LEVELS=['easy','medium','hard']
const digits=(n,p=2)=>Number.isFinite(n)?+n.toFixed(p):null
const pct=(a,b)=>b?digits(100*a/b):0
const roundXP=s=>10+Math.ceil(.6*s)
const factor={cm:.01,m:1,km:1000}
// Repo thresholds. A score must be strictly above a defense to capture (world.ts attack).
export const GATES={
 frontier:42,                 // world.ts: each crew's first frontier hex, a Scale tile at 42
 floor:FLOOR,                 // lowest possible defense
 boss:BOSS,                   // ruins and capital ring strength
 eighty:79                    // "80 or more" is above 79
}
export const ASSUMPTIONS={
 label:'Strategies are scripts, not people. Estimation noise is an assumption, not human evidence.',
 noise:[.15,.3,.6],           // log2 standard deviation of a noisy relative estimate, in octaves
 seeds:'seedFor("scale-cal",set,difficulty,i); training and held-out sets never share a seed',
 elapsedMs:5000,              // validate needs a finite, non-negative time; scores ignore it
 duelTie:'a tie goes to the faster finisher (server/engine.ts winner), so an instant blind input wins ties'
}

// THE TWO RULE SETS. `track` is what a player can learn from the control alone:
// its ends, its start and how a position maps to a value. Nothing else.
export const RULES={
 legacy:{
  plugin:scale,
  deal:(seed,d,mode)=>scale.generate(seed,d,'en',mode),
  track(round){
   const t=chain[round.piece]
   return {lo:t.lo,hi:t.hi,start:round.start,unit:t.unit,at:p=>snapItem(t,t.lo+p*(t.hi-t.lo)),snap:v=>snapItem(t,v)}
  }
 },
 'sight-1':{
  plugin:scalePractice,
  deal:(seed,d)=>scalePractice.generate(seed,d,'en','endless'),
  track(round){
   const t=chain[round.piece],{lo,hi,step}=band(t.unit)
   return {lo,hi,start:round.start,unit:t.unit,at:p=>tick(shiftSize(lo,p,false,lo,hi),lo,hi,step),snap:v=>tick(v,lo,hi,step)}
  }
 }
}
function snapItem(t,v){
 const x=Math.min(t.hi,Math.max(t.lo,Math.round(v/t.step)*t.step))
 return +x.toFixed(2)
}
const score=(rule,round,guess)=>{
 const input={round,moves:{guess},elapsedMs:ASSUMPTIONS.elapsedMs}
 return RULES[rule].plugin.validate(input)?RULES[rule].plugin.score(input):0
}

// STRATEGIES. Each maps (round, track, rng, param) to a guess on the lattice.
// Blind ones see only the track and the displayed reference, never the piece's size.
const refIn=(round,unit)=>meters(chain[round.reference])/factor[unit]
export const STRATEGIES={
 // 101 fixed control positions, 0%..100% of travel.
 position:{blind:true,params:Array.from({length:101},(_,i)=>i/100),guess:(r,t,_,p)=>t.at(p)},
 untouched:{blind:true,params:[null],guess:(r,t)=>t.start},
 // The start scaled by one learned factor: exploits a start built from the truth.
 startScaled:{blind:true,params:Array.from({length:61},(_,i)=>2**((i-30)/40)),guess:(r,t,_,k)=>t.snap(t.start*k)},
 // One learned value per display unit.
 unitConstant:{blind:true,perUnit:true,params:Array.from({length:101},(_,i)=>i/100),guess:(r,t,_,p)=>t.at(p)},
 // The displayed reference converted into the piece's unit, times one learned factor.
 referenceAware:{blind:true,params:Array.from({length:81},(_,i)=>2**((i-40)/16)),guess:(r,t,_,k)=>t.snap(refIn(r,t.unit)*k)},
 // A person's relative estimate: the truth with log-normal error, then the lattice.
 logEstimate:{blind:false,params:ASSUMPTIONS.noise,guess:(r,t,random,sd)=>t.snap(meters(chain[r.piece])/factor[t.unit]*2**(sd*gauss(random)))},
 expert:{blind:false,params:[0],guess:(r,t)=>t.snap(meters(chain[r.piece])/factor[t.unit])}
}
function gauss(random){
 const u=1-random(),v=random()
 return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)
}
export function deal(rule,set,difficulty,n,mode='endless'){
 const rows=[]
 for(let i=0;i<n;i++){
  const seed=seedFor('scale-cal',set,difficulty,i)>>>0||1
  rows.push({seed,round:RULES[rule].deal(seed,difficulty,mode)})
 }
 return rows
}
function play(rule,rows,name,param,unitParams){
 const S=STRATEGIES[name],out=new Int16Array(rows.length)
 rows.forEach(({seed,round},i)=>{
  const t=RULES[rule].track(round)
  const p=unitParams?unitParams[t.unit]:param
  out[i]=score(rule,round,S.guess(round,t,rng(seedFor('scale-cal-noise',seed,name,String(param))),p))
 })
 return out
}
const mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1)
function summary(scores){
 const n=scores.length,above=g=>scores.filter(s=>s>g).length
 const islands=goals.map(g=>above(g)/n)
 return {n,mean:digits(mean(scores)),xp:digits(mean(Array.from(scores,roundXP))),
  over42:pct(above(GATES.frontier),n),over35:pct(above(GATES.floor),n),over65:pct(above(GATES.boss),n),
  at80:pct(above(GATES.eighty),n),hundred:pct(scores.filter(s=>s===100).length,n),
  islands:digits(100*mean(islands))}
}
// Pick the parameter on training rows (by mean), report it on held-out rows.
export function fit(rule,name,train,hold,objective=s=>mean(s)){
 const S=STRATEGIES[name]
 if(S.perUnit){
  const units=[...new Set(train.map(r=>chain[r.round.piece].unit))],best={}
  for(const u of units){
   const rows=train.filter(r=>chain[r.round.piece].unit===u)
   let top=-1
   for(const p of S.params){const v=objective(play(rule,rows,name,p));if(v>top){top=v;best[u]=p}}
  }
  for(const u of ['cm','m','km'])best[u]??=.5
  return {param:best,train:summary(play(rule,train,name,null,best)),hold:summary(play(rule,hold,name,null,best)),scores:play(rule,hold,name,null,best)}
 }
 let top=-Infinity,param=S.params[0]
 for(const p of S.params){const v=objective(play(rule,train,name,p));if(v>top){top=v;param=p}}
 const scores=play(rule,hold,name,param)
 return {param,train:summary(play(rule,train,name,param)),hold:summary(scores),scores}
}

// LEAK PROBE. Under sight-1 the start may depend on the seed and the unit only.
export function leak(n=10000){
 const out={}
 for(const rule of Object.keys(RULES)){
  const rows=deal(rule,'leak','hard',n)
  const byUnit={}
  for(const {round} of rows){
   const t=chain[round.piece]
   ;(byUnit[t.unit]??=[]).push([Math.log(round.start),Math.log(t.truth)])
  }
  out[rule]=Object.fromEntries(Object.entries(byUnit).map(([u,xy])=>[u,{n:xy.length,corr:digits(corr(xy),3)}]))
 }
 // Same seed and unit, different pieces: the sight-1 start must not move.
 let moved=0,checked=0
 for(let s=1;s<=2000;s++)for(const unit of ['cm','m','km']){
  const pieces=chain.map((t,i)=>[t,i]).filter(([t])=>t.unit===unit)
  const starts=new Set(pieces.map(()=>resetSize(s,unit)))
  checked++;if(starts.size!==1)moved++
 }
 // The untouched start's score is what a random tick scores: compare against a seed-shuffled start.
 const rows=deal('sight-1','leak','hard',n)
 const own=rows.map(({round})=>score('sight-1',round,round.start))
 const shuffled=rows.map(({round},i)=>{const other=rows[(i*7919+13)%rows.length].round;return score('sight-1',round,resetSize(rows[(i*7919+13)%rows.length].seed,chain[round.piece].unit))})
 // A unit with one possible answer names the piece: a fixed position there is exact.
 const units={}
 for(const t of chain)(units[t.unit]??=new Set()).add(t.truth)
 const sight=deal('sight-1','leak','hard',n)
 const unitShare=Object.fromEntries(Object.entries(units).map(([u,set])=>[u,{distinctTruths:set.size,
  roundsPct:pct(sight.filter(r=>chain[r.round.piece].unit===u).length,n)}]))
 return {startVsTruth:out,startDependsOnlyOnSeedAndUnit:{checked,moved},units:unitShare,
  untouchedVsForeignStart:{own:summary(own).mean,foreign:summary(shuffled).mean,
   positionRange:[digits(Math.min(...rows.map(r=>fraction(r.round.start,band(chain[r.round.piece].unit).lo,band(chain[r.round.piece].unit).hi))),3),
    digits(Math.max(...rows.map(r=>fraction(r.round.start,band(chain[r.round.piece].unit).lo,band(chain[r.round.piece].unit).hi))),3)]}}
}
function corr(xy){
 const n=xy.length,mx=mean(xy.map(p=>p[0])),my=mean(xy.map(p=>p[1]))
 let a=0,b=0,c=0
 for(const [x,y] of xy){a+=(x-mx)*(y-my);b+=(x-mx)**2;c+=(y-my)**2}
 return b&&c?a/Math.sqrt(b*c):0
}

// DUELS. Paired on the same deal; a tie goes to the faster finisher.
function duel(a,b,aFaster=true){
 let win=0,tie=0,loss=0
 for(let i=0;i<a.length;i++){if(a[i]>b[i])win++;else if(a[i]<b[i])loss++;else tie++}
 return {winPct:pct(win+(aFaster?tie:0),a.length),tiePct:pct(tie,a.length),lossPct:pct(loss+(aFaster?0:tie),a.length)}
}

export function study({train=10000,hold=10000,days=3650}={}){
 const t0=performance.now()
 const result={label:ASSUMPTIONS.label,node:process.version,train,hold,assumptions:ASSUMPTIONS,gates:GATES,levels:{}}
 for(const d of LEVELS){
  const level={}
  for(const rule of Object.keys(RULES)){
   const T=deal(rule,'train',d,train),H=deal(rule,'hold',d,hold)
   const rows={}
   for(const name of Object.keys(STRATEGIES)){
    if(STRATEGIES[name].blind||name==='expert'){
     const f=fit(rule,name,T,H)
     rows[name]={param:f.param,...f.hold,trainMean:f.train.mean}
     if(STRATEGIES[name].blind&&name!=='untouched'){
      // The same family tuned for the capture gate instead of the mean.
      const g=fit(rule,name,T,H,s=>s.filter(x=>x>GATES.frontier).length)
      rows[name].bestFor42={param:g.param,over42:g.hold.over42}
     }
    }else for(const sd of STRATEGIES[name].params){
     const s=play(rule,H,name,sd)
     rows[name+'@'+sd]=summary(s)
    }
   }
   const blind=Object.entries(rows).filter(([k])=>STRATEGIES[k]?.blind)
   rows.bestBlind=blind.reduce((a,b)=>b[1].mean>a[1].mean?b:a)[0]
   rows.bestBlindOver42=Math.max(...blind.map(([,v])=>Math.max(v.over42,v.bestFor42?.over42??0)))
   level[rule]=rows
  }
  // Pairing check: the same seed deals the same piece and reference under both rules.
  const a=deal('legacy','hold',d,hold),b=deal('sight-1','hold',d,hold)
  level.paired=a.every((r,i)=>r.round.piece===b[i].round.piece&&r.round.reference===b[i].round.reference)
  result.levels[d]=level
 }
 // Daily (medium) and duels on held-out Hard deals, against noisy estimates.
 const daily={}
 for(const rule of Object.keys(RULES)){
  const T=deal(rule,'train','medium',train)
  const rows=Array.from({length:days},(_,i)=>{const seed=dailySeed('scale',utcDate(Date.UTC(2027,0,1)+i*864e5));return {seed,round:RULES[rule].deal(seed,'medium','daily')}})
  const best=result.levels.medium[rule].bestBlind
  const f=fit(rule,best,T,rows)
  daily[rule]={strategy:best,param:f.param,...f.hold}
 }
 result.daily={from:'2027-01-01',days,...daily}
 const duels={}
 for(const rule of Object.keys(RULES)){
  const T=deal(rule,'train','hard',train),H=deal(rule,'hold','hard',hold)
  const best=fit(rule,result.levels.hard[rule].bestBlind,T,H).scores
  duels[rule]=Object.fromEntries(ASSUMPTIONS.noise.map(sd=>[ 'vsEstimate@'+sd,duel(best,play(rule,H,'logEstimate',sd))]))
 }
 result.duels={blindStrategy:'best blind on held-out hard, finishing first',...duels}
 result.leak=leak(hold)
 result.ms=Math.round(performance.now()-t0)
 return result
}

// ACTIVATION PROPOSAL. Which rules score a round. The ticket decides, never the clock
// at scoring time, so a stored result, a replay and an archived link keep their rules.
export const ACTIVATION={rev:'sight-1',fromDay:null}
export function rulesFor(ticket,activation=ACTIVATION){
 if(!ticket||ticket.id!=='scale')return
 // A recorded revision is authoritative, including on replays of old results.
 if(ticket.scaleRev==='sight-1')return 'sight-1'
 if(ticket.scaleRev!==undefined)return 'refuse'
 // Unversioned tickets were dealt under legacy rules: history, stored scores, archives.
 return 'legacy'
}
// What the issuer stamps on a NEW ticket. Ranked kinds switch only from a whole UTC day,
// so a Daily, a duel's two seats and every attack of that day share one rule set.
export function stampFor(kind,issuedAt,activation=ACTIVATION){
 if(!activation.fromDay)return kind==='endless'?'sight-1':undefined
 const day=utcDate(issuedAt)
 if(kind==='endless')return 'sight-1'
 return day>=activation.fromDay?'sight-1':undefined
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=k=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:undefined}
 const r=study({train:+(arg('train')??10000),hold:+(arg('hold')??10000),days:+(arg('days')??3650)})
 const text=JSON.stringify(r,null,1),out=arg('out')
 if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,text);console.log('wrote',out,text.length,'bytes in',r.ms,'ms')}
 else console.log(text)
}
