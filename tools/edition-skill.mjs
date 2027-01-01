// Edition skill lab. Plays the rule sets a current client is dealt today (the stamped editions of
// currentPlay.ts, To Scale at the revision localScaleSchedule names for the day, and legacy Line) through server/registry.ts deal/pluginOf/floorOf,
// with deterministic simulated players of graded knowledge. Offline: no tickets are written except
// on an in-memory engine for the cross-check, no network, no timers, no writes except --out.
// Usage (serial, low memory):
//   node --no-warnings --max-old-space-size=256 tools/edition-skill.mjs [--boards 200] [--engine 4]
//     [--games a,b] [--locales en,bs] [--routes endless-easy,daily-medium] [--budget-ms 600000] [--heap-mb 200] [--out dir]
// Simulated players are models, not people: nothing here measures enjoyment or satisfaction.
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {dailySeed,ids,seedFor,rng,shuffle,utcDate} from '../packages/game-core/common.ts'
import {registry as shipped,deal,pluginOf,floorOf} from '../server/registry.ts'
import {freshEdition,localScaleSchedule,localSchedule,readyEditions} from '../packages/game-core/currentPlay.ts'
import {revisionOn,CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision.ts'
import {sessionPanel,sessionResult} from '../packages/game-core/answerSession.ts'
import {discoveryCatalog} from '../packages/game-core/rare.ts'
import {PROMPT_MS} from '../packages/game-core/nobody.ts'
import {lockpickAlphabet,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'
import {wordEditionLexicon,wordEditionMarks,solveWordEdition} from '../packages/game-core/wordEdition.ts'
import {chain} from '../packages/game-core/scale.ts'
import {band,tick} from '../packages/game-core/scalePresentation.ts'
import {atlasPlace} from '../packages/game-core/atlasEdition.ts'
import {lassoView,lassoSolution} from '../packages/game-core/lasso.ts'
import {createEngine,LIMIT_MS} from '../server/engine.ts'
import {LASSO_RECEIPT,lassoBoard,matchesLassoBoard} from '../packages/game-core/lassoReceipt.ts'
import {solveLine,stepDirection,isPathComplete,undoStep} from '../packages/game-core/line.ts'
import {compareTurns} from '../packages/game-core/compareEdition.ts'
import {attempt as instrumentAttempt} from './gameplay-calibration.mjs'
import {instinctFloor} from '../packages/game-core/instinct.ts'
import bank from '../content/lasso/links-v1/groups.json' with {type:'json'}
import places from '../content/touchdown/atlas/places.json' with {type:'json'}

export const GAMES=ids
export const LOCALES=['en','bs','hr','sr']
const DAY=86_400_000
const FIRST_DAY=Date.UTC(2027,0,1)
export const MAX_DAILY=1826 // 2027-01-01 .. 2031-12-31, the window every edition schedule covers
// Routes as launched (src/Game.tsx, server/engine.ts, world.ts). Daily boards are consecutive UTC days from 2027-01-01.
export const ROUTES={
 'endless-easy':{mode:'endless',difficulty:'easy'},
 'daily-medium':{mode:'daily',difficulty:'medium'},
 'duel-medium':{mode:'duel',difficulty:'medium'},
 'war-medium':{mode:'war',difficulty:'medium'},
 'war-hard':{mode:'war',difficulty:'hard'},
}
const digits=n=>+n.toFixed(2)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const unit=(...k)=>rng(seedFor('edition-skill',...k))
/** A stable belief error in [-1,1], fixed per item and player tier, the same on every board. */
const belief=(...k)=>2*unit('belief',...k)()-1

// ---------------------------------------------------------------- deals
/** What a current client is dealt on this UTC day: readyEditions through freshEdition, Scale through
 * revisionOn(localScaleSchedule) (whatever revision the preview schedule names for that day), Line legacy. */
export function stampFor(game,day){
 if(game==='scale')return {scaleRev:revisionOn(localScaleSchedule,day)??null}
 const edition=game==='line'?undefined:freshEdition(game,day)
 return {edition:edition??null}
}
export function dealFor(game,route,i,locale){
 const r=ROUTES[route]
 if(!r)throw RangeError('route')
 const daily=r.mode==='daily'
 if(daily&&i>=MAX_DAILY)throw RangeError('Daily boards run out after '+MAX_DAILY+' days')
 const day=daily?utcDate(FIRST_DAY+i*DAY):utcDate(FIRST_DAY+30*DAY)
 const seed=daily?dailySeed(game,day):seedFor('edition-skill',game,route,i)
 return {game,seed,difficulty:r.difficulty,locale,mode:r.mode,variant:r.mode==='endless'?game==='perfect'?'range-2':game==='nobody'?'field-3':null:null,day:daily?day:null,dailyRev:null,...stampFor(game,day)}
}
/**
 * The server's settle path (server/engine.ts finish): expiry, floor, board receipt and stamped plugin. As on the engine, a
 * throw inside validate or score is an invalid move and a score outside 0..100 is 'server'. A throw before the
 * rules run (an unknown stamp) is 'throws:<message>', which the engine answers with a 500 'server'.
 */
export function settle(entry,d,round,moves,elapsedMs,ticket){
 if(elapsedMs>LIMIT_MS[d.mode])return {refused:'expired'}
 let p
 try{
  if(!Number.isFinite(elapsedMs)||elapsedMs<floorOf(entry,d,moves))return {refused:'too_fast'}
  p=pluginOf(entry,d)
  if(d.game==='lasso'&&!matchesLassoBoard(round,ticket?ticket.lassoBoard:lassoBoard(round),moves?.board))return {refused:'upgrade'}
 }catch(e){return {refused:'throws:'+(e?.message??e)}}
 const input={round,moves,elapsedMs}
 let score=-1
 try{if(p.validate(input))score=p.score(input)}catch{}
 if(score===-1)return {refused:'invalid_moves'}
 if(!Number.isInteger(score)||score<0||score>100)return {refused:'server'}
 return {score}
}

// ---------------------------------------------------------------- players
// Each tier: {blind:true} marks players with no knowledge of the board's answer. repeat:true marks
// the same button, value or choice on every board. Tiers return {moves,elapsedMs}.
const answer=(moves,elapsedMs)=>({moves,elapsedMs})

// Nobody discovery-1. A typed answer the matcher refuses is never submitted: the player skips instead.
const STOCK={en:['dog','red','apple','water','bread','car'],bs:['pas','crvena','jabuka','voda','hljeb','auto'],
 hr:['pas','crvena','jabuka','voda','kruh','auto'],sr:['пас','црвена','јабука','вода','хлеб','ауто']}
let anyAnswer
function nobodyPlay(round,tries){
 const answers=round.ids.map((id,i)=>{
  for(const text of tries(i))if(text&&text.length<=64&&sessionResult(round,i,text))return {id,text,ms:6000}
  return {id,text:null,ms:PROMPT_MS}
 })
 return answer({answers},sum(answers.map(a=>a.ms)))
}
const nobodyTiers={
 'blind-skip':{blind:true,repeat:true,play:r=>nobodyPlay(r,()=>[])},
 'blind-stock':{blind:true,repeat:true,play:r=>nobodyPlay(r,()=>STOCK[r.locale])},
 'blind-random':{blind:true,play:(r,k)=>{
  anyAnswer??=Object.fromEntries(LOCALES.map(l=>[l,discoveryCatalog.flatMap(c=>c.answers.map(a=>a[l]).filter(Boolean))]))
  const pool=anyAnswer[r.locale],x=unit('nobody-any',k)
  return nobodyPlay(r,()=>Array.from({length:3},()=>pool[Math.floor(x()*pool.length)]))
 }},
 // Knows the category, names what most people name first.
 intermediate:{play:r=>nobodyPlay(r,i=>sessionPanel(r,i).picks.map(p=>p.name).reverse())},
 // Knows the category, any fitting answer.
 near:{play:(r,k)=>nobodyPlay(r,i=>shuffle(sessionPanel(r,i).picks.map(p=>p.name),seedFor('nobody-near',k,i)))},
 // Knows which fitting answers are rare.
 expert:{play:r=>nobodyPlay(r,i=>sessionPanel(r,i).picks.map(p=>p.name))},
}

// Lockpick words-1. One lock (no 'four' variant on these routes). Locked dials must be kept.
const lexicons=new Map()
const lexicon=(l,scope)=>{const k=l+scope;if(!lexicons.has(k))lexicons.set(k,wordEditionLexicon(l,scope));return lexicons.get(k)}
function keepLocks(guess,view){
 const dials=view?.locks[0].dials
 return dials?guess.map((x,i)=>dials[i]??x):guess
}
function lockLoop(round,next){
 const guesses=[]
 for(;;){
  const view=lockpickView(round,guesses)
  if(!view)throw Error('illegal guess')
  if(view.over)break
  guesses.push(keepLocks(next(view,guesses),guesses.length?view:null))
 }
 return answer({guesses},3500*guesses.length)
}
function consistent(round,candidates,guesses,full){
 let set=candidates,locked=Array(5).fill(false)
 for(let n=1;n<=guesses.length;n++){
  const g=guesses[n-1],lock=lockpickView(round,guesses.slice(0,n)).locks[0],seen=lock.marks.join()
  const before=locked
  set=set.filter(c=>c.join('')!==g.join('')&&(full?wordEditionMarks(c,g,before).join()===seen:
   lock.marks.every((m,i)=>before[i]||(m==='lock')===(c[i]===g[i]))))
  locked=lock.dials.map(d=>d!==null)
 }
 return set
}
const lockTiers={
 'blind-repeat':{blind:true,repeat:true,play:r=>{const w=lexicon(r.locale,'answers')[0];return lockLoop(r,()=>w)}},
 'blind-list':{blind:true,repeat:true,play:r=>{const lex=lexicon(r.locale,'answers'),list=[0,1,2,3,4,5].map(i=>lex[Math.floor(i*lex.length/6)])
  return lockLoop(r,(v,g)=>list[g.length])}},
 'blind-random':{blind:true,play:(r,k)=>{const x=unit('lock-letters',k),abc=lockpickAlphabet(r.locale)
  return lockLoop(r,()=>Array.from({length:5},()=>abc[Math.floor(x()*abc.length)]))}},
 // Knows the answer words, reads only which dials locked.
 intermediate:{play:(r,k)=>{const x=unit('lock-mid',k)
  return lockLoop(r,(v,g)=>{const s=consistent(r,lexicon(r.locale,'answers'),g,false);return s[Math.floor(x()*s.length)]})}},
 // Knows every playable word and reads all feedback, guesses any word still possible.
 near:{play:(r,k)=>{const x=unit('lock-near',k)
  return lockLoop(r,(v,g)=>{const s=consistent(r,lexicon(r.locale,'known'),g,true);return s[Math.floor(x()*s.length)]})}},
 // Minimax solver over the known lexicon (wordEdition.ts).
 expert:{play:r=>{const guesses=solveWordEdition(r);return answer({guesses},3500*guesses.length)}},
}

// To Scale sight-1. The slider is the unit band on a log scale; a guess snaps to its tick.
const scaleGuess=(r,v)=>{const {lo,hi,step}=band(chain[r.piece].unit);return {guess:tick(v,lo,hi,step)}}
let scaleConstants
function learnedScale(){
 // Best single value per unit over 400 practice boards (seeds disjoint from the measured ones).
 if(scaleConstants)return scaleConstants
 const seen={}
 for(let i=0;i<400;i++){const r=sightRound(seedFor('practice','scale',i));(seen[chain[r.piece].unit]??=[]).push(chain[r.piece].truth)}
 scaleConstants={}
 for(const [u,truths] of Object.entries(seen)){
  const {lo,hi,step}=band(u);let best=[-1,lo]
  for(let p=0;p<=200;p++){const g=tick(lo*(hi/lo)**(p/200),lo,hi,step)
   const s=sum(truths.map(t=>Math.round(clamp(100-100*Math.abs(Math.log2(g/t)),0,100))))/truths.length
   if(s>best[0])best=[s,g]}
  scaleConstants[u]=best[1]
 }
 return scaleConstants
}
// Practice deals use the revision a casual round gets on the measured non-Daily day.
const sightRound=seed=>deal(shipped.scale,{game:'scale',seed,difficulty:'easy',locale:'en',mode:'endless',variant:null,
 scaleRev:stampFor('scale',utcDate(FIRST_DAY+30*DAY)).scaleRev})
const octaves=(r,tier,width)=>chain[r.piece].truth*2**(width*belief('scale',r.piece,tier))
const scaleTiers={
 'blind-untouched':{blind:true,repeat:true,play:r=>answer({guess:r.start},5000)},
 'blind-midpoint':{blind:true,repeat:true,play:r=>{const {lo,hi}=band(chain[r.piece].unit);return answer(scaleGuess(r,Math.sqrt(lo*hi)),5000)}},
 'blind-learned':{blind:true,repeat:true,play:r=>answer(scaleGuess(r,learnedScale()[chain[r.piece].unit]),5000)},
 'blind-random':{blind:true,play:(r,k)=>{const {lo,hi}=band(chain[r.piece].unit);return answer(scaleGuess(r,lo*(hi/lo)**unit('scale-any',k)()),5000)}},
 intermediate:{play:r=>answer(scaleGuess(r,octaves(r,'mid',1)),5000)},
 near:{play:r=>answer(scaleGuess(r,octaves(r,'near',.35)),5000)},
 expert:{play:r=>answer(scaleGuess(r,octaves(r,'expert',.08)),5000)},
}

// Touchdown atlas-1.
const R=6371,rad=Math.PI/180
const wrapLon=x=>((x+180)%360+360)%360-180
function km(a,b){
 const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(wrapLon(b.lon-a.lon)*rad/2)**2
 return 2*R*Math.asin(Math.sqrt(clamp(h,0,1)))
}
const atlasPoints=d=>Math.round(clamp(100*Math.exp(-d/1500),0,100))
/** A point `distance` km from p along a bearing, both fixed per place and tier. */
function offset(p,distance,tier){
 const b=Math.PI*(1+belief('atlas-bearing',p.qid,tier)),d=distance/R,la=p.lat*rad
 const lat=Math.asin(Math.sin(la)*Math.cos(d)+Math.cos(la)*Math.sin(d)*Math.cos(b))
 const lon=p.lon*rad+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(la),Math.cos(d)-Math.sin(la)*Math.sin(lat))
 return {lat:+(lat/rad).toFixed(4),lon:+wrapLon(lon/rad).toFixed(4)}
}
let atlasConstants,regionCentres
function learnedAtlas(difficulty){
 // Best fixed pin per difficulty over 400 practice deals, on a 5 degree grid.
 atlasConstants??={}
 if(atlasConstants[difficulty])return atlasConstants[difficulty]
 const seen=Array.from({length:400},(_,i)=>atlasPlace(deal(shipped.touchdown,{game:'touchdown',seed:seedFor('practice','atlas',i),
  difficulty,locale:'en',mode:'endless',variant:null,edition:'atlas-1'})))
 let best=[-1,null]
 for(let lat=-60;lat<=75;lat+=5)for(let lon=-180;lon<180;lon+=5){
  const s=sum(seen.map(p=>atlasPoints(km({lat,lon},p))))
  if(s>best[0])best=[s,{lat,lon}]
 }
 return atlasConstants[difficulty]=best[1]
}
function regionCentre(region){
 regionCentres??=Object.fromEntries([...new Set(places.map(p=>p.region))].map(g=>{
  const ps=places.filter(p=>p.region===g)
  const v=ps.reduce((a,p)=>{const la=p.lat*rad,lo=p.lon*rad;return [a[0]+Math.cos(la)*Math.cos(lo),a[1]+Math.cos(la)*Math.sin(lo),a[2]+Math.sin(la)]},[0,0,0])
  return [g,{lat:+(Math.atan2(v[2],Math.hypot(v[0],v[1]))/rad).toFixed(4),lon:+(Math.atan2(v[1],v[0])/rad).toFixed(4)}]
 }))
 return regionCentres[region]
}
const atlasTiers={
 'blind-untouched':{blind:true,repeat:true,play:r=>answer({lat:r.start.lat,lon:r.start.lon},8000)},
 'blind-zero':{blind:true,repeat:true,play:()=>answer({lat:0,lon:0},8000)},
 'blind-learned':{blind:true,repeat:true,play:r=>answer({...learnedAtlas(r.difficulty)},8000)},
 'blind-random':{blind:true,play:(r,k)=>{const x=unit('atlas-any',k);return answer({lat:+(Math.asin(2*x()-1)/rad).toFixed(4),lon:+(360*x()-180).toFixed(4)},8000)}},
 // Knows the continent, pins its centre.
 intermediate:{play:r=>answer({...regionCentre(atlasPlace(r).region)},12000)},
 near:{play:r=>{const p=atlasPlace(r);return answer(offset(p,400*(1+belief('atlas-d',p.qid,'near'))/2+100,'near'),12000)}},
 expert:{play:r=>{const p=atlasPlace(r);return answer(offset(p,60*(1+belief('atlas-d',p.qid,'expert'))/2,'expert'),12000)}},
}

// Lasso links-1. Knowledge is of bank categories: a player who knows a category recognises every bank word in it,
// including words of the same category that belong to another group on this board (the decoys).
let wordCats
function categoriesOf(locale,word){
 wordCats??={}
 if(!wordCats[locale]){
  const m=new Map()
  for(const c of bank[locale])for(const w of c.words){const k=w.toLocaleLowerCase();if(!m.has(k))m.set(k,[]);m.get(k).push(c.id)}
  wordCats[locale]=m
 }
 return wordCats[locale].get(word.toLocaleLowerCase())??[]
}
function rope(round,k,known,ms){
 const pulls=[],x=unit('rope',k,known)
 const knows=id=>known>=1||unit('knows',round.locale,id,known)()<known
 for(let guard=0;guard<64;guard++){
  const view=lassoView(round,pulls)
  if(!view)throw Error('illegal pull')
  if(view.over)break
  const open=round.words.map((_,i)=>i).filter(i=>!view.taken[i])
  const tried=new Set(pulls.map(p=>[...p].sort((a,b)=>a-b).join()))
  const fresh=p=>!tried.has([...p].sort((a,b)=>a-b).join())
  const cand=[]
  if(open.length===4)cand.push(open)
  const groups=new Map()
  for(const i of open)for(const id of categoriesOf(round.locale,round.words[i]))if(knows(id)){if(!groups.has(id))groups.set(id,[]);groups.get(id).push(i)}
  const exact=[...groups.values()].filter(g=>g.length===4),wide=[...groups.values()].filter(g=>g.length>4)
  cand.push(...exact)
  for(const g of wide)for(let t=0;t<6;t++)cand.push(shuffle(g,seedFor('wide',k,g.join(),t,pulls.length)).slice(0,4))
  let pull=cand.find(fresh)
  for(let t=0;!pull&&t<200;t++){const p=open.map(i=>[x(),i]).sort((a,b)=>a[0]-b[0]).slice(0,4).map(v=>v[1]);if(fresh(p))pull=p}
  if(!pull)throw Error('no fresh pull')
  pulls.push(pull)
 }
 return answer({pulls,board:lassoBoard(round)},ms)
}
const lassoTiers={
 'blind-rows':{blind:true,repeat:true,play:(r,k)=>{
  // Rows first (the deal never lays a group in a row), then random.
  const rows=[0,1,2,3].map(y=>[0,1,2,3].map(x=>y*4+x)),pulls=[]
  for(const row of rows){const v=lassoView(r,pulls);if(v.over)break;if(!row.some(i=>v.taken[i]))pulls.push(row)}
  const view=lassoView(r,pulls)
  if(view.over)return answer({pulls,board:lassoBoard(r)},90000)
  // continue randomly from the row pulls
  const more=[],x=unit('rows-rest',k)
  for(let g=0;g<64;g++){const v=lassoView(r,[...pulls,...more]);if(v.over)break
   const open=r.words.map((_,i)=>i).filter(i=>!v.taken[i]),tried=new Set([...pulls,...more].map(p=>[...p].sort((a,b)=>a-b).join()))
   let p;for(let t=0;t<200&&!p;t++){const c=open.length===4?open:open.map(i=>[x(),i]).sort((a,b)=>a[0]-b[0]).slice(0,4).map(v=>v[1]);if(!tried.has([...c].sort((a,b)=>a-b).join()))p=c}
   more.push(p)}
  return answer({pulls:[...pulls,...more],board:lassoBoard(r)},90000)
 }},
 'blind-random':{blind:true,play:(r,k)=>rope(r,k,0,90000)},
 intermediate:{play:(r,k)=>rope(r,k,.35,90000)},
 near:{play:(r,k)=>rope(r,k,.7,60000)},
 expert:{play:(r,k)=>rope(r,k,1,40000)},
}

// Line (legacy rules, no edition). Score is par time over elapsed time once the path is complete.
function walk(round,dir){
 let path=[round.waypoints[0]]
 for(let i=0;i<round.cols*round.rows*4;i++){
  const next=stepDirection(round,path,...dir(i))
  if(next.path.length<=path.length)break
  path=next.path
 }
 return path
}
const DIRS=[[0,1],[1,0],[0,-1],[-1,0]]
// The client submits only a completed path (src/Line.tsx). An incomplete one is an unfinished attempt, not a refusal.
const linePath=(r,path,ms)=>isPathComplete(r,path)?answer({path},ms):{unfinished:true,moves:{path},elapsedMs:ms}
/**
 * Trial and error without planning: at each length, try the untried directions in a random order and undo
 * when none is left. No lookahead. At most 4000 presses (each arrow and each undo is one press).
 */
function fumble(round,k){
 const x=unit('line-fumble',k)
 let path=[round.waypoints[0]],presses=0
 const left=[shuffle(DIRS,Math.floor(x()*2**32))]
 while(presses<4000&&!isPathComplete(round,path)){
  const options=left[path.length-1]
  if(!options.length){if(path.length<2)break;path=undoStep(round,path);left.length=path.length;presses++;continue}
  const next=stepDirection(round,path,...options.shift());presses++
  if(next.path.length===path.length+1){path=next.path;left[path.length-1]=shuffle(DIRS,Math.floor(x()*2**32))}
 }
 return {path,presses}
}
const lineTiers={
 'blind-repeat':{blind:true,repeat:true,play:r=>linePath(r,walk(r,()=>DIRS[0]),r.parTimeMs*3)},
 'blind-cycle':{blind:true,repeat:true,play:r=>linePath(r,walk(r,i=>DIRS[i%4]),r.parTimeMs*3)},
 // Time: 3x par, or 250 ms a press when that is longer.
 'blind-random':{blind:true,play:(r,k)=>{const f=fumble(r,k);return linePath(r,f.path,Math.max(r.parTimeMs*3,250*f.presses))}},
 // Search budgets stand in for planning skill; times are assumptions (1.8x, 1.25x and 1x par).
 intermediate:{play:r=>linePath(r,solveLine(r,200)??walk(r,()=>DIRS[0]),Math.round(r.parTimeMs*1.8))},
 near:{play:r=>linePath(r,solveLine(r,5000)??walk(r,()=>DIRS[0]),Math.round(r.parTimeMs*1.25))},
 expert:{play:r=>linePath(r,solveLine(r,1000000)??[r.waypoints[0]],r.parTimeMs)},
}

// Perfect instinct-1: the calibration players of tools/gameplay-calibration.mjs, one per trial. The helper also
// computes the exact answer for every player and discards it for the uninformed ones (it never feeds their
// choice). 'initial' is the calibration's start-position player, not the client's untouched controls:
// Split and Center need an explicit placement in the client (src/SpatialTrial.tsx).
// Time: the measured play of the timed trials (the server floor) plus 8 s of handling per trial.
const instinctPlay=bot=>r=>{const tests=r.trials.map(t=>instrumentAttempt(t,bot));return answer({tests},instinctFloor({tests})+8000*tests.length)}
const perfectTiers={
 'blind-random':{blind:true,play:instinctPlay('random')},
 'blind-fixed':{blind:true,repeat:true,play:instinctPlay('fixed')},
 'blind-middle':{blind:true,repeat:true,play:instinctPlay('middle')},
 'blind-initial':{blind:true,repeat:true,play:instinctPlay('initial')},
 intermediate:{play:instinctPlay('approx')},
 near:{play:instinctPlay('close')},
 expert:{play:instinctPlay('perfect')},
}

// Top compare-1. Ten picks, a miss ends the round. Beliefs are stable per fact and tier.
function believed(fact,panel,tier,width){
 const e=belief('top',fact.qid,tier)
 return panel.unit==='year'?fact.value+e*width*60:fact.value*2**(e*width)
}
function comparePlay(round,choose,per=2200){
 const picks=[]
 for(const [i,turn] of compareTurns(round).entries()){
  const side=choose(turn,i)
  picks.push(side)
  if(side!==turn.winner)break
 }
 return answer({picks},per*picks.length)
}
const knowing=(tier,width)=>r=>comparePlay(r,t=>{
 const [a,b]=t.pair.map(f=>believed(f,t.panel,tier,width))
 return t.panel.unit==='year'?(a<b?0:1):(a>b?0:1)
})
const topTiers={
 'blind-left':{blind:true,repeat:true,play:r=>comparePlay(r,()=>0)},
 'blind-right':{blind:true,repeat:true,play:r=>comparePlay(r,()=>1)},
 'blind-alternate':{blind:true,repeat:true,play:r=>comparePlay(r,(t,i)=>i%2)},
 // Keeps the card that just won when it is still on the table, otherwise left.
 'blind-carry':{blind:true,repeat:true,play:r=>comparePlay(r,t=>t.carry??0)},
 'blind-random':{blind:true,play:(r,k)=>{const x=unit('top-any',k);return comparePlay(r,()=>x()<.5?0:1)}},
 intermediate:{play:knowing('mid',1)},
 near:{play:knowing('near',.35)},
 expert:{play:knowing('expert',.1)},
}

export const TIERS={nobody:nobodyTiers,lockpick:lockTiers,scale:scaleTiers,touchdown:atlasTiers,lasso:lassoTiers,line:lineTiers,perfect:perfectTiers,top:topTiers}

// ---------------------------------------------------------------- independent score re-derivation
// Formulas rewritten from the rules, not imported: a second reading of what each plugin pays.
export function expectedScore(game,round,moves,elapsedMs){
 if(game==='touchdown')return atlasPoints(km(moves,atlasPlace(round)))
 if(game==='scale'){const t=chain[round.piece].truth;return Math.round(clamp(100-100*Math.abs(Math.log2(moves.guess/t)),0,100))}
 if(game==='top'){const turns=compareTurns(round),n=moves.picks.findIndex((p,i)=>p!==turns[i].winner);return n<0?100:10*n}
 if(game==='lasso'){
  const sets=round.groups.map(g=>[...g.members].sort((a,b)=>a-b).join())
  const bundled=moves.pulls.filter(p=>sets.includes([...p].sort((a,b)=>a-b).join())).length
  const mistakes=moves.pulls.length-bundled,speed=bundled===4?(round.timed?Math.round(20*clamp((120000-elapsedMs)/90000,0,1)):20):0
  return Math.round(clamp(20*bundled-5*mistakes+speed,0,100))
 }
 if(game==='line'){
  if(round.calm)return 100
  return Math.round(clamp(100*round.parTimeMs/elapsedMs,0,100))
 }
 return undefined // nobody, lockpick and perfect are cross-checked through the engine only
}

// ---------------------------------------------------------------- summaries
export function summary(xs){
 const a=[...xs].sort((p,q)=>p-q)
 if(!a.length)return {n:0}
 const pct=f=>digits(a.filter(f).length*100/a.length)
 return {n:a.length,mean:digits(sum(a)/a.length),p10:a[Math.floor(.1*a.length)],median:a.length%2?a[(a.length-1)/2]:digits((a[a.length/2-1]+a[a.length/2])/2),
  p90:a[Math.floor(.9*a.length)],max:a.at(-1),atLeast42Pct:pct(x=>x>=42),atLeast80Pct:pct(x=>x>=80),hundredPct:pct(x=>x===100)}
}
/** How much a knowledge-free repeated choice earns, against random play and against the expert. */
export function repeatLift(tiers,defs){
 const mean=k=>tiers[k]?.scored?.n?tiers[k].scored.mean:null
 const blind=Object.keys(defs).filter(k=>defs[k].blind)
 const repeats=blind.filter(k=>defs[k].repeat)
 const scored=repeats.filter(k=>mean(k)!==null)
 const best=scored.length?scored.reduce((a,k)=>mean(k)>mean(a)?k:a,scored[0]):null
 const random=blind.find(k=>!defs[k].repeat)
 return {bestRepeat:best,bestRepeatMean:best?mean(best):null,randomMean:random?mean(random):null,
  liftOverRandom:best&&random&&mean(random)!==null?digits(mean(best)-mean(random)):null,expertMean:mean('expert'),
  repeatShareOfExpertPct:best&&mean('expert')?digits(100*mean(best)/mean('expert')):null,
  repeatAtLeast42Pct:best?tiers[best].scored.atLeast42Pct:null}
}

/** Specimen spread. On Daily, consecutive boards are consecutive UTC days, so a gap is a number of days. */
export function pieceSpacing(pieces,daily){
 const last=new Map(),gaps=[]
 pieces.forEach((p,i)=>{if(last.has(p))gaps.push(i-last.get(p));last.set(p,i)})
 const count=new Map();for(const p of pieces)count.set(p,(count.get(p)??0)+1)
 const out={boards:pieces.length,distinct:count.size,mostRepeated:Math.max(0,...count.values()),repeats:gaps.length,
  minGap:gaps.length?Math.min(...gaps):null}
 if(daily){out.within7Days=gaps.filter(g=>g<=7).length;out.within30Days=gaps.filter(g=>g<=30).length;out.nextDay=gaps.filter(g=>g===1).length}
 return out
}

// ---------------------------------------------------------------- the lab
export function heapGuard(limitMb){
 const used=process.memoryUsage().heapUsed/2**20
 if(used>limitMb)throw Error(`heap guard: ${Math.round(used)} MB used, limit ${limitMb} MB`)
 return used
}
export function lab({boards=200,games=GAMES,locales=LOCALES,routes=Object.keys(ROUTES),registry=shipped,budgetMs=600000,heapMb=200,check=true}={}){
 if(!Number.isInteger(boards)||boards<1||boards>5000)throw RangeError('Use 1-5000 boards')
 const started=Date.now(),out={boards,node:process.version,editions:[...readyEditions],scaleRevs:[...CLIENT_SCALE_REVS],games:{},
  mismatches:[],truncated:false,peakHeapMb:0}
 for(const game of games){
  const entry=registry[game],defs=TIERS[game]
  if(!entry||!defs)throw RangeError('game '+game)
  out.games[game]={}
  for(const route of routes)for(const locale of locales){
   const n=ROUTES[route].mode==='daily'?Math.min(boards,MAX_DAILY):boards
   const scores=Object.fromEntries(Object.keys(defs).map(k=>[k,[]])),refused=Object.fromEntries(Object.keys(defs).map(k=>[k,{}])),unfinished=Object.fromEntries(Object.keys(defs).map(k=>[k,0]))
   const ruleCounts={},byRules={},pieces=[],legs={defended:0,challenges:0},reach={}
   let played=0
   for(let i=0;i<n;i++){
    if(Date.now()-started>budgetMs){out.truncated=true;break}
    if(i%25===0)out.peakHeapMb=Math.max(out.peakHeapMb,Math.round(heapGuard(heapMb)))
    const d=dealFor(game,route,i,locale),round=deal(entry,d)
    const rule=d.edition??d.scaleRev??'legacy'
    ruleCounts[rule]=(ruleCounts[rule]??0)+1
    if(game==='scale')pieces.push(round.piece)
    const turns=game==='top'?compareTurns(round):null
    if(turns)for(const t of turns)if(t.carry!==null){legs.challenges++;if(t.winner===t.carry)legs.defended++}
    const before=JSON.stringify(round)
    for(const [tier,def] of Object.entries(defs)){
     const a=def.play(round,[game,route,locale,i].join('/'))
     if(a.unfinished){unfinished[tier]++;continue}
     const s=settle(entry,d,round,a.moves,a.elapsedMs)
     if(s.refused){refused[tier][s.refused]=(refused[tier][s.refused]??0)+1;continue}
     scores[tier].push(s.score)
     ;((byRules[rule]??={})[tier]??=[]).push(s.score)
     if(turns){
      // Accuracy on opening cards and on challenge cards (the third card that meets the carried winner).
      const r=(reach[tier]??={open:[0,0],challenge:[0,0]})
      a.moves.picks.forEach((p,j)=>{const leg=turns[j].carry===null?r.open:r.challenge;leg[0]++;if(p===turns[j].winner)leg[1]++})
     }
     if(check){
      const e=expectedScore(game,round,a.moves,a.elapsedMs)
      if(e!==undefined&&e!==s.score&&out.mismatches.length<50)out.mismatches.push({game,route,locale,i,tier,plugin:s.score,expected:e})
     }
    }
    if(JSON.stringify(round)!==before)throw Error(`round mutated: ${game}/${route}/${locale}/${i}`)
    played++
   }
   // Every rule set and tier is reported, {n:0} when nothing under it was scored.
   for(const rule of Object.keys(ruleCounts))for(const k of Object.keys(defs))((byRules[rule]??={})[k]??=[])
   if(game==='top')for(const k of Object.keys(defs))reach[k]??={open:[0,0],challenge:[0,0]}
   const tiers=Object.fromEntries(Object.keys(defs).map(k=>[k,{blind:!!defs[k].blind,repeat:!!defs[k].repeat,
    scored:summary(scores[k]),refused:refused[k],unfinished:unfinished[k]}]))
   const cell={rules:Object.keys(ruleCounts).join('+'),ruleCounts,boards:played,tiers,repeat:repeatLift(tiers,defs)}
   if(Object.keys(ruleCounts).length>1)cell.byRules=Object.fromEntries(Object.entries(byRules).map(([r,t])=>
    [r,Object.fromEntries(Object.entries(t).map(([k,v])=>[k,summary(v)]))]))
   if(game==='scale')cell.pieces=pieceSpacing(pieces,ROUTES[route].mode==='daily')
   if(game==='top')cell.challenge={defendPct:legs.challenges?digits(100*legs.defended/legs.challenges):null,
    tiers:Object.fromEntries(Object.entries(reach).map(([k,v])=>[k,{openPct:v.open[0]?digits(100*v.open[1]/v.open[0]):null,
     challengePct:v.challenge[0]?digits(100*v.challenge[1]/v.challenge[0]):null,challengesPlayed:v.challenge[0]}]))}
   out.games[game][route+'/'+locale]=cell
  }
 }
 out.ms=Date.now()-started
 return out
}

// ---------------------------------------------------------------- engine cross-check
// Issue real tickets on an in-memory engine with the current client's capabilities, play them with the
// same players, settle, and compare the engine's score or refusal with the lab's settle().
export async function engineCheck({perCell=4,games=GAMES,locales=LOCALES,registry=shipped,modes=['endless','daily']}={}){
 const {memoryStore}=await import('../server/store.ts')
 const clock={at:Date.UTC(2027,1,1,10)}
 const engine=createEngine({store:memoryStore(),now:()=>clock.at,random:rng(7),registry,small:true,onError:()=>{},
  // The local preview's schedules (currentPlay.ts, as tools/host.mjs uses them).
  editionSchedule:localSchedule,scaleSchedule:localScaleSchedule})
 const client={supports:{editions:[...readyEditions],scale:[...CLIENT_SCALE_REVS],lasso:LASSO_RECEIPT}}
 const wire=v=>JSON.parse(JSON.stringify(v??null))
 const rows=[],disagreements=[]
 let user=0
 for(const mode of modes)for(const game of games)for(const locale of locales)for(let i=0;i<perCell;i++){
  const defs=TIERS[game],names=Object.keys(defs)
  let tier=null,a
  const me=`00000000-0000-4000-8000-${String(++user).padStart(12,'0')}`
  const ask=async a=>wire((await engine.handle(me,wire(a))).body)
  const started=await ask({op:'round.start',game,mode,locale,...(mode==='endless'&&['perfect','nobody'].includes(game)?{variant:game==='perfect'?'range-2':'field-3'}:{}),...client})
  if(!started.ok){const row={game,locale,mode,tier,start:started,same:false};rows.push(row);disagreements.push(row);continue}
  const t=started.ticket
  const d={game,seed:t.seed,difficulty:t.difficulty,locale:t.locale,mode:t.mode,variant:t.variant??null,day:t.kind==='daily'?t.day:null,
   edition:t.edition??null,scaleRev:t.scaleRev??null,dailyRev:null}
  const round=deal(registry[game],d,t.snapshot)
  // Rotate through the tiers, skipping attempts a client could not submit (unfinished Line paths).
  for(let j=0;j<names.length;j++){tier=names[(i+j)%names.length];a=defs[tier].play(round,['engine',game,locale,i].join('/'));if(!a.unfinished)break}
  if(a.unfinished){rows.push({game,locale,mode,tier,skipped:'unfinished',same:true});continue}
  clock.at+=a.elapsedMs
  const elapsedMs=clock.at-t.issuedAt
  const local=settle(registry[game],d,round,a.moves,elapsedMs,t)
  const done=await ask({op:'round.finish',key:t.key,moves:a.moves})
  const engineSays=done.ok?{score:done.score}:{refused:done.error}
  // A thrown rule error is a 500 'server' on the engine; the other reasons carry the same name.
  const reason=local.refused?.startsWith('throws:')?'server':local.refused
  let same=local.score!==undefined?engineSays.score===local.score:engineSays.refused===reason
  // A settled ticket is never rescored: the same and different moves both return the stored result.
  if(done.ok){
   const again=await ask({op:'round.finish',key:t.key,moves:a.moves}),other=await ask({op:'round.finish',key:t.key,moves:{nope:1}})
   same&&=again.repeat===true&&again.score===done.score&&other.repeat===true&&other.score===done.score
  }
  rows.push({game,locale,mode,tier,rules:t.edition??t.scaleRev??'legacy',local,engine:engineSays,same})
  if(!same)disagreements.push(rows.at(-1))
  clock.at+=1000
 }
 return {tickets:rows.length,agree:rows.filter(r=>r.same).length,disagreements,rows}
}

// ---------------------------------------------------------------- CLI
const table=res=>{
 const lines=['game | route/locale | rules | tier | mean | >=42% | 100% | refused']
 for(const [game,cells] of Object.entries(res.games))for(const [cell,v] of Object.entries(cells))for(const [tier,t] of Object.entries(v.tiers))
  lines.push([game,cell,v.rules,tier,t.scored.mean??'-',t.scored.atLeast42Pct??'-',t.scored.hundredPct??'-',
   (Object.entries(t.refused).map(([k,n])=>k+':'+n).join(' ')||0)+(t.unfinished?' unfinished:'+t.unfinished:'')].join(' | '))
 return lines.join('\n')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(k,d)=>{const i=process.argv.indexOf(k);return i<0?d:process.argv[i+1]}
 const list=(k,d)=>arg(k,null)?.split(',')??d
 const opts={boards:+arg('--boards',200),games:list('--games',GAMES),locales:list('--locales',LOCALES),routes:list('--routes',Object.keys(ROUTES)),
  budgetMs:+arg('--budget-ms',600000),heapMb:+arg('--heap-mb',200)}
 const result=lab(opts)
 result.engine=await engineCheck({perCell:+arg('--engine',4),games:opts.games,locales:opts.locales})
 const out=arg('--out',null),text=JSON.stringify(result,null,1)
 if(out){mkdirSync(out,{recursive:true});writeFileSync(out+'/edition-skill-'+opts.boards+'.json',text);writeFileSync(out+'/edition-skill-'+opts.boards+'.txt',table(result))}
 else console.log(text)
 console.error(`boards ${result.boards}, ${result.ms} ms, peak heap ${result.peakHeapMb} MB, truncated ${result.truncated}, `+
  `mismatches ${result.mismatches.length}, engine ${result.engine.agree}/${result.engine.tickets}`)
}
