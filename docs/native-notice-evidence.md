# Native notice evidence

`tools/native-notice-evidence.py` checks the prebuilt native code that this app would ship against the notice texts available locally. It runs offline, reads only, and uses the standard Python library. Every input is pinned by SHA-256, so a changed binary fails the check before any conclusion is drawn. It builds on the [native notice review](native-notice-review.md) and leaves the notice inventory and licensed files unchanged.

A notice counts as evidenced only when the text is local and tied to the exact input. It must sit inside the same archive, in the installed package at the same version, or in a vendored source header whose version string is also found in the binary. A `license` field in `package.json`, a project name or a version alone is never accepted. Third-party code counts as bundled when the binary's symbol index defines one of its entry points. Undefined references are ignored.

## Result on 31 December 2026

Inputs: the four pinned AARs with the 18 64-bit libraries of the [Android input check](android-inputs.md), the billing archive and POMs, Skia's Android and iOS device archives, the 13 Expo Android module AARs, the 4 Expo iOS release tarballs, and the vendored SQLite source. All matched their pins.

### Could block distribution

| Component | Ships in | What is missing locally |
|---|---|---|
| Skia m154 | Android and iOS | Skia's own notice. The archives define Expat, Wuffs, libjpeg-turbo, libpng, libwebp, zlib and HarfBuzz, plus FreeType on Android and libgrapheme on iOS. None of their notices are local. |
| React Native 0.88.2 libraries | Android | Notices for Folly, glog and double-conversion, defined in `libreactnative.so` and `libjsi.so`. React Native's own notice is evidenced. |
| fbjni 0.7.0 and `libc++_shared.so` | Android | The archives have no notice. The exact NDK behind `libc++_shared.so` is unknown. |
| Hermes 260318099.0.5 | Android | No notice in the archive. The development-only `hermes-compiler` package has none either. |
| Skia wrapper `base64` | Android and iOS | The header refers to a LICENSE file the package does not contain. |
| RevenueCat 11.11.1 dependencies | Android | 15 declared runtime dependencies are not local, including Tink, Play services, AndroidX, Kotlin and kotlinx. |
| CocoaPods inputs | iOS | No Pods. The Hermes iOS framework and ReactNativeDependencies (Folly, glog, Boost, fmt, double-conversion, fast_float) are downloaded during installation. |

### Evidenced

- SQLite 3.53.3: `libexpo-sqlite.so` contains the version string of the vendored source, and its header carries the public-domain dedication. iOS compiles the same vendored file. SQLCipher is off and its symbols are absent.
- Expo prebuilt modules: each archive's version equals its installed package, which contains a LICENSE.
- Google Play Billing 9.2.1: the archive's own `third_party_licenses` files index 63 components. This check does not compare that list with the bundled classes.
- React Native's own code: the archive version equals the installed package, and the ReactCommon headers refer to its root LICENSE.

The SQLite vector extension does not ship. `expo-sqlite` adds it only when `withSQLiteVecExtension` is set, and `app.json` does not set it.

No missing text above can be sourced from local files. Closing these items requires the upstream notice for each exact release, or the files produced by Gradle resolution and `pod install`. None are downloaded here.

## Reproduce

```sh
python3 -B tools/android-inputs.py              # existing preflight; validates the input cache
python3 -B tools/native-notice-evidence.py --json native-notice-evidence.json
python3 -B tests/native-notice-evidence.py
```

Exit 0 means the input pins match. Exit 1 identifies a changed or missing input or a new prebuilt binary. With `--gate`, exit 3 also flags unresolved checks. Messages and JSON use package and archive names without machine paths.

On 1 January 2027 the Windows rerun found one false change. The host filesystem compared path names without case, placing the signature directory before `Info.plist`. Comparing the original path components in case-sensitive order reproduced the existing pins. The Windows run passed 13 tests and reported zero input problems across 14 records. Eight records lacked local or complete evidence and the Play Billing record still required class reconciliation. The gate correctly exited 3 with those nine open records. This scan measures the original library inputs. The [separate upstream check](native-upstream.md) supplies seven additional texts for the Android app. Check the resolved dependencies and final application separately.

The tests exercise the GNU, BSD and universal archive readers and the ELF reader on synthetic files. Deliberate mismatches cover a flipped byte in a pinned archive, missing inputs, an unknown `.so`, a changed Skia archive and an enabled vector extension. The real pinned archives must yield the rows above. A CLI run with a scratch cache, one flipped byte and three removed archives exited 1 with four input messages.

## Use in CI

Restore the pinned Android input cache as for the input check, install the locked npm packages, then run the test and the report. Keep the JSON as a build artifact. Use `--gate` on release builds once the open items are resolved. After a deliberate dependency update, run `--pins`, review the reported changes, and update `PINS` and the [classification patterns](../tools/native-notice-evidence.py) together.

## Limits

- Symbol checks see exported dynamic symbols and archive indexes only. Hidden static code, such as Hermes' LLVM-derived support code, is invisible. A definition in a static archive does not prove it survives final linking.
- ICU is only referenced in the Skia archives, so it is not reported as bundled.
- The probes cover a fixed list of libraries. Java classes inside AARs are not inspected.
- The Android check reads the arm64-v8a libraries. iOS uses the device slices.
- There is no APK, IPA, Gradle tree or Pods, so this is not full coverage of the release. No legal assessment is made.
