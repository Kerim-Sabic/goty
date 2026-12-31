# Native Moments · 31 December 2026

A Moment is a silent 720 × 1280 H.264 MP4. The score and hero animate for 150 frames at 30 fps. Reduced motion holds the finished composition. The renderer receives game and realm art, a fixed set of localized labels, the daily date when applicable, and the score. It never receives moves, prompts, answers, arbitrary title text, challenge URLs, screenshots or microphone input.

## Integration

The existing Moment screen imports `./clip`. Metro selects `clip.native.ts` for iOS and Android and leaves the web exporter in place. Portable helpers resolve through an explicit `./clip.ts` import. Native links must start with the literal `witlands://play?` and carry a query. Their display label is Witlands. Web links retain the original behavior.

The [local module](https://docs.expo.dev/modules/autolinking/) is under the default modules directory. Both platform resolvers found it on Windows. Rebuild the native binaries to include it. No changes to app configuration, dependencies or photo-library permissions are needed. Expo Go and older binaries lack the module and keep the shell's text/link share. The module's own ignore exceptions keep its authored iOS and Android sources visible despite the app's generated-folder rules.

The JS adapter uses [Expo Asset](https://docs.expo.dev/versions/latest/sdk/asset/) for bundled artwork. The [Expo module API](https://docs.expo.dev/modules/module-api/) carries one scene per export, progress events keyed by job, and cancellation. The desktop harness is independent of shipping code.

- iOS draws UIKit frames into BGRA buffers on a serial background queue. [AVAssetWriter](https://developer.apple.com/documentation/avfoundation/avassetwriter) uses rational presentation times and an explicit five-second end. The [system share sheet](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller) has an iPad popover anchor.
- Android draws to a reusable bitmap on a single worker. The [MediaCodec](https://developer.android.com/reference/android/media/MediaCodec) input uses flexible YUV420 with per-plane strides. [MediaMuxer](https://developer.android.com/reference/android/media/MediaMuxer) receives individual samples and an end timestamp. The [FileProvider](https://developer.android.com/reference/androidx/core/content/FileProvider) grants temporary read access to one selected cache file. Android's shared result means chooser presentation, not confirmed delivery.
- Codec failure renders a PNG from the equipped hero’s full portrait. Loading this optional image runs alongside video preparation with a one-second deadline. Its bitmap is decoded only for a still. If it is unavailable, the final frame remains usable. Reduced motion already uses the portrait.
- Cancellation discards incomplete files. Each finished file gets a unique cache name. The module [removes old clips](native-clip-review.md) and keeps recent ones readable for receiving apps. Missing required art or an unavailable module leaves the challenge link available.

## Local verification

- `node --test tests/moment.test.mjs tests/nativeMoment.test.mjs` passed 11 tests, including all 192 game, realm and locale combinations. Native responses are simulated in the JS contract tests.
- `npm.cmd run check` completed with no TypeScript errors.
- `node_modules/.bin/expo-modules-autolinking.cmd resolve --platform android --json` found `expo.modules.witlandsclip.WitlandsClipModule`. With `--platform apple` it found pod `WitlandsClip` and class `WitlandsClipModule`.
- `node_modules/.bin/expo.cmd export --platform android --platform ios --output-dir tools/nativeMomentProof/mobile --no-bytecode --max-workers 2` produced both JS bundles. Both contained the optional module lookup and the scene.
- `node tools/nativeMoment.mjs` used installed Chromium and FFmpeg to render an offline reference. FFprobe reported one silent H.264 stream, 720 × 1280, 30/1 fps, 150 frames, 5.000000 s. Reviewed decoded frames 0, 38 and 149 and the four-language sheet. Device typefaces and codec output can differ.

## Device checks still required

The [Android JVM check](android-clip-check.md) compiles the Kotlin module, runs its drawing code and checks the YUV data. See the [paired portraits and six decoded frames](../design-log/native-moments/README.md). Apple UIKit, Android hardware encoding and OS chooser presentation remain open. On each target, compile the module, export a daily clip offline from a release build, inspect the actual file with FFprobe, and confirm its orientation, colors, localized text and duration. Verify the share preview and dismiss without sending. Cancel during rendering and immediately retry. Check an iPad popover, an Android device with padded chroma planes, reduced motion, a forced codec failure, and the module-absent link path.

## File inventory

The last four entries are local proof artifacts excluded from version control.

```text
src/clip.ts
modules/witlands-clip/.gitignore
modules/witlands-clip/android/build.gradle
modules/witlands-clip/android/src/main/AndroidManifest.xml
modules/witlands-clip/android/src/main/java/expo/modules/witlandsclip/Movie.kt
modules/witlands-clip/android/src/main/java/expo/modules/witlandsclip/Scene.kt
modules/witlands-clip/android/src/main/java/expo/modules/witlandsclip/WitlandsClipModule.kt
modules/witlands-clip/android/src/main/res/xml/witlands_clip_paths.xml
modules/witlands-clip/expo-module.config.json
modules/witlands-clip/ios/Scene.swift
modules/witlands-clip/ios/ClipFiles.swift
modules/witlands-clip/android/src/main/java/expo/modules/witlandsclip/ClipFiles.kt
modules/witlands-clip/ios/WitlandsClip.podspec
modules/witlands-clip/ios/WitlandsClipModule.swift
src/clip.native.ts
src/nativeMoment.ts
src/clipGround.ts
tests/native/android-plans.mjs
tests/native/SceneCheck.java
tools/android-clip-check.py
tools/android-clip-deps.json
tests/nativeMoment.test.mjs
tools/nativeMoment.mjs
tools/nativeMomentProof/.gitignore
docs/nativeMoment.md
tools/nativeMomentProof/sample.mp4
tools/nativeMomentProof/frames.png
tools/nativeMomentProof/decoded.png
tools/nativeMomentProof/mobile/
```
