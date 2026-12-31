# Upstream notice texts for native code

`tools/native-upstream.py` supplements [the local evidence check](native-notice-evidence.md). It retrieves notice texts from public upstream repositories at immutable commits, pins each text and its copyright lines by SHA-256 and records the evidence for each revision.

## Included in Android · 1 January 2027

Settings → Credits and licenses → Libraries includes [seven additional texts](../licenses/in-app/android.json) on Android. Only the reviewed linked IDs below are admitted. The complete contents are searchable by library name and selectable offline. Candidate texts stay outside the catalogue. This check supplies attribution evidence, with no legal judgment or claim of coverage for a final app.

The offline verification of 39 cached source and metadata files reported seven linked notices and 20 candidates. Ten tests passed, including a guard against promoting a candidate by changing its manifest status. A fresh three-platform export and six [notice checks](../tests/notices.py) found all seven titles and complete original bodies in the Android bytecode. Those titles were absent from the iOS bytecode and web chunks. The resulting Android list has 65 package entries plus seven library notices. The 63 Play Billing entries remain separate.

## Linked and candidate

A text is **linked** when its exact revision follows from pinned local inputs. It is a **candidate** when the revision is plausible but local inputs do not prove it was built. Each entry in [the manifest](../tools/native-upstream.json) lists its basis.

| Component | Status | Basis |
|---|---|---|
| Hermes `LICENSE` | linked | The local AAR's SHA-1 equals Maven Central's published SHA-1. React Native names tag `hermes-v260318099.0.5`, which resolves to one commit. The binary records no Hermes commit, so the link rests on the tag. |
| fbjni 0.7.0 `LICENSE` | linked | Maven SHA-1 match. React Native pins 0.7.0. Tag `v0.7.0` resolves to one commit. |
| LLVM libc++ and libc++abi | linked | The shipped `libc++_shared.so` in both AARs records `toolchain/llvm-project d8003a456d14…` in its `.comment` section. |
| Folly, glog, double-conversion | linked | Maven SHA-1 match for React Native 0.88.2. Its Android build downloads the versions in `libs.versions.toml`, and `libreactnative.so` defines their symbols. |
| Hermes llvh, regex, asmjit, Boost | candidate | In the Hermes tree at the linked commit, but not observable in the stripped library. |
| fmt, fast_float, Boost (React Native) | candidate | Declared by the build file; no exported symbols. |
| Skia and its nine dependencies | candidate | See below. |

Result on 1 January 2027: 7 linked and 20 candidate texts retrieved and verified, 0 errors.

## Decisive ambiguities

- **Skia commit.** No local file or publisher metadata records the commit used to build the 154.0.0 binaries. Shopify's `skia-m154` tag points `externals/skia` at `2a9b593b…`, whose milestone is **152**. The local headers say 154, and all 98 `include/core` files match the `chrome/m154` head `45acf92b…` by git blob hash. Both commits pin identical revisions for Expat, FreeType, HarfBuzz, libgrapheme, libjpeg-turbo, libpng, libwebp, Wuffs and zlib, so the dependency texts are probably right. The Skia commit stays unproven. The publisher's build record would settle it.
- **Hidden code.** Hermes and the React Native libraries are stripped. Code without exported symbols cannot be attributed from the binary.
- **Several license files.** fast_float ships MIT, Apache and Boost texts, and FreeType offers two licenses. The manifest records the files as published and makes no choice between them.
- **libc++ build IDs.** `libc++_shared.so` names two Android clang builds (11695104 and 12285214). Both name the same LLVM commit, which the texts follow.

## Carrying a verified passage into the app

1. Run `--fetch` in a clean cache, review each new text, then `--record`.
2. At build time, copy texts from the verified cache into the native notice set, keyed by manifest `id` and checked against its `sha256`. Keep the full file, not just the copyright lines. `attribution` in the report shows those lines for review only.
3. On Android, extend the generated in-app catalogue the way the billing notices are handled. On iOS, use the same catalogue or a settings acknowledgement page.
4. Ship linked texts as linked. Before a candidate ships, resolve it (for Skia, through the publisher's build record), or label it a candidate in the release record. The tool does not decide whether a text satisfies any license.

## Reproduce

```sh
python3 -B tools/native-upstream.py --fetch --cache .cache/native-upstream    # 39 small text files, read-only HTTPS
python3 -B tools/native-upstream.py --cache .cache/native-upstream --json native-upstream.json
python3 -B tools/native-upstream.py --cache .cache/native-upstream --check-android
NATIVE_UPSTREAM_CACHE=.cache/native-upstream python3 -B tests/native-upstream.py
```

Fetching accepts HTTPS from six listed hosts only, text up to 1 MB, and no binary content. Unauthenticated GitHub API calls are limited per hour. Offline verification needs the cache and the pinned Android inputs.

- Exit 1 reports changed text or attribution, a moved tag or branch, a changed published checksum, a dropped dependency pin, missing cache files or local version drift.
- The report names manifest ids, public URLs and project-relative cache paths only.
- The cache-dependent tests require both the upstream cache and the pinned local Android inputs. The catalogue hash test works from the checked-in files alone. After reviewing a dependency update, use `--write-android` with the verified cache to update the catalogue, inspect the diff, then export all platforms and repeat the [bundle tests](native-notice-review.md).

## Not covered

- iOS Hermes and the CocoaPods inputs are absent locally, so their texts cannot be linked.
- The Expo modules, SQLite and billing notices are already local.
- This is engineering evidence, not a legal review.
