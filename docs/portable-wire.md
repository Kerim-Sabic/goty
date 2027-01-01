# Portable wire · brotli 11 in the ZIP · 1 January 2027

The portable ZIP now ships CanvasKit and every Expo JS file of 64 KiB or more with a brotli 11 copy (`<path>.br`). The portable host serves that copy when the browser accepts `br`. Public URLs, identity bytes and identity ETags do not change. A raw checkout or a loose Expo export keeps the host's on-the-fly path (brotli 4, gzip 5).

`tests/portable-wire.mjs` compares a raw export host with the unpacked candidate. It touches loopback only and does no build or host launch. Reports go to `.cache/quality/claude/renderer/portable-wire/<raw>-<candidate>-<ts>/report.json`.

```powershell
node tests/portable-wire.mjs 8636 8637 3          # wire checks, 3 matched browser pairs, then media checks
node tests/portable-wire.mjs 8636 8637 --wire     # wire checks only
node tests/portable-wire.mjs 8636 8637 3 --dir <unpacked web folder>   # also checks every .br file found on disk
```

## What it checks

Raw HTTP on both hosts. Nothing decodes or adds headers on the test's behalf.

- **Paths checked:**
  - `/canvaskit.wasm`, with and without its `?v=` query;
  - the entry bundle and both lazy chunks, one of which is 67,743 bytes, just over the 64 KiB cut-off;
  - the public notices;
  - after the browser runs, the first-play images, sounds and fonts that were actually requested.
- **Encodings:**
  - The identity response matches the size and bytes of the public file.
  - Requests for `br`, for `gzip` and with Chromium's own header all decode to the identity bytes.
  - Compressible files vary by `Accept-Encoding` and have a distinct ETag per encoding.
  - `identity;q=0` alone gets 406.
- **Stored files:** already-compressed media and stored files get no `Content-Encoding`, advertise byte ranges and have one ETag.
- **HEAD:** the headers match GET, with no body.
- **Conditional requests:** each ETag, its weak `W/` form, `*` and a list all return 304 with no body. An identity ETag does not validate a brotli body.
- **Ranges:** head, tail and middle ranges return identity bytes with the correct `Content-Range`.
  - Inverted ranges and ranges past the end get 416.
  - `If-Range` with the identity ETag keeps the range; with an encoded ETag the whole file is sent.
  - A multi-range request gets the whole representation.
- **Hidden copies:** `.br`, `.gz`, `.brotli`, `%2ebr`, `/web/…` and prefixed variants of the wasm and JS paths all get 404. With `--dir`, the same applies to every precompressed file found on disk.
- **Same on both hosts:** `index.html`, public bytes, identity ETags, `Cache-Control`, `Vary`, status codes and every range answer.
  - The renderer meta still equals the identity digest of `/canvaskit.wasm`.
  - Only brotli sizes and brotli ETags differ.
- **Browser runs:** fresh, serial Chromium at 390 × 844 with touch, throttled to 8 Mbps and 150 ms (the `first-play` mobile profile).
  - Pairs alternate order (raw then candidate, then candidate then raw).
  - Each run opens the game from an empty profile, waits for the first playable opening, makes real touch taps on `+` and Lock, then waits for all 14 plots on the map.
  - The run checks for page errors, off-origin requests and exactly one versioned renderer request.
  - It checks that the renderer cache holds the identity bytes under the public digest, and that a warm reload of the map fetches no renderer.
  - Non-audio request paths must match exactly. The game picks sound takes at random, so audio is compared by sound family.

The wire checks run first on both hosts, so each host's in-memory compression cache is warm before any timed run. The raw host's one-off brotli 4 cost on the first request (about 140 ms for the wasm) is therefore left out of the raw timings.

## Results, raw 8636 against candidate 8637

`PASS portable wire 1254/1254 checks`. Chromium advertised `gzip, deflate, br, zstd` to `http://127.0.0.1` and received brotli for the renderer on both hosts.

| Public file | Identity | Raw br | Candidate br | Gzip (both) |
|---|---:|---:|---:|---:|
| `/canvaskit.wasm` | 8,076,553 | 3,177,276 | 2,512,035 | 3,281,632 |
| Entry bundle | 5,165,785 | 1,272,549 | 1,005,294 | 1,335,637 |
| Lazy chunk | 1,294,925 | 299,764 | 241,971 | 310,154 |
| Lazy chunk (67,743 bytes) | 67,743 | 16,315 | 13,749 | 16,317 |
| Fonts, not in scope | 90,628 / 98,340 | 48,328 / 51,363 | unchanged | unchanged |

Images and sounds are served as stored bytes on both hosts, with byte ranges.

| Three matched pairs | Raw median | Candidate median | Per-pair change |
|---|---:|---:|---:|
| First playable opening, ms from navigation | 5,788 | 4,855 | −909, −933, −990 |
| All 14 plots on the map, ms | 7,087 | 6,176 | −903, −910, −987 |
| Bytes on the wire until the plots | 5,466,329 | 4,533,833 | −932,496 in each pair |
| Renderer on the wire | 3,177,568 | 2,512,327 | |
| Warm reload to all plots, ms | 593 | 582 | no renderer request |

The saving per pair, about 0.93 MB, matches the brotli difference for the wasm and the JS the opening loads. At 8 Mbps that is about 0.93 s, which is the measured change. An earlier run with an overstrict path check gave the same deltas (−932 to −989 ms to the opening).

The build step in `tools/pack.py` rewrites CRLF to LF in `privacy.html`, `delete-account.html` and `notice.css`. The probe compares these after normalising line endings and records them under `normalized`.

A second run with the extracted web directory and `--wire` passed 707 checks. The packager created three identical 69,913,198-byte archives. [The archive check](../tests/portable.py) decoded each JavaScript chunk and CanvasKit and compared them with the source export. The package carries one copy of each file and uses the included Node host. Unpacked web folders use private compressed storage paths and depend on the supplied launcher to negotiate the public URLs. Use an ordinary Expo export for other hosting environments.

On the unpacked build, `startup-play` passed eight Chromium and WebKit locale journeys. `renderer-store` exercised storage recovery in both browsers. `return-play` passed eight guest scenarios including a swap from the previous package. Strict mobile `first-play` confirmed the landing and press sounds.

The timing comparison covered Chromium only. It excludes the first uncached host compression, automatic port choice, native clients and real networks.
