import {rng,seedFor,shuffle,type Locale} from './common.ts'

export const recallKinds=['tempo','duration','memory','rotation'] as const
export type RecallKind=typeof recallKinds[number]
export type RecallMove={intervals:number[]}|{ms:number}|{cells:number[]}|{degrees:number}

const names:Record<Locale,Record<RecallKind,string>>={
  en:{tempo:'Echo the beat',duration:'Invisible clock',memory:'Memory lights',rotation:'Turn the key'},
  bs:{tempo:'Ponovi ritam',duration:'Nevidljivi sat',memory:'Zapamti svjetla',rotation:'Okreni ključ'},
  hr:{tempo:'Ponovi ritam',duration:'Nevidljivi sat',memory:'Zapamti svjetla',rotation:'Okreni ključ'},
  sr:{tempo:'Понови ритам',duration:'Невидљиви сат',memory:'Запамти светла',rotation:'Окрени кључ'},
}
export function recallTitle(kind:RecallKind,locale:Locale):string{
  return names[locale][kind]
}

export const beatCount=5
export const maxClockMs=60000
export const minInterval=100
export const maxInterval=5000
export function wrapKey(degrees:number){
  return ((Math.round(degrees)%360)+360)%360
}
export function recallRound(kind:RecallKind,seed:number){
  const key=seedFor('instinct-recall-v1',kind,seed)
  const random=rng(key)
  const pick=(n:number)=>Math.floor(random()*n)
  switch(kind){
    case 'tempo':return {kind,period:440+pick(47)*10} as const
    case 'duration':return {kind,ms:1800+pick(51)*100} as const
    case 'rotation':return {kind,degrees:35+pick(291)} as const
    case 'memory':{
      // The shuffle keeps its original stream, so every legacy cell order is
      // unchanged. Size has its own stream: sharing the shuffle's first draw
      // tied size to the first swap and under-dealt full rows at size 4.
      const size=4+Math.floor(rng(seedFor('instinct-recall-v1',kind,'size',seed))()*3)
      const cells=shuffle(Array.from({length:12},(_,i)=>i),key).slice(0,size)
      return {kind,cells:cells.sort((a,b)=>a-b)} as const
    }
  }
}

// Tempo playback guard. A beat shown more than trainSlackMs away from its slot,
// measured against the train's first shown beat and the previous shown beat,
// distorts the rhythm the player is asked to copy. Such a train is discarded
// and replayed from its first beat, never caught up, at most trainAttempts times.
export const trainSlackMs=20
export const trainAttempts=3
export const trainRestartMs=700
export function trainBeat(period:number,shown:readonly number[],at:number):'keep'|'restart'{
  if(!Number.isFinite(at)||!(period>0))return 'restart'
  const i=shown.length
  if(i===0)return 'keep'
  if(i>=beatCount)return 'restart'
  const fromStart=at-(shown[0]+i*period)
  const fromLast=at-shown[i-1]-period
  return Math.abs(fromStart)<=trainSlackMs&&Math.abs(fromLast)<=trainSlackMs?'keep':'restart'
}

// Dial gesture. Release applies the final pointer, cancellation (the responder
// taken away, or the touch cancelled) restores the angle held before the grant.
export type TurnPhase='grant'|'move'|'release'|'terminate'
export type Turn={angle:number,start:number|null}
export function turnStep(turn:Turn,phase:TurnPhase,point:number|null):Turn{
  const to=point===null?turn.angle:wrapKey(point)
  if(phase==='grant')return {angle:to,start:turn.angle}
  if(turn.start===null)return turn
  if(phase==='move')return {angle:to,start:turn.start}
  if(phase==='release')return {angle:to,start:null}
  return {angle:turn.start,start:null}
}

// Read only bounded, own data properties. Reject sparse lists, coercion and getters.
function read(value:object,key:string){
  const desc=Object.getOwnPropertyDescriptor(value,key)
  return desc?.enumerable?desc.value:undefined
}
function integer(n:unknown,lo:number,hi:number):n is number{
  return typeof n==='number'&&Number.isInteger(n)&&n>=lo&&n<=hi
}
function parse(kind:RecallKind,move:unknown):RecallMove|null{
  try{
    if(!move||typeof move!=='object'||Array.isArray(move))return null
    const prototype=Object.getPrototypeOf(move)
    if(prototype!==Object.prototype&&prototype!==null)return null
    if(Reflect.ownKeys(move).length!==1)return null
    if(kind==='duration'){
      const ms=read(move,'ms')
      return integer(ms,1,maxClockMs)?{ms}:null
    }
    if(kind==='rotation'){
      const degrees=read(move,'degrees')
      return integer(degrees,0,359)?{degrees}:null
    }
    if(kind!=='tempo'&&kind!=='memory')return null
    const tempo=kind==='tempo'
    const input=read(move,tempo?'intervals':'cells')
    if(!Array.isArray(input))return null
    const size=Object.getOwnPropertyDescriptor(input,'length')?.value
    if(!integer(size,tempo?beatCount-1:4,tempo?beatCount-1:6)||Reflect.ownKeys(input).length!==size+1)return null
    const values:number[]=[]
    for(let i=0;i<size;i++){
      const n=read(input,String(i))
      if(!integer(n,tempo?minInterval:0,tempo?maxInterval:11)||(!tempo&&i>0&&n<=values[i-1]))return null
      values.push(n)
    }
    return tempo?{intervals:values}:{cells:values}
  }catch{return null}
}

// Only measured play contributes to the lower bound. Preparation, phase and retries are free.
export function recallDuration(kind:RecallKind,move:unknown):number{
  if(kind!=='duration'&&kind!=='tempo')return 0
  const m=parse(kind,move)
  if(!m)return 0
  return 'ms' in m?m.ms:'intervals' in m?m.intervals.reduce((a,b)=>a+b,0):0
}

export function recallReview(kind:RecallKind,seed:number,move:unknown){
  if(!Number.isSafeInteger(seed))return null
  const m=parse(kind,move)
  if(!m)return null
  const goal=recallRound(kind,seed)
  const points=(loss:number)=>Math.max(0,100-Math.round(loss))
  if(goal.kind==='tempo'&&'intervals' in m){
    // No absolute timestamps, so the first tap sets phase. Penalise drift and
    // uneven spacing separately, including alternating long and short intervals.
    const period=m.intervals.reduce((a,b)=>a+b,0)/m.intervals.length
    const jitter=m.intervals.reduce((sum,t)=>sum+Math.abs(t-period),0)/m.intervals.length
    const error=Math.abs(period-goal.period)
    return {kind:goal.kind,target:goal.period,actual:period,error,jitter,intervals:m.intervals,
      score:points((error*220+jitter*180)/goal.period)}
  }
  if(goal.kind==='duration'&&'ms' in m){
    const error=Math.abs(m.ms-goal.ms)
    return {kind:goal.kind,target:goal.ms,actual:m.ms,error,score:points(error*230/goal.ms)}
  }
  if(goal.kind==='rotation'&&'degrees' in m){
    const gap=Math.abs(m.degrees-goal.degrees)
    const error=Math.min(gap,360-gap)
    return {kind:goal.kind,target:goal.degrees,actual:m.degrees,error,score:points(error*100/90)}
  }
  if(goal.kind==='memory'&&'cells' in m&&m.cells.length===goal.cells.length){
    const error=m.cells.filter(cell=>!goal.cells.includes(cell)).length
    return {kind:goal.kind,target:goal.cells,actual:m.cells,error,score:points(error*100/m.cells.length)}
  }
  return null
}

export function evaluateRecallTrial(kind:RecallKind,seed:number,move:unknown):number|null{
  return recallReview(kind,seed,move)?.score??null
}
