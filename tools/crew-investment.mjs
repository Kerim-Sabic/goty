// How long a crew's gold stays a real decision in a 28-day season. Offline and deterministic.
//   node tools/crew-investment.mjs [realms=60] [out=.cache/quality/crew-investment.json]
// Every move goes through packages/game-core/world.ts (createWorld, joinCrew, advance, finishRound, scout,
// raid, targets, attack, build), the same calls the server makes (server/engine.ts 'war.build').
// Crews are SYNTHETIC: sparse, active and busy profiles with assumed attendance and scores. Not player data.
// Prototype rules (PROTOTYPE, never activated) live only here: scaled building prices, and a cosmetic
// shared festival that absorbs gold into realm-wide decorations with no battle, income or paid effect.
import {mkdirSync, writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {rng, seedFor} from '../packages/game-core/common.ts'
import {DAY, HOUR, SEASON, advance, build, buildings, costs, createWorld, finishRound, joinCrew, raid, scout, targets, attack} from '../packages/game-core/world.ts'

export const START = Date.UTC(2027, 0, 4) // a Monday; createWorld floors to the day
const digits = (n, p = 1) => Number.isFinite(n) ? +n.toFixed(p) : null
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const dist = a => ({n: a.length, p10: digits(q(a, .1)), p50: digits(q(a, .5)), p90: digits(q(a, .9))})
function gauss(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }

/** Synthetic crew profiles. members: share of the crew limit; open: daily chance a member plays. */
export const PROFILES = {
  sparse: {members: .3, open: .35, rounds: 1, attacks: 2, score: [50, 15]},
  active: {members: .6, open: .7, rounds: 3, attacks: 4, score: [58, 14]},
  busy: {members: 1, open: .9, rounds: 5, attacks: 5, score: [62, 12]},
}
/** Build orders a crew might pick; it builds the next one as soon as an online member can afford it. */
export const ORDERS = {economy: ['market', 'beacon', 'wall'], reach: ['watchtower', 'road', 'harbor'], defence: ['wall', 'beacon', 'watchtower']}

/**
 * rule.price(b): building price (live: world.ts costs). PROTOTYPE scaled prices are applied by
 * holding back gold so world.ts still sees its own price: a crew may build only once its gold covers
 * the scaled price, and the difference is retired as a recorded sink.
 * rule.festival: PROTOTYPE cosmetic ladder; tiers are cumulative realm-wide gold.
 */
export const RULES = {
  live: {name: 'live', scale: 1, festival: null},
  scaled: {name: 'PROTOTYPE scaled prices x12', scale: 12, festival: null},
  festival: {name: 'PROTOTYPE shared festival', scale: 1, festival: {reserve: 0, tiers: [.1, .25, .45, .7, 1]}},
}

function season(realmSeed, small, rule, profileMix) {
  const r = rng(seedFor('crew-investment', realmSeed, small, 'play'))
  let w = createWorld(seedFor('crew-investment', realmSeed, small, 'world'), small, START)
  const crews = w.crews.map((c, i) => {
    const profile = profileMix[i % profileMix.length], P = PROFILES[profile], orderName = Object.keys(ORDERS)[Math.floor(r() * 3)]
    const n = Math.max(1, Math.round(P.members * w.limit)), names = Array.from({length: n}, (_, j) => `c${c.id}m${j}`)
    return {id: c.id, profile, P, orderName, order: ORDERS[orderName], names, made: 0, spent: 0, retired: 0, given: 0, afford: [], built: []}
  })
  for (const c of crews) for (const m of c.names) w = joinCrew(w, m, c.id, START)
  // Festival budget: realm tiers in gold, as a share of FESTIVAL_TOTAL[small].
  const fest = rule.festival && {total: FESTIVAL_TOTAL[small ? 'small' : 'large'], pot: 0, reached: []}
  const gold = id => w.crews[id].gold
  const track = (fn) => { const before = w.crews.map(x => x.gold); w = fn(w); w.crews.forEach((x, i) => { const d = x.gold - before[i]; if (d > 0) crews[i].made += d }) }
  for (let d = 0; d < 28; d++) {
    const day0 = w.start + d * DAY, online = []
    for (const c of crews) for (const m of c.names) if (r() < c.P.open) online.push({c, m, at: day0 + Math.floor(r() * DAY)})
    online.sort((a, b) => a.at - b.at)
    for (const {c, m, at} of online) {
      track(x => advance(x, at))
      const next = c.order[c.built.length]
      if (next && c.afford.length === c.built.length && gold(c.id) >= costs[next] * rule.scale) c.afford.push((at - w.start) / DAY)
      if (next && gold(c.id) >= costs[next] * rule.scale) {
        const hold = costs[next] * (rule.scale - 1)
        w = build(w, c.id, next, 'top', at)
        if (hold) w = {...w, crews: w.crews.map(x => x.id === c.id ? {...x, gold: x.gold - hold} : x)}
        c.spent += costs[next]; c.retired += hold; c.built.push({b: next, day: (at - w.start) / DAY})
      }
      for (let i = 0; i < c.P.rounds; i++) w = finishRound(w, m, at)
      const mine = w.crews[c.id]
      const rim = w.tiles.filter(t => !t.protected && !t.water && !mine.visible.includes(t.id) && w.adj[t.id].some(i => w.tiles[i].owner === c.id))
      if (rim.length && w.players[m].scouts > 0) track(x => scout(x, m, rim[Math.floor(r() * rim.length)].id, at))
      const score = () => Math.round(Math.min(100, Math.max(0, c.P.score[0] + c.P.score[1] * gauss(r))))
      for (const id of w.crews[c.id].visible) if (w.tiles[id].feature === 'ruins' && !w.crews[c.id].cleared.includes(id)) { track(x => raid(x, m, id, score(), at)); break }
      for (let a = 0; a < c.P.attacks; a++) { const ts = targets(w, m); if (!ts.length) break; const id = ts[Math.floor(r() * ts.length)], sc = score(); track(x => attack(x, m, id, sc, at)) }
      // PROTOTYPE festival: once its three buildings stand, a crew gives its gold to the realm's festival.
      if (fest && c.built.length === 3 && gold(c.id) > rule.festival.reserve) {
        const give = gold(c.id) - rule.festival.reserve
        w = {...w, crews: w.crews.map(x => x.id === c.id ? {...x, gold: x.gold - give} : x)}
        c.given += give; fest.pot += give
        for (const [i, t] of rule.festival.tiers.entries()) if (fest.reached[i] === undefined && fest.pot >= t * fest.total) fest.reached[i] = (at - w.start) / DAY
      }
    }
  }
  track(x => advance(x, w.start + SEASON))
  const tiles = id => w.tiles.filter(t => t.owner === id).length
  return {crews: crews.map(c => ({profile: c.profile, order: c.orderName, small, made: c.made, spent: c.spent, retired: c.retired, given: c.given,
    unspent: w.crews[c.id].gold, afford: c.afford, built: c.built.map(b => b.day), buildings: c.built.length, tiles: tiles(c.id)})), festival: fest}
}
// Festival size per map, calibrated once from live training realms (median realm gold after buildings, x.8).
export const FESTIVAL_TOTAL = {small: 0, large: 0}

const MIX = [['sparse', 'active', 'busy', 'active'], ['active', 'busy', 'sparse', 'sparse', 'active', 'busy']]
export function run(n = 40, ruleName = 'live', set = 'hold') {
  if (ruleName === 'festival' && !FESTIVAL_TOTAL.small) calibrateFestival(Math.max(10, n >> 1))
  const rule = RULES[ruleName], rows = [], fests = []
  for (const small of [true, false]) for (let i = 0; i < n; i++) {
    const s = season(seedFor(set, i) >>> 0, small, rule, MIX[small ? 0 : 1])
    rows.push(...s.crews); if (s.festival) fests.push({small, ...s.festival})
  }
  return {rows, fests}
}
export function calibrateFestival(n = 20) {
  for (const small of [true, false]) {
    const totals = []
    for (let i = 0; i < n; i++) {
      const s = season(seedFor('train', i) >>> 0, small, RULES.live, MIX[small ? 0 : 1])
      totals.push(s.crews.reduce((a, c) => a + c.unspent, 0))
    }
    FESTIVAL_TOTAL[small ? 'small' : 'large'] = Math.round(q(totals, .5) * .8)
  }
  return {...FESTIVAL_TOTAL}
}

export function summarize({rows, fests}) {
  const out = {}
  for (const small of [true, false]) for (const profile of Object.keys(PROFILES)) {
    const g = rows.filter(c => c.small === small && c.profile === profile), made = g.reduce((a, c) => a + c.made, 0)
    out[`${small ? 'small' : 'large'} ${profile}`] = {
      crews: g.length,
      daysToBuild: [0, 1, 2].map(k => dist(g.map(c => c.built[k]).filter(x => x !== undefined))),
      builtAll3: digits(100 * g.filter(c => c.buildings === 3).length / g.length),
      goldMade: dist(g.map(c => c.made)),
      unspentShare: digits(100 * g.reduce((a, c) => a + c.unspent, 0) / (made || 1)),
      decidedShare: digits(100 * g.reduce((a, c) => a + c.spent + c.retired + c.given, 0) / (made || 1)),
    }
  }
  // Dominance: end tiles by build order among same-profile crews (live map positions differ, so this is coarse).
  const dom = {}
  for (const o of Object.keys(ORDERS)) { const g = rows.filter(c => c.order === o && c.profile === 'active'); dom[o] = {crews: g.length, tiles: dist(g.map(c => c.tiles))} }
  // Festival credit by profile: share of the pot against share of gold made (cosmetic credit only).
  const given = rows.reduce((a, c) => a + c.given, 0), madeAll = rows.reduce((a, c) => a + c.made, 0)
  const credit = given ? Object.fromEntries(Object.keys(PROFILES).map(p => { const g = rows.filter(c => c.profile === p)
    return [p, {potShare: digits(100 * g.reduce((a, c) => a + c.given, 0) / given), madeShare: digits(100 * g.reduce((a, c) => a + c.made, 0) / madeAll)}] })) : null
  const fest = fests.length ? Object.fromEntries([true, false].map(small => { const f = fests.filter(x => x.small === small); return [small ? 'small' : 'large',
    {total: f[0]?.total, tierDay: [0, 1, 2, 3, 4].map(i => ({...dist(f.map(x => x.reached[i]).filter(x => x !== undefined)), reachedPct: digits(100 * f.filter(x => x.reached[i] !== undefined).length / f.length)}))}] })) : null
  return {groups: out, dominanceActive: dom, festival: fest, festivalCredit: credit}
}

export function study(n = 40) {
  const festivalTotal = calibrateFestival(Math.max(10, n >> 1))
  return {realmsPerMap: n, assumptions: 'synthetic crews; see PROFILES', festivalTotal, prices: costs, buildingsCap: 3,
    rules: Object.fromEntries(Object.keys(RULES).map(k => [k, {name: RULES[k].name, ...summarize(run(n, k))}]))}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 60)
  if (!Number.isSafeInteger(n) || n < 1) throw Error('Use a positive whole number of realms')
  const r = study(n), path = process.argv[3] ?? '.cache/quality/crew-investment.json'
  mkdirSync(dirname(path), {recursive: true})
  writeFileSync(path, JSON.stringify(r, null, 1))
  for (const [k, v] of Object.entries(r.rules)) {
    console.log('==', k, v.name)
    for (const [g, x] of Object.entries(v.groups)) console.log(' ', g.padEnd(13), 'days', x.daysToBuild.map(d => d.p50 ?? '-').join('/'), 'p90', x.daysToBuild.map(d => d.p90 ?? '-').join('/'), 'all3', x.builtAll3, 'made p50', x.goldMade.p50, 'unspent%', x.unspentShare, 'decided%', x.decidedShare)
    console.log('  dominance', JSON.stringify(v.dominanceActive)); if (v.festival) console.log('  festival', JSON.stringify(v.festival))
  }
}
