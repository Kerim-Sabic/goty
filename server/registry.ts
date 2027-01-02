import {nextMeasure} from '../packages/game-core/scaleVisits.ts'
import {pickReturnSeed} from '../packages/game-core/returnDeals.ts'
import {compareEdition} from '../packages/game-core/compareEdition.ts'
import {linkEdition} from '../packages/game-core/linkEdition.ts'
import {wordEdition,spacedWord} from '../packages/game-core/wordEdition.ts'
import {atlasEdition} from '../packages/game-core/atlasEdition.ts'
import {INSTINCT,instinct,instinctFloor} from '../packages/game-core/instinct.ts'
// The games the server can deal and replay. Keys match `games` in src/Arcade.tsx.
// A game without an entry is refused with 'game'. Pass your own registry to
// createEngine to add a plugin that is still being written, or to test with a fake.
import type {Difficulty, GameId, Locale, Mode, Plugin} from '../packages/game-core/common.ts'
import {lasso} from '../packages/game-core/lasso.ts'
import {line} from '../packages/game-core/line.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'
import {dealNobody, matchNobody, nobody, type NobodyMoves, type NobodyRound, type NobodySnapshot} from '../packages/game-core/nobody.ts'
import {DISCOVERY,dealDiscovery,discovery,discoveryMatch,discoveryRoster,spacedDiscovery} from '../packages/game-core/rare.ts'
import {perfect} from '../packages/game-core/perfect.ts'
import {scale} from '../packages/game-core/scale.ts'
import {dealScale, pluginForScale} from '../packages/game-core/scaleRevision.ts'
import {top} from '../packages/game-core/top.ts'
import {touchdown} from '../packages/game-core/touchdown.ts'
import {knownEdition, type PlayEdition} from '../packages/game-core/playEdition.ts'
import {DIVE,FIRST_DIVE} from '../packages/game-core/fieldVariant.ts'

export type Deal = {game: GameId, seed: number, difficulty: Difficulty, locale: Locale, mode: Mode, variant: string | null,
  /** To Scale only: the ticket's stamp. Absent: legacy. */
  scaleRev?: string | null, day?: string | null, dailyRev?: string | null,
  /** The ticket's or duel's gameplay edition (playEdition.ts). Absent or null: the legacy rules. */
  edition?: string | null}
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
  // ---- The game's revised edition. Declared only once its plugin is wired; until then the seam is dormant.
  /** The one edition this entry can deal and replay. Must be playEdition(game). */
  edition?: PlayEdition
  /** Validates and scores a deal stamped with the edition. Required with edition. */
  editionPlugin?: Plugin<any, any>
  spaceEndless?: (seed:number,difficulty:Difficulty,locale:Locale,recent:unknown,variant?:string|null)=>number
  /** Builds the edition's round. Default: editionPlugin.generate. Must equal the client's edition dealing. */
  editionRound?: (deal: Deal, snapshot?: NobodySnapshot) => any
  /** Accepted crowd answers of a verified edition round. Default: none are counted. */
  editionAnswers?: (round: any, moves: any) => {prompt: string, qid: string}[]
  /** Shortest honest time for the edition's moves. Default: floor. */
  editionFloor?: (moves: any) => number
  /** Variants the edition is dealt with in endless play and duels. Default: none, so a variant round stays legacy. */
  editionVariants?: RegExp
  /** Nobody discovery-1: the answers of one of the edition's prompts (discoveryRoster). Throws for an unknown prompt. */
  editionRoster?: (prompt: string, variant?:string|null) => readonly {qid: string}[]
  /** Nobody discovery-1: the edition's matcher for reports (discoveryMatch). */
  editionMatch?: (prompt: string, text: string, locale: Locale, variant?: string | null) => {qid: string, corrected: boolean} | null
}
export type Registry = Partial<Record<GameId, Entry>>

const count = (list: unknown) => Array.isArray(list) ? list.length : 0
const returning = (game:GameId):NonNullable<Entry['spaceEndless']>=>
 (seed,difficulty,locale,recent,variant)=>pickReturnSeed(game,seed,difficulty,locale,recent,variant)
const variant = (v: string | null) => v ?? undefined
const discoveryVariants = new RegExp('^(field-[123]|' + FIRST_DIVE + '|' + DIVE + ')$')

export const registry: Registry = {
  nobody: {
    plugin: nobody, snapshot: true, dailyRevs: Object.freeze(['almanac-1']),
    round: dealNobody,
    edition: DISCOVERY, editionVariants: discoveryVariants, spaceEndless: spacedDiscovery, editionPlugin: discovery, editionRound: dealDiscovery,
    // dive-1 and dive-2: five fresh Endless prompts, one answer each, on the field-3 vocabulary (rare.ts).
    // dive-1 scores the frozen ratings as before. dive-2 scores each find's fixed metres. A ticket keeps its own stamp.
    // The engine refuses it outside Endless; tries are refused by the plugin; answers count under d1.<prompt>.
    editionRoster: discoveryRoster, editionMatch: discoveryMatch,
    editionAnswers: (round:NobodyRound,moves:NobodyMoves) => moves.answers.flatMap(a=>{
      const first=a.tries?.[0]?.text??a.text
      const hit=first===null?null:discoveryMatch(a.id,first,round.locale,round.variant)
      return hit?[{prompt:a.id,qid:hit.qid}]:[]
    }),
    editionFloor: m => 250 * (Array.isArray(m?.answers)?m.answers.reduce((n:number,a:any)=>
      n+(a?.text==null?0:Array.isArray(a.tries)?Math.max(1,Math.min(3,a.tries.length)):1),0):0),
    floor: m => 250 * (Array.isArray(m?.answers) ? m.answers.filter((a: any) => a?.text != null).length : 0),
    answers: (round: NobodyRound, moves: NobodyMoves) => moves.answers.flatMap(a => {
      const hit = a.text === null ? null : matchNobody(a.id, a.text, round.locale, round.day)
      return hit ? [{prompt: a.id, qid: hit.qid}] : []
    }),
  },
  lockpick: {
    plugin: lockpick, variants: /^four$/,
    edition: 'words-1', editionPlugin: wordEdition, editionVariants: /^four$/,
    editionRound: d=>wordEdition.generate(d.seed,d.difficulty,d.locale,d.mode,variant(d.variant),d.day),
    spaceEndless: (seed,difficulty,locale,recent)=>spacedWord(seed,difficulty,locale,recent).seed,
    round: d => lockpick.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    floor: m => 350 * count(m?.guesses),
  },
  scale: {
    plugin: scale, spaceEndless: nextMeasure, variants: /^step-[0-6]$/,
    // Unstamped deals are the legacy rules, exactly as before revisions.
    round: d => dealScale(d), pluginFor: d => pluginForScale(d),
    floor: () => 250,
  },
  touchdown: {plugin: touchdown, floor: () => 250, spaceEndless: returning('touchdown'), edition: 'atlas-1', editionPlugin: atlasEdition,
    editionVariants: /^(africa|asia|europe|north-america|south-america|oceania)$/},
  lasso: {
    plugin: lasso, variants: /^calm$/,
    spaceEndless: returning('lasso'), edition: 'links-1', editionPlugin: linkEdition, editionVariants: /^calm$/,
    round: d => lasso.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    floor: m => 400 * count(m?.pulls),
  },
  line: {
    plugin: line, variants: /^(calm|5x5|6x6|7x7)$/,
    round: d => line.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    floor: m => Math.max(300, 25 * count(m?.path)),
  },
  perfect: {
    spaceEndless: returning('perfect'), edition: INSTINCT, editionPlugin: instinct, editionFloor: instinctFloor, editionVariants: /^(calm|range-[12](-calm)?)$/,
    plugin: perfect, variants: /^calm$/,
    round: d => perfect.generate(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant)),
    // A stopwatch cannot be stopped before the time it shows.
    floor: m => 900 + (Array.isArray(m?.tests) ? m.tests.reduce((ms: number, t: any) =>
      ms + (t?.kind === 'stopwatch' && Number.isFinite(t.stoppedMs) ? Math.max(0, t.stoppedMs) : 0), 0) : 0),
  },
  top: {plugin: top, spaceEndless: returning('top'), edition: 'compare-1', editionPlugin: compareEdition, floor: m => 120 * count(m?.picks)},
}

/** The plugin that validates and scores this deal. */
export function pluginOf(entry: Entry, d: Deal): Plugin<any, any> {
  checkEdition(entry,d)
  if (d.edition != null) return entry.editionPlugin!
  return entry.pluginFor ? entry.pluginFor(d) : entry.plugin
}
export function deal(entry: Entry, d: Deal, snapshot?: NobodySnapshot) {
  checkEdition(entry,d)
  if (d.edition != null) return entry.editionRound ? entry.editionRound(d, snapshot)
    : (entry.editionPlugin!.generate as (...a: unknown[]) => unknown)(d.seed, d.difficulty, d.locale, d.mode, variant(d.variant ?? null))
  return entry.round ? entry.round(d, snapshot) : entry.plugin.generate(d.seed, d.difficulty, d.locale, d.mode)
}

function checkEdition(entry: Entry, d: Deal) {
  if (d.dailyRev != null && (d.game !== 'nobody' || !entry.dailyRevs?.some(rev => rev === d.dailyRev)))
    throw new RangeError('unknown_revision')
  if (d.edition != null && !dealsEdition(entry, d.game, d.edition)) throw new RangeError('unknown_edition')
  if (d.edition != null && d.dailyRev != null) throw new RangeError('unknown_edition')
}

/** Whether this entry deals and replays this edition of this game. Nothing else is ever issued or scored. */
export function dealsEdition(entry: Entry | undefined, game: GameId, edition: unknown): edition is PlayEdition {
  return !!entry && knownEdition(game, edition) && entry.edition === edition && typeof entry.editionPlugin?.validate === 'function' &&
    typeof entry.editionPlugin.score === 'function' && (typeof entry.editionRound === 'function' || typeof entry.editionPlugin.generate === 'function') &&
    // A round dealt with frozen answer counts needs the edition's own roster to count them.
    (!entry.snapshot || typeof entry.editionRoster === 'function')
}
/** The edition this entry offers for new rounds, or undefined while none is wired. */
export function offeredEdition(entry: Entry | undefined, game: GameId): PlayEdition | undefined {
  return entry?.edition !== undefined && dealsEdition(entry, game, entry.edition) ? entry.edition : undefined
}
/** The shortest honest time for these moves under the deal's rules. */
export function floorOf(entry: Entry, d: Deal, moves: unknown): number {
  checkEdition(entry, d)
  const floor = d.edition != null ? entry.editionFloor ?? entry.floor : entry.floor
  return floor?.(moves) ?? 0
}
/** Accepted crowd answers under the deal's rules. Legacy answers never read an edition round. */
export function answersOf(entry: Entry, d: Deal, round: unknown, moves: unknown) {
  checkEdition(entry, d)
  return (d.edition != null ? entry.editionAnswers : entry.answers)?.(round, moves) ?? []
}
