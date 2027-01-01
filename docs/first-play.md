# Cold guest launch through the first capture

## Integrated interface · 1 January 2027

Port 8577 uses a drawn action face. The noFace case blocks the remaining lock artwork and gradient path. Lock worked, with reveal 14 ms later and plot controls 127 ms after Map. In one bounded high-latency Chromium run the control was ready at 5,774 ms with 4,809,857 encoded bytes, change took 12 ms, Lock occurred at 6,028 ms and reveal took 14 ms. Map appeared at 7,100 ms and plots at 7,206 ms. These are single browser observations. Smaller Chromium and WebKit, delayed or missing cat and renderer, and script failure with recovery also passed.

## Extracted playtest 0eccaa3

In a fresh 390 × 844 Chromium session at 8 Mbps with 150 ms network latency, first content appeared at 212 ms. Both pieces and the lock were ready at 5,920 ms. A real automated tap landed at 6,139 ms. The reveal followed 13 ms later. The map appeared at 7,244 ms and all plots were interactive at 7,420 ms. The missing script, renderer, subject and button face cases, delayed subject and 320 × 568 WebKit launch all recovered. [Returning to the same island](return-play.md) measures the next session.

## Integrated build

[Inspect the paired screenshots](../design-log/first-light/README.md). On port 8426 the loading page stayed visible until React mounted the game. The initial screen and its font fallback no longer race. Both the splash removal and the first controls appeared at 5,403 ms on the throttled profile. The slider, arrows, lock and map button now have a fallback before the full artwork loads. A delayed specimen cannot open the lock or trigger the introductory arrow.

The loopback host negotiates Brotli or gzip for JavaScript, CanvasKit and fonts. It shares in-flight work and keeps at most 12 MiB of completed compressed responses. Byte ranges still read the original files. No player request or cookie-bearing HTML enters that cache. The two biggest early responses transferred 4,371,603 bytes with Brotli. They decode to 12,941,234 bytes. Other hosts have to configure their own transfer encoding.

```powershell
$env:GAME_URL='http://127.0.0.1:8426/'
node tests/startup-play.mjs
node tests/first-play.mjs 8426 mobile slowWasm stallWasm slowCat noJS noCat noFace noWasm chromium320 webkit320 chromium390
```

The first script checked content negotiation, body fidelity, HEAD lengths, ranges and refusal when all encodings are forbidden. Both browsers passed all four languages after an interrupted script load. In each case the player could retry with Enter, lock an estimate and navigate with icon art unavailable. Each failed image element was hidden while its symbol stayed visible.

## Intermediate builds

On 8424 the slow connection showed Pip and a loading message at the one-second screenshot. Both objects, their measurements, the plus control and a legible gold lock were visible at the first adjustment. One tap changed 22 cm to 23 cm. Locking revealed 30 cm and the tally settled at 62/100. The map showed terrain during the zoom. A second plot could be selected without another round.

Two details still lagged on that connection. The slider had a thin marker while its circular grip loaded, and the first map frame had text tabs before their artwork. The grip asset finished at 7,289 ms, after the opening lock. Both 320 px openings fit the viewport. WebKit showed a zoomed terrain view before the plot numbers appeared.

## Reproduce

With the corresponding local exports already running, run from the game root with the project's Playwright browsers installed.

```sh
node tests/first-play.mjs 8418 mobile chromium320 webkit320 chromium390 slowCat noCat slowWasm noWasm
node tests/first-play.mjs 8423 mobile chromium320 webkit320 chromium390 slowCat noCat noWasm slowWasm noFace noJS stallWasm
node tests/first-play.mjs 8424 mobile noFace noJS slowCat noCat noWasm slowWasm chromium320 webkit320 chromium390 stallWasm
```

The first argument is a numeric loopback port. Omit profile names for the eight common cases. Each profile launches a fresh browser at the root without a query, account or save fixture. The test filters requests to the chosen origin, blocks service workers and closes WebSockets. Chromium uses Fetch interception because Playwright routing suppresses the 8423 splash image at `/favicon.ico`. WebKit uses Playwright routing. The 8424 splash uses a separate PNG.

Open the printed `.cache/quality/amrudin/first-play/<port>-<timestamp>/<profile>/` directory. Compare `opening.png`, `adjusted.png`, `score.png`, `arriving.png` and `map.png`. The earlier `reveal.png` catches the moving tally. See `report.json` for resource paths, body and transfer sizes, screenshot intervals, first paint entries, input events and frame samples. Reloads have separate document clocks.

## Matched runs

One pass per row, in milliseconds from navigation. Mobile is Chromium 390 × 844 with 150 ms configured latency, 8 Mbit/s down and 1.5 Mbit/s up. Other rows use loopback at 320 × 568 or 390 × 844. No CPU throttling. The run directories ended in 1798735015207 for 8418, 1798735002128 for 8423 and 1798735068856 for 8424.

| Port | Profile | First content | Lock ready | Lock click | Map shell | 14 plots | Shell to plots |
|---|---|---:|---:|---:|---:|---:|---:|
| 8418 | Chromium 320 | 356 | 443 | 733 | 1801 | 1993 | 192 |
| 8423 | Chromium 320 | 64 | 440 | 760 | 1828 | 1930 | 102 |
| 8424 | Chromium 320 | 68 | 376 | 680 | 1751 | 1852 | 101 |
| 8418 | WebKit 320 | 440 | 784 | 965 | 2240 | 2537 | 297 |
| 8423 | WebKit 320 | 30 | 895 | 1107 | 2393 | 2677 | 284 |
| 8424 | WebKit 320 | 23 | 811 | 1005 | 2278 | 2555 | 277 |
| 8418 | Chromium 390 | 388 | 480 | 861 | 1931 | 2182 | 251 |
| 8423 | Chromium 390 | 88 | 468 | 855 | 1932 | 2045 | 113 |
| 8424 | Chromium 390 | 72 | 409 | 799 | 1872 | 1977 | 105 |
| 8418 | Mobile | 14000 | 14732 | 14900 | 15973 | 17240 | 1267 |
| 8423 | Mobile | 192 | 5763 | 5948 | 7018 | 7117 | 99 |
| 8424 | Mobile | 200 | 5830 | 5991 | 7107 | 7344 | 237 |
| 8426 | Mobile | 184 | 5836 | 6038 | 7119 | 7244 | 125 |

First content uses browser FCP. Ready requires both images loaded with nonzero width and the lock enabled. The script taps plus, verifies the ruler increased, takes a screenshot and taps lock. Click time includes automation and capture overhead. On 8424 the first sampled ruler change and reveal followed their respective clicks by 14 and 15 ms on mobile, 11 and 14 ms on Chromium 320, 12 and 14 ms on Chromium 390, and 22 and 88 ms on WebKit. These are DOM observations on animation frames. Screenshots span an interval and can show later pixels. The plot count measures mounting. Actual selection is checked after the camera settles by changing plot 7 to 6 and confirming one saved round.

## Mobile transfer

On 8418 the one- and six-second frames were white. The lock text was nearly invisible on navy while its face loaded. The first map frame showed controls over an empty gradient. On 8423 the status, gold fallback and terrain appeared but some map actions were blank squares. On 8424 the status appeared before either transfer finished, and the fallback stayed readable through the lock even though the gold face finished at 7,452 ms.

| Resource | 8418 start–end ms | 8418 encoded bytes | 8424 start–end ms | 8424 encoded bytes |
|---|---:|---:|---:|---:|
| JavaScript | 187–5273 | 4,862,252 | 186–2814 | 1,194,197 |
| CanvasKit | 5298–13641 | 8,076,553 | 187–4849 | 3,177,276 |
| Fonts | 13808–14274 | 286,800 | 5040–5381 | 149,109 |
| Images | 13812–18561 | 2,080,104 | 186–8937 | 1,371,061 |
| Audio | 14342–18244 | 766,986 | 5459–8398 | 526,557 |

Resource Timing counts completed response bodies through the trace cutoff, excluding HTML. The mobile totals at lock readiness were 13,472,383, 4,773,235 and 4,771,778 bytes respectively. Decoded 8424 JS and CanvasKit were 4,864,098 and 8,076,553 bytes. Media still streaming at trace end is excluded. WebKit did not report audio resource entries. These captures measure emulated browsers on one local host. They do not establish native device performance, field latency or total package size.

## Failure checks

All eight common journeys on 8418 and all eleven on each of 8423 and 8424 reached exactly one saved round and changed plot selection. Chromium fault cases use the unthrottled 390 px viewport.

- `slowCat` held Pip for at least 2.1 seconds and tapped the disabled lock. No round was recorded. On 8424 the floating hint was gone over the empty pedestal. The bottom instructions remained.
- `slowWasm` held CanvasKit for 2.1 seconds. Gameplay waited for it. On 8424 `stallWasm` showed retry at 18,025 ms and reached lock readiness at 18,775 ms after releasing the request without tapping retry.
- `noJS` and `noWasm` returned a local 503 until the visible retry reloaded the page. `noCat` recovered through the in-game retry. No result preceded recovery.
- `noFace` kept the gold button texture unavailable for the entire journey. The 8424 button remained legible and accepted the lock. Inspect `face-missing.png` for the fallback.

## First gestures during a cold download · 1 January 2027

On 8560 (39a1d48) a mobile run requested 36 effects before either specimen. At 6.51 s the question, labels and ruler were visible above a disabled Lock, with neither the football nor Pip on screen. On 8561 the two figures and the plinth started downloading while CanvasKit loaded. The images appeared with the ruler. In a separate recording, both taps and the landing were silent because the game correctly drops stale one-shot effects. The first audible puzzle feedback came during the transition.

On 8562 an empty-storage visit to the root also hints all three variants each of button, stretching and landing (38,133 encoded bytes). These are existing effects. AudioContext still handles playback and only the two mounted images enable Lock. A URL with parameters, existing local data or denied storage skips these hints.

| Fresh 390 × 844 Chromium, three runs | 8560 | 8561, images | 8562, images and effects |
|---|---:|---:|---:|
| Median first lock ready, ms from navigation | 7,283 | 5,741 | 5,708 |
| Range from controls to ready, ms | 1,798–1,827 | 13–20 | 13–15 |
| Median all fourteen plots, ms from navigation | 8,687 | 7,195 | 7,124 |

The first two versions alternated in order A B B A A B. The last three ran afterward. Use the same 8 Mbps, 150 ms profile above. These are small samples on one host. In the three 8562 traces each button voice started within 2 ms of its press and the landing started 245–252 ms after Lock pointer-down. The animation schedules the impact 241 ms after acceptance. This measures requests to the browser audio graph. Speaker latency is unmeasured.

```powershell
$env:STRICT_OPENING='1'
node tests/first-play.mjs 8562 mobile webkit320 chromium320 chromium390 slowCat noCat slowWasm noWasm noJS noFace
```

For a separate listening pass, set `RECORD_OPENING=1` and run just `mobile`. The Web Audio capture writes `mobile/opening.webm` under the printed ignored directory. I listened to the baseline, the silent first gestures on 8561 and both taps and landing on 8562. Capture times begin when the first node connects. File offsets differ from navigation times. Strict mobile checks verify the transfer order, twelve distinct requests and feedback on both taps and the landing. The delayed and missing Pip cases still require the visible target to load before the first score.

## Committed contacts and the first uncovered frame · 1 January 2027

Builds from `1d33579` give each control its own committed contact: `+` plays `key-soft` and Lock plays `key-primary`, both from `src/actionFeedback.ts`. On 8615 the `first-pair-loading` cover also keeps the title up until the pair can be played. The strict checks used to expect two generic `button` voices and compared when the download finished with when the component mounted. They now check what a player hears and sees:

- The first frame with neither `#first-light` nor `#first-pair-loading` already shows both comparison images and an enabled Lock.
- `key-soft` starts from -1 to +120 ms after the trusted `+` click, and `key-primary` in the same window after the Lock click. `object-lands` follows 240 ms or more after Lock.
- Each heard contact had finished downloading before its pointer-down. A voice that is decoded late fails the check.
- Pip, the ball and the dais are each requested once. No opening image and no opening audio file is requested twice before the map.
- The order checks remain in place: the three comparison images are encoded and received before the controls appear. The test still uses trusted taps only, with the existing off-screen assertion.

The test accepts any take of a contact family (`key-soft-0`…`-2`), since the take is chosen in the runtime. It does not pin take indices.

| Mobile profile, Chromium, 8 Mbps and 150 ms | 8612 | 8615 | 8616, three runs |
|---|---|---|---|
| Strict result | fail: the first uncovered frame was not playable (Lock disabled for 15 ms) | fail: no `+` feedback | pass 3/3 |
| First lock ready, ms | 5,844 | 6,023 (`+` click) | 5,878–6,046 |
| `+` and Lock contacts | not heard; `key-soft-1` arrived about 1.1 s after the tap | not heard | heard 132–161 ms after ready; contacts received by 3.0–3.5 s |
| Landing after Lock voice, ms | 244 | — | 243–249 |

On 8612 and 8615, the renderer hints fetched three `button-*` takes that the opening never plays. The real contacts were requested at the moment of each tap, behind a burst of 36 effects at mount. 8616 hints the six `key-soft`/`key-primary` takes, the stretching takes and `object-lands`. That build still requests all three `button-*` takes once at ready, from 5,997 to 6,984 ms. They are not heard during the opening and do not delay the contacts.

With the same command on 8616, the non-strict set passes for `mobile`, `chromium320`, `webkit320`, `chromium390`, `slowCat`, `noCat`, `slowWasm`, `noWasm`, `noJS` and `stallWasm`. `noFace` passes after the change below.

**Missing controls.** The map no longer uses the lock miniature. A check on the map was vacuous when only speculative preloads failed. From 8619 the check enters Play, deliberately fails a real request for the lock, requires the drawn replacement on the Lockpick tile and checks the fallback for every failed visible control. It passed alongside the mobile profile on 8619 and 8622. The opening no longer preloads the lock or warms the three obsolete button takes. At 8 Mbps with 150 ms latency the 8619 run was ready at 5,823 ms. The two contacts started within 3 ms of their respective taps. Landing followed Lock by 244 ms.

See the [input and loading checks](opening-handoff.md) and [paired captures](../design-log/compass/README.md). We listened to a browser recording of the adjustment, Lock and landing. Hardware speaker latency and throttled WebKit remain unmeasured.

```powershell
$env:STRICT_OPENING='1'; node tests/first-play.mjs 8616 mobile
Remove-Item Env:STRICT_OPENING
node tests/first-play.mjs 8616 mobile chromium320 webkit320 chromium390 slowCat noCat slowWasm noWasm noJS noFace stallWasm
```
