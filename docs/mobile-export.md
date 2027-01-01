# Verifying local mobile exports

Use Node 24, the checked-in lockfile and a fresh output name for each export. Run from the project root. The standard [mobile checks](mobile-assets.md) also verify media imports, module discovery and the native templates.

```sh
node tools/mobile-export.mjs --out .cache/phone-a --report .cache/phone-a.json
node tools/mobile-export.mjs --out .cache/phone-b --compare .cache/phone-a --report .cache/phone-b.json
node tools/native-check.mjs .cache/phone-b
node tools/mobile-export.mjs --scan .cache/phone-b
```

The usual local export at `217ac89` left a machine-specific temporary filename in the debug information of both Hermes executables. A byte scan detected the profile folder and a different temporary name on successive runs. Moving the source locations into external maps removed those markers in the inspected Android and iOS exports.

## How to read the report

- `samePayload` compares the relative names, file sizes and SHA-256 digests of all exported files. `sameAssets` does this for the media folder alone. The comparison is diagnostic so that different game revisions can be compared. For a repeat of the same checkout, check that both fields are true.
- Each platform also reports bytecode identity, filename identity and module changes when maps are available. Line-ending differences are counted separately. A comparison with a web-inclusive output can differ even if the mobile bundles match.
- `editedDuringRun` checks modification times for local project modules referenced by the maps. During an earlier two-run study, an edit after Metro had transformed the game left the same executable bytes and different map content. The helper now fails when it detects an edit. Build from an isolated checkout and avoid changes to inputs during a run.
- The scanner looks for the local checkout, home and temporary folder, account paths and Expo temporary names, including UTF-16 strings. It reports marker categories without the matched values. Treat a hit as a failed build. A clean scan only excludes the patterns checked.
- Source maps stay in a separate `-maps` directory for private symbolication. Keep the maps and the separate `-tmp` directory outside the distributable. Supply a new report filename. The helper rejects overlapping paths and existing nonempty output directories.

The helper uses the installed Expo CLI with external maps, a process-local cache and temporary directory, offline mode, disabled telemetry and no local dotenv injection. The temporary public directory starts empty. This keeps the browser renderer, splash and web policy pages out of mobile output. Web exports still use their own public folder.

Run `node --test tests/mobile-export.test.mjs` with `MOBILE_EXPORT_DIR` set to a finished export for the additional scan. The optional `--platform ios` and `--platform android` flags restrict the export. No signing or installation takes place. Inspect the final signed applications separately, including their native libraries and notices.

## Reproduce an unsigned ZIP

Run the [archive helper](../tools/mobile-archive.py) from the full checkout with Python 3.12. Give each export its own folder and the adjacent report of the same name as shown above. For Apple, use both outputs from the separate [iOS source kit](ios-kit.md) instead. The command requires a new output name. It stores only the programs, metadata and media. Keep the reports and source maps out of the archive.

```sh
python3 -B tests/mobile-archive.py
python3 -B tools/mobile-archive.py .cache/phone-a .cache/phone-b .cache/unsigned.zip
python3 -B tools/mobile-archive.py .cache/phone-a .cache/phone-b .cache/unsigned.zip --check
```

The helper checks the two export directories against their reports, checks their contents against each other, then rereads every archived member. The check option also verifies the accompanying SHA-256 file. Compression can vary across zlib versions. The separate native check still needs to compare the exports against the source tree. Matching archives alone cannot establish that a program compiles in a native app.

## Fitted islands and the practice rooms · ecffdd6 · 1 January 2027

The [clean checkout](https://github.com/Kerim-Sabic/goty/commit/ecffdd62739e0efd2bb12d52fe8e89675e861c6d) passed 956 tests with local PostgreSQL and no skips. All three offline installs passed TypeScript. Both generated iOS projects rejected fourteen deliberate changes each. Both phone projects declared en, bs, hr and sr. The privacy review found 13 manifests among 34 local podspecs. The [Android component checks](android-components.md) passed 32 cases. The [notice tests](native-notice-review.md) passed all seven against fresh maps and the cached billing library.

| Independent comparison | Files | Bytes | Aggregate SHA-256 |
| --- | ---: | ---: | --- |
| Full LF checkout and extracted standard source kit | 886 | 95,880,430 | `52e01c6f3d0b57225a1a29ece5b16eb6ffdcb91c9111c3d4c423d1005e86004a` |
| Two iOS exports from the Apple kit | 885 | 87,348,493 | `4fe5e667eb1e48651eca702c10ea5f2c39dc75c06b7467854f216575d9422f3d` |
| Shared media | 883 | 79,421,360 | `b32fa037fc57cf9523365453cb877429291102c045cf2aa24a338350b8acb84c` |

The archive check compared the mobile ZIPs with their two source directories and receipts. Three runs produced the same web ZIP. Portable delivery passed all 729 comparisons against the raw export. The Windows launcher opened all fourteen plots after the opening win.

The extracted package retained the guest after the switch from `b761e19`. All eight return journeys, 32 interrupted finishes, 24 map recoveries, 18 opening cases, 48 Last volley reviews and seven practice returns passed. The browser checks included 160 Shop views, 64 Season views, 16 podium cases, 18 deck runs and 120 practice-row alignment checks. These runs tested the guest and the in-memory host.

At 8 Mbps with 150 ms latency, a cold Chromium visit reached the first playable screen in 4,953 ms and all fourteen plots in 6,415 ms. The opening gesture started one music stream with one request. A WebKit run reached playback 87 ms after the tap. The strict [pencil](stroke-exit.md) and [music switch](music-switch.md) probes passed on the ZIP. The latter recorded 1,225,728 frames at 48 kHz without gaps. These timings describe individual browser runs.

| Local file | Bytes | SHA-256 |
| --- | ---: | --- |
| Witlands-source-ecffdd6.zip | 84,366,297 | `8f0f68f4890db5b66a6a7156b136c751cb5e5710622094c7058fed3fedca1a8e` |
| Witlands-iOS-source-ecffdd6.zip | 84,366,414 | `bdaa53e8e84c029e7b4ec1bac3749bd83c888f0eb41e61624c54f6001b83e122` |
| Witlands-mobile-ecffdd6.zip | 85,633,796 | `a1e7cb3d808698b57a1b2432e271990776dcc61a15636e763fad55ee55db738a` |
| Witlands-iOS-ecffdd6.zip | 82,170,821 | `3a19e4909247beae4e9654afe74381ca7eb2e872450ec9eec207d27d342a77ed` |
| Witlands-playtest.zip | 83,183,698 | `c27a873e5fdd9f0916c5d823d8325f60431e4a1c4814e073feefd654fd54ec38` |
| witlands-ecffdd6.bundle | 342,197,850 | `e7e13644ed4485564605e6a879cee1f53297166398818e14d03e6f2aa06be591` |

The phone ZIPs contain build inputs. Signing, the final Android manifest, actual Pods and SDK privacy aggregation, device playback and credentialed integrations remain open. No credentials are embedded in these builds.

## Six island arrangements and siege rehearsal · b761e19 · 1 January 2027

The [clean checkout](https://github.com/Kerim-Sabic/goty/commit/b761e19ecfa9eb1e8cf0eb918481e48a5b328f5a) passed all 922 tests with the exported mobile directory and a local PostgreSQL fixture. The clean checkout and both extracted kits passed TypeScript. Both generated iOS projects passed the original configuration checks and rejected nine deliberate changes each. Each privacy review found 13 bundled manifests among 34 local podspecs. PurchasesHybridCommon still needs resolution by CocoaPods. Android prebuild uses a template debug key. Neither platform has a signed binary.

| Repeat comparison | Files | Bytes | Aggregate SHA-256 |
| --- | ---: | ---: | --- |
| Full LF checkout and standard source kit | 873 | 94,979,800 | `11a546d7177dcc5d049f2a0798c72440f0ebd8fe5552838ed2031da55658bd2a` |
| Two iOS exports from the Apple kit | 872 | 86,508,228 | `a6c2815714422c254c3cdfe2c89075c7eac30eb94836d6cfc63939686a3b7e1a` |
| Shared media | 870 | 78,640,832 | `65b339d61aaae3cbfc94597585c72428c10f5b9993caee3a2de5cc3e12f40110` |

The archive checker verified both mobile packages against both source directories. The three web packages matched on this host. Portable delivery passed 729 checks against the raw export. The Windows launcher reached the first island with 14 plots. A cold Chromium run at 8 Mbps and 150 ms delay reached its first playable frame at 5,062 ms and all 14 plots at 6,651 ms. The ZIP passed all eight return scenarios including an upgrade from 4654ce7.

| Local file | Bytes | SHA-256 |
| --- | ---: | --- |
| Witlands-source-b761e19.zip | 83,548,222 | `b583c5de24478e80cd04a647b356a3b3afb4202f9d5c0173e96db3680f96bb06` |
| Witlands-iOS-source-b761e19.zip | 83,548,339 | `c8f21d30ee650bc1d939713d812d61dafe604c56be66e48913d89415dd542b90` |
| Witlands-mobile-b761e19.zip | 84,781,456 | `8a7f7c1c34bc336957cc9ea3779b032d9f806c98fad51a7b7e9c81db9348b71b` |
| Witlands-iOS-b761e19.zip | 81,355,008 | `c9ffe168b8ccc13df98815a1978575ce6bf0dc373249afa89b5e78fcae00101f` |
| Witlands-playtest.zip | 82,378,062 | `3f5e3065df0bc403e72f818109519110ad8000d94ff5cf1f97ff388b0ed7dd78` |

## Island controls and music · 4654ce7 · 1 January 2027

[Clean commit](https://github.com/Kerim-Sabic/goty/commit/4654ce7d1ed39cb8048ee2b2e777fdf113a3022c) passed 891 tests with local PostgreSQL and the mobile export mounted. All three installations used the offline lock and passed TypeScript. Both kits had 1,248 inputs. The iOS variant left 1,245 of them untouched.

| Source of repeat | Files | Bytes | Aggregate SHA-256 |
| --- | ---: | ---: | --- |
| Full LF checkout and standard source kit | 869 | 84,833,522 | `423eda9dce84662c7554fd0fb8882ed76a5f62208a1c206201412bd81c522dbe` |
| Two builds from iOS source | 868 | 76,388,182 | `814f7dd940124b1f19b14fd31e7a9bc177cd6f7025b6a305754235682b1a7a42` |
| Shared media | 866 | 68,555,966 | `8c083e73ea0464b2ff5bd995d7f62c3594affa82462127a03697454f6ff34ff4` |

The standard Hermes programs were 8,325,404 bytes for Android and 7,839,928 for iOS. All archive entries matched the reference exports. Both iOS project reviews detected all nine mutations. The Android template has a debug key. The iOS projects have no installed Pods. The archives contain build inputs. Native linking, signing, testing on phones and store verification are still open.

| Local file | Bytes | SHA-256 |
| --- | ---: | --- |
| Witlands-source-4654ce7.zip | 73,488,443 | `941e02136f521691d5438cd04f3feeb4c7adf672b7c5677981f9162948e9bbcd` |
| Witlands-mobile-4654ce7.zip | 74,700,967 | `18a27a8b586735b53288b4693d7d010cf9e89b59fb4f179b23a8fee80cd71638` |
| Witlands-iOS-source-4654ce7.zip | 73,488,560 | `63f568d4bb76953b8e2808b30cb128b52d101909dfcbc0830da7c1ae97719f41` |
| Witlands-iOS-4654ce7.zip | 71,290,977 | `4a882687d2e2840ade8a9b3e33f4f58d654bada8dfd80d5abca8bc00273c16a3` |
| Witlands-playtest.zip | 72,318,909 | `87d89d366ebecf8babc8c37d0603d484a85579723bd6b1bd058e91e412be6764` |

The web ZIP matched across three packs. The raw and extracted hosts passed 729 wire checks, including inspection of the private compressed files. The Windows launcher chose an available alternative port. A Chromium guest reached all fourteen plots there and claimed the grove with 62. The extracted game passed 32 game endings, 24 map recovery paths, 18 startup checks, eight return cases including an upgrade from e18f6e7, keyboard journeys, practice returns, plot retries, outfit guidance and the resource guides. In the throttled mobile check the first lock was ready at 5,042 ms. See [matched transfer timings](portable-wire.md).

## First move and Workshop · e18f6e7 · 1 January 2027

[The clean source](https://github.com/Kerim-Sabic/goty/commit/e18f6e79ad9d989b9853bb545694aa20d34c23db) passed 879 tests, including the isolated PostgreSQL fixture and the mobile export check. Both source kits carried 1,243 files, with 1,240 unchanged by the iOS substitution. The full source and both variants installed the locked 568 packages offline and passed TypeScript.

| Input and repeat | Files | Bytes | Aggregate SHA-256 |
| --- | ---: | ---: | --- |
| Full LF checkout and standard kit | 869 | 78,683,841 | `ef36aad24b00d57fc42f14e4e6f06535853838c316ee7579b3a83ffa1adc95cc` |
| iOS variant, two exports | 868 | 70,251,706 | `79da7b8a8e3a2e1dce4057b918b1ec0dbabef80fab4cbc918e9709535cbbb2d6` |
| Common media | 866 | 62,425,403 | `ba3a12588266600cb6d38717db6b75beaf552bd8033dca428fad7c9a14a3a26b` |

The standard Hermes programs measured 8,314,904 bytes for Android and 7,831,304 for iOS. Every member of each archive matched its reference. Android prebuild and iOS project inspection passed, including rejection of nine mutations per iOS project. The generated Android template still has its debug key. Both generated iOS projects lack installed Pods. Signed binaries, store checks and on-device play remain outstanding.

| Local file | Bytes | SHA-256 |
| --- | ---: | --- |
| Witlands-source-e18f6e7.zip | 67,337,830 | `8b76b9672b5b7de86317175590c77367e218dcd4f775ea5181cf095f38ee5b2e` |
| Witlands-mobile-e18f6e7.zip | 68,581,652 | `6eb6d94dba8e69714312d4d946c484f2155d2eabc8e815101132eb8bf2311f65` |
| Witlands-iOS-source-e18f6e7.zip | 67,337,947 | `53fa470477246b8c64bb25d13d8ff49ba443439b54e257891c10d9f73dc0b3b8` |
| Witlands-iOS-e18f6e7.zip | 65,178,115 | `47000103b4ee74b7ec0531bd30bd8fe87812be1f8c1771aa130ed44382bc7138` |
| Witlands-playtest.zip | 67,372,995 | `5d73c7a09f39138cb4a72bb6d1a275817573986746bf386a35846a9551e36776` |

Three packages of the same web export produced the same ZIP. The extracted game passed 32 round finishes, 24 map recoveries, eight return journeys including upgrade from 70befa5, 18 opening checks, keyboard play, the five practice returns, Workshop, First move and One more. In the throttled mobile profile the first lock was ready at 5,909 ms. The following music and interface changes on development require their own export.

## Source parity · 70befa5 · 1 January 2027

The Discovery shelf imported calibration outside the previous source list. The kit now carries that JSON, and a case-sensitive check resolves literal relative dependencies against the actual kit file set. A clean LF checkout and two extracted kits each installed the 568 locked packages offline and typechecked. With the standard kit, 1,225 members occupied 70,135,869 bytes before compression. The exclusion total was 235,670,412 bytes.

| Output | Files | Bytes | Tree SHA-256 |
| --- | ---: | ---: | --- |
| Standard, Android and iOS | 857 | 78,274,241 | `de372a32528a7571eb1fda48c0e70d1c56653b7bf161f28d5c2799b7511778f0` |
| CocoaPods input variant, iOS only | 856 | 69,897,598 | `49da45ceea9b616ee0bd962f64d12b91708b515a68f1deb27a402ecbe2b26fba` |

The full LF checkout and standard kit matched byte for byte, including 854 media files totaling 62,124,191 bytes and 1,695 Android and 1,694 iOS modules. In a CRLF checkout, each Hermes payload differed in 40 bytes, at offsets 12–31 and the final 20. Two iOS-only exports from the separate kit matched. Both mobile ZIPs passed member verification. Prebuild inspection ran on Windows and WSL. CocoaPods linkage, Android signing and native execution remain open.

| File | SHA-256 of ZIP |
| --- | --- |
| Witlands-source-70befa5 | `eadc4e7c471c625f40773a9eef5d103d20b20f6f15e735174606ccce7210f5cd` |
| Witlands-mobile-70befa5 | `f3f25a6ddb618d7b461516414d41e546c0e87268177201aa024e43f5a8e6aee0` |
| Witlands-iOS-source-70befa5 | `6e3c3052559d1710ebd5b2b7864ac947ab82a5ab9f952531fdcf8a0572af6024` |
| Witlands-iOS-70befa5 | `dbe481a81efb7aa7b62f14ceacc4579a7f6e3c732b70bcf9efc5abfc4a5a87e2` |
| Witlands-playtest | `48191a9639a99edffd876a466210b1eda3540ff0c3a2bf72a7ff43bb2542e8c1` |

## Flight and quiz recovery · 1 January 2027

The clean checkout and the standard source kit at `051dfc4` gave identical exports. The 816 files occupied 77,539,838 bytes. That includes 813 shared media files (61,627,844 bytes), Android Hermes (8,145,296), iOS Hermes (7,661,268) and metadata (105,430). Both scans reported zero flagged paths. The ZIP measured 67,623,472 bytes with SHA-256 `1bf81ba71cb9bbb2407159728f0594dc3c55b38c3d061e6a0ee83aa94d91356c`. All 764 tests passed with local PostgreSQL and MOBILE_EXPORT_DIR. Use the dedicated Apple kit for the CocoaPods project.

## One Line and puzzle sound · 1 January 2027

The full checkout and [source kit](mobile-kit.md) at `be531b0` produced the same 816 files and 77,529,150 bytes. The aggregate SHA-256 was `27f448892cc5e63486709f1c7a7543bcecff1154722a3b22e9db8e5670fc9520`. Android bytecode measured 8,139,924 bytes and iOS 7,655,952. All 813 media files matched at 61,627,844 bytes. The scan found no private path markers. The clean run passed 761 tests including PostgreSQL. Exporting Hermes does not install native dependencies or exercise in-app purchases.

| Preserved input | ZIP bytes | SHA-256 |
| --- | ---: | --- |
| Exported payload | 67,618,222 | `6c8ca1349b761ac9503ad718ee3f1343aa3eeb8f69004dfb9e3b23fa4a1a77d4` |
| Native source kit | 66,477,296 | `2ab494262a8756f3f5761bdbc6ce0ebccb7a91a496cf49e2ffccda66a4cfc3ab` |

## Rebuild with the source kit · 1 January 2027

For `a97cad5` the full checkout and [separate kit](mobile-kit.md) produced the same 813 files. The combined payload measured 77,517,799 bytes. Its aggregate SHA-256 was `dec3836e358c640ffad1e7ad64a93abcca9c586d55d36133db7d0d4cf510709a`. The two Hermes programs measured 8,138,212 bytes for Android and 7,654,032 for iOS. All media matched at 61,620,509 bytes. Each ZIP member was read back and matched to the second run.

| Preserved input | ZIP bytes | SHA-256 |
| --- | ---: | --- |
| Build source, 1,157 files | 66,469,060 | `b55c599f7a85c4811a244a0c5975325438320c9ede70aea055d2bc2dfc82c0e6` |
| Exported payload, 813 files | 67,610,035 | `471fac64de0b948c473b6bec53fc6485240c7b0dbc8d5f6512672993d8aa2dca` |

The source omitted 209,856,296 bytes of tracked material. Both clean installations passed TypeScript. The full checkout passed 761 tests with PostgreSQL and no skips. Both native prebuilds and the clip module discovery checks passed on the smaller tree. The generated iOS project rejected nine deliberate changes. No signing, cloud build or device installation was attempted.

## Clean build on 31 December 2026

The two commands above ran against the same clean Windows checkout of `bb79e25` with Node 24 and a locked offline install. Both comparisons matched. The scan found no matching path markers and detected no source edits during either run.

| Payload | Files | Bytes |
| --- | ---: | ---: |
| Shared media | 810 | 61,620,509 |
| Android Hermes | 1 | 8,077,400 |
| iOS Hermes | 1 | 7,651,452 |
| Metadata | 1 | 105,046 |
| Total | 813 | 77,454,407 |

The helper's aggregate SHA-256 was `067cc24c4dc35a9cf697bfa1eeeb0d5cf1f60b42e75b27a3c97fe8d91b71edf8`. The local ZIP of those 813 files measured 67,602,636 bytes with SHA-256 `5a52f038ebf80eb11e173d8ac8e471dfb19a7b8da7cf466cd78cf22f859c15ad`. Each archived member matched the corresponding file in the second export. Source maps, machine paths detected by the scanner and temporary build folders were absent from the ZIP. With `MOBILE_EXPORT_DIR` pointing to the first export, the full suite passed 761 tests with local PostgreSQL and zero skips. The ZIP contains inputs for native builds. No installable binary was signed.
