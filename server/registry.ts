// The games the server can deal and replay. Keys match `games` in src/Arcade.tsx.
// A game without an entry is refused with 'game'. Pass your own registry to
// createEngine to add a plugin that is still being written, or to test with a fake.
import type {Difficulty, GameId, Locale, Mode, Plugin} from '../packages/game-core/common.ts'
import {lasso} from '../packages/game-core/lasso.ts'
import {line} from '../packages/game-core/line.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'
import {dealNobody, matchNobody, nobody, type NobodyMoves, type NobodyRound, type NobodySnapshot} from '../packages/game-core/nobody.ts'
import {perfect} from '../packages/game-core/perfect.ts'
import {scale} from '../packages/game-core/scale.ts'
import {dealScale, pluginForScale} from '../packages/game-core/scaleRevision.ts'
import {top} from '../packages/game-core/top.ts'
import {touchdown} from '../packages/game-core/touchdown.ts'

export type Deal = {game: GameId, seed: number, difficulty: Difficulty, locale: Locale, mode: Mode, variant: string | null,
  /** To Scale only: the ticket's stamp. Absent: legacy. */
  scaleRev?: string | null, day?: string | null, dailyRev?: string | null}
export type Entry = {
  dailyRevs?: readonly import('../packages/game-core/dailyRevision.ts').DailyRev[]
  plugin: Plugin<any, any>
  /** The plugin for this deal when it depends on a stamp. Throws rather than pick one for a stamp it does not know. */
  pluginFor?: (deal: Deal) => Plugin<any, any>
  /** How the round is built from a ticket. Must equal generateRound in src/Arcade.tsx. */
  round?: (deal: Deal, snapshot?: NobodySnapshot) => unknown
  /** Variants a player may ask for in endless play and duels. 'calm' is untimed and endless only. */
  variants?: RegExp
  /** Shortest honest time for these moves, in ms. Anything faster is refused. */
  floor?: (moves: any) => number
  /** The round is dealt with frozen Nobody answer counts. */
  snapshot?: boolean
  /** Accepted crowd answers of a verified round, counted in later snapshots. */
  answers?: (round: any, moves: any) => {prompt: string, qid: string}[]
}
export type Registry = Partial<Record<GameId, Entry>>

const count = (list: unknown) => Array.isArray(list) ? list.length : 0
const variant = (v: string | null) => v ?? undefined

export const registry: Registry = {
  nobody: {
    plugin: nobody, snapshot: true, dailyRevs: Object.freeze(['almanac-1']),
    round: dealNobody,
    floor: m => 250 * (Array.isArray(m?.answers) ? m.answers.filter((a: any) => a?.text != null).length : 0),
    answers: (round: NobodyRound, moves: NobodyMoves) => moves.answers.flatMap(a => {
      const hit = a.text === null ? null : matchNobody(a.id, a.text, round.locale, round.day)
      return hit ? [{prompt: a.id, qid: hit.qid}] : []
    }),
  },
  lockpick: {
    plugin: lockpick, variants: /^four$/,
    round: d => lockpick.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    floor: m => 350 * count(m?.guesses),
  },
  scale: {
    plugin: scale, variants: /^step-[0-6]$/,
    // Unstamped deals are the legacy rules, exactly as before revisions.
    round: d => dealScale(d), pluginFor: d => pluginForScale(d),
    floor: () => 250,
  },
  touchdown: {plugin: touchdown, floor: () => 250},
  lasso: {
    plugin: lasso, variants: /^calm$/,
    round: d => lasso.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    floor: m => 400 * count(m?.pulls),
  },
  line: {
    plugin: line, variants: /^(calm|5x5|6x6|7x7)$/,
    round: d => line.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    floor: m => Math.max(300, 25 * count(m?.path)),
  },
  perfect: {
    plugin: perfect, variants: /^calm$/,
    round: d => perfect.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    // A stopwatch cannot be stopped before the time it shows.
    floor: m => 900 + (Array.isArray(m?.tests) ? m.tests.reduce((ms: number, t: any) =>
      ms + (t?.kind === 'stopwatch' && Number.isFinite(t.stoppedMs) ? Math.max(0, t.stoppedMs) : 0), 0) : 0),
  },
  top: {plugin: top, floor: m => 120 * count(m?.picks)},
}

/** The plugin that validates and scores this deal. */
export function pluginOf(entry: Entry, d: Deal): Plugin<any, any> {
  checkEdition(entry,d)
  return entry.pluginFor ? entry.pluginFor(d) : entry.plugin
}
export function deal(entry: Entry, d: Deal, snapshot?: NobodySnapshot) {
  checkEdition(entry,d)
  return entry.round ? entry.round(d, snapshot) : entry.plugin.generate(d.seed, d.difficulty, d.locale, d.mode)
}

function checkEdition(entry: Entry, d: Deal) {
  if (d.dailyRev != null && (d.game !== 'nobody' || !entry.dailyRevs?.some(rev => rev === d.dailyRev)))
    throw new RangeError('unknown_revision')
}
