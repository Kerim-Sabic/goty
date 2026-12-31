// Data-only scene. Both native renderers consume the same timeline, with no access
// to answers, moves, the screen contents, player names or challenge URLs.
import {
  CLIP_WIDTH, CLIP_HEIGHT, CLIP_DURATION_MS, CLIP_FPS, buildSharePayload, getMomentCopy,
  resolveHeroSprite, resolveRealmVisual, sampleClipFrame, clipFilename,
  type ClipCapabilities, type ExportOptions, type ExportResult, type MomentInput,
} from './clip.ts'

import { groundSpots, type Contact } from './clipGround.ts'
import { scoreInvitation } from './challengeCopy.ts'

export const frameCount = CLIP_FPS * CLIP_DURATION_MS / 1000
type Layer =
  | { kind: 'art'; key: string; x: number; y: number; w: number; h: number; cell: number; cols: number; rows: number; alpha: number; contacts?: Contact[] }
  | { kind: 'label'; text: string; x: number; y: number; size: number; width: number; color: string; alpha: number }
  | { kind: 'wash'; y: number; h: number; top: string; bottom: string }

export function makeScene(input: MomentInput) {
  const { game, reduced, locale } = input
  const hero = resolveHeroSprite(input.hero)
  const realm = resolveRealmVisual(input.world, game)
  const copy = getMomentCopy(locale)
  const { modeLabel, day, score } = buildSharePayload(input)
  const challenge = scoreInvitation(locale, score, 'question')
  const keys = new Set<string>()
  const compose = (i: number, still: boolean): Layer[] => {
    const s = sampleClipFrame(i * 1000 / CLIP_FPS, score, hero, still)
    const layers: Layer[] = []
    // Centres in output pixels. Frame selection precedes aspect-fit.
    const art = (key: string, x: number, y: number, w: number, h = w, cell = 0, cols = 1, rows = 1, alpha = 1, contacts?: Contact[]) => {
      keys.add(key)
      layers.push({ kind: 'art', key, x, y, w, h, cell, cols, rows, alpha, contacts })
    }
    const label = (text: string, y: number, size: number, width = 620, color = '#FFFFFF', alpha = 1, x = 360) =>
      layers.push({ kind: 'label', x, y, text, size, width, color, alpha })
    // Colours in AARRGGBB.
    const wash = (y: number, h: number, top: string, bottom: string) =>
      layers.push({ kind: 'wash', y, h, top, bottom })
    if (realm.skyKey) {
      art(realm.skyKey, 360, 640, 722, 1570)
      if (realm.parallaxKey) art(realm.parallaxKey, 360, 640 + s.parallaxY, 745, 1620)
      if (realm.flightKey) {
        const d = realm.flightRight ? -1 : 1
        art(realm.flightKey, 360 - 177 * d + d * s.flyerX, 306 + s.flyerY, 253, 170)
      }
    } else {
      wash(0, 800, '#FF076BC9', '#FFBEF4FF')
      wash(800, 480, '#FFBEF4FF', '#FF0878AB')
      for (const [n, x, y] of [[0, 44, 257], [2, 701, 342], [1, 32, 642], [0, 688, 740]]) {
        art('icons/cloud' + n, x + s.flyerX / 2, y, 470, 300)
      }
      for (const x of [137, 208, 531]) art('icons/bird', x + s.flyerX, 323 + x % 77 + s.flyerY, 46)
    }
    wash(0, 312, '#EC071833', '#00071833')
    wash(640, 360, '#00071833', '#FF071833')
    wash(1000, 280, '#FF071833', '#FF102F50')
    art('icons/crown', 84, 71, 58)
    label('WITLANDS', 72, 32, 210, '#FFE181', 1, 216)
    label(modeLabel.toUpperCase() + (day ? ' · ' + day : ''), 72, 25, 308, '#FFFFFF', 1, 514)
    label(copy.games[game] ?? 'Witlands', 157, 68)
    label(realm.name, 218, 32, 620, '#FFE181')

    const stage = 665 + s.daisRise
    art(realm.atlasKey, 114, stage - 114 + s.parallaxY / 2, 183, 183, realm.landmarkCell, 4, 2)
    art(realm.gameIconKey, 606, stage - 114 - s.parallaxY / 2, 144)
    art('icons/dais', 360, stage + 44, 550, 320)
    const size = 393 * s.heroScale
    const cy = stage + 57 - s.heroRise * .32 - size / 2
    const contacts = groundSpots(hero.portraitKey, 360, stage + 57, size, s.heroRise)
    art(still ? hero.portraitKey : hero.animKey, 360, cy, size, size,
      still ? 0 : s.heroFrame, still ? 1 : hero.columns, still ? 1 : hero.rows, 1, contacts)
    const pop = s.badgeScale
    art('icons/seal', 360, 918, 246 * pop)
    art('icons/medal', 360, 918 - 108 * pop, 74 * pop)
    label(String(s.scoreShown), 905, 87 * pop, 164 * pop, '#FFCF34')
    label(copy.outOf, 918 + 50 * pop, 25 * pop)
    for (let j = 0; j < 5; j++) {
      label('◆', 1062, 31, 38, j < s.pipsLit ? '#FFCD28' : '#637996', 1, 360 + (j - 2) * 46)
    }
    if (s.calloutAlpha > 0) label(challenge, 1150, 56, 632, '#FFCF34', s.calloutAlpha)
    return layers
  }
  const frames = Array.from({ length: frameCount }, (_, i) => compose(i, !!reduced))
  // Only movie art is required. An optional PNG uses the full portrait instead
  // of enlarging a single cell from the animation sheet.
  const movieKeys = [...keys]
  const card = reduced ? undefined : { key: hero.portraitKey, layers: compose(0, true) }
  return { width: CLIP_WIDTH, height: CLIP_HEIGHT, fps: CLIP_FPS, frames, keys: movieKeys, card }
}

export type ClipBridge = {
  reserve?: (id: string) => boolean
  render: (id: string, json: string) => Promise<{ url: string; bytes: number; frames: number }>
  cancel: (id: string) => void
  share: (url: string) => Promise<'opened' | 'shared' | 'dismissed' | 'unavailable'>
  addListener: (event: 'progress', fn: (event: { id: string; frames: number }) => void) => { remove(): void }
}

export function capabilities(bridge: ClipBridge | null): ClipCapabilities {
  return { canRecordVideo: !!bridge, canShareFiles: !!bridge, canShareNative: true, canShareWeb: false,
    canCopy: false, preferredMime: bridge ? 'video/mp4' : null, preferredExt: bridge ? 'mp4' : null }
}

export function isMomentFile(url: string): boolean {
  return typeof url === 'string' && !url.split('/').includes('..') &&
    /^file:\/\/\/[^?#\\\s]+\/witlands-clips\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.(mp4|png)$/i.test(url)
}

// An unavailable optional portrait must never block a ready video job.
function tryPortrait(load: (key: string) => Promise<string>, key: string, signal?: AbortSignal) {
  return new Promise<string | undefined>(resolve => {
    const settle = (value?: string) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      resolve(value)
    }
    const stop = () => settle()
    const timer = setTimeout(stop, 1000)
    if (signal?.aborted) return stop()
    signal?.addEventListener('abort', stop, { once: true })
    Promise.resolve().then(() => load(key)).then(settle, stop)
  })
}

let serial = 0
export async function encodeMoment(
  bridge: ClipBridge | null, load: (key: string) => Promise<string>,
  input: MomentInput, { signal, onProgress }: ExportOptions = {},
): Promise<ExportResult> {
  const cancelled = { ok: false, reason: 'cancelled', message: 'Cancelled' } as const
  if (signal?.aborted) return cancelled
  if (!bridge) return { ok: false, reason: 'codec-unavailable', message: 'Use the challenge link.' }
  const id = String(++serial)
  let reserved = false
  const cancel = () => {
    reserved = false
    try { bridge.cancel(id) } catch { /* Module stopped. Discard any late result. */ }
  }
  let subscription: { remove(): void } | undefined
  const progress = (ratio: number) => onProgress?.({
    ratio, elapsedMs: Math.round(CLIP_DURATION_MS * ratio), totalMs: CLIP_DURATION_MS,
  })
  try {
    progress(0)
    const { keys, card, ...scene } = makeScene(input)
    const [entries, portrait] = await Promise.all([
      Promise.all(keys.map(async key => [key, await load(key)] as const)),
      card ? tryPortrait(load, card.key, signal) : undefined,
    ])
    const files = Object.fromEntries(entries)
    if (signal?.aborted) return cancelled
    subscription = bridge.addListener('progress', event => {
      if (event.id === id && !signal?.aborted) progress(Math.min(.99, event.frames / frameCount))
    })
    const json = JSON.stringify({ ...scene, files, card: card && portrait ? { ...card, uri: portrait } : undefined })
    if (bridge.reserve) {
      if (!bridge.reserve(id)) throw new Error('Encoder busy')
      reserved = true
    }
    signal?.addEventListener('abort', cancel, { once: true })
    if (signal?.aborted) return cancelled
    const result = await bridge.render(id, json)
    reserved = false
    if (signal?.aborted) return cancelled
    const video = result.url.endsWith('.mp4')
    if (!isMomentFile(result.url) ||
        !Number.isSafeInteger(result.bytes) || result.bytes < 1 || result.frames !== (video ? frameCount : 1)) {
      throw new Error('Incomplete clip')
    }
    const mimeType = video ? 'video/mp4' : 'image/png'
    const ext = video ? 'mp4' : 'png'
    progress(1)
    return { ok: true, fallbackUsed: !video, asset: {
      kind: video ? 'video' : 'image', bytes: result.bytes, url: result.url, mimeType, baseMimeType: mimeType,
      filename: clipFilename(input, ext), ext, width: CLIP_WIDTH, height: CLIP_HEIGHT,
      framesRendered: result.frames, durationMs: video ? CLIP_DURATION_MS : 0,
    } }
  } catch {
    return signal?.aborted ? cancelled : { ok: false, reason: 'failed', message: 'Use the challenge link.' }
  } finally {
    if (reserved) cancel()
    signal?.removeEventListener('abort', cancel)
    subscription?.remove()
  }
}
