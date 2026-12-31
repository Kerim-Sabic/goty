import { rng, seedFor, type Plugin } from './common.ts'
import { chain, referenceFor, meters, scale, scaleScore, type ScaleInput } from './scale.ts'

type Scope = {
  id?: string; mode: string; seed: number; key?: string; kind?: string; challenge?: boolean
  visit?: boolean; archive?: boolean; variant?: string; target?: number; hex?: number
  duel?: string; day?: string; scaleRev?: string
}

export function parseScaleRevision(query: URLSearchParams) {
  return query.get('game') === 'scale' && query.get('mode') === 'endless' &&
    query.get('scaleRev') === 'sight-1' && query.getAll('scaleRev').length === 1 &&
    !['variant','key','target','duel','visit','archive','hex','day','kind'].some(k=>query.has(k))
    ? 'sight-1' as const : undefined
}

export function usesScalePractice(t: Scope) {
  return t.id === 'scale' && t.mode === 'endless' && Number.isSafeInteger(t.seed) && t.seed > 0 &&
    t.key === undefined && t.kind === undefined && t.duel === undefined && t.day === undefined &&
    t.variant === undefined && t.target === undefined && t.hex === undefined &&
    !t.visit && !t.archive && (t.scaleRev === 'sight-1' || (!t.challenge && t.scaleRev === undefined))
}

// Public display units are the only category. Do not derive limits, tick
// spacing, initial positions or detents from either object's dimensions.
export function band(unit: string) {
  if (unit === 'cm') return {lo: 5, hi: 320, step: .25}
  if (unit === 'm') return {lo: 1, hi: 512, step: .01}
  if (unit === 'km') return {lo: 100, hi: 6400, step: 1}
  throw new RangeError('No practice band')
}

export function tick(value: number, lo: number, hi: number, step: number) {
  'worklet'
  return Math.round(Math.max(lo,Math.min(hi,Math.round(value/step)*step))*100)/100
}

export function fraction(value: number, lo: number, hi: number) {
  'worklet'
  return Math.log(value/lo)/Math.log(hi/lo)
}

export function shiftSize(start: number, travel: number, fine: boolean, lo: number, hi: number) {
  'worklet'
  return Math.min(hi, Math.max(lo, start * Math.pow(fine ? 2 : hi/lo, travel)))
}

export function resetSize(seed: number, unit: string) {
  const {lo,hi,step}=band(unit)
  const p=.2+.6*rng(seedFor('scale-practice-1',seed))()
  return tick(shiftSize(lo,p,false,lo,hi),lo,hi,step)
}

export function exactSize(guess: number, truth: number) {
  return Math.round(guess*100) === Math.round(truth*100)
}

function valid(input: ScaleInput) {
  const r=input?.round, t=chain[r?.piece], guess=input?.moves?.guess
  if (!t || !Number.isInteger(r.piece) || !Number.isInteger(r.reference) || r.mode!=='endless' || !Number.isFinite(guess)) return false
  const {lo,hi,step}=band(t.unit)
  const ref=chain[r.reference]
  if (!ref || r.reference===r.piece || !Number.isFinite(input.elapsedMs) || input.elapsedMs<0) return false
  // Same pair rules as scale.ts. Only the local input lattice differs.
  const ratio=meters(t)/meters(ref)
  return (r.reference===referenceFor(r.piece) || ratio>=.4 && ratio<=3.35) &&
    tick(guess,lo,hi,step)===guess && tick(r.start,lo,hi,step)===r.start
}

export const scalePractice: Plugin<ScaleInput['round'],ScaleInput['moves']> = {
  generate(seed,difficulty,locale,mode='endless') {
    if(mode!=='endless')throw new RangeError('Practice requires Endless')
    const r=scale.generate(seed,difficulty,locale,mode)
    return {...r,start:resetSize(seed,chain[r.piece].unit)}
  },
  validate:valid,
  score:input=>valid(input)?scaleScore(input.moves.guess,chain[input.round.piece].truth):0
}
