import {seedFor} from './common.ts'
import type {LassoRound} from './lasso.ts'

// Pulls address positions. Compare the deal at issue, the one actually
// displayed, and the host reconstruction. These checksums identify accidental
// version drift only. A valid board never substitutes for validating the moves.
export const LASSO_RECEIPT = 'positions-1'
const part = (value: unknown) => seedFor(JSON.stringify(value)).toString(16).padStart(8,'0')
export function lassoBoard(round: LassoRound): string {
  const {version,seed,difficulty,locale,mode,timed,words,groups} = round
  if (words.length!==16 || groups.length!==4) throw new RangeError('Lasso shape')
  const rows = [0,4,8,12].map(i=>part(words.slice(i,i+4)))
  const sets = groups.map(({id,name,members})=>part([id,name,members]))
  return [LASSO_RECEIPT,part([version,seed,difficulty,locale,mode,timed]),...rows,...sets].join('.')
}
export function isLassoBoard(value: unknown): value is string {
  return typeof value==='string' && /^positions-1(?:\.[0-9a-f]{8}){9}$/.test(value)
}
export function matchesLassoBoard(round:LassoRound, ticket:unknown, played:unknown) {
  if(ticket===undefined && played===undefined)return true
  if(!isLassoBoard(played) || ticket!==undefined && ticket!==played)return false
  return played===lassoBoard(round)
}
