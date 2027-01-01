import cities from '../../content/touchdown/places.json' with {type:'json'}
import {rng,seedFor,type Locale} from './common.ts'
import {DEG,greatCircleKm,project,wrap,type TouchdownMoves} from './touchdown.ts'

type City = typeof cities[number]
type Named = Readonly<{name:string,lat:number,lon:number}>
type Marker = Readonly<{x:number,y:number}>
type Landing = Named & Readonly<{km:number,bearing:number}>
type Pair<T> = readonly [T,T]
export type FlightChoice = 0|1
const commit = Symbol('commit')
const advance = Symbol('advance')

export type FlightLeg = Readonly<{
  leg:1|2|3
  origin:Named
  target:string
  markers:Pair<Marker>
  [commit]:(choice:FlightChoice)=>FlightReview
}>
export type FlightReview = Readonly<{
  leg:FlightLeg
  choice:FlightChoice
  correct:FlightChoice
  landings:Pair<Landing>
  hasNext:boolean
  [advance]:()=>FlightLeg|null
}>

/** Initial course in degrees clockwise from true north for a distinct visible point. */
export function flightBearing(origin:TouchdownMoves,city:TouchdownMoves) {
  const {x,y} = project(origin,city)
  // Local tangent basis is east, down. atan2 is the initial great-circle course.
  return (Math.atan2(x,-y)/DEG+360)%360
}

function route(origin:City,city:City) {
  return {city,...project(origin,city),bearing:flightBearing(origin,city),km:greatCircleKm(origin,city)}
}
type Route = ReturnType<typeof route>

function options(origin:City,seen:readonly City[]) {
  const routes = cities.filter(c=>!seen.includes(c)).map(c=>route(origin,c))
    .filter(p=>p.z>=.5 && Math.hypot(p.x,p.y)>=.28)
  const pairs:Pair<Route>[] = []
  for(let i=0;i<routes.length;i++) {
    const a = routes[i]
    for(let j=i+1;j<routes.length;j++) {
      const b = routes[j]
      if(Math.max(a.km,b.km)>1.35*Math.min(a.km,b.km)) continue
      if(Math.abs(wrap(a.bearing-b.bearing))<50) continue
      if(Math.hypot(a.x-b.x,a.y-b.y)<.32) continue
      pairs.push([a,b])
    }
  }
  return pairs
}

function deal(seed:number,locale:Locale,leg:1|2|3,origin:City,seen:readonly City[],pairs:Pair<Route>[]):FlightLeg {
  // Separate draws for the pair, the requested city and the on-screen order.
  const draw = rng(seedFor('next-flight-v1',seed,leg,origin.qid))
  const pair = pairs[Math.floor(draw()*pairs.length)]
  const goal = pair[draw()<.5?0:1]
  const [a,b] = draw()<.5 ? pair : [pair[1],pair[0]]
  const name = (c:City)=>Object.freeze({name:c.names[locale],lat:c.lat,lon:c.lon})
  const marker = ({x,y}:Route)=>Object.freeze({x,y})
  const landing = (p:Route)=>Object.freeze({...name(p.city),km:Math.round(p.km),bearing:p.bearing})
  const question:FlightLeg = Object.freeze({
    leg,origin:name(origin),target:goal.city.names[locale],
    markers:Object.freeze([marker(a),marker(b)] as const),
    [commit](choice:FlightChoice):FlightReview {
      const visited = [...seen,a.city,b.city]
      const next = leg===3 ? [] : options(goal.city,visited)
      return Object.freeze({
        leg:question,choice,correct:goal===a?0:1,
        landings:Object.freeze([landing(a),landing(b)] as const),
        hasNext:next.length>0,
        [advance]:()=>next.length ? deal(seed,locale,leg===1?2:3,goal.city,visited,next) : null
      })
    }
  })
  return question
}

/** Private, in-memory only. The caller owns eligibility and the fresh practice seed. */
export function startFlight(seed:number,locale:Locale,originQid?:string):FlightLeg {
  if(!Number.isSafeInteger(seed)) throw new RangeError('Invalid flight seed')
  if(!['en','bs','hr','sr'].includes(locale)) throw new RangeError('Invalid flight locale')
  const origin = originQid===undefined
    ? cities[Math.floor(rng(seedFor('next-flight-origin-v1',seed))()*cities.length)]
    : cities.find(c=>c.qid===originQid)
  if(!origin) throw new RangeError('Unknown origin')
  const pairs = options(origin,[origin])
  if(!pairs.length) throw new RangeError('No flight pair at origin')
  return deal(seed,locale,1,origin,[origin],pairs)
}

export function reviewFlight(leg:FlightLeg,choice:FlightChoice):FlightReview {
  if(choice!==0 && choice!==1) throw new RangeError('Choose one marker')
  return leg[commit](choice)
}
export const nextFlight = (review:FlightReview):FlightLeg|null=>review[advance]()
export const retryFlight = (review:FlightReview):FlightLeg=>review.leg
