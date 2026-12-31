// Crew gold over a 28-day season (tools/crew-investment.mjs), through real world.ts calls. Synthetic crews.
import test from 'node:test'
import assert from 'node:assert/strict'
import {costs} from '../packages/game-core/world.ts'
import {FESTIVAL_TOTAL, calibrateFestival, run, summarize} from '../tools/crew-investment.mjs'

const live = run(4, 'live'), groups = summarize(live).groups

test('gold is conserved per crew: made = spent + retired + given + unspent', () => {
  for (const rule of ['live', 'scaled']) for (const c of run(3, rule).rows) assert.equal(c.made, c.spent + c.retired + c.given + c.unspent, JSON.stringify(c))
  assert.deepEqual(run(2, 'live'), run(2, 'live'), 'deterministic')
})

test('live rules: three buildings within days, then nearly all gold has no use (the ~99% observation)', () => {
  assert.equal(Object.values(costs).sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0),252)
  for (const c of live.rows) assert.ok(c.spent <= 252 && c.buildings <= 3)
  for (const g of ['small active', 'large active', 'small busy', 'large busy']) {
    assert.ok(groups[g].daysToBuild[2].p90 < 4, g)
    assert.ok(groups[g].unspentShare > 95, g)
  }
  assert.ok(groups['small sparse'].unspentShare > 90)
})

test('prototypes: scaled prices delay decisions but leave most gold idle; the cosmetic festival absorbs it over weeks', () => {
  const scaled = summarize(run(4, 'scaled')).groups
  for (const c of run(2, 'scaled').rows) assert.equal(c.retired, c.spent * 11)
  assert.ok(scaled['small active'].daysToBuild[2].p50 > groups['small active'].daysToBuild[2].p50 * 2)
  assert.ok(scaled['large busy'].unspentShare > 80)
  calibrateFestival(6)
  assert.ok(FESTIVAL_TOTAL.small > 0 && FESTIVAL_TOTAL.large > FESTIVAL_TOTAL.small)
  const f = run(4, 'festival'), s = summarize(f)
  for (const x of f.fests) for (let i = 1; i < x.reached.length; i++) assert.ok(x.reached[i] >= x.reached[i - 1])
  assert.ok(s.festival.small.tierDay[4].p50 > 14, 'last tier lands in the second half of the season')
  // Cosmetic only: festival rule leaves territory exactly as live (same seeds, same moves).
  assert.deepEqual(f.rows.map(c => c.tiles), live.rows.map(c => c.tiles))
})
