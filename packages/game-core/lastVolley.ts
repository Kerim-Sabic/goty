import {
  actions, advanceWithBots, applySiege, createSiege, siegeOutcome, SIEGE_MS,
  type SiegeAction, type SiegeEvent, type SiegeMove, type SiegeOutcome, type SiegeState,
} from './siege.ts'

// Local rehearsals only. Each cut is an actual bot decision point, with seat 0 ready.
const cuts = [
  {seed:357, at:54907},
  {seed:418, at:54148},
  {seed:1771, at:52500},
] as const
export type VolleyIndex = 0 | 1 | 2
const seats = Array.from({length:10}, (_,i)=>i)
const bots = seats.slice(1)
const setup = 400
const solve = {light:1600, shield:2100, heavy:3000}

/** Simulated milliseconds from ready to resolution, excluding the subsequent reload. */
export function volleyCost(action:SiegeAction):number {
  return setup + solve[action]
}

/** Replay from the same bot history without sharing mutable snapshots across attempts. */
export function startVolley(index:VolleyIndex):SiegeState {
  const {seed,at} = cuts[index]
  return advanceWithBots(createSiege(seed,5),seats,at)
}

// Advance the nine bots without a human move to scout this practice cut.
// Only rehearsal data is available here. Never sample a live opponent.
export function scoutVolley(index:VolleyIndex) {
  const initial = startVolley(index)
  const end = advanceWithBots(initial,bots,SIEGE_MS)
  const events = end.events.filter(e=>e.at>initial.at)
  if (index===1) {
    const hit = events.find(e=>e.target===0 && e.damage===4)
    if (hit) return {kind:'threat',time:hit.at-initial.at,damage:hit.damage} as const
  }
  if (index===2) {
    const raised = events.find(e=>e.target===1 && e.result==='shield')
    const hit = events.find(e=>e.target===1 && e.result==='blocked')
    if (raised && hit) return {kind:'window',from:raised.at-initial.at,to:hit.at-initial.at} as const
  }
  return {kind:'score',hp:end.hp} as const
}

/** The caller waits for input without ticking. Only a legal move advances the drill. */
export function playVolley(state:SiegeState, move:SiegeMove):SiegeState {
  const cut = cuts.find(c=>c.seed===state.seed)
  if (!cut || state.size!==5 || state.at<cut.at || state.ended || !move) return state
  const player = state.players[0]
  if (move.seq!==player.seq) return state
  if (!player.round) {
    if (move.type!=='choose' || !actions.includes(move.action) || state.at<player.readyAt) return state
    const at = state.at + setup
    const ready = advanceWithBots(state,bots,at)
    const chosen = applySiege(ready,0,move,at)
    if (chosen===ready) return state
    // Siege ignores answers arriving at or after the horn. Keep the pending
    // round for review rather than showing a flash that cannot be scored.
    return state.at + volleyCost(move.action) >= SIEGE_MS
      ? advanceWithBots(chosen,bots,SIEGE_MS) : chosen
  }
  if (move.type!=='answer') return state
  const at = player.round.started + solve[player.round.action]
  const ready = advanceWithBots(state,bots,at)
  const result = applySiege(ready,0,move,at)
  if (result===ready) return state
  const reload = result.players[0].readyAt
  return advanceWithBots(result,bots,reload + volleyCost('light') >= SIEGE_MS ? SIEGE_MS : reload)
}

export type VolleyReview = {
  index:VolleyIndex
  outcome:SiegeOutcome
  hp:[number,number]
  events:SiegeEvent[]
  shots:SiegeEvent[]
  blocks:SiegeEvent[]
  late:SiegeAction|null
}

/** Resolve credit by event order. A second shield on an already guarded side
 * does not add a layer. A block carries the incoming action, not hypothetical damage. */
export function volleyReview(state:SiegeState):VolleyReview|null {
  const outcome = siegeOutcome(state,0)
  const index = cuts.findIndex(c=>c.seed===state.seed) as VolleyIndex | -1
  if (!outcome || index===-1 || state.size!==5) return null
  const cut = cuts[index]
  const events = state.events.filter(e=>e.at>cut.at)
  const shots = events.filter(e=>e.seat===0)
  const blocks:SiegeEvent[] = []
  let guarded = startVolley(index).shields[0]
  let mine = false
  for (const event of events) {
    if (event.target!==0) continue
    if (event.result==='shield' && !guarded) {
      guarded = true
      mine = event.seat===0
    } else if (event.result==='blocked') {
      if (mine) blocks.push(event)
      guarded = mine = false
    }
  }
  const late = state.at===SIEGE_MS ? state.players[0].round?.action ?? null : null
  return {index,outcome,hp:[...state.hp],events,shots,blocks,late}
}
