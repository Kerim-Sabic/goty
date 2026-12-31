import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createSiege, advanceSiege, advanceWithBots, applySiege, siegeOutcome, flashFor,
  gradeFlash, actions, SIEGE_MS, VOLLEY_MS, RELOAD_MS,
} from '../packages/game-core/siege.ts'
import { ids } from '../packages/game-core/common.ts'
import specimens from '../art/benchmarks/sizes.json' with { type: 'json' }

// Independent solver uses only the displayed puzzle and the measured specimens.
function solve(f) {
  switch (f.kind) {
    case 'nobody': case 'lasso': {
      const groups = f.words.map(n => f.kind === 'nobody' ? n : Math.floor(n / 6))
      const unique = groups.filter(n => groups.filter(x => x === n).length === 1)
      assert.equal(unique.length, 1)
      return groups.indexOf(unique[0])
    }
    case 'lockpick':
      assert.notEqual(f.target, f.digit)
      return f.target
    case 'scale': {
      assert.equal(new Set(f.cm).size, f.level + 2)
      assert.ok(f.cm.every(cm => cm > 0))
      return Math.round(100 * specimens.find(x => x.id === f.item).meters)
    }
    case 'touchdown': return f.target
    case 'perfect': return 0
    case 'top': {
      const [a,b] = f.terms.map(([x,y]) => f.level === 2 ? x * y : x + y)
      assert.notEqual(a,b)
      return Number(b > a)
    }
    case 'line': {
      function extend(path) {
        if (path.length === 9) return path.slice(f.path.length)
        const n = path.at(-1)
        const options = [n - 3, n + 3, n % 3 ? n - 1 : -1, n % 3 < 2 ? n + 1 : -1]
        for (const next of options) {
          if (next < 0 || next > 8 || path.includes(next)) continue
          const answer = extend([...path, next])
          if (answer) return answer
        }
      }
      return extend(f.path)
    }
  }
}

const choose = (s, seat, action, at = Math.max(s.at, s.players[seat].readyAt)) =>
  applySiege(s, seat, { type: 'choose', seq: s.players[seat].seq, action }, at)
const answer = (s, seat, value = solve(s.players[seat].round.flash), at = s.players[seat].round.started + 2000) =>
  applySiege(s, seat, { type: 'answer', seq: s.players[seat].seq, value }, at)
const shoot = (s, seat, action) => answer(choose(s, seat, action), seat)
const fixed = (kind, action = 'light') => {
  for (let i = 0; i < 1000; i++) {
    const s = choose(createSiege(i, 1), 0, action)
    if (s.players[0].round.flash.kind === kind) return s
  }
  assert.fail('missing flash ' + kind)
}

test('10,000 seeded flashes are deterministic, solvable and cover every game and action', () => {
  const covered = new Set()
  for (let seed = 0; seed < 10_000; seed++) {
    const args = [seed, seed % 10, Math.floor(seed / 10) % 16, actions[seed % 3]]
    const f = flashFor(...args)
    assert.deepEqual(f, flashFor(...args))
    const best = solve(f)
    assert.equal(gradeFlash(f, best, 2000), true)
    assert.equal(gradeFlash(f, null, 2000), null)
    covered.add(f.kind + f.level)
  }
  assert.equal(covered.size, 24)
  for (let seed = 0; seed < 25; seed++) {
    const deal = i => Array.from({ length: 8 }, (_, turn) => flashFor(seed, i, turn, actions[i]).kind)
    assert.deepEqual(new Set(deal(0)), new Set(ids))
    assert.deepEqual(deal(0), deal(2))
  }
})

test('untrusted seats, out-of-order timestamps, invented fields, replay and cooldown cannot score', () => {
  assert.throws(() => createSiege(42, 3))
  const s = advanceSiege(createSiege(6, 1), 900)
  const move = { type:'choose', action:'light', seq:0 }
  for (const seat of [-1,2,NaN,0.3,'1']) assert.equal(applySiege(s,seat,move,1000),s)
  for (const at of [-100,899,'1000',1001.2,NaN,Infinity]) assert.equal(applySiege(s,0,move,at),s)
  for (const bad of [null,{},[],false,{...move,damage:5},{...move,seq:1},{...move,action:'nuke'}])
    assert.equal(applySiege(s,0,bad,1000),s)
  const armed = applySiege(s,0,move,1000)
  assert.equal(applySiege(armed,0,move,1200),armed)
  const good = { type:'answer', seq:1, value:solve(armed.players[0].round.flash) }
  for (const bad of [-1,undefined,true,Infinity,NaN,9000,[],[0],{},'0'])
    assert.equal(applySiege(armed,0,{...good,value:bad},3000),armed)
  assert.equal(applySiege(armed,0,{...good,at:2900},3000),armed)
  assert.equal(applySiege(armed,0,good,1099),armed)
  const hit = applySiege(armed,0,good,3000)
  assert.equal(applySiege(hit,0,good,4000),hit)
  assert.equal(choose(hit,0,'heavy',3000 + RELOAD_MS - 1),hit)
  assert.deepEqual(hit.hp,[20,19])
  assert.deepEqual(armed.hp,[20,20])
  assert.deepEqual(s.players[0],{seq:0,streak:0,readyAt:0,round:null})
})

test('one shield consumes the next opposing shot only, including a teammate’s defense', () => {
  let s = createSiege(86,5)
  s = shoot(shoot(s,2,'shield'),0,'shield')
  assert.deepEqual(s.shields,[true,false])
  s = shoot(s,8,'heavy')
  assert.equal(s.events.at(-1).result,'blocked')
  assert.deepEqual(s.hp,[100,100])
  assert.equal(s.players[8].streak,0)
  s = shoot(s,9,'heavy')
  assert.deepEqual(s.hp,[97,100])
  assert.deepEqual(s.shields,[false,false])
})

test('third hit arms the next attack, then resets. A miss hits home through its own shield', () => {
  let s = createSiege(32,1)
  for (let i=0;i<3;i++) s = shoot(s,0,'light')
  assert.equal(s.players[0].streak,3)
  s = shoot(s,0,'shield')
  s = shoot(s,0,'heavy')
  assert.equal(s.players[0].streak,0)
  assert.deepEqual(s.hp,[20,13])
  s = choose(shoot(s,0,'light'),0,'heavy')
  const late = s.players[0].round.expires
  s = answer(s,0,undefined,late)
  assert.equal(s.events.at(-1).result,'timeout')
  assert.equal(s.players[0].streak,0)
  assert.deepEqual(s.hp,[19,12])
  assert.deepEqual(s.shields,[true,false])
})

test('real mistakes count once, malformed paths, time claims and out-of-bounds pins do not', () => {
  for (const kind of ids) {
    const s = fixed(kind,'heavy'), f = s.players[0].round.flash, best = solve(f)
    const wrong = kind === 'line' ? [best[1],best[0],...best.slice(2)]
      : kind === 'perfect' ? 0 : kind === 'touchdown' ? 0
      : kind === 'lockpick' ? f.digit : kind === 'scale' ? f.cm.find(x => x !== best)
      : best === 0 ? 1 : 0
    const miss = answer(s,0,wrong,1000)
    assert.equal(miss.events.at(-1).result,'miss',kind)
    assert.deepEqual(miss.hp,[19,20])
    assert.equal(miss.players[0].round,null)
  }
  const p = fixed('perfect','heavy')
  assert.equal(answer(p,0,2000,1500),p)
  assert.deepEqual(answer(p,0,0,2130).hp,[20,17])
  assert.deepEqual(answer(p,0,0,2131).hp,[19,20])
  const line = fixed('line')
  assert.equal(answer(line,0,[1,1]),line)
  const pin = fixed('touchdown')
  assert.equal(answer(pin,0,101),pin)
})

test('final ten seconds accelerate windows by 15%, deadline and sixty-second horn are exclusive', () => {
  for (const action of actions) {
    const early = choose(createSiege(7,1),0,action,VOLLEY_MS-1)
    const late = choose(createSiege(7,1),0,action,VOLLEY_MS)
    const budget = early.players[0].round.expires - (VOLLEY_MS-1)
    const reduced = late.players[0].round.expires - VOLLEY_MS
    assert.ok(reduced >= 4000 && budget <= 6000)
    assert.equal(Math.round(budget / 1.15),reduced)
    const seed = fixed('perfect').seed
    const edge = choose(createSiege(seed,1),0,action,59000)
    assert.notEqual(edge.players[0].round.flash.kind,'perfect')
    assert.equal(siegeOutcome(answer(edge,0,undefined,SIEGE_MS),0),'draw')
  }
  const s = advanceSiege(shoot(createSiege(9,5),9,'light'),90000)
  assert.equal(s.at,SIEGE_MS)
  assert.equal(siegeOutcome(s,4),'loss')
  assert.equal(siegeOutcome(s,5),'win')
  assert.equal(choose(s,0,'heavy',90000),s)
  assert.equal(siegeOutcome(createSiege(9,1),1),null)
})

test('collapse stops play, double timeout can tie, separate expiries resolve chronologically', () => {
  let s = createSiege(4,1)
  for (let i=0;i<7;i++) s = shoot(s,1,'heavy')
  assert.equal(s.ended,true)
  assert.deepEqual(s.hp,[0,20])
  assert.equal(siegeOutcome(s,1),'win')
  assert.equal(advanceSiege(s,60000),s)
  const low = { ...createSiege(9,1), hp:[1,1] }
  const both = choose(choose(low,0,'light'),1,'light')
  const tied = advanceSiege(both,60000)
  assert.deepEqual(tied.hp,[0,0])
  assert.equal(siegeOutcome(tied,0),'draw')
  const separate = advanceSiege(choose(choose(low,0,'heavy'),1,'light'),60000)
  assert.equal(siegeOutcome(separate,0),'win')
  assert.equal(separate.at,4600)
})

test('bot seats replay identically with irregular ticks, reversed lists and JSON transport', () => {
  for (const size of [1,5]) for (let seed=0;seed<12;seed++) {
    const bots = Array.from({length:size*2},(_,i) => i)
    const expected = advanceWithBots(createSiege(seed,size),bots,60000)
    let s = createSiege(seed,size)
    const reversed = [...bots.reverse(),-1,1,900]
    for (let t=13;t<60000;t+=313) s = advanceWithBots(s,reversed,t)
    s = advanceWithBots(JSON.parse(JSON.stringify(s)),reversed,60000)
    assert.deepEqual(s,expected)
    assert.ok(s.events.length <= 24 && s.ended)
    assert.ok(s.hp.every(n => n >= 0 && n <= 20*size))
  }
})
