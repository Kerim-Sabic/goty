import {seedFor,shuffle,type Plugin,type Locale,type Difficulty,type Mode,type RoundInput} from './common.ts'
import {circleTitle,evaluateCircleTrial} from './circleTrial.ts'
import {halfTitle,evaluateHalfTrial} from './halfTrial.ts'
import {parallelTitle,evaluateParallelTrial} from './parallelTrial.ts'
import {reflectionTitle,evaluateReflectionTrial} from './reflectionTrial.ts'
import {angleKinds,angleTitle,evaluateAngleTrial,type AngleKind} from './angleTrial.ts'
import {spatialKinds,spatialTitle,evaluateSpatialTrial,type SpatialKind} from './spatialTrial.ts'
import {recallKinds,recallTitle,evaluateRecallTrial,recallDuration} from './recallTrial.ts'

export const INSTINCT='instinct-1'
// Issued tickets and the shared five-trial calendar retain their original pools.
export const sharedInstruments=[...angleKinds,...spatialKinds,...recallKinds] as const
export const firstRange=[...sharedInstruments,'half','parallel','reflection'] as const
export const instruments=[...firstRange,'circle'] as const
export const RANGE='range-1'
export const DRAW='range-2'
export function rangeVariant(value:unknown){
 return value===RANGE||value==='range-1-calm'||value===DRAW||value==='range-2-calm'
}
export type Instrument=typeof instruments[number]
export type Trial={kind:Instrument,seed:number}
export type TrialScore={kind:Instrument,score:number}
export type InstinctRound={edition:typeof INSTINCT,difficulty:Difficulty,locale:Locale,mode:Mode,seed:number,calm:boolean,range?:typeof RANGE|typeof DRAW,trials:Trial[]}
export type InstinctMoves={tests:unknown[]}

export function angle(k:Instrument):k is AngleKind{return (angleKinds as readonly string[]).includes(k)}
export function spatial(k:Instrument):k is SpatialKind{return (spatialKinds as readonly string[]).includes(k)}
export function instrumentTitle(k:Instrument,l:Locale){
 if(k==='circle')return circleTitle(l)
 if(k==='half')return halfTitle(l)
 if(k==='parallel')return parallelTitle(l)
 if(k==='reflection')return reflectionTitle(l)
 return angle(k)?angleTitle(k,l):spatial(k)?spatialTitle(k,l):recallTitle(k,l)
}
export function trialAccuracy({kind:k,seed}:Trial,move:unknown){
 if(k==='circle')return evaluateCircleTrial(seed,move)
 if(k==='half')return evaluateHalfTrial(seed,move)
 if(k==='parallel')return evaluateParallelTrial(seed,move)
 if(k==='reflection')return evaluateReflectionTrial(seed,move)
 return angle(k)?evaluateAngleTrial(k,seed,move):spatial(k)?evaluateSpatialTrial(k,seed,move):evaluateRecallTrial(k,seed,move)
}
// Soft knee at one third normalized error. Preserve the near-hit slope and
// downweight large misses across dissimilar instruments. Only 100 maps to 100.
export function skillPoints(accuracy:number){
 return Math.round(accuracy*10000/(10000+9*(100-accuracy)**2))
}
export function trialScore(trial:Trial,move:unknown){
 const accuracy=trialAccuracy(trial,move)
 return accuracy==null?null:skillPoints(accuracy)
}

// Five disciplines, with independently seeded targets. No language, player,
// elapsed time, settings or previous result participates in the draw.
export function instinctDeal(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',variant?:string):InstinctRound{
 // A fresh Endless run samples three different skills. Version the draw on
 // the ticket, including Calm, so an earlier replay keeps the original mix.
 if(rangeVariant(variant)){
   if(mode!=='endless')throw new RangeError('range is for endless play')
   const range=variant===DRAW||variant==='range-2-calm'?DRAW:RANGE
   const groups:readonly (readonly Instrument[])[]=[
    angleKinds,range===DRAW?['half','center','split','circle']:['half','center','split'],['landing','reflection','parallel'],
    ['tempo','duration'],['memory','rotation','count']
   ]
   const trials=shuffle(groups,seedFor(range,'groups',seed)).slice(0,3).map(group=>{
    const kind=shuffle(group,seedFor(range,'kind',group[0],seed))[0]
    return {kind,seed:seedFor(range,'trial',kind,seed)}
   })
   return {edition:INSTINCT,range,difficulty,locale,mode,seed,calm:variant===range+'-calm',trials}
 }
 const draw=(group:readonly Instrument[])=>shuffle(group,seedFor(INSTINCT,seed,group[0]))[0]
 const disciplines:Instrument[]=[draw(angleKinds),'landing',draw(['split','center']),draw(['count','memory','rotation']),draw(['tempo','duration'])]
 const order=shuffle(disciplines,seedFor(INSTINCT,'order',seed))
 const kinds=mode==='daily'||mode==='war'?order:order.slice(0,3)
 const trials=kinds.map(kind=>({kind,seed:seedFor(INSTINCT,'trial',kind,seed)}))
 return {edition:INSTINCT,difficulty,locale,mode,seed,calm:variant==='calm',trials}
}

function data(o:unknown,k:string){
 if(!o||typeof o!=='object')return
 const d=Object.getOwnPropertyDescriptor(o,k)
 return d?.enumerable?d.value:undefined
}
// A server can check elapsed time, but cannot certify a physical gesture.
// Do not include setup, the device audio latency or an optional replay.
export function instinctFloor(moves:unknown){
 const tests=data(moves,'tests')
 if(!Array.isArray(tests)||tests.length>5)return 0
 let ms=0
 for(let i=0;i<tests.length;i++){
   const move=data(tests,String(i))
   ms+=recallDuration('duration',move)+recallDuration('tempo',move)
 }
 // Count a minimum interaction per trial, including all-untimed rounds.
 return tests.length*300+Math.max(0,ms-5)
}
export function instinctScores(round:InstinctRound,moves:unknown):TrialScore[]|undefined{
 try{
   const tests=data(moves,'tests')
   if(!Array.isArray(tests)||Array.isArray(moves)||Reflect.ownKeys(moves as object).length!==1||
     round.edition!==INSTINCT||!Number.isInteger(round.seed)||round.seed<0||round.seed>0xffffffff)return
   if(round.range!==undefined&&round.range!==RANGE&&round.range!==DRAW)return
   const {trials}=instinctDeal(round.seed,round.difficulty,round.locale,round.mode,round.range)
   if(trials.length!==tests.length||trials.length!==round.trials.length||Reflect.ownKeys(tests).length!==tests.length+1)return
   const result:TrialScore[]=[]
   for(let i=0;i<trials.length;i++){
     const {kind,seed}=trials[i]
     if(round.trials[i].kind!==kind||round.trials[i].seed!==seed)return
     const score=trialScore(trials[i],data(tests,String(i)))
     if(score==null)return
     result.push({kind,score})
   }
   return result
 }catch{return}
}
function validated(input:RoundInput<InstinctRound,InstinctMoves>){
 const scores=instinctScores(input.round,input.moves)
 if(!scores||!Number.isFinite(input.elapsedMs)||input.elapsedMs<instinctFloor(input.moves))return
 return scores
}
export const instinct={
 generate:instinctDeal,
 validate(input){return !!validated(input)},
 score(input){
  const values=validated(input)
  return values?Math.round(values.reduce((n,t)=>n+t.score,0)/values.length):0
 }
} satisfies Plugin<InstinctRound,InstinctMoves>

export function recentSkills(entries:readonly {edition?:string,skills?:TrialScore[]}[],kind:Instrument){
 return entries.flatMap(e=>e?.edition===INSTINCT&&Array.isArray(e.skills)&&e.skills.length<=5?
  e.skills.filter(t=>t?.kind===kind&&Number.isInteger(t.score)&&t.score>=0&&t.score<=100).map(t=>t.score):[]).slice(0,12)
}
export function reviewSkills(scores:TrialScore[],entries:readonly {edition?:string,skills?:TrialScore[]}[]){
 const rows=scores.map(t=>{
   const [previous]=recentSkills(entries,t.kind)
   return {...t,gain:previous===undefined?undefined:t.score-previous}
 })
 const best=[...rows].sort((a,b)=>b.score-a.score)[0]
 const improved=rows.filter(t=>(t.gain??0)>0).sort((a,b)=>b.gain!-a.gain!)[0]
 return {rows,best,improved}
}
