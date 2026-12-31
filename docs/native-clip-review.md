# Moment sharing on phones

## What a player sees

The challenge link stays available in the primary action after a file is made. The second action opens the video or card, and allows a new export if the operating system removed the old file. A late response belongs to the score that opened the sheet. A tie at 100 is a perfect challenge result. The wording for a score below 100 still asks friends to beat it.

- Android opens the chooser and reports `opened`. The original native translation already said the share sheet opened. Its earlier internal `shared` value did not distinguish opening the sheet from sending anything. [React Native's link chooser](https://reactnative.dev/docs/share) also resolves to the shared action on Android.
- The iOS chooser rejects an absent, covered or transitioning presenter. The presentation check and completion callback share a single reply. If a sheet is visible, the player can take as long as needed.
- The [web share promise](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) can also resolve as the window opens. Copy on all four locales describes the visible action.
- The optional empty end sample stays in the Android encoder. The [Android MediaMuxer reference](https://developer.android.com/reference/android/media/MediaMuxer#writeSampleData(int,%20java.nio.ByteBuffer,%20android.media.MediaCodec.BufferInfo)) documents using it to set the last sample's duration. The clip ends at 150 frames over five seconds.

## Cancellation and files

The bridge reserves the job before dispatch. Cancellation releases a reservation even if encoding has not started. Completion and teardown also release it. Only four reservations can be live at once. A cancellation that arrives after a job has finished does not create another entry.

Both native writers use a fresh UUID stem per render. An empty or failed movie is removed before the still fallback. Failed stills, partial writes and cancelled outputs are discarded on the worker queue. A completed file can be read after system handoff. On module creation and before rendering, the worker removes regular UUID media files in the module cache whose last modification was more than 24 hours ago. Sharing refreshes that timestamp. This is opportunistic cleanup. A device that never reopens the app can retain these temporary files until the OS evicts them.

## Reproduce the checks

From the repository root with Node 24, Playwright and the desktop compilers installed, use a fresh scratch output directory.

```sh
node --no-warnings --test tests/native-clip-contract.test.mjs tests/nativeMoment.test.mjs tests/moment.test.mjs
node --no-warnings tests/native-share-play.mjs
mkdir -p .cache/native-check
kotlinc modules/witlands-clip/android/src/main/java/expo/modules/witlandsclip/ClipFiles.kt tests/native/ClipFilesTest.kt -include-runtime -d .cache/native-check/files.jar
java -jar .cache/native-check/files.jar
swiftc -swift-version 5 modules/witlands-clip/ios/ClipFiles.swift tests/native/main.swift -o .cache/native-check/files
.cache/native-check/files
```

- Kotlin 2.2.0 with Java 21 ran the production file helper against real scratch files. The Android bridge, scene and encoder compiled with Expo against the Android 17 platform classes from Robolectric. [Rebuild the graphics checks](android-clip-check.md) to compare all 24 earned portraits and four older formats. [See the actual rendered comparison](../design-log/native-moments/README.md). Swift 6.1.3 in Swift 5 compatibility mode parsed the module and type checked the Foundation helper. The Swift interpreter ran the file and callback tests on Linux. Coverage includes movie success, empty output, failed fallback, cancellation during both formats, cancellation before work starts, late cancellation, job limits, stale files and symlinks.
- The actual React component ran against controlled native API responses in Chromium and WebKit. Sixteen profiles covered the four languages, two platform adapters and a present or absent encoder. The test exercises a link after export, a late callback after the displayed score changes, user cancellation, a missing file and PNG fallback. No clipboard or external recipient was used.
- [Saved browser files](moment-export-play.md) provide separate evidence of playable content and character identity. The native tests exercise scene data for all 24 earnable outfits.

## Remaining verification

Android Gradle and Xcode still need to build the complete modules with Expo. Test the physical chooser on phones and iPad, closing it without sending, overlapping presentations, backgrounding, interrupted encoders, storage pressure, actual file playback in a receiving app, accessibility and cache aging. A link sent outside a device also needs a reachable host or an installed handler.
