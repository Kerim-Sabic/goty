import assert from 'node:assert/strict'
import test from 'node:test'
import {landingLesson,ghostPosition,landingChange} from '../packages/game-core/landingLesson.ts'
import {along,project,unproject,wrap,EARTH_KM,greatCircleKm,touchdown,touchdownPlace} from '../packages/game-core/touchdown.ts'
import {rng,clamp} from '../packages/game-core/common.ts'

// Compare no retry with three possible cameras. Use the actual short-screen
// radius at 568x234. The fixed 5 px slip models pointing error, not human memory.
function compare(){
  const totals=['show only','mirror','pin','approach'].map(name=>({name,count:0,visible:0,shortcut:0,remembered:0,closer:0,km:0}))
  const rand=rng(11213)
  for(const level of ['easy','medium','hard'])for(let seed=1;seed<=750;seed++){
    const round=touchdown.generate(seed,level)
    const city=touchdownPlace(round)
    const bearing=2*Math.PI*rand()
    const rim=unproject(city,Math.cos(bearing),Math.sin(bearing))
    const score=moves=>touchdown.score({round,moves,elapsedMs:2400})
    const opposite={lat:-city.lat,lon:wrap(city.lon+180)}
    const misses=[round.start,...[[100,700],[900,5000],[10300,15000]].map(([a,b])=>{
      const portion=(a+(b-a)*rand())/(EARTH_KM*Math.PI/2)
      return portion<=1?along(city,rim,portion):along(rim,opposite,portion-1)
    })]
    for(const first of misses){
      const miss=greatCircleKm(first,city)
      const result=along(first,city,.5)
      const zoom=clamp(.69/Math.max(.001,Math.sin(miss/(2*EARTH_KM))),1,6)
      const direction=2*Math.PI*rand()
      const start=landingLesson(round,first).start
      for(const [index,stats] of totals.entries()){
        const view=[null,result,first,start][index]
        const mag=index===1?zoom:1
        let mirror=first,aim=first
        if(view){
          const pin=project(view,first),target=project(view,city)
          if(pin.z>0&&Math.hypot(pin.x,pin.y)*mag<=1)mirror=unproject(view,-pin.x,-pin.y)??first
          if(target.z>0&&Math.hypot(target.x,target.y)*mag<=1){
            stats.visible++
            const slip=5/(106.47*mag)
            aim=unproject(view,target.x+Math.cos(direction)*slip,target.y+Math.sin(direction)*slip)??first
          }
        }
        const km=greatCircleKm(aim,city)
        stats.count++
        stats.shortcut+=Number(score(mirror)===100)
        stats.remembered+=score(aim)
        stats.closer+=Number(km<miss)
        stats.km+=km
      }
    }
  }
  const results=totals.map(({name,count,visible,shortcut,remembered,closer,km})=>({name,count,visible,shortcut,closer,points:+(remembered/count).toFixed(2),km:Math.round(km/count)}))
  return results
}

test('a retry from the approach keeps the city on the globe without the midpoint shortcut',()=>{
  const results=compare()
  const [base,mid,pin,start]=results
  console.table(results)
  assert.equal(start.count,9000)
  assert.equal(start.visible,start.count)
  assert.equal(start.shortcut,0)
  assert.equal(mid.shortcut,mid.count)
  assert.equal(pin.visible,6750)
  assert(start.closer>pin.closer&&start.km<pin.km&&start.km<base.km)
})

test('only Endless misses get a detached, score-preserving practice move',()=>{
  for(const mode of ['daily','duel','war','endless'])for(const locale of ['en','bs','hr','sr']){
    const round=touchdown.generate(25,'easy',locale,mode)
    const camera={...round.start,zoom:4}
    const raw={round,elapsedMs:2400,moves:{...round.start}}
    const snapshot=structuredClone(raw)
    const city=touchdownPlace(round)
    assert.equal(landingLesson(round,city),null)
    const offer=landingLesson(round,camera)
    if(mode!=='endless'){assert.equal(offer,null);continue}
    assert.equal(landingLesson(round,{...camera,lon:NaN}),null)
    assert.equal(landingLesson({...round,seed:0},camera),null)
    const pin={lat:city.lat,lon:city.lon}
    assert.equal(landingLesson(round,along(pin,camera,.001)),null)
    assert.deepEqual(offer.start,round.start)
    assert.notEqual(offer.start,round.start)
    assert.notEqual(offer.first,camera)
    camera.lat=83
    assert.deepEqual(offer.first,raw.moves)
    assert.equal(offer.score,touchdown.score(raw))
    assert.equal(touchdown.score({...raw,moves:offer.first,elapsedMs:9900}),offer.score)
    assert.equal(landingChange(offer,offer.km-.49),0)
    assert.equal(landingChange(offer,offer.km+.51),-1)
    assert.equal(landingChange(offer,0),offer.km)
    assert.deepEqual(raw,snapshot)
  }
})

test('the first pin follows the projection across the date line and vanishes behind the globe',()=>{
  const start={lat:0,lon:179}
  const other={lat:0,lon:-179}
  assert.deepEqual(ghostPosition(start,other),project(start,other))
  assert(ghostPosition(start,other).x>0)
  assert.equal(ghostPosition(start,{lat:0,lon:-1}),null)
  for(const lat of [-90,90]){
    assert.equal(ghostPosition({lat,lon:0},{lat:-lat,lon:0}),null)
  }
})

test('a remembered location transfers across deals of the same city better than a repeated screen tap',()=>{
  // Identical motor error for both models. The only distinction is what they
  // keep from practice, the map location or the tap offset in globe radii.
  const random=rng(6832)
  const point=v=>{
    const angle=random()*2*Math.PI,step=5/106.47
    return {x:v.x+step*Math.cos(angle),y:v.y+step*Math.sin(angle)}
  }
  let paired=0,centre=0,repeat=0,place=0
  for(const level of ['easy','medium','hard']){
    const seen=new Map()
    for(let seed=1;seed<=750;seed++){
      const round=touchdown.generate(seed,level)
      if(seen.has(round.qid))continue
      const {start}=landingLesson(round,round.start)
      const tap=point(project(start,touchdownPlace(round)))
      const pin=unproject(start,tap.x,tap.y)
      assert(pin)
      seen.set(round.qid,{tap,pin})
    }
    for(let seed=1001;seed<=1750;seed++){
      const round=touchdown.generate(seed,level),memory=seen.get(round.qid)
      if(!memory)continue
      const here=project(round.start,memory.pin)
      const slip=point({x:0,y:0})
      const score=moves=>touchdown.score({round,moves,elapsedMs:2400})
      const drop=v=>score(unproject(round.start,v.x+slip.x,v.y+slip.y)??round.start)
      paired++
      centre+=score(round.start)
      repeat+=drop(memory.tap)
      place+=here.z>0?drop(here):score(round.start)
    }
  }
  const mean=n=>+(n/paired).toFixed(2)
  console.log('Repeated cities',{paired,centre:mean(centre),screen:mean(repeat),geography:mean(place)})
  assert(paired>=2150)
  assert(place>repeat&&place>centre)
})
