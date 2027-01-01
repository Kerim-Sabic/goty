import test from 'node:test'
import assert from 'node:assert/strict'
import {createFieldLayer} from '../src/fieldLayer.ts'
import {fieldFocus, fieldSpacingMs, windShade} from '../src/fieldScore.ts'

function studio(t) {
  const voices=[]
  t.mock.timers.enable({apis:['setTimeout','Date'],now:0})
  t.mock.method(Math,'random',()=>.381)
  const scene=createFieldLayer((e,gain,start,position)=>{
    const v={e,at:Date.now(),start,gain,position,stopped:0}
    voices.push(v)
    return {level:(gain,position)=>Object.assign(v,{gain,position}),stop:()=>v.stopped++}
  },()=>Date.now())
  return {scene,voices,tick:ms=>t.mock.timers.tick(ms)}
}

test('only audible starts advance the realm, including a return after another capital',t=>{
  const {scene,voices,tick}=studio(t)
  scene(1,false,.7)
  tick(2300)
  assert.equal(voices.length,1)
  const first=voices[0]
  scene(undefined,false,.7)
  first.start()
  assert.equal(first.stopped,1)
  scene(1,false,.7)
  tick(2300)
  assert.deepEqual(voices[1].e,first.e)
  voices[1].start()
  scene(4,false,.7)
  tick(fieldSpacingMs-1)
  assert.equal(voices.length,2)
  tick(1)
  assert.equal(voices[2].e.world,4)
  voices[2].start()
  scene(1,false,.7)
  tick(fieldSpacingMs)
  assert.equal(voices[3].e.world,1)
  assert.notEqual(voices[3].e.take,first.e.take)
  voices[3].start()
  scene(undefined,false,.7)
  scene(1,false,.7)
  tick(fieldSpacingMs)
  assert.ok(![first.e.take,voices[3].e.take].includes(voices[4].e.take))
})

test('development and camera updates leave the timer and voice intact',t=>{
  const {scene,voices,tick}=studio(t)
  scene(2,false,.7)
  const built=fieldFocus(.5,0,1,true)
  tick(1100)
  scene.position(2,built)
  tick(1200)
  assert.equal(voices.length,1)
  const v=voices[0]
  assert.deepEqual(v.position,built)
  v.start()
  const overview=fieldFocus(-.45,.1,.29,true)
  scene.position(2,overview)
  scene(2,false,.25)
  assert.equal(v.gain,.25)
  assert.equal(v.stopped,0)
  assert.equal(v.position,overview)
  tick(11999)
  assert.equal(voices.length,1)
  scene(2,false,0)
  assert.equal(v.stopped,1)
  tick(60000)
  assert.equal(voices.length,1)
})

test('no late start after missing decode, dusk or mute',t=>{
  const {scene,voices,tick}=studio(t)
  scene(0,false,.5)
  tick(2300)
  tick(3000)
  assert.equal(voices[0].stopped,1)
  voices[0].start()
  scene(0,true,.5)
  tick(2399)
  assert.equal(voices.length,1)
  tick(1601)
  assert.equal(voices[1].e.take,3)
  scene(0,true,0)
  voices[1].start()
  tick(40000)
  assert.equal(voices.length,2)
})

test('six broad wind cuts return to neutral outside the map',()=>{
  assert.equal(windShade().gain,0)
  const bands=[0,1,2,3,4,5].map(id=>windShade(id))
  assert.equal(new Set(bands.map(b=>b.hz)).size,6)
  bands.forEach(({hz,gain,q},id)=>{
    assert.ok(hz>100&&hz<1600&&q>0&&q<=1)
    assert.ok(gain<windShade(id,true).gain&&windShade(id,true).gain<0&&gain>=-5)
  })
})
