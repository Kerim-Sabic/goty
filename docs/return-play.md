# Returning guest and interrupted map

After one real opening lock, the same guest returned with 62 points and one saved round. On the 8427 baseline a pending sheet left the map empty with Play again disabled and no status or retry for the entire 20,296 ms observation. On 8429, Chromium showed a polite loading message 517 ms after map mount and Reload island at 10,017 ms. One tap fetched the sheet, restored 14 plots and made Play again usable.

## Reproduce locally

Run from the game root with the named exports already serving. Use fresh browser contexts and keep the two builds on separate loopback ports.

```powershell
node tests/return-play.mjs 8427 8418
$env:RETURN_REQUIRE_FIXES='1'
node tests/return-play.mjs 8429 8427 stall cache webkit warmWebkit cut interrupt unavailable swap
node tests/return-play.mjs 8429 0 bodyWebkit cut
```

The first port selects the target. The optional second port supplies a previous export for the swap. Zero skips it. With no profile names, all standard cases run, including swap if a previous export is supplied. The additional bodyWebkit case holds an incomplete response after its first 1,024 bytes. Strict mode requires the polite status, bounded retry and static validators. Baseline mode records those findings while still requiring the guest journey to recover.

Each profile starts at the root with touch input, increases the ruler from 22 to 23 cm, locks, and checks saved rounds without writing storage. The test returns to the selected plot, taps another score and back, then opens Play again without scoring another round. It checks frame samples for a live action before plots, the home score's visibility and center hit test, and saves screenshots at key steps. Inspect the PNGs as well as the timing marks. DOM visibility alone cannot prove a compositor frame.

A temporary HTTP proxy listens on loopback, forwards only to the chosen exports and keeps normal browser caching enabled. It records response body bytes by request phase. No Playwright routing or mock service worker is involved. Counts exclude headers and direct diagnostic probes. Requests started just before a phase change count toward that earlier phase. JSON excludes cookie values, query strings, storage contents and response bodies. Each run prints its directory under `.cache/quality/amrudin/return-play/`. See each profile's `report.json`.

## Transfer observations

One run per row. First includes the opening and capture. Return closes the last tab and opens a new one in the same browser context. Reload uses the normal browser reload in that new tab. Selection and replay requests are counted separately. The browser profiles were Chromium 390 × 844 and Playwright WebKit iPhone SE 320 × 568.

| Port | Browser | First bytes | Return bytes | Reload bytes |
|---|---|---:|---:|---:|
| 8427 | Chromium | 8,053,228 | 878,601 | 878,536 |
| 8429 | Chromium | 8,053,529 | 5,007 | 245,436 |
| 8427 | WebKit | 6,289,444 | 5,974,044 | 3,492,219 |
| 8429 | WebKit | 6,289,745 | 5,974,345 | 3,492,219 |

Chromium reused the JS and terrain on both builds. On 8429 the Pip image and CanvasKit revalidated with 304. Audio accounted for 873,594 bytes on the baseline return, zero on the revised return and 240,429 on the revised reload. Audio varies between visits. WebKit downloaded both JS and CanvasKit again after closing its last tab. On reload it reused JS but requested CanvasKit without a validator and downloaded 3,177,276 bytes plus all three terrain sheets.

The cache profile probes actual static URLs independently. On 8427 the bundle, CanvasKit and terrain lacked validators and returned 200 for wildcard If-None-Match. On 8429, matching GET and HEAD and wildcard GET returned 304 without a body, an unrelated tag returned 200, and 64-byte identity ranges returned 206. For JS the Brotli, gzip and identity bodies measured 1,194,628, 1,254,835 and 4,866,151 bytes. CanvasKit measured 3,177,276, 3,281,632 and 8,076,553 respectively.

## Verified renderer reuse

The WebKit reload still transferred 3,177,276 bytes of CanvasKit after adding HTTP validators. A versioned URL, forced HTTP cache reuse and a separate Cache Storage entry also left the transfer in place in the tested Windows browser. The loopback host now supplies the SHA-256 digest of the installed renderer in the bootstrap HTML. It keeps HTML and game APIs outside the HTTP cache. Each compressed representation gets its own validator. A partial response resumes only when its validator matches.

The browser stores a single record containing the digest and the 8,076,553 public bytes after successful initialization. The [IndexedDB transaction](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB) replaces the same record across updates. The page [computes the digest](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest) on read. If the bytes or version differ, storage is unavailable or the bounded read fails to finish, it fetches the file normally. An unmodified static host skips this optimization. No player, cookie, response header or API payload enters this record.

Run the following checks on the packaged host. Use an older build for the second port.

```powershell
$env:GAME_URL='http://127.0.0.1:8433/'
node tests/renderer-store.mjs
$env:RETURN_REQUIRE_FIXES='1'
$env:RETURN_REQUIRE_RENDERER='1'
node tests/return-play.mjs 8433 8427 warmWebkit cache swap cut bodyWebkit stall
```

On 8433, WebKit transferred 6,292,248 bytes on first play, 2,799,507 on opening another tab after closing the first, and 317,304 on reload. Neither repeat fetched the renderer. Chromium transferred 8,056,032, 7,303 and 247,797 bytes respectively. The audio contribution varies. Both retained the one original 62-point round and could play again.

A separate run forced fresh HTTP transfers on every browser request. On both engines a valid copy supported a blocked renderer request, and a stale or damaged copy was replaced. Unavailable storage, an indefinitely pending open, a refused write and a plain static page all reached the first control on two visits. The cache only holds the graphics engine. It cannot launch the game by itself.

## Extracted build 0eccaa3

All nine cases passed on the extracted package, including a 1,024-byte partial body in WebKit, a timed out request in Chromium and a live change of builds from `07e7cce`. The 90 shared static paths tested matched byte for byte. The new entry script loaded and the browser kept the original 62 points and one round. WebKit reload transferred 317,304 bytes. Neither engine fetched CanvasKit on either repeat in its cache profile. The separate renderer storage suite passed five profiles per engine. [Screenshots of retry, return and expiry](../design-log/returning/README.md).

## Recovery and build changes

- The interrupt and webkit profiles withhold Petalreach's base terrain, reload during that download, then release it. While held, no plots or scores were exposed. Tapping the disabled primary stayed on the map. On 8429 the WebKit status appeared after 533 ms. The saved selection, score and controls recovered.
- The unavailable case returns HTTP 503. The cut case closes the connection after 1,024 of 157,914 bytes. Both recovered via Reload island. On 8429 the Chromium retry used If-Range with two 206 responses of 1 and 156,890 bytes. On 8427 it fetched the whole sheet again.
- In `8429-1798736395918/bodyWebkit`, the proxy withheld the remainder after the first 1,024 bytes until a replacement request restored the map. WebKit showed status after 513 ms and retry after 10,016 ms. The replacement transferred 157,914 bytes. Plots appeared 338 ms after the retry control appeared. The earlier connection did not have to complete. The test reads button visibility directly because a locator can observe the retry before the next frame records its timestamp.
- The swap profile changes the proxy's upstream from one real export to the other while keeping the visible origin and browser storage. From 8427 to 8429 the script changed from `index-34d0386b…` to `index-cbb7eb76…` and stayed current on reload. All 90 shared static paths tested had identical identity bytes. No stale use was observed. The older cache reused the original unversioned CanvasKit without contacting 8429. This pair cannot prove a changed file at that same URL would refresh within the old 30-minute freshness window.
- No service worker registration, controller or worker-served resource appeared in these test contexts. Both common worker script paths returned 404. Existing personal profiles, physical devices, browser process restarts and fully offline launches were outside the check.

Evidence directories for the paired runs were `8427-1798736169190` and `8429-1798736198785`. Compare `stall/returning.png`, `stall/stalled.png`, `stall/played.png` and `webkit/returning.png` in each.

## Slow renderer reads on 1 January 2027

On 8558 a returning WebKit profile downloaded 3,177,276 bytes of compressed CanvasKit a second time. Its score and map survived. The network trace alone did not isolate the cause. The test now records timing for the browser's database open, cache hit, transaction completion, digest and fetch, without logging any asset, save or account values. Five concurrent WebKit returns then completed the open through digest in 212–238 ms. Those repeats all passed the old 250 ms budget. Holding delivery of the real browser digest for 350 ms deterministically caused a second download in Chromium.

The page still gives a blocked database open 250 ms. Once a read has started, it allows a further 750 ms for copying and verification. A missing record, version mismatch, rejected digest or unavailable database takes the network path without waiting for the deadline. A broken check cannot hold up launch indefinitely.

On 8559, five concurrent WebKit returns each fetched the renderer once across opening, returning and reloading. Their measured read and verification times on return were 243, 244, 259, 262 and 218 ms. Both engines passed all seven storage profiles. The new cases delay a valid digest by 350 ms or withhold it for the visit. The former used a single download over two launches and the latter fell back to a second download. These are controlled browser delays. The concurrent runs used ordinary browser storage.

Reproduce with the commands above, substituting the current packaged origin. Run `node tests/return-play.mjs 8559 0 warmWebkit` in parallel processes for the concurrent case. Each run now has a separate process suffix to avoid colliding evidence directories.
