// Compare voluntary contributions in simulated realms. The original models are experimental.
// Use --lanterns for the real ability, its fixed debit, daily limit and roster-based target.
//   node tools/fair-study.mjs [realms=40] [out=.cache/quality/fair-study.json]
// Moves go through packages/game-core/world.ts; crew profiles come from tools/crew-investment.mjs.
// Crews, attendance and donation habits are SYNTHETIC. A donation is a member's own tap, allowed only once
// the crew owns 3 buildings (gold then has no other use). It takes nothing automatically, gives no reward,
// rank or combat effect, and the realm sees only the shared tier reached, never amounts by crew.
import {mkdirSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {fairGoal,lightOffer,lightLantern,LANTERN_GOLD,STAGES} from '../packages/game-core/lanterns.ts'
import {pathToFileURL} from 'node:url'
import {rng, seedFor} from '../packages/game-core/common.ts'
import {DAY, SEASON, advance, build, costs, createWorld, finishRound, joinCrew, raid, scout, targets, attack} from '../packages/game-core/world.ts'
import {ORDERS, PROFILES, START} from './crew-investment.mjs'

const digits = (n, p = 1) => Number.isFinite(n) ? +n.toFixed(p) : null
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
function gauss(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
const ISOLATED = {members: 0, open: .5, rounds: 2, attacks: 3, score: [55, 14]} // one player, set by `solo`

/** Realm scenarios: one entry per crew slot. null = no members all season. late: members join on that day. */
export const SCENARIOS = {
  quiet: {small: true, crews: [{p: 'sparse'}, {p: 'sparse'}, {p: 'isolated', solo: true}, null]},
  partial: {small: false, crews: [{p: 'active'}, {p: 'sparse'}, {p: 'active', late: 10}, null, {p: 'isolated', solo: true}, {p: 'sparse', late: 18}]},
  busy: {small: false, crews: [{p: 'busy'}, {p: 'busy'}, {p: 'busy'}, {p: 'active'}, {p: 'busy'}, {p: 'busy'}]},
  busySmall: {small: true, crews: [{p: 'busy'}, {p: 'busy'}, {p: 'active'}, {p: 'busy'}]},
}
/** Donation habits per visit, chosen by the member. participation = chance an online member donates. */
export const POLICIES = {
  fixed50: (gold) => Math.min(gold, 50), // earlier rule allowed partial payments below 50
  quarter: (gold) => Math.floor(gold / 4), // explicit percentage
  surplus: (gold) => gold, // everything above the three buildings
}
/** Milestones as shares of the realm target: one early visible step, three across the month, a fifth celebration. */
export const TIERS = [.02, .2, .45, .7, 1]

/** Plays one season; returns the realm's donation log (day, amount) and roster facts. Live rules only. */
export function season(name, seed, policy, participation) {
  const S = SCENARIOS[name], r = rng(seedFor('fair-study', name, seed, 'play'))
  let w = createWorld(seedFor('fair-study', name, seed, 'world'), S.small, START)
  const crews = w.crews.map((c, i) => {
    const slot = S.crews[i]
    if (!slot) return {id: c.id, names: [], empty: true}
    const P = slot.p === 'isolated' ? ISOLATED : PROFILES[slot.p], n = slot.solo ? 1 : Math.max(1, Math.round(P.members * w.limit))
    return {id: c.id, P, late: slot.late ?? 0, solo: !!slot.solo, order: Object.values(ORDERS)[Math.floor(r() * 3)], built: 0, thirdDay: null,
      names: Array.from({length: n}, (_, j) => `c${c.id}m${j}`), joined: false, given: 0}
  })
  const log = [], roster = []
  for (let d = 0; d < 28; d++) {
    const day0 = w.start + d * DAY
    for (const c of crews) if (!c.empty && !c.joined && d >= c.late) { for (const m of c.names) w = joinCrew(w, m, c.id, day0); c.joined = true; roster.push({day: d, members: c.names.length}) }
    const online = []
    for (const c of crews) if (c.joined) for (const m of c.names) if (r() < c.P.open) online.push({c, m, at: day0 + Math.floor(r() * DAY)})
    online.sort((a, b) => a.at - b.at)
    for (const {c, m, at} of online) {
      w = advance(w, at)
      const next = c.order[c.built]
      if (next && w.crews[c.id].gold >= costs[next]) { w = build(w, c.id, next, 'top', at); if (++c.built === 3) c.thirdDay = d }
      for (let i = 0; i < c.P.rounds; i++) w = finishRound(w, m, at)
      const mine = w.crews[c.id], rim = w.tiles.filter(t => !t.protected && !t.water && !mine.visible.includes(t.id) && w.adj[t.id].some(i => w.tiles[i].owner === c.id))
      if (rim.length && w.players[m].scouts > 0) w = scout(w, m, rim[Math.floor(r() * rim.length)].id, at)
      const score = () => Math.round(Math.min(100, Math.max(0, c.P.score[0] + c.P.score[1] * gauss(r))))
      for (const id of w.crews[c.id].visible) if (w.tiles[id].feature === 'ruins' && !w.crews[c.id].cleared.includes(id)) { w = raid(w, m, id, score(), at); break }
      for (let a = 0; a < c.P.attacks; a++) { const ts = targets(w, m); if (!ts.length) break; w = attack(w, m, ts[Math.floor(r() * ts.length)], score(), at) }
      // Voluntary donation: only with 3 buildings standing, only by the member's own choice.
      if (c.built === 3 && r() < participation) {
        if (policy === 'lanterns') {
          if (w.crews[c.id].gold < LANTERN_GOLD || w.lanterns?.stage === STAGES.length) continue
          const earlier = w
          w = lightLantern(w, m, lightOffer(w, c.id), 'shared')
          const give = earlier.crews[c.id].gold - w.crews[c.id].gold
          if (give !== LANTERN_GOLD) throw Error('Unexpected lantern debit')
          c.given += give
          log.push({day: (at - w.start) / DAY, give, crew: c.id, solo: c.solo, stage: w.lanterns.stage, members: Object.keys(w.players).length})
          continue
        }
        const give = POLICIES[policy](w.crews[c.id].gold)
        if (give > 0) { w = {...w, crews: w.crews.map(x => x.id === c.id ? {...x, gold: x.gold - give} : x)}; c.given += give; log.push({day: (at - w.start) / DAY, give, crew: c.id, solo: c.solo}) }
      }
    }
  }
  w = advance(w, w.start + SEASON)
  return {log, roster, crews: crews.filter(c => !c.empty).map(c => ({solo: c.solo, late: c.late, thirdDay: c.thirdDay, given: c.given, kept: w.crews[c.id].gold}))}
}

/**
 * Threshold models, both set only from public facts at the time:
 *  fixedMap: one target per map size, set before the season (needs no roster).
 *  perPlayer: a target per joined player, grown when players join (roster size is public in the realm).
 *  rosterCurve: the same roster, raised to 1.25 (added after perPlayer let busy realms finish by day 12).
 */
export const MODELS = {
  fixedMap: (k, s) => () => k * (SCENARIOS[s].small ? 1 : 1.5),
  perPlayer: (k) => (roster, day) => k * roster.filter(x => x.day <= day).reduce((a, x) => a + x.members, 0),
  // rosterCurve: k x players^1.25. Taps grow with players and with how often busy realms play; still roster-only.
  rosterCurve: (k) => (roster, day) => k * roster.filter(x => x.day <= day).reduce((a, x) => a + x.members, 0) ** 1.25,
}
/** Days each tier is reached (null if never) under a model with constant k. A tier, once reached, stays. */
export function tierDays(season, target) {
  const out = [], logs = [...season.log]
  let pot = 0
  for (const e of logs) {
    pot += e.give
    for (let i = 0; i < TIERS.length; i++) if (out[i] === undefined && pot >= TIERS[i] * target(season.roster, Math.floor(e.day))) out[i] = e.day
  }
  return TIERS.map((_, i) => out[i] ?? null)
}

const play = (scenarios, policy, part, n, set) => scenarios.flatMap(s => Array.from({length: n}, (_, i) => ({s, ...season(s, seedFor(set, i) >>> 0, policy, part)})))
/** Pick k so the median fifth tier lands on day 24 across the training seeds of all scenarios together. */
export function calibrate(model, policy, part, n = 12) {
  const train = play(Object.keys(SCENARIOS), policy, part, n, 'train')
  let lo = 1, hi = 1e7
  for (let it = 0; it < 40; it++) {
    const k = Math.sqrt(lo * hi), days = train.map(x => tierDays(x, MODELS[model](k, x.s))[4] ?? 99)
    if (q(days, .5) > 24) hi = k; else lo = k
  }
  return Math.round(lo)
}
const dist = a => { const v = a.filter(x => x !== null); return {reached: digits(100 * v.length / a.length), p10: digits(q(v, .1)), p50: digits(q(v, .5)), p90: digits(q(v, .9))} }

export function study(n = 40, policies = Object.keys(POLICIES), parts = [.3, .6, .9]) {
  const out = {realms: n, tiers: TIERS, results: {}}
  for (const policy of policies) for (const part of parts) {
    const hold = play(Object.keys(SCENARIOS), policy, part, n, 'hold')
    for (const model of Object.keys(MODELS)) {
      const k = calibrate(model, policy, part, Math.max(6, n >> 2)), row = {k, scenarios: {}}
      for (const s of Object.keys(SCENARIOS)) {
        const g = hold.filter(x => x.s === s), days = g.map(x => tierDays(x, MODELS[model](k, s)))
        const solo = g.flatMap(x => x.crews.filter(c => c.solo))
        row.scenarios[s] = {target: digits(q(g.map(x => MODELS[model](k, s)(x.roster, 27)), .5), 0), tiers: TIERS.map((_, i) => dist(days.map(d => d[i]))),
          firstGiftDay: dist(g.map(x => x.log[0]?.day ?? null)),
          soloThirdDay: dist(solo.map(c => c.thirdDay)), soloShare: digits(100 * solo.reduce((a, c) => a + c.given, 0) / (g.reduce((a, x) => a + x.log.reduce((b, e) => b + e.give, 0), 0) || 1))}
      }
      out.results[`${policy} p${part} ${model}`] = row
    }
  }
  return out
}

// 40 seeds per scenario for tuning. Check on 80 entirely different seeds.
// Stop offering lights after completion, exactly as in the capital.
export function checkLanterns(n = 80, part = .6) {
  const rows = {}
  for (const [s, scenario] of Object.entries(SCENARIOS)) {
    const seats = scenario.small ? 20 : 72
    const hold = Array.from({length: n}, (_, i) => season(s, seedFor('check2', i + 40) >>> 0, 'lanterns', part))
    const days = hold.map(r => STAGES.map((_, k) => r.log.find(e => e.stage >= k + 1)?.day ?? null))
    const joined = hold[0].roster.reduce((a, v) => a + v.members, 0)
    rows[s] = {joined, seats, lights: fairGoal(joined, seats),
      dates: STAGES.map((_, i) => dist(days.map(d => d[i]))),
      complete: days.filter(d => d.at(-1) !== null).length}
  }
  return {runsPerScenario: n, participation: part, cost: LANTERN_GOLD, rows}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const actual = process.argv[2] === '--lanterns'
  const r = actual ? checkLanterns() : study(Number(process.argv[2] ?? 40))
  const file = process.argv[3] ?? (actual ? '.cache/quality/fair-lanterns.json' : '.cache/quality/fair-study.json')
  mkdirSync(dirname(file), {recursive: true})
  writeFileSync(file, JSON.stringify(r, null, 1))
  if (actual) for (const [s, v] of Object.entries(r.rows)) console.log(s, v.complete, '/', r.runsPerScenario, 'day medians', v.dates.map(t => t.p50))
  else for (const [k, v] of Object.entries(r.results)) console.log(k.padEnd(26), 'k', v.k, Object.entries(v.scenarios).map(([s, x]) => `${s}[T${x.target}] ` + x.tiers.map(t => t.p50 ?? '-').join('/') + ` r5 ${x.tiers[4].reached}%`).join('  '))
}
