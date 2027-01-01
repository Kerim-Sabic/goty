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
