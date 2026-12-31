import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, Share, Text, View } from 'react-native'
import { Asset } from 'expo-asset'
import { LinearGradient } from 'expo-linear-gradient'
import type { GameId, Locale, Mode } from '../packages/game-core/common'
import { art } from './art'
import { scoreInvitation } from './challengeCopy.ts'
import { Back, navy } from './Chrome'
import {
  buildSharePayload,
  copyShareLink,
  downloadClipAsset,
  exportClip,
  getClipCapabilities,
  getMomentCopy,
  resolveHeroSprite,
  resolveRealmVisual,
  revokeClipAsset,
  shareMomentWeb,
  type ClipAsset,
  type MomentInput,
} from './clip'
import { Frame, useTimeline } from './Motion'
import { SkyWorld } from './Realms'
import { CTA, Pic, T, Tap, center, fill, gold, ink, mint, row, spread, useScreen, white } from './ui'

export type MomentProps = {
  day?: string
  title: string
  game: GameId
  score: number
  mode: Mode
  href: string
  world: number
  hero: string
  /** The language of the round: the card and the message that is shared are written in it. */
  locale: Locale
  /** The player's own language, for the controls and what they say. Defaults to the round's language. */
  ui?: Locale
  exit: () => void
}

function resolveAssetUrl(key: string): string | null {
  const mod = art[key]
  if (!mod) return null
  if (typeof mod === 'string') return mod
  if (typeof mod === 'object' && 'uri' in (mod as Record<string, unknown>)) {
    return String((mod as { uri: string }).uri)
  }
  try {
    return Asset.fromModule(mod).uri
  } catch {
    return null
  }
}

export function Moment({ title, game, score, mode, href, world, hero, locale, ui, day, exit }: MomentProps) {
  const { w, h, reduced, calm, large } = useScreen()
  const isWeb = Platform.OS === 'web'
  const compact = h < 760
  const narrow = w < (large ? 405 : 355)
  const copy = useMemo(() => getMomentCopy(locale), [locale])
  const chrome = useMemo(() => getMomentCopy(ui ?? locale), [ui, locale])
  const heroSpec = useMemo(() => resolveHeroSprite(hero), [hero])
  const realm = useMemo(() => resolveRealmVisual(world, game), [world, game])

  const input = useMemo<MomentInput>(
    () => ({ title, game, score, mode, href, world, hero, locale, day, reduced: reduced || calm }),
    [title, game, score, mode, href, world, hero, locale, day, reduced, calm],
  )
  const payload = useMemo(() => buildSharePayload(input), [input])
  const capabilities = useMemo(() => getClipCapabilities(), [])

  const [asset, setAsset] = useState<ClipAsset | null>(null)
  const [recording, setRecording] = useState(false)
  const [progress, setProgress] = useState(0)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<string>('')
  const [slot, setSlot] = useState({ width: Math.max(240, w - 28), height: Math.max(360, h - (compact ? 196 : 230)) })

  const abortRef = useRef<AbortController | null>(null)
  const assetRef = useRef<ClipAsset | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sharingRef = useRef(false)
  const shareEpoch = useRef(0)

  useEffect(() => {
    return () => {
      shareEpoch.current++
      abortRef.current?.abort()
      abortRef.current = null
      revokeClipAsset(assetRef.current)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  // Clear previously rendered clip if the input payload changes.
  useEffect(() => {
    shareEpoch.current++
    abortRef.current?.abort()
    abortRef.current = null
    setRecording(false)
    setProgress(0)
    if (assetRef.current) {
      revokeClipAsset(assetRef.current)
      assetRef.current = null
      setAsset(null)
    }
    setStatus('')
    setCopied(false)
  }, [title, game, score, mode, href, world, hero, locale, day, reduced, calm])

  useEffect(() => {
    if (Platform.OS === 'ios' && status.trim()) AccessibilityInfo.announceForAccessibility(status)
  }, [status])

  const animReady = !reduced && !calm && Boolean(art[heroSpec.animKey])
  const timeline = useTimeline(heroSpec.durationMs, animReady, true, heroSpec.fps)
  const heroFrame = animReady ? Math.min(heroSpec.frames - 1, Math.floor(timeline * heroSpec.frames)) : 0
  const portraitKey = art[heroSpec.portraitKey] ? heroSpec.portraitKey : 'wardrobe/knight-0'

  const maxCardW = Math.max(210, Math.min(slot.width, slot.height * (9 / 16)))
  const cardW = Math.round(maxCardW)
  const cardH = Math.round(Math.min(slot.height, cardW * (16 / 9)))
  const tight = cardH < 490 || (compact && large)

  // The daily date can occupy its own line. Measure the remaining space so
  // tall hats and halos clear both the realm name and the shield below.
  const [stageH, setStageH] = useState(0)
  const stageW = Math.min(cardW, stageH ? Math.max(0, (stageH - 6) / 0.82) : cardW)
  const daisW = Math.round(stageW * 0.78)
  const daisH = Math.round(daisW * (592 / 1024))
  const heroSize = Math.round(Math.min(stageW * 0.62, cardH * 0.34))
  const sideSize = Math.round(stageW * 0.19)
  const sealSize = Math.round(Math.min(cardW * 0.36, cardH * 0.205))
  const plateW = Math.round(cardW * 0.9)
  const plateH = Math.round(plateW * (240 / 1024))

  const modePill = payload.day ? `${payload.modeLabel} · ${payload.day}` : payload.modeLabel
  const scoreFont = Math.max(24, Math.min(tight ? 34 : 44, Math.round(sealSize * 0.37)))
  const titleSize = Math.max(18, Math.min(payload.gameTitle.length > 15 ? 21 : 25, Math.round(cardW * 0.08)))
  const bannerSize = Math.round(plateH * 0.44)
  const platePad = Math.round(plateW * 0.105)
  const calloutAvailW = Math.max(80, plateW - platePad * 2 - bannerSize - 8)
  const calloutFitted = Math.floor((calloutAvailW / Math.max(10, payload.callout.length)) * 1.78)
  const calloutStyleSize = Math.max(15, Math.min(16, calloutFitted))
  const callout = calloutFitted < 15
    ? scoreInvitation(locale, payload.score)
    : payload.callout
  const stackedHeader = cardW < 246 || (payload.day && cardW < 324)
  // One sentence for a screen reader instead of nine loose fragments and five unnamed diamonds.
  const summary = [
    'Witlands ' + modePill,
    payload.gameTitle + ', ' + payload.realmName,
    payload.score + ' ' + copy.outOf,
    callout,
    copy.spoilerFree,
  ].join('. ')
  const iosMessage = payload.url
    ? payload.text
        .split('\n')
        .filter((line) => line !== payload.url)
        .join('\n')
    : payload.text

  async function onSharePress(media: ClipAsset | null) {
    // One share at a time. A second tap while the sheet is open is refused by the browser,
    // and would otherwise fall through to overwriting the clipboard behind it.
    if (sharingRef.current || abortRef.current) return
    sharingRef.current = true
    try {
      await shareOnce(media, shareEpoch.current)
    } finally {
      sharingRef.current = false
    }
  }

  async function shareOnce(media: ClipAsset | null, epoch: number) {
    if (!isWeb && !media) {
      try {
        const result = await Share.share(
          {
            title: payload.title,
            message: Platform.OS === 'android' ? payload.text : iosMessage,
            url: Platform.OS === 'ios' && payload.url ? payload.url : undefined,
          },
          { dialogTitle: payload.title },
        )
        if (epoch !== shareEpoch.current) return
        if (result.action === Share.dismissedAction) setStatus(chrome.statusDismissed)
        else setStatus(chrome.statusShared)
      } catch {
        if (epoch === shareEpoch.current) setStatus(chrome.statusUnavailable)
      }
      return
    }

    const outcome = await shareMomentWeb(input, media ?? undefined)
    if (epoch !== shareEpoch.current) return
    if (outcome.status === 'shared' || outcome.status === 'opened') setStatus(chrome.statusShared)
    else if (outcome.status === 'dismissed') setStatus(chrome.statusDismissed)
    else if (outcome.status === 'copied') {
      setCopied(true)
      setStatus(chrome.statusCopied)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 2400)
    } else if (outcome.status === 'downloaded') {
      const ext = media?.ext ?? 'mp4'
      setStatus(outcome.detail === 'copied' ? chrome.statusSavedAndCopied(ext) : chrome.statusDownloaded(ext))
    } else {
      if (!isWeb && media && assetRef.current === media) {
        // The OS may have reclaimed a completed cache file. Allow a fresh export.
        revokeClipAsset(media)
        assetRef.current = null
        setAsset(null)
      }
      setStatus(chrome.statusUnavailable)
    }
  }

  async function onClipPress() {
    if (recording || abortRef.current || sharingRef.current) return
    if (asset) {
      if (!isWeb) return onSharePress(asset)
      const ok = downloadClipAsset(asset)
      setStatus(ok ? chrome.statusDownloaded(asset.ext) : chrome.statusFailed)
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setRecording(true)
    setProgress(0)
    setStatus('')

    const result = await exportClip(input, {
      resolveAssetUrl,
      signal: controller.signal,
      onProgress: (p) => {
        if (abortRef.current === controller) setProgress(p.ratio)
      },
    }).catch(() => ({ ok: false, reason: 'failed' } as const))
    // Native encoders can complete after cancellation. Never download or
    // open a system share sheet for an abandoned card.
    if (abortRef.current !== controller || controller.signal.aborted) {
      if (result.ok) revokeClipAsset(result.asset)
      return
    }
    abortRef.current = null
    setRecording(false)

    if (!result.ok) {
      setProgress(0)
      if (result.reason === 'cancelled') setStatus(chrome.statusCancelled)
      else setStatus(chrome.statusFailed)
      return
    }

    if (assetRef.current) revokeClipAsset(assetRef.current)
    assetRef.current = result.asset
    setAsset(result.asset)
    setProgress(1)
    if (!isWeb) return onSharePress(result.asset)
    if (!downloadClipAsset(result.asset)) {
      setStatus(chrome.statusFailed)
      return
    }
    setStatus(result.fallbackUsed ? chrome.statusFallbackCard : chrome.statusDownloaded(result.asset.ext))
  }

  function onCancelClip() {
    if (!abortRef.current) return
    abortRef.current.abort()
    abortRef.current = null
    setRecording(false)
    setProgress(0)
    setStatus(chrome.statusCancelled)
  }

  async function onCopyPress() {
    const ok = await copyShareLink(payload.url || payload.text)
    if (ok) {
      setCopied(true)
      setStatus(chrome.statusCopied)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 2400)
    } else {
      setStatus(chrome.statusUnavailable)
    }
  }

  const mediaLabel = asset?.kind === 'video' ? chrome.shareClip : chrome.shareCard
  // On phones the system file chooser and the challenge link are separate actions.
  const shareLabel = isWeb && asset ? mediaLabel : chrome.shareChallenge
  const clipLabel = asset
    ? isWeb ? chrome.saveFile(asset.ext) : mediaLabel
    : capabilities.canRecordVideo
      ? chrome.makeClip
      : chrome.saveCard
  const pct = Math.min(100, Math.round(progress * 100))

  return (
    <View testID="moment" style={{ flex: 1, backgroundColor: navy }}>
      <View
        style={{
          ...spread,
          height: compact ? 48 : 56,
          paddingHorizontal: 12,
        }}
      >
        <Back testID="moment-exit" onPress={exit}/>
        <View accessibilityRole="header" style={{ flexShrink: 1 }}>
          <T title size={compact ? 19 : 22} color={white} lines={1}>
            {chrome.screenTitle}
          </T>
        </View>
        <View style={{ width: 44 }} />
      </View>

      <View
        style={{ flex: 1, ...center, paddingHorizontal: 14, paddingVertical: compact ? 2 : 6 }}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout
          if (width > 120 && height > 200) {
            setSlot({ width: Math.floor(width), height: Math.floor(height) })
          }
        }}
      >
        <View
          testID="moment-card"
          accessible
          accessibilityRole="image"
          accessibilityLabel={summary}
          style={{
            width: cardW,
            height: cardH,
            borderRadius: 24,
            overflow: 'hidden',
            borderWidth: 2,
            borderColor: '#FFE88E99',
            backgroundColor: ink,
            justifyContent: 'space-between',
          }}
        >
          <SkyWorld world={realm.index} flight={!calm} />
          <LinearGradient
            colors={['#091936B8', '#09193640', '#09193600']}
            locations={[0, 0.55, 1]}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: cardH * 0.28 }}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['#0D203B00', '#0D203BC4', '#0D203BF8']}
            locations={[0, 0.42, 1]}
            style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: cardH * 0.4 }}
            pointerEvents="none"
          />

          {/* Card header */}
          <View style={{ paddingHorizontal: 12, paddingTop: tight ? 8 : 12, gap: tight ? 2 : 5 }}>
            <View style={{ ...spread, flexDirection: stackedHeader ? 'column' : 'row', gap: stackedHeader ? 1 : 6 }}>
              <View style={{ ...row, gap: 4 }}>
                <Pic name="icons/crown" size={tight ? 18 : 22} />
                <T title size={15} color="#FFE580" lines={1} style={{ letterSpacing: 0.4 }}>
                  WITLANDS
                </T>
              </View>
              <View
                style={{
                  backgroundColor: '#101A2BE0',
                  borderWidth: 1.5,
                  borderColor: gold,
                  borderRadius: 12,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  maxWidth: stackedHeader ? cardW - 28 : cardW * 0.56,
                }}
              >
                <T size={15} color={white} lines={1} style={{ fontSize: 15 }}>
                  {modePill}
                </T>
              </View>
            </View>

            <View style={{ alignItems: 'center', marginTop: tight ? 1 : 3 }}>
              <T
                title
                color={white}
                size={titleSize}
                lines={2}
                style={{
                  ...(cardW < 270 && payload.gameTitle.length > 14 ? {fontSize: 16} : {}),
                  textShadowColor: '#163451',
                  textShadowOffset: { width: 0, height: 2 },
                  textShadowRadius: 3,
                }}
              >
                {payload.gameTitle}
              </T>
              <T
                color="#FFE88E"
                size={15}
                lines={1}
                style={{
                  fontSize: 15,
                  textShadowColor: ink,
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 2,
                }}
              >
                {realm.name}
              </T>
            </View>
          </View>

          {/* Center diorama stage with real Blender hero animation */}
          <View style={{ flex: 1, ...center }} onLayout={e => setStageH(Math.floor(e.nativeEvent.layout.height))}>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: cardW * 0.72,
                height: cardW * 0.72,
                borderRadius: cardW * 0.36,
                backgroundColor: '#FFE58014',
              }}
            />
            <View style={{ width: cardW, height: heroSize + Math.round(daisH * 0.42), alignItems: 'center', justifyContent: 'flex-end' }}>
              <View style={{ position: 'absolute', left: Math.round(cardW * 0.025), bottom: Math.round(daisH * 0.78) }}>
                <Frame name={realm.atlasKey} index={realm.landmarkCell} columns={4} rows={2} size={sideSize} ratio={1} />
              </View>
              <View style={{ position: 'absolute', right: Math.round(cardW * 0.035), bottom: Math.round(daisH * 0.84) }}>
                <Pic name={realm.gameIconKey} size={Math.round(sideSize * 0.82)} />
              </View>
              <Pic name="icons/dais" size={daisW} style={{ height: daisH }} />
              <View
                style={{
                  position: 'absolute',
                  bottom: Math.round(daisH * 0.4),
                  width: heroSize,
                  height: heroSize,
                  ...center,
                }}
              >
                {animReady ? (
                  <Frame
                    name={heroSpec.animKey}
                    index={heroFrame}
                    columns={heroSpec.columns}
                    rows={heroSpec.rows}
                    size={heroSize}
                    ratio={1}
                  />
                ) : (
                  <Pic name={portraitKey} size={heroSize} />
                )}
              </View>
            </View>
          </View>

          {/* Score seal + mastery pips + challenge ribbon */}
          <View style={{ alignItems: 'center', paddingBottom: tight ? 7 : 10, gap: tight ? 3 : 6 }}>
            <View testID="moment-score" style={{ ...center, width: sealSize, height: sealSize }}>
              <Pic name="icons/seal" size={sealSize} style={{ position: 'absolute' }} />
              <Pic
                name="icons/medal"
                size={Math.round(sealSize * 0.32)}
                style={{ position: 'absolute', top: -Math.round(sealSize * 0.085) }}
              />
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: Math.round(sealSize * 0.06) }}>
                <T title size={scoreFont} color={gold} style={{ fontSize: scoreFont, lineHeight: Math.round(scoreFont * 1.02) }}>
                  {payload.score}
                </T>
                <T
                  color="#EEF3FA"
                  size={15}
                  style={{ marginTop: -2 }}
                >
                  {copy.outOf}
                </T>
              </View>
            </View>

            <View style={{ ...row, gap: 6 }}>
              {[0, 1, 2, 3, 4].map((i) => {
                const lit = i < payload.pips
                return (
                  <View
                    key={i}
                    style={{
                      width: tight ? 10 : 12,
                      height: tight ? 10 : 12,
                      transform: [{ rotate: '45deg' }],
                      backgroundColor: lit ? gold : '#EEF3FA33',
                      borderWidth: 1.5,
                      borderColor: lit ? '#FFE88E' : '#EEF3FA66',
                    }}
                  />
                )
              })}
            </View>

            <View style={{ ...center, width: plateW, height: plateH }}>
              <Pic name="icons/plate" size={plateW} style={{ position: 'absolute', height: plateH }} fit="stretch" />
              <View style={{ ...row, gap: 5, paddingHorizontal: platePad, maxWidth: plateW }}>
                <Pic name="icons/banner" size={bannerSize} />
                <T
                  title
                  color={white}
                  size={calloutStyleSize}
                  lines={1}
                  style={{
                    flexShrink: 1,
                    fontSize: calloutStyleSize,
                    letterSpacing: -0.25,
                  }}
                >
                  {callout}
                </T>
              </View>
            </View>

            <T
              color="#C9DCF5"
              size={15}
              lines={1}
              style={{ fontSize: 15 }}
            >
              {cardW < 270 || payload.displayHost.length > 18 ? copy.spoilerFree : payload.displayHost + ' · ' + copy.spoilerFree}
            </T>
          </View>
        </View>
      </View>

      {/* Two-tap action dock */}
      <View
        style={{
          backgroundColor: navy,
          borderTopWidth: 1,
          borderTopColor: '#254266',
          paddingHorizontal: 14,
          paddingTop: compact ? 8 : 10,
          paddingBottom: compact ? 10 : 16,
          gap: compact ? 6 : 8,
        }}
      >
        {/* Always mounted: a live region that arrives together with its first words is often not read out. */}
        <View
          testID="moment-status"
          accessibilityLiveRegion="polite"
          style={
            status === ''
              ? { position: 'absolute', width: 1, height: 1, overflow: 'hidden' }
              : {
                  alignSelf: 'center',
                  backgroundColor: '#132E52',
                  borderWidth: 1,
                  borderColor: '#3B6496',
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                  maxWidth: '100%',
                }
          }
        >
          {status !== '' && (
            <T size={15} color={mint} lines={2}>
              {status}
            </T>
          )}
        </View>

        {recording && (
          <View style={{ ...row, gap: 8 }}>
            <View
              testID="moment-progress"
              accessibilityRole="progressbar"
              accessibilityLabel={chrome.makeClip}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              style={{
                flex: 1,
                height: 12,
                borderRadius: 6,
                backgroundColor: '#1D395D',
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: '#4C76AA',
              }}
            >
              <View style={{ width: `${pct}%`, height: '100%', backgroundColor: gold }} />
            </View>
            <T size={15} color={white} style={{ minWidth: 42 }}>
              {pct}%
            </T>
            <Tap
              label={chrome.cancel}
              testID="moment-cancel"
              onPress={onCancelClip}
              face="slate" feedback="back" style={{ ...center, paddingHorizontal: 14 }}
            >
              <T title size={15} color={white}>
                {chrome.cancel}
              </T>
            </Tap>
          </View>
        )}

        <CTA
          label={shareLabel}
          icon={narrow ? undefined : 'icons/banner'}
          size={narrow ? 20 : 24}
          testID="moment-share"
          onPress={() => onSharePress(isWeb ? asset : null)}
          disabled={recording}
        />

        {isWeb || capabilities.canShareFiles ? (
          <View style={{ ...spread, gap: 8 }}>
            <Tap
              label={recording ? chrome.recording(pct) : clipLabel}
              testID="moment-clip"
              onPress={onClipPress}
              disabled={recording}
              face="blue"
              style={{ flex: 1, ...center, minHeight: 48, paddingHorizontal: 8 }}
            >
              <View style={{ ...row, width:'100%', gap: 5 }}>
                {!narrow && <Pic name={asset ? 'icons/medal' : 'icons/play'} size={20} />}
                <T verbatim title size={narrow ? 15 : 16} color={white} lines={2} style={{ flexShrink: 1 }}>
                  {recording ? chrome.recording(pct) : clipLabel}
                </T>
              </View>
            </Tap>

            {isWeb&&<Tap
              label={copied ? chrome.copied : chrome.copyLink}
              testID="moment-copy"
              onPress={onCopyPress}
              face={copied ? 'gold' : 'blue'}
              style={{ flex: 1, ...center, minHeight: 48, paddingHorizontal: 8 }}
            >
              <T verbatim title size={narrow ? 15 : 16} color={copied ? ink : white} lines={2} style={{ flexShrink: 1 }}>
                {copied ? chrome.copied : chrome.copyLink}
              </T>
            </Tap>}
          </View>
        ) : (
          <View style={{ gap: 4, alignItems: 'center' }}>
            <T size={15} color="#BDD5F0" lines={2}>
              {chrome.nativeNote}
            </T>
            {payload.url !== '' && (
              <Text
                selectable
                testID="moment-native-url"
                style={{
                  color: '#FFE88E',
                  fontFamily: 'Onest',
                  fontSize: 15,
                  textAlign: 'center',
                }}
              >
                {payload.url}
              </Text>
            )}
          </View>
        )}
      </View>
    </View>
  )
}
