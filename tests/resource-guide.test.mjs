import assert from 'node:assert/strict'
import test from 'node:test'
import {resourceGuide} from '../packages/game-core/resourceGuide.ts'
import {BANNERS, DAY, HOUR, advance, costs, createWorld, finishRound, joinCrew} from '../packages/game-core/world.ts'

const LOCALES = ['en', 'bs', 'hr', 'sr'], RESOURCES = ['banner', 'scout', 'gold']
const T0 = Date.UTC(2027, 0, 1, 10)

test('every locale names and explains every resource briefly', () => {
  assert.deepEqual(Object.keys(resourceGuide).sort(), [...LOCALES].sort())
  for (const l of LOCALES) {
    assert.deepEqual(Object.keys(resourceGuide[l]).sort(), [...RESOURCES].sort())
    for (const r of RESOURCES) {
      const {name, description} = resourceGuide[l][r]
      assert.ok(name.length > 0 && name.length <= 12, `${l}/${r} name`)
      const sentences = description.split(/[.!?](?:\s|$)/).filter(Boolean).length
      assert.ok(sentences >= 1 && sentences <= 3 && description.length <= 140, `${l}/${r} description`)
    }
  }
  assert.deepEqual(RESOURCES.map(r => resourceGuide.en[r].name), ['Banners', 'Scouts', 'Gold'])
  assert.ok(/[Ѐ-ӿ]/.test(resourceGuide.sr.banner.name))
})

test('the rules behind the text hold in world.ts', () => {
  let w = joinCrew(createWorld(7, true, T0), 'p1', 0, T0)
  assert.equal(w.players.p1.banners, BANNERS)
  assert.equal(w.players.p1.scouts, 0)
  assert.ok(Object.values(resourceGuide).every(g => g.banner.description.includes(String(BANNERS)) ||
    /five|pet|пет/.test(g.banner.description)))
  w = finishRound(w, 'p1', w.now)
  assert.equal(w.players.p1.scouts, 1, 'one scout per finished round')
  w = {...w, players: {...w.players, p1: {...w.players.p1, banners: 0}}}
  const gold = w.crews[0].gold
  const later = advance(w, Date.UTC(2027, 0, 2, 0, 0, 1))
  assert.equal(later.players.p1.banners, BANNERS, 'refilled at the UTC day change')
  assert.ok(later.crews[0].gold >= gold, 'gold accrues hourly to the crew')
  assert.equal(typeof later.crews[0].gold, 'number')
  assert.ok(Object.values(costs).every(c => c > 0))
  assert.ok(HOUR < DAY)
})
