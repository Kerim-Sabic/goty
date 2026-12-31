# Mobile package checks

A web playthrough cannot establish which assets made it into the iOS and Android packages. Run the following from a checkout with its locked dependencies installed. Give the export a fresh output directory.

```sh
node tools/mobile-export.mjs --out .cache/mobile
node tools/native-check.mjs .cache/mobile
node --test tests/mobile-assets.test.mjs tests/nativeMoment.test.mjs
```

The [mobile export helper](mobile-export.md) keeps source maps outside the package and checks the distributable for local paths. The command needs Node 24 and tar. Without a directory it performs just the template, module discovery and prebuild checks. Each run records the results in a new directory under `.cache/native-review`.

## What the check establishes

- [Module discovery](../tools/native-links.mjs) runs the installed Expo and React Native resolvers for both platforms. It checks the clip module’s local paths, Swift and Kotlin class names, render, cancel and share methods, plus the game’s direct native dependencies. The installed Expo Podfile, properties, Xcode targets and three local podspecs are checked together.
- [Media coverage](../tools/mobile-assets.mjs) reads literal media imports and require calls under the two entry files and src, skipping web and opposite-platform source files. JSON data travels inside the bundle. The test compares each declared file with the exported payloads by type and SHA-256. It reports any extra payloads separately. It rejects missing assets, wrong bytes, duplicate paths, paths outside the export and bundles with the wrong platform or header.
- This covers the declared media catalogue. It does not follow arbitrary runtime paths, prove that every object is displayed, validate arbitrary bytecode or inspect a signed binary. The executable client still needs to launch and play on a phone. See the [remaining release checks](../RELEASE_READINESS.md).

## Matching clean exports of 7aff359

The [compact source kit](mobile-kit.md) and full checkout produced identical payloads. Both Android and iOS had 810 declared files and 810 shipped files, totalling 61,620,509 media bytes. The local Android Hermes file measured 8,137,520 bytes with the added upstream notices. The iOS file measured 7,653,344 bytes. Device download and memory still require native measurements.

## Clean export of 0eccaa3

Both exports matched all 804 declared files, 61,047,245 bytes per platform, with no extra media. The Hermes bundles were 8,875,185 bytes on iOS and 8,886,670 bytes on Android. Expo introspection, native module resolution and the isolated Android prebuild ran from the same checkout. A signed package, device memory and native playback still require separate tests.

## Clean export of a000455

Both platforms contained all 804 declared media files with identical bytes. The files comprise 556 WebP images, 239 MP3s, six WAV files and three fonts. They total 61,047,245 bytes per platform before packaging. The iOS Hermes file was 8,872,944 bytes and the Android file was 8,884,590 bytes. Download size, installation size and memory use remain open.

Both resolvers found the local clip exporter, Skia and the billing bridge. The installed Expo template’s four Xcode configurations and its Podfile select iOS 16.4. Expo, ExpoModulesCore and WitlandsClip all declare that minimum in their podspecs. Using only the React Native helper’s 15.1 would understate the app’s current requirement. No pods were installed and no native release was signed.
