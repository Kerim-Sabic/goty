import { clamp, points, rng, seedFor, type Difficulty, type Locale, type Mode, type Plugin, type RoundInput } from './common.ts'
import type { Card } from './progress.ts'
import cities from '../../content/touchdown/places.json' with { type: 'json' }

export type TouchdownMoves = { lat: number; lon: number }
export type TouchdownRound = {
  seed: number; difficulty: Difficulty; locale: Locale; mode: Mode; qid: string
  start: TouchdownMoves
}
type Point = TouchdownMoves
type Input = RoundInput<TouchdownRound, TouchdownMoves>
export const EARTH_KM = 6371
export const DEG = Math.PI / 180
const byId = new Map(cities.map(p => [p.qid, p]))
const decks = {
  easy: cities.filter(c => c.level === 'easy'),
  medium: cities.filter(c => c.level === 'medium'),
  hard: cities.filter(c => c.level === 'hard'),
}

export const wrap = (lon: number) => ((lon + 180) % 360 + 360) % 360 - 180
export function greatCircleKm(a: Point, b: Point) {
  const h = Math.sin((b.lat-a.lat)*DEG/2)**2 +
    Math.cos(a.lat*DEG)*Math.cos(b.lat*DEG)*Math.sin(wrap(b.lon-a.lon)*DEG/2)**2
  return 2 * EARTH_KM * Math.asin(Math.sqrt(clamp(h,0,1)))
}

export function touchdownPoints(km: number) {
  return Number.isFinite(km) && km >= 0 ? points(100 * Math.exp(-km / 1500)) : 0
}

/** Camera space is east, down, facing the viewer. A negative z is the hidden hemisphere. */
export function project(center: Point, p: Point) {
  const d = (p.lon-center.lon)*DEG, a = center.lat*DEG, b = p.lat*DEG
  const east = Math.cos(b)*Math.sin(d), meridian = Math.cos(b)*Math.cos(d)
  return { x:east, y:Math.sin(a)*meridian-Math.cos(a)*Math.sin(b),
    z:Math.cos(a)*meridian+Math.sin(a)*Math.sin(b) }
}

/** Inverse of the SkSL map lookup. Inputs are in globe radii, not screen pixels. */
export function unproject(center: Point, x: number, y: number): Point | null {
  const d = x*x + y*y
  if (!Number.isFinite(d) || d > 1 + 1e-9) return null
  const z = Math.sqrt(Math.max(0,1-d)), a = center.lat*DEG
  return {
    lat: Math.asin(clamp(Math.sin(a)*z-Math.cos(a)*y,-1,1))/DEG,
    lon: wrap(center.lon + Math.atan2(x,Math.cos(a)*z+Math.sin(a)*y)/DEG),
  }
}

/** Interpolate along the shortest arc. At an exact antipode choose due east.
 * Projecting the endpoints into each other's local frame avoids a seam at ±180°. */
export function along(a: Point, b: Point, fraction: number): Point {
  if (fraction <= 0) return {lat:a.lat,lon:a.lon}
  if (fraction >= 1) return {lat:b.lat,lon:b.lon}
  const {x,y,z} = project(a,b), r = Math.hypot(x,y)
  const angle = Math.atan2(r,z)*fraction
  const e = Math.sin(angle)*(r<1e-12 ? 1 : x/r)
  const n = Math.sin(angle)*(r<1e-12 ? 0 : -y/r)
  const u = Math.cos(angle), phi = a.lat*DEG
  const vertical = u*Math.sin(phi) + n*Math.cos(phi)
  const forward = u*Math.cos(phi) - n*Math.sin(phi)
  return {lat:Math.atan2(vertical,Math.hypot(e,forward))/DEG,lon:wrap(a.lon+Math.atan2(e,forward)/DEG)}
}

function generate(seed:number, difficulty:Difficulty, locale:Locale='en', mode:Mode='endless'): TouchdownRound {
  const deck = decks[difficulty]
  const random = rng(seedFor('touchdown-v1',seed,difficulty))
  const city = deck[Math.floor(random()*deck.length)]
  // Keep the solution on the initial near hemisphere at a random bearing.
  // Nobody starts on the target. Locale and game mode do not change the deal.
  const [from,span] = {easy:[17,12],medium:[24,26],hard:[32,36]}[difficulty]
  const distance = Math.sin(DEG * (from+span*random())), bearing = random()*2*Math.PI
  const start = unproject(city,distance*Math.sin(bearing),distance*Math.cos(bearing))!
  return {seed,difficulty,locale,mode,qid:city.qid,start}
}

export const touchdownPlace = (round:TouchdownRound) => byId.get(round.qid)!

function coordinates(p:unknown): p is Point {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false
  const {lat,lon} = p as Point
  return Object.keys(p).length === 2 && Object.hasOwn(p,'lat') && Object.hasOwn(p,'lon') &&
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180
}
function validRound(r:TouchdownRound) {
  if (!r || !Number.isSafeInteger(r.seed) || !['easy','medium','hard'].includes(r.difficulty)
    || !['en','bs','hr','sr'].includes(r.locale) || !['daily','endless','duel','war'].includes(r.mode)
    || !coordinates(r.start)) return false
  const expected = generate(r.seed,r.difficulty,r.locale,r.mode)
  return r.qid === expected.qid && Math.abs(expected.start.lat-r.start.lat)<1e-7 &&
    Math.abs(expected.start.lon-r.start.lon)<1e-7
}
function validate(input:Input) {
  return !!input && Number.isSafeInteger(input.elapsedMs) && input.elapsedMs >= 0 &&
    validRound(input.round) && coordinates(input.moves)
}
function score(input:Input) {
  if (!validate(input)) return 0
  return touchdownPoints(greatCircleKm(input.moves,touchdownPlace(input.round)))
}

export const touchdown: Plugin<TouchdownRound,TouchdownMoves> = {generate,validate,score}

export function touchdownCards(round:TouchdownRound, moves:TouchdownMoves):Card[] {
  if (!validRound(round) || !coordinates(moves)) return []
  const p = touchdownPlace(round)
  const coord = (x:number) => x.toFixed(2).replace('.',round.locale==='en' ? '.' : ',') + '°'
  return [{id:'touchdown:'+p.qid, name:p.names[round.locale], art:'games/parachute',
    description:coord(p.lat)+'  ·  '+coord(p.lon)+'  ·  '+p.qid}]
}
