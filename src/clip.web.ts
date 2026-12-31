import type { GameId, Locale, Mode } from '../packages/game-core/common.ts'

import { finalizeMoment } from './momentMp4.ts'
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
    nativeNote: 'Shares card summary & playable browser link. 5s clip export runs on supported browsers.',
    statusShared: 'Share sheet opened.',
    statusDismissed: 'Share closed.',
    statusCopied: 'Link copied to clipboard.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} saved to device.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} saved & link copied.`,
    statusFallbackCard: 'Video codec unavailable — PNG card saved.',
    statusCancelled: 'Clip cancelled.',
    statusFailed: 'Could not export clip. Copy link instead.',
    statusUnavailable: 'Copy the challenge link below to share.',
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
    nativeNote: 'Dijeli karticu i link za igru u pregledniku. Klip od 5s pravi se u podržanim preglednicima.',
    statusShared: 'Otvorene opcije dijeljenja.',
    statusDismissed: 'Dijeljenje zatvoreno.',
    statusCopied: 'Link kopiran.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} sačuvan.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} sačuvan i link kopiran.`,
    statusFallbackCard: 'Video kodek nedostupan — PNG kartica sačuvana.',
    statusCancelled: 'Snimanje otkazano.',
    statusFailed: 'Izvoz nije uspio. Kopiraj link.',
    statusUnavailable: 'Kopiraj link ispod za dijeljenje.',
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
    nativeNote: 'Dijeli karticu i poveznicu za igru u pregledniku. Klip od 5s stvara se u podržanim preglednicima.',
    statusShared: 'Otvorene opcije dijeljenja.',
    statusDismissed: 'Dijeljenje zatvoreno.',
    statusCopied: 'Veza kopirana.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} spremljen.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} spremljen i veza kopirana.`,
    statusFallbackCard: 'Video kodek nedostupan — PNG kartica spremljena.',
    statusCancelled: 'Snimanje otkazano.',
    statusFailed: 'Izvoz nije uspio. Kopiraj vezu.',
    statusUnavailable: 'Kopiraj vezu ispod za dijeljenje.',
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
    nativeNote: 'Дели картицу и линк за игру у прегледачу. Клип од 5s настаје у подржаним прегледачима.',
    statusShared: 'Отворене опције дељења.',
    statusDismissed: 'Дељење затворено.',
    statusCopied: 'Линк копиран.',
    statusDownloaded: (ext) => `${ext.toUpperCase()} сачуван.`,
    statusSavedAndCopied: (ext) => `${ext.toUpperCase()} сачуван и линк копиран.`,
    statusFallbackCard: 'Видео кодек недоступан — PNG картица сачувана.',
    statusCancelled: 'Снимање отказано.',
    statusFailed: 'Извоз није успео. Копирај линк.',
    statusUnavailable: 'Копирај линк испод за дељење.',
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
  const callout = copy.beatCallout(score)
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

function listSupportedMimeTypes(preferredMime?: string): Array<{ mimeType: string; ext: 'mp4' | 'webm' }> {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return []
  const candidates: string[] = []
  if (preferredMime && preferredMime.trim()) candidates.push(preferredMime.trim())
  for (const m of PREFERRED_VIDEO_MIMES) {
    if (!candidates.includes(m)) candidates.push(m)
  }
  const out: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = []
  for (const mimeType of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mimeType)) {
        const b = baseMime(mimeType)
        if (b === 'video/mp4' || b === 'video/webm') {
          out.push({ mimeType, ext: b === 'video/mp4' ? 'mp4' : 'webm' })
        }
      }
    } catch {
      // Skip invalid probe result.
    }
  }
  return out
}

export function getClipCapabilities(): ClipCapabilities {
  const hasRecorder = typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
  const hasCapture =
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  const selected = hasRecorder && hasCapture ? selectClipMimeType((m) => MediaRecorder.isTypeSupported(m)) : null
  const canShareWeb = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  let canShareFiles = false
  if (canShareWeb && typeof navigator.canShare === 'function' && typeof File !== 'undefined') {
    const testMime = selected ? baseMime(selected.mimeType) : 'image/png'
    const testExt = selected ? selected.ext : 'png'
    try {
      canShareFiles = navigator.canShare({
        files: [new File([new Uint8Array([0])], `probe.${testExt}`, { type: testMime })],
      })
    } catch {
      canShareFiles = false
    }
  }
  const canCopy =
    typeof navigator !== 'undefined' &&
    (typeof navigator.clipboard?.writeText === 'function' || typeof document !== 'undefined')

  return {
    canRecordVideo: Boolean(selected),
    canShareNative: false,
    canShareWeb,
    canShareFiles,
    canCopy,
    preferredMime: selected?.mimeType ?? null,
    preferredExt: selected?.ext ?? null,
  }
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>()

function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null)
  const existing = imageCache.get(url)
  if (existing) {
    imageCache.delete(url)
    imageCache.set(url, existing)
    return existing
  }
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => {
      if (imageCache.get(url) === promise) imageCache.delete(url)
      resolve(null)
    }
    img.src = url
  })
  // An export requests at most 17 images. Keep one scene and a few common
  // layers warm without retaining every realm and costume seen this session.
  if (imageCache.size >= 24) imageCache.delete(imageCache.keys().next().value!)
  imageCache.set(url, promise)
  return promise
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  scale = 1,
  offsetY = 0,
): void {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const fitScale = Math.max(dw / iw, dh / ih) * scale
  const sw = iw * fitScale
  const sh = ih * fitScale
  const sx = dx + (dw - sw) / 2
  const sy = dy + (dh - sh) / 2 + offsetY
  ctx.drawImage(img, sx, sy, sw, sh)
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
): void {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const s = Math.min(boxW / iw, boxH / ih)
  const w = iw * s
  const h = ih * s
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h)
}

function fontFamily(text: string, title: boolean): string {
  if (!title) return '"Onest", system-ui, -apple-system, sans-serif'
  const cyrillic = /[\u0400-\u04ff]/.test(text)
  return cyrillic
    ? '"Black", "Onest", system-ui, sans-serif'
    : '"Bricolage", "Onest", system-ui, sans-serif'
}

function drawTextWithShadow(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  shadowColor: string,
  shadowY = 4,
): void {
  ctx.save()
  ctx.fillStyle = shadowColor
  ctx.fillText(text, x, y + shadowY)
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
  ctx.restore()
}

type LoadedArt = {
  sky: HTMLImageElement | null
  parallax: HTMLImageElement | null
  flight: HTMLImageElement | null
  atlas: HTMLImageElement | null
  gameIcon: HTMLImageElement | null
  heroPortrait: HTMLImageElement | null
  heroAnim: HTMLImageElement | null
  dais: HTMLImageElement | null
  seal: HTMLImageElement | null
  medal: HTMLImageElement | null
  plate: HTMLImageElement | null
  banner: HTMLImageElement | null
  crown: HTMLImageElement | null
  clouds: Array<HTMLImageElement | null>
  bird: HTMLImageElement | null
}

export function drawMomentFrame(
  ctx: CanvasRenderingContext2D,
  state: ClipFrameState,
  payload: SharePayload,
  realm: RealmVisualSpec,
  hero: HeroSpriteSpec,
  copy: MomentCopy,
  assets: LoadedArt,
  reduced: boolean,
): void {
  const W = CLIP_WIDTH
  const H = CLIP_HEIGHT
  ctx.save()
  ctx.clearRect(0, 0, W, H)

  // 1. Sky backdrop (matches src/Realms.tsx)
  if (assets.sky) {
    drawCover(ctx, assets.sky, 0, 0, W, H, 1.0, 0)
    if (assets.parallax) {
      drawCover(ctx, assets.parallax, 0, 0, W, H, 1.028, state.parallaxY)
    }
    if (assets.flight) {
      const fw = 278
      const fh = fw * (2 / 3)
      const baseX = realm.flightRight ? W - fw - 44 : 44
      const baseY = 236
      ctx.save()
      ctx.globalAlpha = 0.98
      drawContain(
        ctx,
        assets.flight,
        baseX + fw / 2 + state.flyerX * (realm.flightRight ? -0.8 : 1),
        baseY + fh / 2 + state.flyerY,
        fw,
        fh,
      )
      ctx.restore()
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, '#2189DC')
    grad.addColorStop(0.29, '#77D7FD')
    grad.addColorStop(0.72, '#C7EDFF')
    grad.addColorStop(1, '#59B8EA')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)

    const cloudSpecs: Array<[number, number, number, number, number]> = [
      [0.14, -0.18, 0.72, 0, 0.8],
      [0.05, 0.56, 0.58, 1, 0.55],
      [0.24, 0.62, 0.58, 2, 0.78],
      [0.44, -0.28, 0.68, 0, 0.58],
      [0.52, 0.58, 0.74, 1, 0.72],
      [0.72, -0.14, 0.76, 2, 0.68],
    ]
    cloudSpecs.forEach(([yf, xf, wf, ci, alpha], i) => {
      const cImg = assets.clouds[ci]
      if (!cImg) return
      const driftX = reduced ? 0 : Math.sin(state.progress * Math.PI * 2 + i * 1.1) * 18
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.drawImage(cImg, xf * W + driftX, yf * H, wf * W, wf * W * 0.6)
      ctx.restore()
    })
    if (assets.bird) {
      const birds: Array<[number, number, number, number]> = [
        [0.22, 0.27, 40, 12],
        [0.31, 0.29, 28, -16],
        [0.76, 0.21, 38, 12],
        [0.84, 0.23, 26, -16],
      ]
      for (const [xf, yf, sz, deg] of birds) {
        const bx = xf * W + state.flyerX * 0.5
        const by = yf * H + state.flyerY * 0.7
        ctx.save()
        ctx.translate(bx, by)
        ctx.rotate((deg * Math.PI) / 180)
        ctx.drawImage(assets.bird, -sz / 2, -sz / 2, sz, sz)
        ctx.restore()
      }
    }
  }

  // 2. Atmospheric scrims for guaranteed legibility on every realm
  const topScrim = ctx.createLinearGradient(0, 0, 0, 310)
  topScrim.addColorStop(0, 'rgba(9, 25, 54, 0.74)')
  topScrim.addColorStop(0.6, 'rgba(9, 25, 54, 0.34)')
  topScrim.addColorStop(1, 'rgba(9, 25, 54, 0)')
  ctx.fillStyle = topScrim
  ctx.fillRect(0, 0, W, 310)

  const bottomScrim = ctx.createLinearGradient(0, 760, 0, H)
  bottomScrim.addColorStop(0, 'rgba(13, 32, 59, 0)')
  bottomScrim.addColorStop(0.36, 'rgba(13, 32, 59, 0.76)')
  bottomScrim.addColorStop(0.76, 'rgba(13, 32, 59, 0.94)')
  bottomScrim.addColorStop(1, 'rgba(13, 32, 59, 0.99)')
  ctx.fillStyle = bottomScrim
  ctx.fillRect(0, 760, W, H - 760)

  // Warm sculpted inner border
  ctx.save()
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 34)
  ctx.strokeStyle = 'rgba(255, 232, 142, 0.44)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()

  // 3. Top header: brand + mode/date pill
  const topY = 66
  if (assets.crown) {
    drawContain(ctx, assets.crown, 68, topY + 2, 46, 46)
  }
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `800 30px ${fontFamily('WITLANDS', true)}`
  drawTextWithShadow(ctx, 'WITLANDS', 100, topY + 4, '#FFE580', '#101A2B', 3)

  const pillText = payload.day ? `${payload.modeLabel.toUpperCase()} · ${payload.day}` : payload.modeLabel.toUpperCase()
  ctx.font = `700 22px ${fontFamily(pillText, false)}`
  const pillTextW = ctx.measureText(pillText).width
  const pillW = Math.min(340, pillTextW + 38)
  const pillH = 46
  const pillX = W - 46 - pillW
  const pillY = topY - pillH / 2 + 2
  ctx.save()
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 23)
  ctx.fillStyle = 'rgba(16, 26, 43, 0.88)'
  ctx.fill()
  ctx.strokeStyle = '#FFC21A'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 1)
  ctx.restore()

  // Game Title + Realm tag
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const titleFontSize = payload.gameTitle.length > 16 ? 50 : 62
  ctx.font = `800 ${titleFontSize}px ${fontFamily(payload.gameTitle, true)}`
  drawTextWithShadow(ctx, payload.gameTitle, W / 2, 162, '#FFFFFF', '#163451', 5)

  const subText = `${realm.name}  ·  ${realm.tag}`
  ctx.font = `600 24px ${fontFamily(subText, false)}`
  drawTextWithShadow(ctx, subText, W / 2, 214, '#FFE88E', '#0D203B', 2)

  // 4. Center Hero Diorama Stage
  const stageCenterY = 668 + state.daisRise
  const glow = ctx.createRadialGradient(W / 2, 575 + state.heroRise * 0.4, 24, W / 2, 575 + state.heroRise * 0.4, 285)
  glow.addColorStop(0, 'rgba(255, 229, 128, 0.46)')
  glow.addColorStop(0.55, 'rgba(255, 194, 26, 0.14)')
  glow.addColorStop(1, 'rgba(255, 194, 26, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(W / 2 - 300, 290, 600, 560)

  // Flanking realm landmark hex (left) & real game prop icon (right)
  const bobLeft = reduced ? 0 : Math.sin(state.progress * Math.PI * 2) * 8
  const bobRight = reduced ? 0 : Math.cos(state.progress * Math.PI * 2) * 8

  if (assets.atlas) {
    const col = realm.landmarkCell % 4
    const row = Math.floor(realm.landmarkCell / 4)
    const cellW = (assets.atlas.naturalWidth || 1024) / 4
    const cellH = (assets.atlas.naturalHeight || 512) / 2
    ctx.save()
    ctx.globalAlpha = 0.96
    ctx.shadowColor = 'rgba(16, 26, 43, 0.45)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 8
    ctx.drawImage(
      assets.atlas,
      col * cellW,
      row * cellH,
      cellW,
      cellH,
      54,
      520 + bobLeft + state.daisRise * 0.65,
      168,
      168,
    )
    ctx.restore()
  }

  if (assets.gameIcon) {
    ctx.save()
    ctx.shadowColor = 'rgba(16, 26, 43, 0.45)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 8
    drawContain(ctx, assets.gameIcon, W - 134, 588 + bobRight + state.daisRise * 0.65, 138, 138)
    ctx.restore()
  }

  // Sculpted dais plinth
  if (assets.dais) {
    const daisW = 540
    const daisH = daisW * (592 / 1024)
    ctx.save()
    ctx.shadowColor = 'rgba(7, 17, 36, 0.5)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 14
    ctx.drawImage(assets.dais, (W - daisW) / 2, stageCenterY - daisH * 0.34, daisW, daisH)
    ctx.restore()
  }

  // Real animated hero sprite on top of the dais
  const heroDrawSize = 372 * state.heroScale
  const heroBottomY = stageCenterY + 56 + state.heroRise
  const heroX = (W - heroDrawSize) / 2
  const heroY = heroBottomY - heroDrawSize
  ctx.save()
  ctx.shadowColor = 'rgba(16, 26, 43, 0.38)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 8
  if (!reduced && assets.heroAnim && assets.heroAnim.naturalWidth > 0) {
    const sheetW = assets.heroAnim.naturalWidth
    const sheetH = assets.heroAnim.naturalHeight
    const cellW = sheetW / hero.columns
    const cellH = sheetH / hero.rows
    const f = Math.max(0, Math.min(hero.frames - 1, state.heroFrame))
    const col = f % hero.columns
    const row = Math.floor(f / hero.columns)
    ctx.drawImage(assets.heroAnim, col * cellW, row * cellH, cellW, cellH, heroX, heroY, heroDrawSize, heroDrawSize)
  } else if (assets.heroPortrait && assets.heroPortrait.naturalWidth > 0) {
    drawContain(ctx, assets.heroPortrait, W / 2, heroBottomY - heroDrawSize / 2, heroDrawSize, heroDrawSize)
  }
  ctx.restore()

  // 5. Score medallion + mastery pips
  const sealCX = W / 2
  const sealCY = 936
  const sealSize = 224 * state.badgeScale
  ctx.save()
  ctx.translate(sealCX, sealCY)
  if (assets.seal) {
    ctx.save()
    ctx.shadowColor = 'rgba(7, 17, 36, 0.65)'
    ctx.shadowBlur = 22
    ctx.shadowOffsetY = 10
    ctx.drawImage(assets.seal, -sealSize / 2, -sealSize / 2, sealSize, sealSize)
    ctx.restore()
  } else {
    ctx.fillStyle = '#0D203B'
    ctx.strokeStyle = '#FFC21A'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(0, 0, sealSize * 0.44, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  if (assets.medal) {
    const ms = 68 * state.badgeScale
    drawContain(ctx, assets.medal, 0, -sealSize * 0.46, ms, ms)
  }

  // Sunlit shimmer sweep behind the digits so the gold score stays vivid
  if (state.shimmerX >= 0 && state.shimmerX <= 1) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, 0, sealSize * 0.4, 0, Math.PI * 2)
    ctx.clip()
    const sx = (state.shimmerX * 2 - 1) * sealSize * 0.9
    const shim = ctx.createLinearGradient(sx - 34, -sealSize * 0.5, sx + 34, sealSize * 0.5)
    shim.addColorStop(0, 'rgba(255, 255, 255, 0)')
    shim.addColorStop(0.5, 'rgba(255, 245, 196, 0.34)')
    shim.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = shim
    ctx.fillRect(-sealSize, -sealSize, sealSize * 2, sealSize * 2)
    ctx.restore()
  }

  const scoreStr = String(state.scoreShown)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `900 ${Math.round(80 * state.badgeScale)}px ${fontFamily(scoreStr, true)}`
  drawTextWithShadow(ctx, scoreStr, 0, -6, '#FFC21A', '#101A2B', 4)

  ctx.font = `700 ${Math.round(22 * state.badgeScale)}px ${fontFamily(copy.outOf, false)}`
  ctx.fillStyle = '#EEF3FA'
  ctx.fillText(copy.outOf, 0, 44 * state.badgeScale)
  ctx.restore()

  // 5 diamond mastery pips
  const pipY = 1060
  const pipGap = 40
  const pipStartX = W / 2 - (4 * pipGap) / 2
  for (let i = 0; i < 5; i++) {
    const lit = i < state.pipsLit
    const px = pipStartX + i * pipGap
    ctx.save()
    ctx.translate(px, pipY)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = lit ? '#FFC21A' : 'rgba(238, 243, 250, 0.24)'
    ctx.strokeStyle = lit ? '#FFE88E' : 'rgba(238, 243, 250, 0.45)'
    ctx.lineWidth = 2.5
    ctx.fillRect(-10, -10, 20, 20)
    ctx.strokeRect(-10, -10, 20, 20)
    ctx.restore()
  }

  // 6. Bottom playable challenge ribbon + host footer
  ctx.save()
  ctx.globalAlpha = state.calloutAlpha
  const plateW = 612
  const plateH = plateW * (240 / 1024)
  const plateX = (W - plateW) / 2
  const plateY = 1094
  if (assets.plate) {
    ctx.drawImage(assets.plate, plateX, plateY, plateW, plateH)
  } else {
    drawRoundedRect(ctx, plateX + 12, plateY + 12, plateW - 24, plateH - 24, 24)
    ctx.fillStyle = '#0D203B'
    ctx.strokeStyle = '#FFC21A'
    ctx.lineWidth = 4
    ctx.fill()
    ctx.stroke()
  }
  if (assets.banner) {
    drawContain(ctx, assets.banner, plateX + 100, plateY + plateH / 2 - 2, 48, 48)
  }
  let calloutFontSize = 31
  const maxCalloutW = plateW - 220
  ctx.font = `800 ${calloutFontSize}px ${fontFamily(payload.callout, true)}`
  while (calloutFontSize > 20 && ctx.measureText(payload.callout).width > maxCalloutW) {
    calloutFontSize -= 1
    ctx.font = `800 ${calloutFontSize}px ${fontFamily(payload.callout, true)}`
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  drawTextWithShadow(ctx, payload.callout, W / 2 + 24, plateY + plateH / 2 - 1, '#FFFFFF', '#101A2B', 2)
  ctx.restore()

  const footerText = `${payload.displayHost}  ·  ${copy.spoilerFree}`
  ctx.font = `600 22px ${fontFamily(footerText, false)}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#C9DCF5'
  ctx.fillText(footerText, W / 2, 1244)

  ctx.restore()
}

async function loadMomentArt(
  realm: RealmVisualSpec,
  hero: HeroSpriteSpec,
  resolveAssetUrl?: (key: string) => string | null,
): Promise<LoadedArt> {
  const get = (key: string | null) => (key && resolveAssetUrl ? loadImage(resolveAssetUrl(key)) : Promise.resolve(null))
  const [
    sky,
    parallax,
    flight,
    atlas,
    gameIcon,
    heroPortrait,
    heroAnim,
    dais,
    seal,
    medal,
    plate,
    banner,
    crown,
    cloud0,
    cloud1,
    cloud2,
    bird,
  ] = await Promise.all([
    get(realm.skyKey),
    get(realm.parallaxKey),
    get(realm.flightKey),
    get(realm.atlasKey),
    get(realm.gameIconKey),
    get(hero.portraitKey),
    get(hero.animKey),
    get('icons/dais'),
    get('icons/seal'),
    get('icons/medal'),
    get('icons/plate'),
    get('icons/banner'),
    get('icons/crown'),
    get('icons/cloud0'),
    get('icons/cloud1'),
    get('icons/cloud2'),
    get('icons/bird'),
  ])
  return {
    sky,
    parallax,
    flight,
    atlas,
    gameIcon,
    heroPortrait,
    heroAnim,
    dais,
    seal,
    medal,
    plate,
    banner,
    crown,
    clouds: [cloud0, cloud1, cloud2],
    bird,
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

async function recordWithMime(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  mimeType: string,
  ext: 'mp4' | 'webm',
  input: MomentInput,
  payload: SharePayload,
  realm: RealmVisualSpec,
  hero: HeroSpriteSpec,
  copy: MomentCopy,
  assets: LoadedArt,
  options?: ExportOptions,
): Promise<{ asset: ClipAsset } | { cancelled: true } | { error: string }> {
  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let rafId = 0
  let intervalId: ReturnType<typeof setInterval> | null = null
  let stopTimer: ReturnType<typeof setTimeout> | null = null
  const signal = options?.signal

  const cleanup = () => {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
    if (intervalId !== null) clearInterval(intervalId)
    if (stopTimer !== null) clearTimeout(stopTimer)
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop()
        } catch {
          // Ignore track stop errors.
        }
      }
    }
  }

  try {
    if (signal?.aborted) return { cancelled: true }
    drawMomentFrame(
      ctx,
      sampleClipFrame(0, payload.score, hero, Boolean(input.reduced)),
      payload,
      realm,
      hero,
      copy,
      assets,
      Boolean(input.reduced),
    )

    stream = canvas.captureStream(CLIP_FPS)
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3_500_000,
    })

    const chunks: Blob[] = []
    let recorderError: string | null = null
    let finished = false
    let framesRendered = 1

    const stopped = new Promise<void>((resolve) => {
      if (!recorder) {
        resolve()
        return
      }
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data)
      }
      recorder.onerror = () => {
        recorderError = `MediaRecorder error for ${mimeType}`
        resolve()
      }
      recorder.onstop = () => resolve()
    })

    // Set by the frame loop below. Cancel has to end that loop: only marking it finished here left it
    // waiting forever, with the screen stuck on "Recording" and Share switched off.
    let endLoop: (() => void) | null = null
    const onAbort = () => {
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop()
      } catch {
        // Ignore stop errors during abort.
      }
      endLoop?.()
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    recorder.start(250)
    const startMs = performance.now()
    let lastDrawMs = startMs
    const minIntervalMs = 1000 / CLIP_FPS - 4

    await new Promise<void>((resolveLoop) => {
      const finishLoop = () => {
        if (finished) return
        finished = true
        if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
        if (intervalId !== null) clearInterval(intervalId)
        if (!signal?.aborted) {
          drawMomentFrame(
            ctx,
            sampleClipFrame(CLIP_DURATION_MS, payload.score, hero, Boolean(input.reduced)),
            payload,
            realm,
            hero,
            copy,
            assets,
            Boolean(input.reduced),
          )
          framesRendered++
          options?.onProgress?.({ ratio: 1, elapsedMs: CLIP_DURATION_MS, totalMs: CLIP_DURATION_MS })
        }
        stopTimer = setTimeout(() => {
          resolveLoop()
        }, 60)
      }
      endLoop = finishLoop

      const tick = () => {
        if (finished) return
        if (signal?.aborted) {
          finishLoop()
          return
        }
        const now = performance.now()
        const elapsed = now - startMs
        if (elapsed >= CLIP_DURATION_MS) {
          finishLoop()
          return
        }
        if (now - lastDrawMs >= minIntervalMs) {
          lastDrawMs = now
          drawMomentFrame(
            ctx,
            sampleClipFrame(elapsed, payload.score, hero, Boolean(input.reduced)),
            payload,
            realm,
            hero,
            copy,
            assets,
            Boolean(input.reduced),
          )
          framesRendered++
          options?.onProgress?.({
            ratio: Math.min(0.99, elapsed / CLIP_DURATION_MS),
            elapsedMs: elapsed,
            totalMs: CLIP_DURATION_MS,
          })
        }
      }

      const rafLoop = () => {
        if (finished) return
        tick()
        if (!finished && typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(rafLoop)
        }
      }

      intervalId = setInterval(tick, 33)
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(rafLoop)
      }
    })

    signal?.removeEventListener('abort', onAbort)
    if (signal?.aborted) {
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          // Ignore.
        }
      }
      await stopped
      cleanup()
      return { cancelled: true }
    }

    if (recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch (e) {
        cleanup()
        return { error: String(e) }
      }
    }
    await stopped
    const actualMime = recorder.mimeType || mimeType
    cleanup()

    if (recorderError) return { error: recorderError }
    const { blob, ms } = await finalizeMoment(new Blob(chunks, { type: actualMime }))
    if (signal?.aborted) return { cancelled: true }
    if (!blob.size) return { error: 'Recorded blob was empty' }

    const url = URL.createObjectURL(blob)
    return {
      asset: {
        kind: 'video',
        blob,
        url,
        mimeType: actualMime,
        baseMimeType: baseMime(actualMime),
        ext,
        filename: clipFilename(input, ext),
        durationMs: ms ?? CLIP_DURATION_MS,
        width: CLIP_WIDTH,
        height: CLIP_HEIGHT,
        bytes: blob.size,
        framesRendered,
      },
    }
  } catch (e) {
    cleanup()
    if (signal?.aborted) return { cancelled: true }
    return { error: String(e) }
  }
}

// Short descriptions printed only beneath realm names on the exported card.
const realmSubtitles = {
  bs: ['Visoke livade', 'Vrtovi proljeća', 'Grad satova', 'Zmajska ostrva', 'Zimsko more', 'Kraljevstvo plime'],
  hr: ['Visoke livade', 'Proljetni vrtovi', 'Grad satova', 'Zmajski otoci', 'Zimsko more', 'Kraljevstvo plime'],
  sr: ['Високе ливаде', 'Пролећни вртови', 'Град сатова', 'Змајска острва', 'Зимско море', 'Краљевство плиме'],
}

export async function exportClip(input: MomentInput, options?: ExportOptions): Promise<ExportResult> {
  if (options?.signal?.aborted) {
    return { ok: false, reason: 'cancelled', message: 'Clip export cancelled.' }
  }
  if (typeof document === 'undefined') {
    return { ok: false, reason: 'failed', message: 'Browser canvas is unavailable.' }
  }
  const payload = buildSharePayload(input)
  const scene = resolveRealmVisual(input.world, input.game)
  const tag = input.locale === 'en' ? scene.tag : realmSubtitles[input.locale]?.[scene.index]
  const realm = tag ? { ...scene, tag } : scene
  const hero = resolveHeroSprite(input.hero)
  const copy = getMomentCopy(input.locale)

  try {
    if (typeof document.fonts?.ready !== 'undefined') {
      await document.fonts.ready.catch(() => {})
    }
    const assets = await loadMomentArt(realm, hero, options?.resolveAssetUrl)
    if (options?.signal?.aborted) {
      return { ok: false, reason: 'cancelled', message: 'Clip export cancelled.' }
    }

    // A still needs the portrait even if a codec fails late. Let the player
    // retry a dropped download instead of saving an empty hero platform.
    if (!assets.heroPortrait) return { ok: false, reason: 'failed', message: 'Portrait unavailable.' }
    const canvas = document.createElement('canvas')
    canvas.width = CLIP_WIDTH
    canvas.height = CLIP_HEIGHT
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) {
      return { ok: false, reason: 'failed', message: 'Could not initialize 2D canvas context.' }
    }

    const hasCapture = typeof canvas.captureStream === 'function'
    const candidates = hasCapture ? listSupportedMimeTypes(options?.preferredMime) : []

    for (const candidate of candidates) {
      const result = await recordWithMime(
        canvas,
        ctx,
        candidate.mimeType,
        candidate.ext,
        input,
        payload,
        realm,
        hero,
        copy,
        assets,
        options,
      )
      if ('cancelled' in result) {
        return { ok: false, reason: 'cancelled', message: 'Clip export cancelled.' }
      }
      if ('asset' in result) {
        return { ok: true, asset: result.asset, fallbackUsed: false }
      }
    }

    // Codec unavailable or all recorder attempts failed: crisp 720x1280 PNG fallback card.
    drawMomentFrame(
      ctx,
      sampleClipFrame(4200, payload.score, hero, true),
      payload,
      realm,
      hero,
      copy,
      assets,
      true,
    )
    const png = await canvasToPngBlob(canvas)
    if (!png || !png.size) {
      return { ok: false, reason: 'codec-unavailable', message: 'Video codec unavailable and PNG fallback failed.' }
    }
    const url = URL.createObjectURL(png)
    return {
      ok: true,
      fallbackUsed: true,
      asset: {
        kind: 'image',
        blob: png,
        url,
        mimeType: 'image/png',
        baseMimeType: 'image/png',
        ext: 'png',
        filename: clipFilename(input, 'png'),
        durationMs: 0,
        width: CLIP_WIDTH,
        height: CLIP_HEIGHT,
        bytes: png.size,
        framesRendered: 1,
      },
    }
  } catch (e) {
    return { ok: false, reason: 'failed', message: e instanceof Error ? e.message : String(e) }
  }
}

export async function copyShareLink(text: string): Promise<boolean> {
  const value = String(text ?? '')
  if (!value) return false
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall through to execCommand fallback.
  }
  if (typeof document === 'undefined') return false
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function downloadClipAsset(asset: ClipAsset): boolean {
  if (typeof document === 'undefined' || !asset?.url) return false
  try {
    const a = document.createElement('a')
    a.href = asset.url
    a.download = asset.filename
    a.rel = 'noopener'
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    return true
  } catch {
    return false
  }
}

export function revokeClipAsset(asset: ClipAsset | null | undefined): void {
  if (!asset?.url || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return
  if (!asset.url.startsWith('blob:')) return
  try {
    URL.revokeObjectURL(asset.url)
  } catch {
    // Ignore revoke errors.
  }
}

export async function shareMomentWeb(input: MomentInput, asset?: ClipAsset): Promise<ShareOutcome> {
  const payload = buildSharePayload(input)
  const shareUrl = payload.url || undefined
  const textWithoutUrl = payload.url
    ? payload.text
        .split('\n')
        .filter((line) => line !== payload.url)
        .join('\n')
    : payload.text

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    if (asset?.blob && typeof File !== 'undefined' && typeof navigator.canShare === 'function') {
      const file = new File([asset.blob], asset.filename, { type: asset.baseMimeType })
      const withFile: ShareData = {
        files: [file],
        title: payload.title,
        text: payload.text,
        url: shareUrl,
      }
      let canSendFile = false
      try {
        canSendFile = navigator.canShare(withFile)
      } catch {
        canSendFile = false
      }
      if (canSendFile) {
        try {
          await navigator.share(withFile)
          return { status: 'shared', detail: 'file' }
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') return { status: 'dismissed' }
        }
      }
      // Try file-only payload if browser rejects url+files combination
      const fileOnly: ShareData = { files: [file], title: payload.title, text: payload.text }
      let canSendFileOnly = false
      try {
        canSendFileOnly = navigator.canShare(fileOnly)
      } catch {
        canSendFileOnly = false
      }
      if (canSendFileOnly) {
        try {
          await navigator.share(fileOnly)
          return { status: 'shared', detail: 'file' }
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') return { status: 'dismissed' }
        }
      }
    }

    try {
      await navigator.share({
        title: payload.title,
        text: textWithoutUrl,
        url: shareUrl,
      })
      return { status: 'shared', detail: 'link' }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return { status: 'dismissed' }
    }
  }

  if (asset) {
    const saved = downloadClipAsset(asset)
    const copied = await copyShareLink(payload.text)
    if (saved && copied) return { status: 'downloaded', detail: 'copied' }
    if (saved) return { status: 'downloaded' }
    if (copied) return { status: 'copied' }
  } else {
    const copied = await copyShareLink(payload.text)
    if (copied) return { status: 'copied' }
  }

  return { status: 'unavailable' }
}
