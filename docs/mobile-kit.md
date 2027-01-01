# Mobile source kit

For a CocoaPods iOS build use the [separate iOS kit](ios-kit.md). The standard ZIP retains the Android purchase and billing versions. Its iOS Hermes export checks JavaScript bundling only.

The ZIP contains the game source, native module, media, notices, dependency lock and offline verification tools for Android and iOS. A separate [mobile export](mobile-export.md) supplies the two Hermes bundles and their shared media. Building an installable app still requires the platform toolchains and signing.

## Repeat from a clean commit

Start with LF files, including on Windows. The kit reads Git blobs directly. For a byte comparison use `git -c core.autocrlf=false clone --branch development/petalreach --single-branch <repository> <new-directory>` and check out the desired commit with line ending conversion off. A checkout converted to CRLF produced the same media and module counts but different Hermes headers and trailers. The archive digest can also depend on the zlib build. Compare uncompressed members across platforms.

Use Node 24, Python 3.12, Git and the locked dependencies. Run these from the checkout root. Use a fresh destination for each run. Offline installs need the npm cache populated.

```sh
npm ci --offline --no-fund --no-audit
python3 -B tests/mobile-kit.py
python3 -B tools/mobile-kit.py --out .cache/mobile-source.zip
python3 -B -m zipfile -e .cache/mobile-source.zip .cache/mobile-source
node tools/mobile-export.mjs --out .cache/full --report .cache/full.json
cd .cache/mobile-source
npm ci --offline --no-audit --no-fund
npm run check
node tools/mobile-export.mjs --out .cache/from-kit --report .cache/from-kit.json --compare ../full
node tools/native-check.mjs .cache/from-kit
```

For an isolated install, extract to a sibling directory outside the repository and give `--compare` the corresponding path to the full export. Check `samePayload`, `sameAssets`, `scan` and `editedDuringRun` in the report. On Linux, WSL or macOS run `python3 -B tools/ios-project.py` inside the kit. See [generated iOS project](ios-project.md) for independent inspection from the full checkout. Keep maps and build logs private.

## Input boundary

[Expo's ignore guide](https://docs.expo.dev/build-reference/easignore/) specifies that the root `.easignore` replaces Git ignore files for the build archive. The [local module search](https://docs.expo.dev/modules/autolinking/) starts in `./modules` by default. Both guides were checked on 1 January 2027. The project excludes the generated root platform trees and keeps the authored Swift, Kotlin, podspec, manifest and Gradle sources under `modules/witlands-clip`. The kit also includes the server wire types and files TypeScript resolves for them. Neither the host nor a database is required to export the app.

The offline packer compares the index with the commit, refuses extra eligible working files, and reads the canonical Git blobs. It checks names, required paths, regular files, output order and the digest of every archived member. A TypeScript syntax walk checks relative imports, exports, type references and literal module loads against the admitted filenames, with case preserved even on Windows. A regression swaps the case of the Discovery calibration path to confirm it fails. This does not resolve arbitrary computed paths. Two clean exports supply the runtime packaging check. ZIP digests are specific to a compression toolchain. Compare member hashes across different deflate implementations.

The tests compare Git's rules to the installed npm ignore parser and probe excluded credentials, proof captures, private maps and native build outputs. This checks paths. Review the content before any transfer. No hosted build, archive upload or signing took place.

## Source check for b761e19

The standard source package contains 1,258 inputs weighing 86,794,945 bytes before compression, from 335,174,998 bytes of tracked sources. Both packs matched. The iOS source variant kept 1,255 input files unchanged. The full checkout and both extracted kits installed 568 dependencies from the offline cache and passed TypeScript. The [export comparison](mobile-export.md) covers both mobile programs and all 870 media files.

## Source check for 4654ce7

Of 321,931,256 source bytes, the standard kit selected 76,675,004 across 1,248 files. A second pack matched the first. The clean full checkout and the extracted kit produced the same 869 mobile files. The [archive comparison](mobile-export.md) covers the two repeat exports from the separate iOS kit.

## Source check for e18f6e7

Of 311,575,202 source bytes, the standard kit admitted 70,493,629 across 1,243 files. Both the full LF checkout and extracted source built the same 869 mobile files. See [checksums and limits](mobile-export.md). Use the separate CocoaPods inputs for the iOS build.

## Measured on 1 January 2027

The [ecffdd6 checks](mobile-export.md#fitted-islands-and-the-practice-rooms--ecffdd6--1-january-2027) cover a 1,281-file source kit. The included files total 87,663,569 bytes out of 344,637,551 tracked bytes. Both standard kit builds produced the same ZIP. The Apple variant retained 1,278 inputs unchanged. The separate installs reproduced the media and respective Hermes programs.

A clean checkout of `776b3bd` produced 1,224 kit files. One of 1,764 literal local references was missing, the new calibration file `art/benchmarks/discovery/sizes.json`. The corrected policy admits this file while excluding the Blender sources alongside it. Both ignore readers agree and all six kit tests pass against the corrected policy.

At `051dfc4` the standard source ZIP contained 1,163 files, 69,497,272 bytes unpacked out of 280,568,106 tracked bytes. Two builds produced 66,481,377 bytes each with SHA-256 `68b2f7c66e2b485a77b109dd2992b95df6783931fe4024c3fd173cfbacffa340`. The unmodified packages produced the same [816-file mobile payload](mobile-export.md#flight-and-quiz-recovery--1-january-2027). The [separate iOS source](ios-kit.md) changed only the two npm manifests and in-app notices.

Two ZIPs from `7aff359` matched byte for byte. Five test cases passed. A later uncommitted change to the game correctly stopped a third package attempt.

| Input | Bytes |
| --- | ---: |
| All tracked source at that revision | 278,193,175 |
| 1,157 selected files | 69,472,048 |
| Outside the kit | 208,721,127 |
| Compressed ZIP | 66,467,910 |

The ZIP SHA-256 was `9750c837ad8aaeeae928febd2fbb72462f3f4871185d29e3cb316e82c945a1ec`. An isolated extraction and a full clean checkout each installed 568 packages offline and passed TypeScript. The two exports matched across 813 paths and every file digest, totalling 77,516,419 bytes. Both reported aggregate SHA-256 `a7c2aba648cd5d4785b0f09f3ff3d6ae72cc32e0d26abefb86177bf5160b3e73`, zero detected private path markers and zero source changes.

The kit passed the Android prebuild, platform module discovery and mobile media checks. The WSL prebuild produced an iOS project with the 16.4 target in all four configurations. Windows rechecked it and rejected nine deliberately altered copies. The Android template still uses its debug signing configuration. No Pods, final Gradle dependency graph, signed binaries or device results are implied.
