// Cross-file contract of the native Moment module, read from source (no native build here).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const M = 'modules/witlands-clip/', K = M + 'android/src/main/java/expo/modules/witlandsclip/'
const kt = read(K + 'WitlandsClipModule.kt'), scene = read(K + 'Scene.kt'), swift = read(M + 'ios/WitlandsClipModule.swift')
const clip = read('src/clip.ts'), bridge = read('src/nativeMoment.ts'), wrapper = read('src/clip.native.ts')
const screen = read('src/Moment.tsx')
const num = (re, text) => Number(re.exec(text)?.[1])

test('module name and entrypoints agree across config, Kotlin, Swift and JS', () => {
  const config = JSON.parse(read(M + 'expo-module.config.json'))
  assert.deepEqual(config.apple.modules, ['WitlandsClipModule'])
  assert.deepEqual(config.android.modules, ['expo.modules.witlandsclip.WitlandsClipModule'])
  assert.match(kt, /^package expo\.modules\.witlandsclip$/m)
  assert.match(kt, /class WitlandsClipModule : Module\(\)/)
  assert.match(swift, /public final class WitlandsClipModule: Module/)
  for (const src of [kt, swift]) {
    assert.match(src, /Name\("WitlandsClip"\)/)
    for (const fn of ['Function("reserve")', 'Function("cancel")', 'AsyncFunction("render")', 'AsyncFunction("share")', 'Events("progress")']) assert.ok(src.includes(fn), fn)
  }
  assert.match(wrapper, /requireOptionalNativeModule<ClipBridge>\('WitlandsClip'\)/)
})

test('size, rate and frame count match between JS, Android and iOS', () => {
  const W = num(/CLIP_WIDTH = (\d+)/, clip), H = num(/CLIP_HEIGHT = (\d+)/, clip)
  const fps = num(/CLIP_FPS = (\d+)/, clip), frames = fps * num(/CLIP_DURATION_MS = (\d+)/, clip) / 1000
  assert.deepEqual([num(/WIDTH = (\d+)/, scene), num(/HEIGHT = (\d+)/, scene), num(/FPS = (\d+)/, scene), num(/FRAMES = (\d+)/, scene)], [W, H, fps, frames])
  assert.equal(num(/AVVideoWidthKey: (\d+)/, swift), W)
  assert.equal(num(/AVVideoHeightKey: (\d+)/, swift), H)
  assert.equal(num(/for i in 0\.\.<(\d+)/, swift), frames)
  assert.equal(num(/"mp4" \? (\d+) : 1/, swift), frames)
  assert.equal(W % 16 + H % 16, 0, 'H.264 macroblock-aligned')
})

test('both native fallbacks understand the optional full portrait and accept older timelines', () => {
  const apple = read(M + 'ios/Scene.swift')
  assert.match(scene, /plan\.optJSONObject\("card"\) \?: return frame\(FRAMES - 1\)/)
  assert.match(apple, /let card: Card\?/)
  for (const k of ['key', 'uri', 'layers']) {
    assert.ok(scene.includes('("' + k + '")'))
    assert.ok(apple.includes('card.' + k))
  }
  assert.ok(apple.includes('draw(script.frames.count - 1, in: context)'))
  assert.ok(apple.includes('try drawCard(in: renderer.cgContext)'))
  assert.ok(scene.includes('val image = still()'))
})

test('the shared folder and FileProvider authority line up with the JS URL check', () => {
  const manifest = read(M + 'android/src/main/AndroidManifest.xml'), paths = read(M + 'android/src/main/res/xml/witlands_clip_paths.xml')
  assert.match(manifest, /android:authorities="\$\{applicationId\}\.witlandsclip"/)
  assert.match(manifest, /android:exported="false"/)
  assert.match(kt, /packageName \+ "\.witlandsclip"/)
  assert.match(paths, /<cache-path name="moments" path="witlands-clips\/" \/>/)
  assert.match(kt, /File\(context\.cacheDir, "witlands-clips"\)/)
  assert.match(swift, /appendingPathComponent\("witlands-clips"/)
  assert.match(wrapper, /!isMomentFile\(asset.url\)/)
  assert.match(bridge, /!isMomentFile\(result.url\)/)
  assert.match(kt, /ownedClip\(File\(activity.cacheDir, "witlands-clips"\), file\)/)
  assert.match(swift, /ownedClip\(folder, file\)/)
})

test('the chooser outcome means opened on Android and supports dismissal on iOS', () => {
  assert.match(kt, /promise.resolve\("opened"\)/)
  assert.doesNotMatch(kt, /promise.resolve\("shared"\)/)
  assert.match(swift, /completed \? "shared" : "dismissed"/)
  assert.match(swift, /vc.presentedViewController == nil/)
  assert.match(swift, /reply.resolve\("unavailable"\)/)
  assert.ok(screen.includes("outcome.status === 'opened'"))
  assert.match(screen, /onSharePress\(isWeb \? asset : null\)/)
  assert.match(screen, /onSharePress\(result.asset\)/)
  assert.match(clip, /statusShared: 'Share sheet opened\.'/)
})

test('both encoders reserve work, use the checked writer and expire only cached files', () => {
  for (const src of [kt, swift]) {
    for (const fn of ['jobs.reserve(id)', 'jobs.finish(id)', 'jobs.clear()', 'writeClip(', 'pruneClips(']) assert.ok(src.includes(fn), fn)
  }
  assert.ok(bridge.indexOf('bridge.reserve(id)') < bridge.indexOf('await bridge.render('))
  assert.match(bridge, /if \(reserved\) cancel\(\)/)
})
