# Hero loading without speculative chest downloads

[hero-loading.mjs](../tests/hero-loading.mjs) opens Hero on real fresh guests in Chromium and WebKit, at 390×844 and 320×568, with motion on.

```sh
GAME_URL=http://127.0.0.1:<port>/ node tests/hero-loading.mjs
GAME_URL=http://127.0.0.1:<port>/ node tests/hero-loading.mjs --engines=webkit --sizes=390x844
```

Each run, on one fresh guest:

1. **Cold entry.** From Map, taps Hero and, 120 ms after the portraits appear, chooses another portrait (Knight).
2. **Warm entry.** Goes back to Map, then repeats with Mage.
3. **Chest view.** Opens the outfit chest view only if the chest is not ready. It never taps Open. The earned path is left to other tests.

The route passes loopback GET requests and the page's own `blob:`/`data:` URLs, and aborts `/_play`, other methods and other origins. Playwright turns off the HTTP cache while routing, so in Chromium a repeated name can be requested again. The report, with its timings and chest screenshots, is written to `.cache/quality/claude/hero-loading/<port>-<time>/`.

## Checks

- **Fails:** any `treasure/reveal-*` request in the run. No earned Treasure visit happens here, so every such request is speculative.
- **Fails:** a Hero entry where the longest gap between animation frames, or the slowest round trip of a trivial page call, exceeds 250 ms. On 8707 and 8709 WebKit the reveal prefetch caused 262–346 ms; without it, 45–84 ms. Smaller differences depend on the machine and are reported, not gated.
- **Fails:** page errors, or any aborted request other than `/_play`.
- **Reported:** time from the portrait tap to its selected state, the longest frame gap, the slowest call and the frame count for each pass.

The frame sampler is bounded to 400 callbacks and stops by itself. No full-screen screenshots are taken during the timed passes.

## 8712, 1 January 2027 (run `8712-1798805196361`)

6 checks failed.

| Run | Cold: choose / longest frame gap / slowest call | Warm: choose / gap / call | `treasure/reveal-*` requests |
|---|---|---|---|
| Chromium 390×844 | 46 / 17 / 2 ms | 31 / 17 / 1 ms | 9: Hero cold, Hero warm, chest view |
| Chromium 320×568 | 50 / 17 / 5 ms | 44 / 17 / 2 ms | 9: same three moments |
| WebKit 390×844 | 199 / **373** / 20 ms | 30 / 41 / 19 ms | 3: Hero cold |
| WebKit 320×568 | 217 / **414** / 20 ms | 32 / 63 / 19 ms | 3: Hero cold |

- **Chest state:** the fresh guests' chest was not ready ("2 rounds left"). The chest view showed "Free reward · Win a new outfit · Play 2 more to unlock it".
- **When the sheets were requested:** in both engines, about 1 ms after the Hero artwork on the cold entry, because `prepareArt('Hero')` prefetches `treasure/reveal-0..2` when motion is on. Chromium requested them again on the warm entry, and again from the unearned chest view, which mounts hidden reveal frames (`src/Lodge.tsx`, `Treasure`).
- **WebKit cold entry:** portrait selection took 199–217 ms against 30–32 ms warm. The longest frame gap fell in the same window.
- **Slowest call:** it stayed at 20 ms in these runs because the calls start after the portrait is selected, by which time the stall is over. The frame gap is the measure that sees it.

## Machine variation

On the same machine, the 8707/8709 profile (`.cache/quality/claude/hero-timing/`) measured:
- WebKit cold gaps of 343–346 ms, with the sheets arriving 93–94 ms after the tap;
- 73 ms with calm mode;
- 84 ms with the sheets aborted;
- 39–55 ms on warm entries.

Chromium showed no frame gap above 17 ms even while fetching the sheets. The 250 ms failure bound is well above the 84 ms seen without the sheets and below the 343–414 ms seen with them. A slower phone would move every number; only the reveal-request count is exact.

## Delivered on 8713

Hero now warms the portraits and closed box. An earned Treasure screen prepares the actual prize and open still. In regular motion it decodes one page of the animation at a time. Claiming records the award immediately. The lid waits up to 320 ms for all three pages, then shows the final still if a page stalls. The original 380 ms guard prevents a second tap from equipping the outfit. Returning from a fitting skips the celebration. No sheet is requested on the unearned path or in reduced motion.

| Browser and viewport | Longest cold gap, 8712 → 8713 | Longest warm gap, 8713 | Cold portrait change, 8713 |
|---|---:|---:|---:|
| Chromium 390 × 844 | 17 → 33 ms | 17 ms | 48 ms |
| Chromium 320 × 568 | 17 → 17 ms | 17 ms | 35 ms |
| WebKit 390 × 844 | 373 → 83 ms | 51 ms | 36 ms |
| WebKit 320 × 568 | 414 → 81 ms | 52 ms | 36 ms |

All four guests made zero reveal requests on the measured unearned route. Chromium's repeated baseline requests include Playwright routing with the normal cache disabled. WebKit's cold stall also appeared in the unrestricted comparison above. The new numbers still include frames over 16.67 ms.

Run [chest-short](../tests/chest-short.mjs) separately with `--strict`, `--still` and `--interrupted` using the same GAME_URL on an isolated local game host. Both engines at 568 × 234 Serbian and 844 × 390 English earned two outfits each. The 12 journeys included real Scale finishes, three taps on Open, a mid-opening rotation, fitting return and reload. Motion showed every sheet. Reduced motion requested none. In the interrupted cases the second page returned 503 or arrived 1.7 s late. No third page was requested. The first sampled final still arrived in 342–381 ms and the save contained one additional outfit per opening. Both [chest-choice](chest-choice.md) suites and both contrast runs also passed. Physical devices, native accessibility and timing under heavier loads remain unmeasured.
