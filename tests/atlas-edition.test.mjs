import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {atlasEdition as plugin,atlasRegions,atlasCards,atlasLesson,atlasPlace,atlasBearing,isAtlasRound} from '../packages/game-core/atlasEdition.ts'
import {greatCircleKm,project,touchdown,touchdownPoints} from '../packages/game-core/touchdown.ts'
import legacy from '../content/touchdown/places.json' with {type:'json'}
import places from '../content/touchdown/atlas/places.json' with {type:'json'}

const locales=['en','bs','hr','sr'], levels=['easy','medium','hard']
const point=({lat,lon})=>({lat,lon})
const input=(round,moves,elapsedMs=0)=>({round,moves,elapsedMs})

test('atlas-1 replay locks ordered geometry, tier, region and opening',()=>{
  const geometry=places.map(p=>[p.qid,p.lat,p.lon,p.level,p.region])
  assert.equal(createHash('sha256').update(JSON.stringify(geometry)).digest('hex'),
    '7a4070e975fe3a01635f90bada87f905ff1d6602b7fa47dd32b615d20bac0c75')
  assert.deepEqual(levels.map((level,i)=>{
    const {qid,start}=plugin.generate(i,level)
    return [qid,start.lat,start.lon]
  }),[['Q8678',22.8,61.4],['Q1563',-3.3,37.9],['Q1066',-19.6,-69.7]])
})

test('156 unique points, four labels and traceable discoveries',()=>{
  const ids=new Map(places.map(p=>[p.qid,p]))
  assert.equal(ids.size,156)
  assert.equal(places.length,156)
  assert.equal(new Set(places.map(p=>p.lat+'/'+p.lon)).size,156)
  for(const c of legacy) assert.deepEqual(point(ids.get(c.qid)),point(c))
  for(const p of places){
    assert.ok(Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180)
    assert.equal(p.source,'https://www.wikidata.org/wiki/'+p.qid+'#P625')
    assert.ok(p.statement.toUpperCase().includes(p.qid))
    const [qid,field]=p.factSource.split('#')
    const other=ids.get(qid)
    for(const l of locales){
      assert.ok(p.names[l].trim() && p.discovery[l].trim())
      if(field==='lat'||field==='lon'){
        assert.ok(Math.abs(p[field]-other[field])<1 && p!==other)
        assert.ok(p.discovery[l].endsWith(other.names[l]))
      }else if(field==='equator'){
        assert.equal(parseInt(p.discovery[l]),Math.round(greatCircleKm(p,{lat:0,lon:p.lon})))
      }else{
        assert.ok(['P2044','P2046','P2048','P1619','P4511','P2043'].includes(field))
        assert.equal(qid,p.qid)
        assert.equal(p.discovery[l].match(/\d+/)?.[0],p.discovery.en.match(/\d+/)?.[0])
      }
    }
    assert.doesNotMatch(p.names.sr+p.discovery.sr,/[a-z]/i)
  }
})

test('each regional and world cycle deals every entry once across locales and modes',()=>{
  for(const region of [undefined,...atlasRegions]) for(const level of levels){
    const deck=places.filter(p=>p.level===level && (!region||region===p.region))
    assert.ok(region ? deck.length>=3 : deck.length===52)
    for(const cycle of [-2,0,1,713]){
      const seen=new Set()
      for(let i=0;i<deck.length;i++){
        const seed=cycle*deck.length+i
        const r=plugin.generate(seed,level,locales[i%4],['endless','daily','duel','war'][i%4],region)
        assert.equal(r.qid,plugin.generate(seed,level,'en','endless',region).qid)
        assert.deepEqual(r.start,plugin.generate(seed,'hard').start)
        assert.equal(plugin.score(input(JSON.parse(JSON.stringify(r)),point(atlasPlace(r)))),100)
        assert.equal(atlasCards(r,point(atlasPlace(r)))[0].description,atlasPlace(r).discovery[r.locale])
        seen.add(r.qid)
      }
      assert.deepEqual(seen,new Set(deck.map(p=>p.qid)))
    }
  }
})

test('every target appears on both hemispheres relative to the opening',t=>{
  for(const d of levels){
    let hidden=0
    const far=new Set(),near=new Set()
    for(let seed=0;seed<5200;seed++){
      const r=plugin.generate(seed,d)
      if(project(r.start,atlasPlace(r)).z<0){hidden++;far.add(r.qid)}
      else near.add(r.qid)
    }
    t.diagnostic(d+' hidden '+hidden+'/5200')
    assert.ok(hidden>2300 && hidden<2900)
    assert.equal(far.size,52)
    assert.equal(near.size,52)
  }
})

test('stamp, camera, id, scope, time and move integrity',()=>{
  const r=plugin.generate(823,'medium','hr','duel','asia')
  const m=point(atlasPlace(r))
  assert.ok(!isAtlasRound(touchdown.generate(823,'medium')))
  for(const patch of [{edition:undefined},{region:'other'},{seed:NaN},{start:m},{qid:'Q1'},{locale:'fr'},{mode:'test'}]){
    assert.equal(plugin.validate(input({...r,...patch},m)),false)
    assert.deepEqual(atlasCards({...r,...patch},m),[])
  }
  for(const moves of [null,{},[1,2],{...m,zoom:1},{...m,lat:91},{...m,lon:-181},{...m,lat:NaN}]){
    assert.equal(plugin.validate(input(r,moves)),false)
    assert.equal(plugin.score(input(r,moves)),0)
  }
  assert.equal(plugin.validate(input(r,m,-1)),false)
})

test('survey controls, seam bearings, great-circle scoring and first-drop isolation',()=>{
  for(const [name,lat,lon] of [['Everest',27.988,86.925],['Statue of Liberty',40.689,-74.045],
    ['Sydney Opera House',-33.857,151.215],['Machu Picchu',-13.163,-72.545],['Great Pyramid of Giza',29.979,31.134]]){
    assert.ok(greatCircleKm(places.find(p=>p.names.en===name),{lat,lon})<1,name)
  }
  const a={lat:0,lon:179}, b={lat:0,lon:-179}
  assert.equal(atlasBearing(a,b,'en'),'→ E')
  assert.equal(atlasBearing(b,a,'sr'),'← З')
  assert.equal(atlasBearing(a,a,'bs'),'')
  assert.equal(atlasBearing(a,{lat:0,lon:-1},'hr'),'')
  assert.ok(Math.abs(greatCircleKm(a,b)-222.39)<.01)
  const r=plugin.generate(89,'easy'),m=point(atlasPlace(r))
  assert.equal(atlasLesson(r,m),null)
  assert.equal(atlasLesson({...r,mode:'daily'},a),null)
  const lesson=atlasLesson(r,{...a,zoom:5})
  assert.deepEqual(lesson.first,a)
  assert.deepEqual(lesson.start,r.start)
  assert.notEqual(lesson.start,r.start)
  assert.equal(lesson.score,plugin.score(input(r,a)))
  assert.equal(lesson.score,touchdownPoints(greatCircleKm(a,m)))
})
