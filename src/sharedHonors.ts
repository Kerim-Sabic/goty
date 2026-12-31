import type { Answers, Realm } from '../server/contract.ts'
import type { Save } from '../packages/game-core/progress.ts'
import type { World } from '../packages/game-core/world.ts'
import { seasonDates, seasonSku } from '../packages/game-core/seasons.ts'
import { masteryMarks } from '../packages/game-core/mastery.ts'

/** Read only a matched session and realm. The local alias is not an account id. */
export function sharedBoard(
  owner: string | undefined,
  hello: Pick<Answers['hello'], 'user' | 'realm'> | undefined,
  board: Realm | undefined,
  player: string,
): World | undefined {
  if (!owner || owner !== hello?.user || !board || board.realm !== hello.realm || board.me.id !== player) return
  const { world, me } = board
  if (!Number.isInteger(me.crew) || world.players[player]?.crew !== me.crew) return
  const crew = world.crews[me.crew]
  if (crew?.id !== me.crew || !crew.members.includes(player)) return
  return world
}

/** Merge only cosmetic credit. Personal progression still owns the XP, the
 * season clock, solo and weekly goals, equipment and previously filed seasons.
 * A realm snapshot never replaces the local campaign or enters a backup. */
export function creditSharedHonors(save: Save, world: World, player: string): Save {
  const stash = save.keepsakes, team = world.players[player]?.crew, at = world.now
  if (!stash || !Number.isSafeInteger(at) || at < world.start || at >= world.end ||
      !world.crews[team]?.members.includes(player) || seasonDates(at).start !== stash.start) return save

  const sku = seasonSku(at)
  // Empty personal history isolates the crew side of the same challenges.
  const current = masteryMarks([], world, player, at, Number.isFinite(stash.xp) ? stash.xp : 0)
  const previous = stash.marks?.[sku]
  const recorded = Array.isArray(previous) ? previous.filter(mark => typeof mark === 'string') : []
  const earned = current.filter(id => !recorded.includes(id))
  const previousDays = Array.isArray(stash.goldDays) ? stash.goldDays : []
  const days = new Set(previousDays)
  for (const award of world.awards) {
    if (award.crew === team && award.members.includes(player)) days.add(award.day)
  }
  if (!earned.length && days.size === previousDays.length) return save
  return {...save, keepsakes: {
    ...stash,
    ...(days.size !== previousDays.length ? {goldDays: [...days]} : {}),
    ...(earned.length ? {marks: {...stash.marks, [sku]: [...recorded, ...earned]}} : {}),
  }}
}
