import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { GAME_ORDER, getMomentCopy, resolveHeroSprite, buildSharePayload, sanitizeHref, displayHost } from '../src/clip.ts'
import { collections } from '../packages/game-core/realmWardrobe.ts'
import { capabilities, encodeMoment, makeScene } from '../src/nativeMoment.ts'

const input = {
  title: 'SECRET', game: 'nobody', score: 94, mode: 'daily', href: 'witlands://play?game=nobody',
  locale: 'en', day: '2026-12-31', world: 0, hero: 'wardrobe/knight-2', answer: 'SECRET',
}
const registry = readFileSync('src/art.ts', 'utf8')
function asset(key) {
  assert.ok(registry.includes("'" + key + "': require("), key + ' unregistered')
  assert.ok(existsSync('assets/' + key + '.webp'), key + ' missing')
  return 'file:///cache/' + key + '.webp'
}

test('only exact native play links receive the brand label', () => {
  assert.equal(sanitizeHref(input.href), input.href)
  assert.equal(buildSharePayload(input).displayHost, 'Witlands')
  assert.equal(buildSharePayload(input).callout, 'Beat 94')
  assert.equal(displayHost('https://example.org/play?game=nobody'), 'example.org')
  for (const href of ['WITLANDS://play?x', 'witlands://play/path?x', 'witlands://play.evil?x',
    'witlands://play@evil?x', ' witlands://play?x', 'witlands://pl\nay?x', 'witlands://play?',
    'witlands://play?x#y', 'witlands://store?x', 'javascript:alert(1)']) assert.equal(sanitizeHref(href), '')
})

test('all realms, games and locales use real packaged artwork and allowlisted labels', () => {
  for (const locale of ['en','bs','hr','sr']) for (const game of GAME_ORDER) for (let world = 0; world < 6; world++) {
    const scene = makeScene({ ...input, locale, game, world })
    scene.keys.forEach(asset)
    assert.deepEqual([scene.width, scene.height, scene.fps, scene.frames.length], [720,1280,30,150])
    const frame = scene.frames.at(-1)
    assert.ok(frame.some(a => a.text === getMomentCopy(locale).games[game]))
    assert.ok(frame.some(a => a.text === '94'))
    assert.equal(frame.find(a => a.cols === 4 && a.rows === 2).cell, GAME_ORDER.indexOf(game))
  }
  for (const name of ['knight','barbarian','rogue','mage']) {
    for (const key of ['divine/' + name, ...[0,1,2,3].map(n => 'wardrobe/' + name + '-' + n)]) {
      const spec = resolveHeroSprite(key)
      asset(spec.portraitKey)
      asset(spec.animKey)
    }
  }
})

test('every earned outfit supplies a portrait and its own twelve poses to native shares', () => {
  for (const {looks} of collections) for (const look of looks.slice(0, 4)) {
    for (const reduced of [true, false]) {
      const scene = makeScene({ ...input, hero: look.art, reduced })
      const key = reduced ? look.art : look.cheer
      asset(key)
      assert.ok(scene.keys.includes(key))
      const poses = scene.frames.map(frame => frame.find(layer => layer.key === key)?.cell)
      assert.ok(!poses.includes(undefined))
      assert.equal(new Set(poses).size, reduced ? 1 : 12)
    }
  }
})

test('motion, reduced frame hold, tally, and spoiler boundary', () => {
  const { frames } = makeScene({ ...input, href: 'https://example.org/SECRET', hero: 'SECRET' })
  assert.ok(!JSON.stringify(frames).includes('SECRET'))
  assert.equal(new Set(frames.map(f => f.find(a => a.key === 'wardrobe/knight-0-cheer').cell)).size, 12)
  assert.ok(frames[0].some(a => a.text === '0'))
  assert.ok(frames[66].some(a => a.text === '94'))
  const still = makeScene({ ...input, reduced: true })
  for (const f of still.frames) assert.deepEqual(f, still.frames[0])
  assert.ok(still.keys.includes(input.hero))
  assert.ok(still.frames[0].some(a => a.text === '94'))
})

function mock(ext = 'mp4', count = ext === 'mp4' ? 150 : 1) {
  const state = { cancel: id => { state.aborted = id }, addListener(event, listener) {
    assert.equal(event, 'progress')
    state.listener = listener
    return { remove() { state.removed = true } }
  }, async render(id, json) {
    const { files, frames } = JSON.parse(json)
    assert.equal(frames.length, 150)
    assert.equal(files['icons/dais'], asset('icons/dais'))
    state.listener({ id: 'another-job', frames: 128 })
    state.listener({ id, frames: 75 })
    if (state.aborted) throw Error('cancelled')
    return { url: 'file:///cache/witlands-clips/ace.' + ext, bytes: 8192, frames: count }
  } }
  return state
}

test('file metadata, per-job progress and card fallback', async () => {
  for (const ext of ['mp4', 'png']) {
    const bridge = mock(ext)
    const log = []
    const result = await encodeMoment(bridge, asset, input, { onProgress: p => log.push(p.ratio) })
    assert.equal(result.ok, true)
    assert.equal(result.fallbackUsed, ext === 'png')
    assert.equal(result.asset.ext, ext)
    assert.equal(result.asset.durationMs, ext === 'png' ? 0 : 5000)
    assert.equal(result.asset.framesRendered, ext === 'png' ? 1 : 150)
    assert.equal(bridge.removed, true)
    assert.deepEqual(log, [0, .5, 1])
  }
})

test('absent module, broken asset, partial MP4 and cancellation never return success', async () => {
  assert.equal(capabilities(null).canShareFiles, false)
  assert.equal(capabilities(mock()).canRecordVideo, true)
  assert.equal((await encodeMoment(null, asset, input)).reason, 'codec-unavailable')
  assert.equal((await encodeMoment(mock(), () => { throw Error() }, input)).reason, 'failed')
  assert.equal((await encodeMoment(mock('mp4', 149), asset, input)).reason, 'failed')
  const bridge = mock()
  const ac = new AbortController()
  const result = await encodeMoment(bridge, asset, input, {
    signal: ac.signal, onProgress: p => { if (p.ratio === .5) ac.abort() },
  })
  assert.equal(result.reason, 'cancelled')
  assert.ok(bridge.aborted && bridge.removed)
  assert.equal((await encodeMoment(null, asset, input, { signal: ac.signal })).reason, 'cancelled')
})
