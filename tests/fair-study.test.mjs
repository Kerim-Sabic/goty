// Voluntary realm festival study (tools/fair-study.mjs): real world.ts seasons, synthetic crews.
import test from 'node:test'
import assert from 'node:assert/strict'
import {MODELS, SCENARIOS, TIERS, season, tierDays} from '../tools/fair-study.mjs'

const runs = Object.keys(SCENARIOS).map(s => [s, season(s, 7, 'fixed50', .6)])

test('seasons are deterministic and include an isolated player and late joiners', () => {
  assert.deepEqual(season('quiet', 7, 'fixed50', .6), runs[0][1])
  for (const [s, r] of runs) assert.ok(r.crews.length >= 3, s)
  assert.ok(runs.some(([, r]) => r.crews.some(c => c.solo)))
  assert.ok(runs.find(([s]) => s === 'partial')[1].roster.some(x => x.day >= 10), 'partial realm fills late')
})

test('donations are voluntary taps after building 3 and never exceed what the crew holds', () => {
  for (const [, r] of runs) {
    for (const e of r.log) assert.ok(e.give > 0 && e.give <= 50)
    for (const c of r.crews) if (c.given > 0) assert.ok(c.thirdDay !== null && c.kept >= 0)
    const first = Math.min(...r.log.map(e => e.day))
    assert.ok(r.log.length === 0 || first >= Math.min(...r.crews.filter(c => c.thirdDay !== null).map(c => c.thirdDay)))
  }
})

test('milestones are monotone; targets read only the public roster and the day', () => {
  assert.equal(TIERS.length, 5)
  for (const [s, r] of runs) for (const m of Object.keys(MODELS)) {
    const d = tierDays(r, MODELS[m](300, s))
    for (let i = 1; i < 5; i++) if (d[i] !== null) assert.ok(d[i - 1] !== null && d[i] >= d[i - 1], `${s} ${m}`)
  }
  const roster = [{day: 0, members: 3}, {day: 10, members: 2}]
  assert.equal(MODELS.perPlayer(100)(roster, 5), 300)
  assert.equal(MODELS.perPlayer(100)(roster, 12), 500)
})

test('the actual fair rejects partial payments and stops at five decorations',()=>{
  for(const name of Object.keys(SCENARIOS)){
    const {log,crews}=season(name,19,'lanterns',1)
    assert.ok(log.length)
    assert.ok(log.every(x=>x.give===50))
    assert.equal(log.filter(x=>x.stage===5).length,1)
    assert.equal(log.at(-1).stage,5)
    assert.equal(log.length*50,crews.reduce((a,c)=>a+c.given,0))
    assert.ok(crews.every(c=>c.kept>=0))
  }
})
