import assert from 'node:assert/strict'
import test from 'node:test'
import cities from '../content/touchdown/places.json' with {type:'json'}
import {startFlight,reviewFlight,retryFlight,nextFlight,flightBearing} from '../packages/game-core/nextFlight.ts'
import {DEG,EARTH_KM,greatCircleKm,unproject,wrap} from '../packages/game-core/touchdown.ts'

const locales=['en','bs','hr','sr']
const byName=Object.fromEntries(locales.map(l=>[l,new Map(cities.map(c=>[c.names[l],c]))]))
const json=x=>JSON.parse(JSON.stringify(x))
const point=(city,l)=>({name:city.names[l],lat:city.lat,lon:city.lon})
const radius=Math.min(320*.453,(568-149-107)*.455)
function course(a,b){
  const d=wrap(b.lon-a.lon)*DEG
  const east=Math.sin(d)
  const north=Math.cos(a.lat*DEG)*Math.tan(b.lat*DEG)-Math.sin(a.lat*DEG)*Math.cos(d)
  return (Math.atan2(east,north)/DEG+360)%360
}

function check(leg,l,seen){
  const origin=byName[l].get(leg.origin.name)
  assert.deepEqual(leg.origin,point(origin,l))
  assert.deepEqual(Object.keys(json(leg)).sort(),['leg','markers','origin','target'])
  const r=reviewFlight(leg,1)
  assert.equal(r.choice,1)
  assert.equal(r.landings[r.correct].name,leg.target)
  assert.equal(r.leg,leg)
  assert.equal(retryFlight(r),leg)
  const [a,b]=leg.markers
  const sep=Math.hypot(a.x-b.x,a.y-b.y)*radius
  assert.ok(sep>=45)
  const distances=r.landings.map((p,i)=>{
    const city=byName[l].get(p.name),m=leg.markers[i]
    assert.deepEqual(Object.keys(m).sort(),['x','y'])
    assert.ok(!seen.has(city.qid))
    seen.add(city.qid)
    const d=greatCircleKm(origin,city)
    assert.deepEqual(p,{...point(city,l),km:Math.round(d),bearing:p.bearing})
    assert.ok(p.bearing>=0&&p.bearing<360&&Math.abs(wrap(p.bearing-course(origin,city)))<1e-8)
    assert.ok(greatCircleKm(unproject(origin,m.x,m.y),city)<1e-6)
    const offset=radius*Math.hypot(m.x,m.y)
    assert.ok(offset>=39 && offset+18<radius)
    assert.ok(Math.abs(m.x)*radius+22<=160 && Math.abs(m.y)*radius+22<=156)
    return d
  })
  assert.ok(Math.max(...distances)<=1.35*Math.min(...distances))
  assert.ok(Math.abs(wrap(r.landings[0].bearing-r.landings[1].bearing))>=50)
  return {r,sep}
}

test('all origins and languages, same geometry after a hit, miss or retry',()=>{
  assert.equal(cities.length,96)
  for(const l of locales)assert.equal(byName[l].size,cities.length)
  for(const [seed,c] of cities.entries()){
    const paths=locales.map(l=>{
      let leg=startFlight(seed,l,c.qid)
      const seen=new Set([c.qid]),path=[]
      assert.deepEqual(leg.origin,point(c,l))
      assert.deepEqual(json(leg),json(startFlight(seed,l,c.qid)))
      while(leg){
        assert.equal(leg.leg,path.length+1)
        const {r}=check(leg,l,seen)
        const other=reviewFlight(retryFlight(r),0)
        assert.equal(other.choice,0)
        assert.deepEqual(other.landings,r.landings)
        assert.equal(other.correct,r.correct)
        path.push([leg.markers,r.correct,...seen])
        leg=nextFlight(r)
        assert.equal(r.hasNext,!!leg)
        assert.deepEqual(json(leg),json(nextFlight(other)))
        if(leg)assert.equal(leg.origin.name,r.leg.target)
        assert.ok(path.length<=3)
      }
      return path
    })
    for(const p of paths)assert.deepEqual(p,paths[0])
  }
})

test('high latitude and wrapped longitude control points',()=>{
  for(const [a,b,expected] of [
    [[0,179],[0,-179],90],[[0,-179],[0,179],270],
    [[89,10],[89,-170],0],[[-89,1],[-89,-179],180],
    [[69,-15],[69,15],course({lat:69,lon:-15},{lat:69,lon:15})]
  ]){
    const [p,q]=[a,b].map(([lat,lon])=>({lat,lon}))
    assert.ok(Math.abs(wrap(flightBearing(p,q)-expected))<1e-8)
  }
})

// Independent spherical law-of-cosines check for premature termination.
function hasPair(origin,seen){
  const routes=cities.filter(c=>!seen.has(c.qid)).map(c=>{
    const d=greatCircleKm(origin,c),radius=Math.sin(d/EARTH_KM)
    return {d,radius,angle:course(origin,c)}
  }).filter(x=>x.radius>=.28 && x.d<=EARTH_KM*Math.PI/3)
  return routes.some(a=>routes.some(b=>{
    const delta=Math.abs(wrap(a.angle-b.angle))
    const sep2=a.radius**2+b.radius**2-2*a.radius*b.radius*Math.cos(delta*DEG)
    return delta>=50&&sep2>=.32**2&&Math.max(a.d,b.d)<=1.35*Math.min(a.d,b.d)
  }))
}

test('standalone trips, compact edges, early stops and chooser baselines',()=>{
  const counts=[0,0,0],origins=new Set(),targets=new Set(),pairs=new Set()
  let close=Infinity,high=0,cross=0
  const hits={first:0,even:0,secondBit:0,near:0,east:0,north:0,earlier:0}
  const n=6000
  for(let seed=0;seed<n;seed++){
    let leg=startFlight(seed,'en')
    const origin=byName.en.get(leg.origin.name),seen=new Set([origin.qid])
    origins.add(origin.qid)
    while(leg){
      const {r,sep}=check(leg,'en',seen)
      close=Math.min(close,sep)
      const [a,b]=r.landings,[u,v]=leg.markers
      if(Math.abs(leg.origin.lat)>=60)high++
      if(r.landings.some(c=>leg.origin.lon*c.lon<0))cross++
      if(leg.leg===1){
        targets.add(leg.target)
        pairs.add(origin.qid+'|'+[a.name,b.name].sort().join('|'))
        const pick={first:true,even:seed%2===0,secondBit:(seed&2)===0,near:a.km<=b.km,
          east:u.x>v.x,north:u.y<v.y,earlier:a.name<b.name}
        for(const [k,first] of Object.entries(pick))hits[k]+=Number(r.correct===(first?0:1))
      }
      const next=nextFlight(r)
      if(!next){
        counts[leg.leg-1]++
        if(leg.leg<3)assert.equal(hasPair(r.landings[r.correct],seen),false)
      }
      assert.equal(r.hasNext,!!next)
      assert.ok(!next||next.leg===leg.leg+1)
      leg=next
    }
  }
  console.log({n,counts,origins:origins.size,targets:targets.size,pairs:pairs.size,close,high,cross,hits})
  assert.equal(origins.size,96)
  assert.equal(targets.size,96)
  assert.ok(counts.every(x=>x>0)&&counts[2]>n*.85)
  assert.ok(close<46&&high&&cross)
  for(const h of Object.values(hits))assert.ok(Math.abs(h/n-.5)<.03)
})

test('invalid arguments cannot silently start a different leg',()=>{
  for(const seed of [NaN,1.2,Infinity,2**53])assert.throws(()=>startFlight(seed,'en'),RangeError)
  assert.throws(()=>startFlight(1,'xx'),RangeError)
  assert.throws(()=>startFlight(2,'en','Q-invalid'),RangeError)
  const leg=startFlight(-1,'bs')
  for(const x of [null,undefined,'0',-1,2,.5])assert.throws(()=>reviewFlight(leg,x),RangeError)
  assert.throws(()=>{leg.markers[0].x=1},TypeError)
})
