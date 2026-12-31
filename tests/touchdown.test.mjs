import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  touchdown, touchdownPlace, touchdownCards, touchdownPoints, greatCircleKm,
  EARTH_KM, DEG, project, unproject, along, wrap,
} from '../packages/game-core/touchdown.ts'
import cities from '../content/touchdown/places.json' with { type:'json' }

const modes = ['daily','endless','duel','war']
const locales = ['en','bs','hr','sr']
const levels = ['easy','medium','hard']
const xy = (lat,lon) => ({lat,lon})
const zero = xy(0,0)
const check = (value,reference,tol=1e-7) =>
  assert.ok(Math.abs(value-reference)<=tol, value+' vs '+reference)
const input = (round,moves,elapsedMs=4200) => ({round,moves,elapsedMs})
const round = touchdown.generate(25,'easy')

test('10,000 seeded near-side solutions, all 96 targets and 48 locale / mode / difficulty combinations',()=>{
  const seen = new Set(), dealt = new Set()
  for (let seed=0;seed<10000;seed++) {
    const l=locales[seed%4], d=levels[Math.floor(seed/4)%3], m=modes[Math.floor(seed/12)%4]
    const r=touchdown.generate(seed,d,l,m), place=touchdownPlace(r)
    seen.add(r.qid);dealt.add([l,d,m].join('/'))
    assert.deepEqual(touchdown.generate(seed,d,l,m),r)
    assert.equal(touchdown.generate(seed,d).qid,r.qid)
    const target = project(r.start,place)
    assert.ok(target.z>0 && Math.hypot(target.x,target.y)<1)
    const angular = greatCircleKm(r.start,place)/EARTH_KM/DEG
    const [lo,hi]={easy:[17,29],medium:[24,50],hard:[32,68]}[d]
    assert.ok(angular>=lo && angular<=hi)
    // An actual screen-space tap on a 320 px phone, rounded to a whole pixel.
    const p = unproject(r.start,Math.round(target.x*126)/126,Math.round(target.y*126)/126)
    assert.ok(p)
    assert.ok(touchdown.score(input(r,p))>=94)
    const exact=unproject(r.start,target.x,target.y)
    const attempt=input(r,exact)
    assert.equal(touchdown.validate(attempt),true)
    assert.equal(touchdown.score(attempt),100)
    assert.equal(touchdownCards(r,exact)[0].name,place.names[l])
  }
  assert.equal(seen.size,96)
  assert.equal(dealt.size,48)
})

test('provenance, all locales, independent coordinate comparison, no duplicate QIDs',()=>{
  assert.equal(cities.length,96)
  const ids=new Set()
  for (const c of cities) {
    assert.match(c.qid,/^Q[1-9]\d*$/)
    assert.equal(c.source,'https://www.wikidata.org/wiki/'+c.qid+'#P625')
    assert.equal(c.statement.split('$')[0].toUpperCase(),c.qid)
    assert.ok(c.comparisonKm >= 0 && c.comparisonKm < 12)
    assert.ok(Math.abs(c.lat)<=90 && Math.abs(c.lon)<=180)
    assert.ok(locales.every(l=>c.names[l].trim()))
    assert.match(c.names.sr,/^[\p{Script=Cyrillic} -]+$/u)
    ids.add(c.qid)
  }
  assert.equal(ids.size,cities.length)
})

test('spherical distances, dateline wrapping, antipodes and rounding use the same score rules',()=>{
  check(greatCircleKm(zero,zero),0)
  check(greatCircleKm(zero,xy(0,90)),Math.PI*EARTH_KM/2)
  check(greatCircleKm(zero,xy(0,180)),Math.PI*EARTH_KM)
  check(greatCircleKm(xy(0,-179.9),xy(0,179.9)),.2*DEG*EARTH_KM)
  check(greatCircleKm(xy(90,-110),xy(90,26)),0)
  check(greatCircleKm(xy(-90,180),xy(90,-180)),Math.PI*EARTH_KM)
  check(wrap(1261),-179)
  assert.deepEqual([0,150,750,1500,3000,21000].map(touchdownPoints),[100,90,61,37,14,0])
  const city=touchdownPlace(round)
  for (let i=0;i<=90;i++) {
    const km=i*DEG*EARTH_KM
    assert.equal(touchdown.score(input(round,xy(city.lat+i,city.lon))),Math.round(100*Math.exp(-km/1500)))
  }
})

test('distance line follows the short arc and stays on the visible hemisphere through the seam',()=>{
  for (const [a,b] of [[zero,zero],[zero,xy(0,180)],[xy(90,-95),xy(-90,95)],
    [xy(35,-180),xy(35,180)],[xy(-6,179),xy(9,-173)],[xy(-54,42),xy(53.9999,-137.9999)]]) {
    const center=along(a,b,.5), total=greatCircleKm(a,b)
    for(let i=0;i<=30;i++){
      const p=along(a,b,i/30)
      check(greatCircleKm(a,p),total*i/30,.01)
      const screen=project(center,p)
      assert.ok(screen.z>=-1e-6)
      const inverse=unproject(center,screen.x,screen.y)
      assert.ok(inverse)
      check(greatCircleKm(inverse,p),0,.01)
    }
  }
  assert.equal(unproject(zero,1,.1),null)
  assert.equal(unproject(zero,0,NaN),null)
  check(unproject(zero,0,-1).lat,90)
})

test('raw landings only, reject forged boards and metadata. Calm has no deadline',()=>{
  for(const moves of [null,[],[34,18],{},xy(91,0),xy(-91,0),xy(0,-181),xy(0,181),xy(Infinity,0),
    xy('4',4),xy(NaN,4),xy(1,null),{...zero,score:100},{...zero,qid:'Q90'}]){
    const raw=input(round,moves)
    assert.equal(touchdown.validate(raw),false)
    assert.equal(touchdown.score(raw),0)
    assert.deepEqual(touchdownCards(round,moves),[])
  }
  for(const bad of [null,{...round,qid:'Q90'},{...round,seed:1},{...round,mode:'duo'},
    {...round,start:zero},{...round,difficulty:'extreme'},{...round,locale:'xx'}])
    assert.equal(touchdown.validate(input(bad,zero)),false)
  for (const ms of [-1,NaN,5.5,'500',Infinity]) assert.equal(touchdown.validate(input(round,zero,ms)),false)
  for (const p of [xy(-90,-180),xy(90,180),zero]) assert.equal(touchdown.validate(input(round,p,86400000)),true)
})
