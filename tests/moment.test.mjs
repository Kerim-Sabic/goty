import test from 'node:test'
import assert from 'node:assert/strict'
import * as nativeClip from '../src/clip.ts'
import * as webClip from '../src/clip.web.ts'
import {collections} from '../packages/game-core/realmWardrobe.ts'

const GAMES = ['nobody', 'lockpick', 'scale', 'touchdown', 'lasso', 'line', 'perfect', 'top']
const MODES = ['daily', 'endless', 'duel', 'war']
const LOCALES = ['en', 'bs', 'hr', 'sr']

test('clip.ts and clip.web.ts keep exact pure-helper parity', () => {
  assert.equal(nativeClip.CLIP_WIDTH, webClip.CLIP_WIDTH)
  assert.equal(nativeClip.CLIP_HEIGHT, webClip.CLIP_HEIGHT)
  assert.equal(nativeClip.CLIP_FPS, webClip.CLIP_FPS)
  assert.equal(nativeClip.CLIP_DURATION_MS, webClip.CLIP_DURATION_MS)
  assert.deepEqual(nativeClip.PREFERRED_VIDEO_MIMES, webClip.PREFERRED_VIDEO_MIMES)
  assert.deepEqual(nativeClip.GAME_ORDER, webClip.GAME_ORDER)

  for (const s of [-5, 0, 1, 34, 35, 42, 55, 75, 88, 90, 100, 150, NaN, Infinity]) {
    assert.equal(nativeClip.clampScore(s), webClip.clampScore(s))
    assert.equal(nativeClip.scorePips(s), webClip.scorePips(s))
  }

  for (const locale of LOCALES) {
    assert.deepEqual(
      {
        screenTitle: nativeClip.getMomentCopy(locale).screenTitle,
        modes: nativeClip.getMomentCopy(locale).modes,
        games: nativeClip.getMomentCopy(locale).games,
        callout: nativeClip.getMomentCopy(locale).beatCallout(84),
      },
      {
        screenTitle: webClip.getMomentCopy(locale).screenTitle,
        modes: webClip.getMomentCopy(locale).modes,
        games: webClip.getMomentCopy(locale).games,
        callout: webClip.getMomentCopy(locale).beatCallout(84),
      },
    )
  }

  for (let i = 0; i < GAMES.length; i++) {
    const game = GAMES[i]
    const mode = MODES[i % MODES.length]
    const locale = LOCALES[i % LOCALES.length]
    const world = i - 1
    const input = {
      title: '',
      game,
      score: 60 + i * 5,
      mode,
      href: `https://witlands.app/play?game=${game}&mode=${mode}&seed=25`,
      world,
      hero: 'wardrobe/knight-0',
      locale,
      day: '2026-12-31',
    }
    assert.deepEqual(nativeClip.resolveRealmVisual(world, game), webClip.resolveRealmVisual(world, game))
    assert.deepEqual(nativeClip.buildSharePayload(input), webClip.buildSharePayload(input))
    assert.equal(nativeClip.clipFilename(input, 'mp4'), webClip.clipFilename(input, 'mp4'))
  }

  for (const t of [0, 300, 750, 1500, 2200, 2800, 3500, 4600, 5000]) {
    const hero = nativeClip.resolveHeroSprite('wardrobe/knight-0')
    assert.deepEqual(
      nativeClip.sampleClipFrame(t, 92, hero, false),
      webClip.sampleClipFrame(t, 92, hero, false),
    )
    assert.deepEqual(
      nativeClip.sampleClipFrame(t, 92, hero, true),
      webClip.sampleClipFrame(t, 92, hero, true),
    )
  }
})

test('the invitation waits for the score, with two seconds to read the settled card', () => {
  for (const api of [webClip, nativeClip]) {
    const hero = api.resolveHeroSprite('wardrobe/knight-0')
    let opacity = 0
    for (let i = 0; i < 150; i++) {
      const frame = api.sampleClipFrame(i * 1000 / 30, 100, hero, false)
      assert.ok(frame.calloutAlpha >= opacity)
      opacity = frame.calloutAlpha
      if (i <= 72) assert.equal(opacity, 0)
      else assert.equal(frame.scoreShown, 100)
      if (i >= 90) assert.equal(opacity, 1)
      assert.equal(api.sampleClipFrame(i * 1000 / 30, 100, hero, true).calloutAlpha, 1)
    }
  }
})

test('share payload is strictly spoiler-free and sanitizes unsafe URLs', () => {
  const secretInput = {
    title: 'To Scale\nSecretAnswer: 30cm',
    game: 'scale',
    score: 94.6,
    mode: 'daily',
    href: 'https://witlands.app/c?game=scale&mode=daily&day=2026-12-31',
    world: 1,
    hero: 'wardrobe/mage-2',
    locale: 'en',
    day: '2026-12-31',
    // Extra properties that could carry answers must never leak into output
    prompt: 'Name a bird that cannot fly',
    answer: 'Cassowary',
    moves: [{ guess: 30 }],
  }
  const p = nativeClip.buildSharePayload(secretInput)
  assert.equal(p.score, 95)
  assert.equal(p.pips, 5)
  assert.equal(p.realmName, 'Petalreach')
  assert.equal(p.displayHost, 'witlands.app')
  assert.ok(p.text.includes('2026-12-31'))
  assert.ok(p.text.includes('95/100'))
  assert.ok(p.text.includes('◆◆◆◆◆'))
  assert.ok(p.text.includes('Beat 95 in browser'))
  assert.ok(p.text.includes(secretInput.href))
  assert.ok(!p.text.includes('Cassowary'))
  assert.ok(!p.text.includes('bird that cannot fly'))
  assert.ok(!p.text.includes('\r'))

  for (const badHref of ['javascript:alert(1)', 'data:text/html,<script>', 'vbscript:msgbox(1)', '//evil.example/x']) {
    assert.equal(nativeClip.sanitizeHref(badHref), '')
    assert.equal(webClip.sanitizeHref(badHref), '')
    const badPayload = nativeClip.buildSharePayload({
      title: 'Perfect',
      game: 'perfect',
      score: 77,
      mode: 'duel',
      href: badHref,
      world: 3,
      hero: 'divine/mage',
      locale: 'en',
    })
    assert.equal(badPayload.url, '')
    assert.ok(!badPayload.text.includes('javascript:'))
    assert.ok(!badPayload.text.includes('data:'))
  }
  assert.equal(nativeClip.sanitizeHref('/play?game=perfect'), '/play?game=perfect')
  assert.equal(nativeClip.displayHost('/play?game=perfect'), 'witlands.app')
})

test('hero sprite resolution covers all 16 wardrobe, 4 divine, 2 realm heroes, and fallback', () => {
  for (const cls of ['knight', 'mage', 'rogue', 'barbarian']) {
    for (let v = 0; v < 4; v++) {
      const key = `wardrobe/${cls}-${v}`
      const spec = nativeClip.resolveHeroSprite(key)
      assert.equal(spec.portraitKey, key)
      assert.equal(spec.animKey, `${key}-cheer`)
      assert.equal(spec.columns, 4)
      assert.equal(spec.rows, 3)
      assert.equal(spec.frames, 12)
      assert.deepEqual(spec, webClip.resolveHeroSprite(key))
    }

    const dKey = `divine/${cls}`
    const dSpec = nativeClip.resolveHeroSprite(dKey)
    assert.equal(dSpec.portraitKey, dKey)
    assert.equal(dSpec.animKey, `${dKey}-loop`)
    assert.equal(dSpec.columns, 4)
    assert.equal(dSpec.rows, 4)
    assert.equal(dSpec.frames, 16)
    assert.deepEqual(dSpec, webClip.resolveHeroSprite(dKey))
  }

  for (const cls of ['knight', 'mage']) {
    const rKey = `realm/heroes/${cls}`
    const rSpec = nativeClip.resolveHeroSprite(rKey)
    assert.equal(rSpec.portraitKey, rKey)
    assert.equal(rSpec.animKey, `${rKey}-cheer`)
    assert.equal(rSpec.columns, 4)
    assert.equal(rSpec.rows, 3)
    assert.equal(rSpec.frames, 12)
  }

  for (const {looks} of collections) for (const {art:name,index} of looks) {
    const spec=nativeClip.resolveHeroSprite(name)
    assert.deepEqual(spec,webClip.resolveHeroSprite(name))
    if (index>=4) {
      assert.equal(spec.heroKey,'wardrobe/knight-0',name)
      continue
    }
    assert.equal(spec.portraitKey,name)
    assert.equal(spec.animKey,name+'-cheer')
    assert.equal(spec.columns*spec.rows,12)
    assert.equal(spec.durationMs,1670)
    assert.equal(Math.round(spec.durationMs/1000*spec.fps),12)
  }
  for (const unknown of ['', 'petalreach/4', 'petalreach/7', 'unknown/hero', 'wardrobe/knight-9', '../etc/passwd']) {
    const fb = nativeClip.resolveHeroSprite(unknown)
    assert.equal(fb.heroKey, 'wardrobe/knight-0')
    assert.equal(fb.animKey, 'wardrobe/knight-0-cheer')
  }
})

test('realm visuals match Realms.tsx indices and pages', () => {
  const expected = [
    [0, 'cloudbreak', 0, null, null, null, false],
    [1, 'petalreach', 6, 'realm/sky/petalreach', 'realm/flight/petalreach', null, false],
    [2, 'meridian', 7, 'realm/sky/meridian', 'realm/flight/meridian', 'realm/parallax/meridian', true],
    [3, 'emberfall', 3, 'realm/sky/emberfall', 'realm/flight/emberfall', null, false],
    [4, 'frostveil', 4, 'realm/sky/frostveil', 'realm/flight/frostveil', null, false],
    [5, 'sunken-crown', 5, 'realm/sky/sunken-crown', 'realm/flight/sunken-crown', null, true],
  ]
  for (const [idx, key, page, sky, flight, parallax, right] of expected) {
    const r = nativeClip.resolveRealmVisual(idx, 'perfect')
    assert.equal(r.index, idx)
    assert.equal(r.key, key)
    assert.equal(r.page, page)
    assert.equal(r.skyKey, sky)
    assert.equal(r.flightKey, flight)
    assert.equal(r.parallaxKey, parallax)
    assert.equal(r.flightRight, right)
    assert.equal(r.atlasKey, `realm/atlas/256-${page}`)
    assert.equal(r.landmarkCell, 6)
    assert.equal(r.gameIconKey, 'games/stopwatch')
  }
  assert.equal(nativeClip.resolveRealmVisual(-1, 'nobody').key, 'sunken-crown')
  assert.equal(nativeClip.resolveRealmVisual(6, 'nobody').key, 'cloudbreak')
})

test('5-second clip timeline animates monotonically and honors reduced motion', () => {
  const hero = nativeClip.resolveHeroSprite('divine/mage')
  const frames = []
  for (let t = 0; t <= 5000; t += 100) {
    frames.push(nativeClip.sampleClipFrame(t, 88, hero, false))
  }
  assert.equal(frames[0].scoreShown, 0)
  assert.equal(frames.at(-1).scoreShown, 88)
  assert.equal(frames.at(-1).pipsLit, 4)
  assert.equal(frames.at(-1).calloutAlpha, 1)
  assert.equal(nativeClip.sampleClipFrame(4500, 88, hero, false).calloutAlpha, 1)

  // Score tally is monotonically non-decreasing
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i].scoreShown >= frames[i - 1].scoreShown)
    assert.ok(frames[i].heroFrame >= 0 && frames[i].heroFrame < hero.frames)
  }
  // Distinct hero sprite frames play through the 5s clip
  assert.equal(new Set(frames.map((f) => f.heroFrame)).size, hero.frames)

  // Shimmer active mid-clip
  assert.ok(nativeClip.sampleClipFrame(2800, 88, hero, false).shimmerX > 0)
  assert.equal(nativeClip.sampleClipFrame(100, 88, hero, false).shimmerX, -1)

  // Reduced motion holds static hero pose and full final score immediately
  for (const t of [0, 500, 2500, 5000]) {
    const rm = nativeClip.sampleClipFrame(t, 88, hero, true)
    assert.equal(rm.heroFrame, 0)
    assert.equal(rm.heroScale, 1)
    assert.equal(rm.heroRise, 0)
    assert.equal(rm.daisRise, 0)
    assert.equal(rm.scoreShown, 88)
    assert.equal(rm.pipsLit, 4)
    assert.equal(rm.calloutAlpha, 1)
    assert.equal(rm.flyerX, 0)
    assert.equal(rm.parallaxY, 0)
    assert.equal(rm.shimmerX, -1)
  }
})

test('MIME selection priority, native fallback contract, and safe filenames', async () => {
  const mp4Pick = nativeClip.selectClipMimeType((m) => m.includes('avc1') || m.includes('webm'))
  assert.equal(mp4Pick?.ext, 'mp4')
  assert.equal(mp4Pick?.mimeType, 'video/mp4;codecs=avc1.42E01E')

  const webmPick = nativeClip.selectClipMimeType((m) => m.startsWith('video/webm;codecs=vp9'))
  assert.equal(webmPick?.ext, 'webm')
  assert.equal(webmPick?.mimeType, 'video/webm;codecs=vp9')

  const overridePick = nativeClip.selectClipMimeType(
    (m) => m === 'video/webm;codecs=vp8' || m.startsWith('video/mp4'),
    'video/webm;codecs=vp8',
  )
  assert.equal(overridePick?.ext, 'webm')
  assert.equal(overridePick?.mimeType, 'video/webm;codecs=vp8')

  assert.equal(nativeClip.selectClipMimeType(() => false), null)
  assert.equal(nativeClip.selectClipMimeType(undefined), null)
  assert.equal(nativeClip.selectClipMimeType(() => { throw new Error('boom') }), null)

  const nativeCaps = nativeClip.getClipCapabilities()
  assert.equal(nativeCaps.canRecordVideo, false)
  assert.equal(nativeCaps.canShareNative, true)
  const nativeRes = await nativeClip.exportClip({
    title: 'To Scale',
    game: 'scale',
    score: 92,
    mode: 'daily',
    href: 'https://witlands.app/c?game=scale',
    world: 1,
    hero: 'wardrobe/knight-0',
    locale: 'en',
  })
  assert.equal(nativeRes.ok, false)
  if (!nativeRes.ok) assert.equal(nativeRes.reason, 'codec-unavailable')

  const srName = nativeClip.clipFilename(
    {
      title: 'Савршено · Ђаво!',
      game: 'perfect',
      score: 101.4,
      mode: 'daily',
      href: 'https://witlands.app',
      world: 3,
      hero: 'divine/mage',
      locale: 'sr',
      day: '2026-12-31',
    },
    'mp4',
  )
  assert.equal(srName, 'witlands-daily-perfect-2026-12-31-100.mp4')
  assert.match(srName, /^[a-z0-9-]+\.(mp4|webm|png)$/)
})

test('a perfect score invites a tie in every language without changing lower targets', () => {
  const compact = {en:'Match 100', bs:'Osvoji 100', hr:'Osvoji 100', sr:'Освоји 100'}
  const below = {en:'Beat 99', bs:'Nadmaši 99', hr:'Nadmaši 99', sr:'Надмаши 99'}
  for (const locale of LOCALES) for (const score of [99, 100, 145]) {
    const expected = (score < 100 ? below : compact)[locale]
    for (const api of [webClip, nativeClip]) for (const game of GAMES) {
      const scene = {locale, game, score, title:'', mode:'daily', day:'2026-12-31', world:0, hero:'', href:'https://example.org/play?game='+game}
      const payload = api.buildSharePayload(scene)
      assert.equal(payload.score, Math.min(score, 100))
      assert.ok(payload.callout.startsWith(expected+' '), payload.callout)
      assert.ok(payload.text.split('\n').includes(payload.callout))
      const native = nativeClip.buildSharePayload({...scene, href:'witlands://play?game='+game})
      assert.equal(native.callout, expected)
      assert.equal(native.text.split('\n').filter(l=>l===expected).length, 1)
    }
  }
})
