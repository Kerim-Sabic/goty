import {oklabDeltaE,type HslColor} from './perfect.ts'

export type Pigment = keyof HslColor

// Compare small, independent changes from the same committed mix. Never return
// a corrected recipe. Hue travels by the shorter arc, including across zero.
export function perfectLesson(target:HslColor, guess:HslColor) {
  const error = oklabDeltaE(target,guess)
  if (error <= .006) return null
  const options = (['h','s','l'] as const).map(axis => {
    const gap = axis === 'h' ? ((target.h-guess.h+540)%360)-180 : target[axis]-guess[axis]
    const step = Math.sign(gap)*Math.min(axis==='h'?15:6,Math.floor(Math.abs(gap)/2))
    const value = guess[axis]+step
    const mix = {...guess,[axis]:axis==='h' && step ? (value+360)%360 : value}
    const distance = oklabDeltaE(target,mix)
    return {axis,step,mix,distance,change:Math.round(100*(distance-error)/error)}
  })
  const best = options.reduce((a,b)=>b.distance<a.distance?b:a)
  return best.change<0 ? {options,best} : null
}
