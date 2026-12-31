import type { GameId, Locale, Mode } from '../packages/game-core/common.ts'

import { scoreInvitation } from './challengeCopy.ts'
import { isEarnablePortrait } from '../packages/game-core/realmWardrobe.ts'

export const CLIP_WIDTH = 720
export const CLIP_HEIGHT = 1280
export const CLIP_FPS = 30
export const CLIP_DURATION_MS = 5000

export const PREFERRED_VIDEO_MIMES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1.42001E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
] as const

export const GAME_ORDER: readonly GameId[] = [
  'nobody',
  'lockpick',
  'scale',
  'touchdown',
  'lasso',
  'line',
  'perfect',
  'top',
] as const

export type MomentInput = {
  title: string
  game: GameId
  score: number
  mode: Mode
  href: string
  world: number
  hero: string
  locale: Locale
  reduced?: boolean
  day?: string
}

export type HeroSpriteSpec = {
  heroKey: string
  portraitKey: string
  animKey: string
  columns: number
  rows: number
  frames: number
  fps: number
  durationMs: number
}

export type RealmVisualSpec = {
  index: number
  key: string
  name: string
  tag: string
  page: number
  skyKey: string | null
  flightKey: string | null
  parallaxKey: string | null
  flightRight: boolean
  atlasKey: string
  landmarkCell: number
  gameIconKey: string
}

export type SharePayload = {
  title: string
  text: string
  url: string
  displayHost: string
  score: number
  pips: number
  modeLabel: string
  gameTitle: string
  realmName: string
  callout: string
  day?: string
}

export type ClipFrameState = {
  tMs: number
  progress: number
  heroFrame: number
  heroScale: number
  heroRise: number
  daisRise: number
  scoreShown: number
  badgeScale: number
  flyerX: number
  flyerY: number
  parallaxY: number
  calloutAlpha: number
  shimmerX: number
  pipsLit: number
}

export type ClipCapabilities = {
  canRecordVideo: boolean
  canShareNative: boolean
  canShareWeb: boolean
  canShareFiles: boolean
  canCopy: boolean
  preferredMime: string | null
  preferredExt: 'mp4' | 'webm' | null
}

export type ClipProgress = {
  ratio: number
  elapsedMs: number
  totalMs: number
}

export type ClipAsset = {
  kind: 'video' | 'image'
  blob?: Blob
  url: string
  mimeType: string
  baseMimeType: string
  ext: 'mp4' | 'webm' | 'png'
  filename: string
  durationMs: number
  width: number
  height: number
  bytes: number
  framesRendered: number
}

export type ExportResult =
  | { ok: true; asset: ClipAsset; fallbackUsed: boolean }
  | { ok: false; reason: 'codec-unavailable' | 'cancelled' | 'failed'; message: string }

export type ExportOptions = {
  resolveAssetUrl?: (key: string) => string | null
  onProgress?: (p: ClipProgress) => void
  signal?: AbortSignal
  preferredMime?: string
}

export type ShareOutcome = {
  status: 'opened' | 'shared' | 'dismissed' | 'copied' | 'downloaded' | 'unavailable'
  detail?: string
}

export type MomentCopy = {
  screenTitle: string
  back: string
  spoilerFree: string
  outOf: string
  modes: Record<Mode, string>
  games: Record<GameId, string>
  beatCallout: (score: number) => string
  shareChallenge: string
  shareClip: string
  shareCard: string
  makeClip: string
  saveCard: string
  saveFile: (ext: 'mp4' | 'webm' | 'png') => string
  recording: (pct: number) => string
  cancel: string
  copyLink: string
  copied: string
  nativeNote: string
  statusShared: string
  statusDismissed: string
  statusCopied: string
  statusDownloaded: (ext: 'mp4' | 'webm' | 'png') => string
  statusSavedAndCopied: (ext: 'mp4' | 'webm' | 'png') => string
  statusFallbackCard: string
  statusCancelled: string
  statusFailed: string
  statusUnavailable: string
}

const COPY: Record<Locale, MomentCopy> = {
  en: {
    screenTitle: 'Share moment',
    back: 'Back',
    spoilerFree: 'Spoiler-free',
    outOf: '/ 100',
    modes: { daily: 'Daily', endless: 'Endless', duel: 'Duel', war: 'War' },
    games: {
      nobody: 'Nobody Said That',
      lockpick: 'Lockpick',
      scale: 'To Scale',
      touchdown: 'Touchdown',
      lasso: 'Lasso',
      line: 'One Line',
      perfect: 'Perfect',
      top: 'Top That',
    },
    beatCallout: (score) => scoreInvitation('en', score, 'browser'),
    shareChallenge: 'Share challenge',
    shareClip: 'Share 5s clip',
    shareCard: 'Share card',
    makeClip: '5s clip',
    saveCard: 'Save card',
    saveFile: (ext) => `Save ${ext.toUpperCase()}`,
    recording: (pct) => `Recording ${pct}%`,
    cancel: 'Cancel',
    copyLink: 'Copy link',
    copied: 'Copied',
    nativeNote: 'Share your score and a link to play.',
    statusShared: 'Share sheet opened.',
    statusDismissed: 'Share closed.',
    statusCopied: 'Link copied to clipboard.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} saved to device.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} saved & link copied.`,
    statusFallbackCard: 'Video codec unavailable — PNG card saved.',
    statusCancelled: 'Clip cancelled.',
    statusFailed: 'Couldn’t make a clip. Try Share challenge.',
    statusUnavailable: 'Sharing unavailable. Try again.',
  },
  bs: {
    screenTitle: 'Podijeli trenutak',
    back: 'Nazad',
    spoilerFree: 'Bez spojlera',
    outOf: '/ 100',
    modes: { daily: 'Dnevna', endless: 'Bez kraja', duel: 'Dvoboj', war: 'Rat' },
    games: {
      nobody: 'Niko to nije rekao',
      lockpick: 'Brava',
      scale: 'Po mjeri',
      touchdown: 'Slijetanje',
      lasso: 'Laso',
      line: 'Jedna linija',
      perfect: 'Savršeno',
      top: 'Nadmaši',
    },
    beatCallout: (score) => scoreInvitation('bs', score, 'browser'),
    shareChallenge: 'Podijeli izazov',
    shareClip: 'Podijeli klip 5s',
    shareCard: 'Podijeli karticu',
    makeClip: 'Klip 5s',
    saveCard: 'Sačuvaj sliku',
    saveFile: (ext) => `Sačuvaj ${ext.toUpperCase()}`,
    recording: (pct) => `Snimanje ${pct}%`,
    cancel: 'Otkaži',
    copyLink: 'Kopiraj link',
    copied: 'Kopirano',
    nativeNote: 'Podijeli rezultat i link za igru.',
    statusShared: 'Otvorene opcije dijeljenja.',
    statusDismissed: 'Dijeljenje zatvoreno.',
    statusCopied: 'Link kopiran.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} sačuvan.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} sačuvan i link kopiran.`,
    statusFallbackCard: 'Video kodek nedostupan — PNG kartica sačuvana.',
    statusCancelled: 'Snimanje otkazano.',
    statusFailed: 'Izvoz nije uspio. Podijeli izazov.',
    statusUnavailable: 'Dijeljenje nije dostupno. Pokušaj ponovo.',
  },
  hr: {
    screenTitle: 'Podijeli trenutak',
    back: 'Natrag',
    spoilerFree: 'Bez spojlera',
    outOf: '/ 100',
    modes: { daily: 'Dnevna', endless: 'Bez kraja', duel: 'Dvoboj', war: 'Rat' },
    games: {
      nobody: 'Nitko to nije rekao',
      lockpick: 'Brava',
      scale: 'Po mjeri',
      touchdown: 'Slijetanje',
      lasso: 'Laso',
      line: 'Jedna linija',
      perfect: 'Savršeno',
      top: 'Nadmaši',
    },
    beatCallout: (score) => scoreInvitation('hr', score, 'browser'),
    shareChallenge: 'Podijeli izazov',
    shareClip: 'Podijeli klip 5s',
    shareCard: 'Podijeli karticu',
    makeClip: 'Klip 5s',
    saveCard: 'Spremi sliku',
    saveFile: (ext) => `Spremi ${ext.toUpperCase()}`,
    recording: (pct) => `Snimanje ${pct}%`,
    cancel: 'Odustani',
    copyLink: 'Kopiraj vezu',
    copied: 'Kopirano',
    nativeNote: 'Podijeli rezultat i poveznicu za igru.',
    statusShared: 'Otvorene opcije dijeljenja.',
    statusDismissed: 'Dijeljenje zatvoreno.',
    statusCopied: 'Veza kopirana.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} spremljen.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} spremljen i veza kopirana.`,
    statusFallbackCard: 'Video kodek nedostupan — PNG kartica spremljena.',
    statusCancelled: 'Snimanje otkazano.',
    statusFailed: 'Izvoz nije uspio. Podijeli izazov.',
    statusUnavailable: 'Dijeljenje nije dostupno. Pokušaj ponovno.',
  },
  sr: {
    screenTitle: 'Подели тренутак',
    back: 'Назад',
    spoilerFree: 'Без спојлера',
    outOf: '/ 100',
    modes: { daily: 'Дневна', endless: 'Без краја', duel: 'Двобој', war: 'Рат' },
    games: {
      nobody: 'Нико то није рекао',
      lockpick: 'Брава',
      scale: 'По мери',
      touchdown: 'Слетање',
      lasso: 'Ласо',
      line: 'Једна линија',
      perfect: 'Савршено',
      top: 'Надмаши',
    },
    beatCallout: (score) => scoreInvitation('sr', score, 'browser'),
    shareChallenge: 'Подели изазов',
    shareClip: 'Подели клип 5s',
    shareCard: 'Подели картицу',
    makeClip: 'Клип 5s',
    saveCard: 'Сачувај слику',
    saveFile: (ext) => `Сачувај ${ext.toUpperCase()}`,
    recording: (pct) => `Снимање ${pct}%`,
    cancel: 'Откажи',
    copyLink: 'Копирај линк',
    copied: 'Копирано',
    nativeNote: 'Подели резултат и линк за игру.',
    statusShared: 'Отворене опције дељења.',
    statusDismissed: 'Дељење затворено.',
    statusCopied: 'Линк копиран.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} сачуван.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} сачуван и линк копиран.`,
    statusFallbackCard: 'Видео кодек недоступан — PNG картица сачувана.',
    statusCancelled: 'Снимање отказано.',
    statusFailed: 'Извоз није успео. Подели изазов.',
    statusUnavailable: 'Дељење није доступно. Покушај поново.',
  },
}

const REALMS = [
  { name: 'Cloudbreak', key: 'cloudbreak', page: 0, tag: 'The high meadows' },
  { name: 'Petalreach', key: 'petalreach', page: 6, tag: 'Gardens of spring' },
  { name: 'Meridian', key: 'meridian', page: 7, tag: 'City of clocks' },
  { name: 'Emberfall', key: 'emberfall', page: 3, tag: 'The dragon isles' },
  { name: 'Frostveil', key: 'frostveil', page: 4, tag: 'The winter sea' },
  { name: 'Sunken Crown', key: 'sunken-crown', page: 5, tag: 'Kingdom of tides' },
] as const

const GAME_ICON: Record<GameId, string> = {
  nobody: 'icons/hand',
  lockpick: 'games/vault',
  scale: 'games/scales',
  touchdown: 'games/parachute',
  lasso: 'games/rope',
  line: 'games/chalk',
  perfect: 'games/stopwatch',
  top: 'games/rattle',
}

export function getMomentCopy(locale: Locale): MomentCopy {
  return COPY[locale] ?? COPY.en
}

export function clampScore(score: number): number {
  return Number.isFinite(score) ? Math.round(Math.min(100, Math.max(0, score))) : 0
}

export function scorePips(score: number): number {
  const s = clampScore(score)
  if (s >= 90) return 5
  if (s >= 75) return 4
  if (s >= 55) return 3
  if (s >= 35) return 2
  if (s > 0) return 1
  return 0
}

export function sanitizeHref(href: string): string {
  const cleaned = String(href ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (!cleaned) return ''
  if (cleaned === href && /^witlands:\/\/play\?[^\s#]+$/.test(cleaned)) return cleaned
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return cleaned
  try {
    const u = new URL(cleaned)
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString()
  } catch {
    return ''
  }
  return ''
}

export function displayHost(href: string): string {
  const safe = sanitizeHref(href)
  if (!safe) return 'witlands.app'
  if (safe.startsWith('witlands://play?')) return 'Witlands'
  if (safe.startsWith('/')) return 'witlands.app'
  try {
    const u = new URL(safe)
    return u.host || 'witlands.app'
  } catch {
    return 'witlands.app'
  }
}

export function resolveHeroSprite(hero: string): HeroSpriteSpec {
  const raw = String(hero ?? '').trim().toLowerCase()
  const wardrobe = /^wardrobe\/(knight|mage|rogue|barbarian)-([0-3])$/.exec(raw)
  const keeper = isEarnablePortrait(raw)
  if (
    keeper || wardrobe ||
    /^monthly\/(?:[0-9]|1[01])$/.test(raw) ||
    /^first-flight\/(knight|mage|rogue|barbarian)$/.test(raw)
  ) {
    const base = raw
    return {
      heroKey: base,
      portraitKey: base,
      animKey: `${base}-cheer`,
      columns: 4,
      rows: 3,
      frames: 12,
      fps: keeper ? 12 / 1.67 : 10,
      durationMs: keeper ? 1670 : 1200,
    }
  }
  const divine = /^divine\/(knight|mage|rogue|barbarian)$/.exec(raw)
  if (divine) {
    const base = `divine/${divine[1]}`
    return {
      heroKey: base,
      portraitKey: base,
      animKey: `${base}-loop`,
      columns: 4,
      rows: 4,
      frames: 16,
      fps: 14,
      durationMs: 1143,
    }
  }
  const realmHero = /^realm\/heroes\/(knight|mage)$/.exec(raw)
  if (realmHero) {
    const base = `realm/heroes/${realmHero[1]}`
    return {
      heroKey: base,
      portraitKey: base,
      animKey: `${base}-cheer`,
      columns: 4,
      rows: 3,
      frames: 12,
      fps: 10,
      durationMs: 1200,
    }
  }
  return {
    heroKey: 'wardrobe/knight-0',
    portraitKey: 'wardrobe/knight-0',
    animKey: 'wardrobe/knight-0-cheer',
    columns: 4,
    rows: 3,
    frames: 12,
    fps: 10,
    durationMs: 1200,
  }
}

export function resolveRealmVisual(world: number, game: GameId): RealmVisualSpec {
  const idx = ((Math.trunc(Number.isFinite(world) ? world : 0) % REALMS.length) + REALMS.length) % REALMS.length
  const realm = REALMS[idx]
  const cell = GAME_ORDER.indexOf(game)
  return {
    index: idx,
    key: realm.key,
    name: realm.name,
    tag: realm.tag,
    page: realm.page,
    skyKey: idx === 0 ? null : `realm/sky/${realm.key}`,
    flightKey: idx === 0 ? null : `realm/flight/${realm.key}`,
    parallaxKey: idx === 2 ? 'realm/parallax/meridian' : null,
    flightRight: idx === 2 || idx === 5,
    atlasKey: `realm/atlas/256-${realm.page}`,
    landmarkCell: cell >= 0 ? cell : 2,
    gameIconKey: GAME_ICON[game] ?? 'icons/medal',
  }
}

function cleanSingleLine(text: string, fallback: string, maxLen = 48): string {
  const cleaned = String(text ?? '')
    .replace(/[\r\n\t\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (!cleaned) return fallback
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trimEnd()}…` : cleaned
}

export function buildSharePayload(input: MomentInput): SharePayload {
  const copy = getMomentCopy(input.locale)
  const score = clampScore(input.score)
  const pips = scorePips(score)
  const realm = resolveRealmVisual(input.world, input.game)
  const modeLabel = copy.modes[input.mode] ?? copy.modes.endless
  const gameTitle = cleanSingleLine(input.title, copy.games[input.game] ?? 'Witlands')
  const url = sanitizeHref(input.href)
  const host = displayHost(url)
  // Only the day the round carries is shown. A daily opened from a link without a day, or with a day
  // that does not belong to its seed, is never dated today: that would pass it off as today's daily.
  const day =
    input.mode === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(String(input.day ?? '').trim())
      ? String(input.day).trim()
      : undefined
  const callout = url.startsWith('witlands://play?')
    ? scoreInvitation(input.locale, score)
    : copy.beatCallout(score)
  const pipBar = `${'◆'.repeat(pips)}${'◇'.repeat(5 - pips)}`
  const header = day ? `Witlands ${modeLabel} · ${day}` : `Witlands ${modeLabel}`
  const lines = [header, `${gameTitle} (${realm.name})`, `${score}/100  ${pipBar}`, callout]
  if (url) lines.push(url)
  return {
    title: `${header} — ${gameTitle} ${score}/100`,
    text: lines.join('\n'),
    url,
    displayHost: host,
    score,
    pips,
    modeLabel,
    gameTitle,
    realmName: realm.name,
    callout,
    day,
  }
}

export function clipFilename(input: MomentInput, ext: 'mp4' | 'webm' | 'png'): string {
  const safeMode = cleanSingleLine(input.mode, 'win', 12)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'win'
  const safeGame = cleanSingleLine(input.game, 'game', 16)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'game'
  const score = clampScore(input.score)
  const dayPart =
    input.mode === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(String(input.day ?? '').trim())
      ? `-${String(input.day).trim()}`
      : ''
  return `witlands-${safeMode}-${safeGame}${dayPart}-${score}.${ext}`
}

export function baseMime(mime: string): string {
  return String(mime ?? '').split(';')[0].trim().toLowerCase()
}

export function extForMime(mime: string): 'mp4' | 'webm' {
  return baseMime(mime) === 'video/mp4' ? 'mp4' : 'webm'
}

export function selectClipMimeType(
  isSupported?: (mime: string) => boolean,
  preferredMime?: string,
): { mimeType: string; ext: 'mp4' | 'webm' } | null {
  if (!isSupported) return null
  const candidates: string[] = []
  if (preferredMime && preferredMime.trim()) candidates.push(preferredMime.trim())
  for (const m of PREFERRED_VIDEO_MIMES) {
    if (!candidates.includes(m)) candidates.push(m)
  }
  for (const mimeType of candidates) {
    try {
      if (isSupported(mimeType)) {
        const b = baseMime(mimeType)
        if (b === 'video/mp4' || b === 'video/webm') {
          return { mimeType, ext: b === 'video/mp4' ? 'mp4' : 'webm' }
        }
      }
    } catch {
      // Ignore probe error and keep checking fallbacks.
    }
  }
  return null
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - (1 - c) ** 3
}

function easeInOutSin(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 0.5 - 0.5 * Math.cos(Math.PI * c)
}

export function sampleClipFrame(
  tMs: number,
  score: number,
  hero: HeroSpriteSpec,
  reduced = false,
): ClipFrameState {
  const clampedScore = clampScore(score)
  const targetPips = scorePips(clampedScore)
  const t = Math.max(0, Math.min(CLIP_DURATION_MS, Number.isFinite(tMs) ? tMs : 0))
  const progress = t / CLIP_DURATION_MS

  if (reduced) {
    return {
      tMs: t,
      progress,
      heroFrame: 0,
      heroScale: 1,
      heroRise: 0,
      daisRise: 0,
      scoreShown: clampedScore,
      badgeScale: 1,
      flyerX: 0,
      flyerY: 0,
      parallaxY: 0,
      calloutAlpha: 1,
      shimmerX: -1,
      pipsLit: targetPips,
    }
  }

  const enterT = easeOutCubic(t / 850)
  const daisRise = (1 - enterT) * 76
  const heroRise = (1 - easeOutCubic(Math.max(0, t - 120) / 760)) * 58
  const heroScale = 0.86 + 0.14 * enterT + Math.sin(progress * Math.PI * 2) * 0.015

  const tallyT = easeOutCubic((t - 750) / 1400)
  const scoreShown = Math.round(clampedScore * tallyT)
  const pipsLit = Math.min(targetPips, Math.round(targetPips * tallyT))

  const badgePop = t >= 2050 && t <= 2550 ? Math.sin(((t - 2050) / 500) * Math.PI) * 0.08 : 0
  const badgeScale = 0.92 + 0.08 * easeOutCubic((t - 500) / 600) + badgePop

  const safeFps = Math.max(1, hero.fps || 10)
  const safeFrames = Math.max(1, hero.frames || 1)
  const heroFrame = Math.floor((t / 1000) * safeFps) % safeFrames

  const flyerX = (easeInOutSin(progress) - 0.5) * 90
  const flyerY = Math.sin(progress * Math.PI * 4) * -12
  const parallaxY = Math.sin(progress * Math.PI * 2) * -14

  // Let the medal finish counting before the invitation names the final score.
  const calloutAlpha = easeOutCubic((t - 2400) / 600)
  const shimmerX = t >= 2200 && t <= 3400 ? (t - 2200) / 1200 : -1

  return {
    tMs: t,
    progress,
    heroFrame,
    heroScale,
    heroRise,
    daisRise,
    scoreShown,
    badgeScale,
    flyerX,
    flyerY,
    parallaxY,
    calloutAlpha,
    shimmerX,
    pipsLit,
  }
}

export function getClipCapabilities(): ClipCapabilities {
  return {
    canRecordVideo: false,
    canShareNative: true,
    canShareWeb: false,
    canShareFiles: false,
    canCopy: false,
    preferredMime: null,
    preferredExt: null,
  }
}

export async function exportClip(_input: MomentInput, _options?: ExportOptions): Promise<ExportResult> {
  return {
    ok: false,
    reason: 'codec-unavailable',
    message: 'Native video export unavailable; share card and browser link instead.',
  }
}

export async function shareMomentWeb(_input: MomentInput, _asset?: ClipAsset): Promise<ShareOutcome> {
  return { status: 'unavailable', detail: 'Use native Share sheet.' }
}

export async function copyShareLink(_text: string): Promise<boolean> {
  return false
}

export function downloadClipAsset(_asset: ClipAsset): boolean {
  return false
}

export function revokeClipAsset(_asset: ClipAsset | null | undefined): void {
  // No-op on native.
}
