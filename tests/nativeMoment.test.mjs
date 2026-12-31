import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { GAME_ORDER, getMomentCopy, resolveHeroSprite, buildSharePayload, sanitizeHref, displayHost } from '../src/clip.ts'
import { collections } from '../packages/game-core/realmWardrobe.ts'
import { capabilities, encodeMoment, makeScene, isMomentFile } from '../src/nativeMoment.ts'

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
    assert.equal(scene.card.key, input.hero)
    assert.ok(scene.card.layers.some(a => a.text === getMomentCopy(locale).games[game]))
    assert.ok(scene.card.layers.some(a => a.text === '94'))
    assert.ok(!JSON.stringify(scene.card).includes('SECRET'))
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

test('the final native movie and fallback frame invite another perfect score', () => {
  for(const [locale, question] of Object.entries({en:'Can you match 100?',bs:'Možeš li do 100?',hr:'Možeš li do 100?',sr:'Можеш ли до 100?'})) {
    for(const reduced of [false,true]) {
      const {frames} = makeScene({...input, locale, score:100, reduced})
      if (!reduced) assert.ok(frames.slice(0,73).every(frame=>!frame.some(layer=>layer.text===question)))
      assert.ok(frames.at(-1).some(layer=>layer.text===question && layer.alpha===1))
      assert.ok(frames.at(-1).some(layer=>layer.text==='100'))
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
      if (reduced) assert.equal(scene.card, undefined)
      else {
        assert.ok(!scene.keys.includes(look.art))
        assert.equal(scene.card.key, look.art)
        assert.deepEqual(scene.card.layers, makeScene({ ...input, hero: look.art, reduced: true }).frames[0])
        assert.ok(scene.card.layers.some(a => a.key === look.art && a.cols === 1 && a.rows === 1))
        assert.ok(!scene.card.layers.some(a => a.key === look.cheer))
      }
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
    state.plan = JSON.parse(json)
    const { files, frames } = state.plan
    assert.equal(frames.length, 150)
    assert.equal(files['icons/dais'], asset('icons/dais'))
    state.listener({ id: 'another-job', frames: 128 })
    state.listener({ id, frames: 75 })
    if (state.aborted) throw Error('cancelled')
    return { url: 'file:///cache/witlands-clips/8A1BACE6-2016-47F7-8C59-57CB53260D4A.' + ext, bytes: 8192, frames: count }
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
    assert.equal(bridge.plan.card.uri, asset(input.hero))
    assert.equal(bridge.plan.files[input.hero], undefined)
    assert.ok(bridge.plan.files[input.hero + '-cheer'])
    assert.equal(result.asset.ext, ext)
    assert.equal(result.asset.durationMs, ext === 'png' ? 0 : 5000)
    assert.equal(result.asset.framesRendered, ext === 'png' ? 1 : 150)
    assert.equal(bridge.removed, true)
    assert.deepEqual(log, [0, .5, 1])
  }
})

test('the optional portrait can fail without losing the movie or its final-frame fallback', async () => {
  for (const ext of ['png', 'mp4']) for (const unavailable of [
    () => { throw Error('no portrait') }, () => Promise.reject(Error('missing photo')),
  ]) {
    const bridge = mock(ext)
    const load = key => key === input.hero ? unavailable() : asset(key)
    assert.equal((await encodeMoment(bridge, load, input)).ok, true)
    assert.equal(bridge.plan.card, undefined)
    assert.equal(bridge.plan.frames.length, 150)
    assert.equal(bridge.plan.files[input.hero + '-cheer'], asset(input.hero + '-cheer'))
    assert.ok(bridge.plan.frames[149].some(layer => layer.text === '94'))
    // In reduced motion the portrait is the movie, so it remains mandatory.
    assert.equal((await encodeMoment(mock(ext), load, { ...input, reduced: true })).reason, 'failed')
  }
})

test('waiting for optional PNG art is bounded and immediately cancellable', async () => {
  const load = key => key === input.hero ? new Promise(() => {}) : asset(key)
  const ac = new AbortController()
  const abandoned = mock()
  const started = encodeMoment(abandoned, load, input, { signal: ac.signal })
  ac.abort()
  assert.equal((await started).reason, 'cancelled')
  assert.equal(abandoned.plan, undefined)
  const running = mock()
  const result = await encodeMoment(running, load, input)
  assert.equal(result.ok, true)
  assert.equal(running.plan.card, undefined)
  assert.equal(running.plan.frames.length, 150)
})

test('the platform contact stays put while the pose changes', () => {
  for (const {looks} of collections) for (const look of looks.slice(0,4)) {
    const {frames, card} = makeScene({...input, hero: look.art})
    const contacts = card.layers.find(layer => layer.key === look.art).contacts
    assert.equal(contacts.length, 2)
    assert.ok(contacts[0].x < contacts[1].x)
    for (const frame of frames) {
      const spots = frame.find(layer => layer.key === look.cheer).contacts
      assert.equal(spots.length, 2)
      for (const spot of spots) {
        assert.ok(spot.x - spot.rx >= 120 && spot.x + spot.rx <= 600)
        assert.ok(spot.y - spot.ry > 625 && spot.y + spot.ry < 820)
        assert.ok(spot.alpha > 0 && spot.alpha < .6)
      }
    }
  }
})

test('reduced motion exports the portrait once with no separate fallback payload', async () => {
  const bridge = mock('png')
  const loaded = []
  const result = await encodeMoment(bridge, key => { loaded.push(key); return asset(key) }, { ...input, reduced: true })
  assert.equal(result.ok, true)
  assert.equal(bridge.plan.card, undefined)
  assert.deepEqual(loaded.filter(key => key.startsWith(input.hero)), [input.hero])
  assert.equal(bridge.plan.files[input.hero], asset(input.hero))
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

test('cache file URLs have a complete UUID, folder and local media extension', () => {
  const stem = '84c55dcb-aa74-4215-a33b-927ba7b456b6'
  const base = 'file:///data/user/0/app/cache/witlands-clips/'
  const good = base + stem + '.mp4'
  for (const url of [good, 'file:///var/mobile/Containers/Data/Application/X/Library/Caches/witlands-clips/' + stem.toUpperCase() + '.png']) {
    assert.equal(isMomentFile(url), true)
  }
  for (const url of [base + 'ace.mp4', base + '00-1-1-1-1.png', good + '?foo', good + '#foo',
    good.replace('file:', 'content:'), good.replace('app', '..'), good.replace('.mp4', '.txt'),
    good.replace('witlands-clips', 'downloads'), good.replace('file:///', 'file://remote/')]) {
    assert.equal(isMomentFile(url), false, url)
  }
})

test('encoder admission and cancellation cover dispatch races and late native replies', async () => {
  for (const action of ['at reserve','refused','dispatch error','late completion','success']) {
    const ac = new AbortController(), bridge = mock()
    const calls = []
    let current
    bridge.reserve = id => {
      current = id
      calls.push('reserve')
      if (action === 'at reserve') ac.abort()
      return action !== 'refused'
    }
    const render = bridge.render
    bridge.render = async (id, json) => {
      assert.equal(id, current)
      calls.push('render')
      if (action === 'dispatch error') throw Error()
      const answer = await render(id, json)
      if (action === 'late completion') ac.abort()
      return answer
    }
    bridge.cancel = id => { assert.equal(id, current); calls.push('cancel') }
    const outcome = await encodeMoment(bridge, asset, input, { signal: ac.signal })
    ac.abort()
    assert.equal(bridge.removed, true)
    assert.equal(outcome.ok, action === 'success')
    if (!outcome.ok) assert.equal(outcome.reason, ['at reserve','late completion'].includes(action) ? 'cancelled' : 'failed')
    assert.deepEqual(calls, {
      'at reserve': ['reserve','cancel'],
      'refused': ['reserve'],
      'dispatch error': ['reserve','render','cancel'],
      'late completion': ['reserve','render','cancel'],
      'success': ['reserve','render'],
    }[action])
  }
})
