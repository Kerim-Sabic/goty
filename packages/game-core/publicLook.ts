// What a player lets other players see of them: a hero and an outfit. Nothing else ever
// crosses to another player, so there is no name, account, inventory or save in here.
// The same rule runs on every server and every screen: nobody is shown wearing an outfit
// that the shop has not confirmed they own.
import {roles, type Role} from './progress.ts'
import {mirrorRights} from './receipts.ts'

export type PublicLook = {role: Role, skin: number}
/** Ownership as the shop last confirmed it for one player: item ids, and when (ms). */
export type LookProof = {owned: readonly unknown[], at: number}

/** Outfits 0..3 are earned in the free chest, 4 is the shop exclusive, 5..16 the monthly looks, 17 First Flight. */
export const SKINS = 18
/** An outfit that rests on a running subscription needs ownership confirmed this recently, as a 20-seat room does. */
export const LOOK_PROOF_MS = 86_400_000

/** Exactly {role, skin} with a known hero and a whole outfit number. Anything more, less or else is no look. */
export function readLook(value: unknown): PublicLook | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const keys = Object.keys(value)
  if (keys.length !== 2 || !Object.hasOwn(value, 'role') || !Object.hasOwn(value, 'skin')) return undefined
  const {role, skin} = value as {role: unknown, skin: unknown}
  if (typeof role !== 'string' || !(roles as readonly string[]).includes(role)) return undefined
  if (typeof skin !== 'number' || !Number.isInteger(skin) || skin < 0 || skin >= SKINS) return undefined
  return {role: role as Role, skin}
}

/** The look a client asks the server to show for this save. */
export function lookOf(save: {role: unknown, skin: unknown}): PublicLook {
  return readLook({role: save.role, skin: save.skin}) ?? {role: roles[0], skin: 0}
}

/** A look for a seat whose player never chose one: an old app, or a server that keeps no looks. */
export function fallbackLook(seat: number): PublicLook {
  const n = Number.isInteger(seat) ? ((seat % roles.length) + roles.length) % roles.length : 0
  return {role: roles[n], skin: 0}
}

/** What other players may see of a claimed look. Free outfits pass as chosen. A paid one is shown only
 * while the shop's own record says this player owns it. Without that proof the hero wears the first outfit. */
export function publicLook(claim: unknown, proof: LookProof | null | undefined, now: number): PublicLook | undefined {
  const look = readLook(claim)
  if (!look) return undefined
  if (look.skin < 4) return look
  const items = Array.isArray(proof?.owned) ? proof.owned.filter((id): id is string => typeof id === 'string') : []
  const at = proof?.at
  const recent = typeof at === 'number' && Number.isFinite(at) && now - at <= LOOK_PROOF_MS && at - now <= 60_000
  const counted = recent ? items : items.filter(id => id !== 'plus-month' && id !== 'plus-year')
  let skin = 0
  try { skin = mirrorRights({role: look.role, skin: look.skin, owned: []}, counted, now).skin } catch { /* no proof */ }
  return {role: look.role, skin: skin === look.skin ? look.skin : 0}
}

/** The shop page that sells this outfit, if one does. */
export function lookProduct(look: PublicLook): string | undefined {
  if (look.skin === 17) return 'starter'
  if (look.skin === 4) return 'divine-' + look.role
  if (look.skin >= 5 && look.skin <= 16) return 'plus-month'
  return undefined
}
