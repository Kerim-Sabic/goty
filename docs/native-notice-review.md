# Native dependency notices

The Android list now includes [six more dependency entries](android-components.md) beyond the linked and native-library inventories. The store and referral references still need release review.

On 1 January 2027 seven [verified Android library texts](native-upstream.md) joined the searchable package list. The 65-package inventory below is unchanged. Six catalogue tests passed on a new mapped export, including complete body checks in Android bytecode and the platform-specific title checks. The [binary inventory](native-notice-evidence.md) keeps missing and unresolved dependency evidence visible.

Settings → Credits and licenses opens the bundled notices, even if the connection drops after launch. The player can browse by asset, search libraries or select and copy the original text. The headings follow the four game languages. The source notices keep their original wording.

## What the generator can establish

| Input in this build | Web | iOS | Android |
|---|---:|---:|---:|
| JavaScript packages found in Metro maps | 57 | 60 | 60 |
| Packages reported by Expo and React Native linking | — | 26 | 25 |
| Unique packages across these inputs | 57 | 66 | 65 |
| Additional CSSColorParser header | — | 1 | 1 |
| Components listed in the pinned billing archive | — | — | 63 |

The shared catalogue groups identical license bodies and marks the platforms for each package. The application filters the list at runtime. Only Android imports the billing catalogue. Its index contains 63 component names pointing to 18 bodies. Byte offsets come from the billing AAR. This accounts for components whose names appear in that index. Several may refer to the same dependency.

The source of each package label is the installed package root checked against the npm lock. Resolve Expo's paths all the way to that root to catch nested modules such as `expo-file-system`. The generator reads declared notices in the package directory. Where published React Native packages refer to the root MIT file, the corresponding version is explicitly checked. The other exceptions are pinned in [the generator](../tools/notices.py). CSSColorParser carries a full notice in the header under `@shopify/react-native-skia/cpp/api/third_party`.

The existing web text notice now includes `expo-splash-screen`. The portable playtest also includes the two font notices, the KayKit notices, the game content provenance and [credits](credits.md).

## Reproduce

Install the locked dependencies and prepare the [pinned Android inputs](android-inputs.md). The default local cache is `.cache/android-inputs`. These commands use the local compiler and archives.

```sh
npx expo export --platform all --source-maps external --output-dir .cache/maps
python tools/notices.py .cache/maps --all --check
python tests/notices.py .cache/maps
```

To refresh the generated files after a dependency change, run the generator without `--check`, inspect the changes, export again and repeat the checks. The web-only command in [credits](credits.md) still works without native inputs. Keep source maps outside the distributed playtest.

The six Python checks compare the catalogues to the external maps and installed files, examine the emitted JavaScript and Hermes bytecode, check all 63 byte ranges, and reject a changed AAR, missing chunk map, wrong platform, unrecognized package without notices, or incorrect version. Metro inlines JSON without giving it a separate source entry. Inspecting the emitted bundles confirmed all 63 component names on Android and none on web or iOS.

Set `GAME_URL` to the loopback game and run `node tests/credits-play.mjs`. Chromium and WebKit each covered English, Bosnian, Croatian and Serbian. The two compact profiles per engine used 320 × 568 with large text. The test disconnects after Settings opens. It checks the web package list, mixed-case search, no matches, verbatim CanvasKit and four asset notices, Escape and keyboard focus, horizontal fit and an unchanged save. Physical devices and screen readers still need a pass.

## Before public distribution

Inspect the actual release dependencies, binary versions and supplied notices after Gradle resolution, CocoaPods installation and signing. Verify the results against the installed app. Keep the full license files with the release record. There is no signed app or complete native dependency tree here.

| Local input | Further work |
|---|---|
| React Native 0.88.2 and fbjni 0.7.0 AARs | Trace the selected `libc++_shared.so` to the exact NDK. Inspect the compiled React Native, JSI, Hermes tooling and fbjni components. |
| Hermes Android 260318099.0.5 | Check the matching source release for `libhermesvm.so`. Its AAR contains no notice file. |
| Skia m154 Android archives and Apple xcframeworks | Check Skia, third-party base64, the exact enabled codecs and text libraries. The npm wrapper notice alone does not identify them. |
| RevenueCat and Google Play | Compare the resolved graph and bundled resources with the archive inventory. Check Tink, Play services, AndroidX and Kotlin inputs. |
| iOS Pods | Compare the final lock, acknowledgements and linked products, including the prebuilt React Native dependency package. Inspect Folly, Boost, glog, DoubleConversion, fmt and fast_float where present. |

A local arm64 inspection found symbol names associated with FreeType, libpng, zlib, libjpeg, libwebp, Expat, HarfBuzz and ICU in the Skia archives. The Apple distribution also includes a libgrapheme framework. A symbol can be an external reference. These observations establish neither final inclusion nor exact versions. Compiler, JUnit and Robolectric caches belong to development tooling.

This inventory is an engineering check of available materials. Commercial audio rights, release review and live store testing remain open in [the release checklist](../NEEDED.md).
