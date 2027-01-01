// Seconds on the audio clock (or a monotonic clock for direct players).
export type GainPoint = {at:number;level:number}
export const DUCK_SECONDS=.38
const rise=.016/.032,openingRise=.095/.032,fall=.055/.032,retire=.085/.032

export function gainAt(curve:GainPoint[],now:number){
  if(!curve.length)return 0
  let prev=curve[0]
  if(now<=prev.at)return prev.level
  for(let i=1;i<curve.length;i++){
    const next=curve[i]
    if(now<next.at)return prev.level+(next.level-prev.level)*(now-prev.at)/(next.at-prev.at)
    prev=next
  }
  return prev.level
}

// Keep the original cue levels and slopes. A new accent extends the hold
// without restarting a fade. Retirement always wins over a pending release.
export function scoreEnvelope(at:number,level:number,opening:boolean,quiet:boolean,duckLeft:number,leaving:boolean){
  const curve:GainPoint[]=[{at,level}]
  if(leaving){
    if(level>0)curve.push({at:at+level/retire,level:0})
    return curve
  }
  const full=quiet?.225:.39
  const toward=(target:number,until=Infinity)=>{
    if(target===level)return
    const rate=target<level?-fall:opening?openingRise:rise
    const end=at+(target-level)/rate
    const next=Math.min(end,until)
    level=end<=until?target:level+(next-at)*rate
    at=next
    curve.push({at,level})
  }
  if(duckLeft>0){
    const until=at+duckLeft
    toward(full*.59,until)
    if(at<until)curve.push({at:until,level})
    at=until
  }
  toward(full)
  return curve
}

export function scheduleScore(gain:AudioParam,curve:GainPoint[]){
  const [first,...rest]=curve
  gain.cancelScheduledValues(first.at)
  gain.setValueAtTime(first.level,first.at)
  for(const {level,at} of rest)gain.linearRampToValueAtTime(level,at)
}
