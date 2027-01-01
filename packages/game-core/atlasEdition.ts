import { rng, seedFor, shuffle, type Difficulty, type Locale, type Mode, type Plugin, type RoundInput } from './common.ts'
import { DEG, greatCircleKm, project, touchdownPoints, type TouchdownMoves as Point, type TouchdownRound } from './touchdown.ts'
import type { Card } from './progress.ts'
import places from '../../content/touchdown/atlas/places.json' with { type: 'json' }
import { dailyOrdinal, deckAt } from './dailyDeck.ts'

export const atlasRegions = ['africa','asia','europe','north-america','south-america','oceania'] as const
export type AtlasRegion = typeof atlasRegions[number]
export type AtlasRound = TouchdownRound & { edition:'atlas-1'; region?:AtlasRegion }
type Input = RoundInput<AtlasRound,Point>
const byId = new Map(places.map(p=>[p.qid,p]))
/** Days between two Dailies of the same place, at least (half a cycle of the 52-place tier). */
export const ATLAS_DAILY_GAP = 25
export const atlasPlace = (round:TouchdownRound) => byId.get(round.qid)!
export function isAtlasRound(round:unknown):round is AtlasRound {
  return !!round && typeof round==='object' && (round as AtlasRound).edition==='atlas-1'
}
function regionKey(value:unknown):value is AtlasRegion {
  return atlasRegions.some(key=>key===value)
}

function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless',variant?:string):AtlasRound {
  const region = regionKey(variant) ? variant : undefined
  const deck = places.filter(p=>p.level===difficulty && (!region || p.region===region))
  // A Daily of 2027–2031 takes its place from a spaced deck: no place returns within ATLAS_DAILY_GAP days, and
  // the region differs from the day before where the bank allows. Any other seed or mode deals as before.
  const day = mode==='daily' && !region ? dailyOrdinal('touchdown',seed) : undefined
  const slot = ((seed%deck.length)+deck.length)%deck.length
  const cycle = Math.floor(seed/deck.length)
  const {qid} = day!==undefined ? deck[deckAt('atlas-1/daily/'+difficulty,deck.length,ATLAS_DAILY_GAP,day,i=>deck[i].region,1)]
    : shuffle(deck,seedFor('atlas-1/deal',difficulty,region??'world',cycle))[slot]
  // No rejection sampling, even when a blind start happens to be close.
  const random = rng(seedFor('atlas-1/open',seed))
  const start = {lat:Math.floor(random()*801-400)/10,lon:Math.floor(random()*3600-1800)/10}
  return {edition:'atlas-1',seed,difficulty,locale,mode,qid,start,...(region?{region}:{})}
}

function coordinates(value:unknown):value is Point {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false
  const {lat,lon} = value as Point
  return Object.hasOwn(value,'lat') && Object.hasOwn(value,'lon') && Object.keys(value).length===2 &&
    Number.isFinite(lat) && Math.abs(lat)<=90 && Number.isFinite(lon) && Math.abs(lon)<=180
}
function validate(input:Input) {
  if (!input || !Number.isSafeInteger(input.elapsedMs) || input.elapsedMs<0 ||
      !coordinates(input.moves) || !isAtlasRound(input.round)) return false
  const {seed,difficulty,locale,mode,qid,start,region} = input.round
  if (!Number.isSafeInteger(seed) || !['easy','medium','hard'].includes(difficulty) ||
      !['en','bs','hr','sr'].includes(locale) || !['daily','war','duel','endless'].includes(mode) ||
      (region!==undefined && !regionKey(region)) || !coordinates(start)) return false
  const expected = generate(seed,difficulty,locale,mode,region)
  return expected.qid===qid && expected.start.lat===start.lat && expected.start.lon===start.lon
}
function score(input:Input) {
  return validate(input) ? touchdownPoints(greatCircleKm(input.moves,atlasPlace(input.round))) : 0
}
export const atlasEdition = {generate,validate,score} satisfies Plugin<AtlasRound,Point>

export function atlasCards(round:TouchdownRound,moves:Point):Card[] {
  if (!isAtlasRound(round) || !validate({round,moves,elapsedMs:0})) return []
  const p=atlasPlace(round)
  return [{id:'touchdown:'+p.qid,name:p.names[round.locale],art:'games/parachute',description:p.discovery[round.locale]}]
}

export function atlasLesson(round:TouchdownRound,landing:Point) {
  if (!isAtlasRound(round) || round.mode!=='endless') return null
  const first={lat:landing.lat,lon:landing.lon}
  if (!validate({round,moves:first,elapsedMs:0})) return null
  const distance=greatCircleKm(first,atlasPlace(round))
  const score=touchdownPoints(distance)
  return score===100 ? null : {first,start:{...round.start},km:Math.round(distance),score}
}

// Compass octant at the player's pin, before the great circle turns.
export function atlasBearing(from:Point,to:Point,locale:Locale) {
  const {x,y}=project(from,to)
  if (Math.abs(from.lat)===90 || Math.hypot(x,y)<1e-12) return ''
  const [n,e,s,w]=locale==='en'?'NESW':locale==='sr'?'СИЈЗ':'SIJZ'
  const i=(Math.round(Math.atan2(x,-y)/DEG/45)+8)%8
  return ['↑','↗','→','↘','↓','↙','←','↖'][i]+' '+[n,n+e,e,s+e,s,s+w,w,n+w][i]
}
