import {greatCircleKm,project,touchdown,touchdownPlace,touchdownPoints,type TouchdownMoves,type TouchdownRound} from './touchdown.ts'

// Copy only the original move. Camera zoom and practice coordinates never enter
// the wire format. The reveal's midpoint would give away the flag by reflection.
export function landingLesson(round:TouchdownRound, landing:TouchdownMoves) {
  if (round.mode!=='endless') return null
  const first = {lat:landing.lat,lon:landing.lon}
  if (!touchdown.validate({round,moves:first,elapsedMs:0})) return null
  const distance = greatCircleKm(first,touchdownPlace(round))
  const score = touchdownPoints(distance)
  if (score===100) return null
  return {first,start:{...round.start},km:Math.round(distance),score}
}

export type LandingLesson = NonNullable<ReturnType<typeof landingLesson>>

// An orthographic projection maps the antipode onto the centre as well.
export function ghostPosition(view:TouchdownMoves, first:TouchdownMoves) {
  const p = project(view,first)
  return p.z>0 ? p : null
}

// Compare the displayed distances. Two readings rounding to the same kilometre tie.
export function landingChange(lesson:LandingLesson, km:number) {
  return lesson.km - Math.round(km)
}
