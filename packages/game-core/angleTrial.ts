import {rng,seedFor,type Locale} from './common.ts'

export const angleKinds=['create','read','copy','mirror'] as const
export type AngleKind=typeof angleKinds[number]

const titles:Record<Locale,Record<AngleKind,string>>={
  en:{create:'Make an angle',read:'Read the angle',copy:'Copy the angle',mirror:'Mirror the hand'},
  bs:{create:'Napravi ugao',read:'Procijeni ugao',copy:'Kopiraj ugao',mirror:'Preslikaj kazaljku'},
  hr:{create:'Napravi kut',read:'Procijeni kut',copy:'Kopiraj kut',mirror:'Preslikaj kazaljku'},
  sr:{create:'Направи угао',read:'Процени угао',copy:'Копирај угао',mirror:'Пресликај казаљку'},
}
export function angleTitle(kind:AngleKind,locale:Locale):string{
  return titles[locale][kind]
}

// One move is a number of clockwise degrees from the ivory arm. In Mirror
// the fixed origin is twelve o'clock. Work in whole tenths across the seam.
export function turn(degrees:number){
  return ((Math.round(degrees*10)%3600+3600)%3600)/10
}
export function angleCorrection(choice:number,target:number){
  const right=turn(target-choice)
  return right>180?(Math.round(right*10)-3600)/10:right
}
export function isAngle(value:unknown):value is number{
  return typeof value==='number'&&value>=0&&value<360&&Math.round(value*10)/10===value
}

export function parseAngleEstimate(text:string):number|null{
  const token=text.trim()
  if(!/^(?:\d{1,3}(?:[.,]\d)?|[.,]\d)$/.test(token))return null
  const value=Number(token.replace(',','.'))
  return isAngle(value)?value:null
}

// Screen coordinates, clockwise from north. Keep the last stable heading
// through the pivot, where even a one-pixel tremor can reverse the hand.
export function angleAt(x:number,y:number,size:number,base:number):number|null{
  const dx=x-size/2,dy=y-size/2
  if(!(size>0)||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<size*.105)return null
  return turn(Math.atan2(dx,-dy)*180/Math.PI-base)
}

export function angleRound(kind:AngleKind,seed:number){
  const random=rng(seedFor('instinct-angle-v1',kind,seed))
  const pick=(n:number)=>Math.floor(random()*n)
  const base=kind==='mirror'?0:pick(360)
  const reference=turn(base+60+pick(241))
  const axis=pick(8)*22.5
  // Reflect a bearing across a diameter, keeping the two ends clear of it.
  const source=turn(axis+(pick(2)?1:-1)*(180+pick(1441))/10)
  const target=kind==='mirror'?turn(2*axis-source)
    :kind==='create'?turn(seed%360)
    :kind==='read'?8+pick(345)
    :(80+pick(3441))/10
  // Draw the grip independently. Rejecting near hits would rule out a visible arc.
  const start=Math.floor(rng(seedFor('independent-grip',seed,kind))()*3600)/10
  return {base,reference,axis,source,target,start}
}

export function evaluateAngleTrial(kind:AngleKind,seed:number,move:unknown):number|null{
  if(!angleKinds.includes(kind)||!Number.isSafeInteger(seed)||!isAngle(move))return null
  const error=Math.abs(Math.round(10*angleCorrection(move,angleRound(kind,seed).target)))
  // The nearest way round always wins. Reserve 100 for an exact tenth.
  return error===0?100:Math.min(99,Math.round(100*(1800-error)**3/1800**3))
}
