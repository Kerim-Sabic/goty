# Play preview loading

[preview-loading.mjs](../tests/preview-loading.mjs) measures what a player sees in the Play preview. It covers entering Play and choosing each of the eight games, on a normal and a slow link, with late artwork and with rapid switching. It checks that no preview is ever half drawn or shows another game's art. It also checks that Touchdown's pin is drawn, that the deck does not move between games, and what is downloaded.

```sh
GAME_URL=http://127.0.0.1:<port>/ node tests/preview-loading.mjs
GAME_URL=http://127.0.0.1:<port>/ node tests/preview-loading.mjs --only=320x568 --scenarios=slow
node tests/preview-loading.mjs --judge=<saved report.json>   # re-apply the current checks, no browser
```

- **Browser:** Chromium via Playwright, one browser at a time, emulating a mobile phone with touch, locale en, service workers blocked, on a fresh guest (size-plus, drop, Play).
- **Network:** GET only, on the given origin. `/_play` (POST-only) is blocked with CDP `Network.setBlockedURLs`, and any other origin is counted and fails the run.
- **Sizes:** 390×844 and 320×568.
- **Output:** a JSON report and screenshots under `.cache/quality/claude/preview-loading/<port>-<time>/`. The exit code is 1 when any check fails.

## Scenarios

| Scenario | What happens |
|---|---|
| normal | Enter Play, choose the eight games in turn, then the rapid picker. Then a cached revisit: the same eight again in the same document. Then a warm pass: a new document in the same profile, with the eight games again. |
| slow | CDP emulation at 1.6 Mbit/s down, 750 kbit/s up, 150 ms latency. Lockpick is chosen at once on entering Play, while downloads are still on the wire, then the same tour and rapid picker. |
| late | The deck, the vault, `divine/wow`, the pin and `games/paw-tap` are each held back 2.5 s by a route. Playwright turns off the HTTP cache while routing, so repeat downloads are not judged here. |

The rapid picker is seven Next taps 90 ms apart, then five strip taps 120 ms apart, ending on Touchdown.

## What counts

Every animation frame records each preview image and whether it is visible, meaning:
- decoded (`complete` and `naturalWidth`);
- inside the preview;
- not hidden;
- effective opacity above 0.05 up to `play-preview`.

react-native-web draws an `Image` as a background and keeps a transparent `<img>` beside it, so opacity is read from the drawn element.

Each game has one or more valid sets of large parts, with repeats counted:

| Game | Valid sets |
|---|---|
| Lockpick | the vault (`games/vault` or `games/display-vault`) plus three dials and two locks |
| Top That | the scales with duck and mug, or `games/balance` |
| To Scale | ball and cat, `games/paw-start`, `games/paw-tap` or `games/paw-rest` |
| The other five | the parts in `src/ArcadeDisplay.tsx` |

A frame is judged as follows:

- **Hollow** (fails): some of a set is visible but no set is complete, or parts are visible without a deck. This also covers Lockpick letters without the vault and One Line dots without the slate.
- **Wrong game** (fails): a visible part or symbol of a different game. Cells of the shared `games/miniatures` sheet are attributed to their game from the sheet offset. A symbol drawn as inline data other than the vault mark cannot be attributed.
- **Placeholder** (reported): no large part visible, but the symbol or another picture is.
- **Drawn before ready** (fails for the deck, the valley and any large part, including `games/paw-tap`; reported for picker symbols): an image already drawn before it has finished downloading, which the browser paints progressively.
- **Revisit flash** (same-document return required to be clear): for each pass (`first`, `revisit`, `warm`), how many tour picks showed any placeholder frame, how many such frames, and the slowest time to complete. Rapid-picker taps are excluded.
- **Reaction** (fails over 100 ms): from the pointerdown to the selected tile.
- **Complete:** the first frame after a tap where a full set and the deck are visible.
- **Deck shift** (fails over 2 px): the `terrace` box (or the valley frame on 8691) of each game once it is complete and still for 12 frames, compared across the eight.
- **Pin** (fails): `touchdown/pin` visible once Touchdown is complete.
- **Downloads:** bytes are CDP `encodedDataLength` of finished requests. Canceled or failed requests are listed separately with the bytes they had received. A request that joined one already in flight reports 0 bytes and is not a repeat download. The warm document must fetch no preview bytes from the network.

## Results, 1 January 2027

Complete runs: 8691 `8691-1798801994953`, 8693 `8693-1798801806512`, 8699 `8699-1798802619583`.

| | 8691 baseline | 8693 | 8699 |
|---|---|---|---|
| Result | 32 checks failed | all passed | all passed |
| Hollow frames (390, normal / slow / late) | 3164 / 5736 / 6014 | 0 / 0 / 0 | 0 / 0 / 0 |
| Wrong-game frames, all runs | 0 | 0 | 0 |
| Touchdown pin | never drawn | drawn | drawn |
| Deck shift across games, 390×844 | y 10.5 px | 0 | 0 |
| Deck shift across games, 320×568 | y 22 px, height 44 px | 0 | 0 |
| Early Lockpick on the slow link, complete after (390 / 320) | 14,965 / 14,064 ms | 7,299 / 7,133 ms | 7,614 / 7,664 ms |
| Lockpick drawn while still loading, slow, 390 | vault 896 frames, dials 524 | 0 | 0 |
| Normal link, each switch to complete | 11–33 ms | 29–50 ms | 30–66 ms |
| Placeholder frames, normal, 390 (21 picks) | 0 | 38 | 38 |
| First pick on the slow link, after Lockpick (390) | 13–17 ms, all prefetched during the 15 s wait | Touchdown 1,831, Line 1,032, Top 2,616, Nobody 1,816 ms | Touchdown 1,966, Line 1,283, Top 2,616, Nobody 1,834 ms |
| Deck drawn while loading, slow (390 / 320) | valley 77 / 22 frames | `realm/deck-1` 382 / 355 frames | `realm/deck-1` 407 / 407 frames |
| Bytes before the Play tap (390, normal) | 9,121,369 | 9,123,885 (+2,516) | 9,132,367 (+10,998) |
| Preview bytes after the Play tap, full tour of eight (390, normal) | 909,074 | 793,012 | 979,265 |
| Warm document, preview bytes from the network | 0 | 0 | 0 |
| Canceled requests | one aborted `music/gate` mp3, 0 bytes | not recorded in this run | none |

Notes on the table:
- Selection reached the tile within 100 ms in every run.
- Every difference before the Play tap is in requests without an asset name, not in pictures.
- 8691 downloads its preview bytes on entering Play: 14 objects start within about 1 ms of each other.
- The candidates prefetch only `games/miniatures` (47,578 B) and the deck (`realm/deck-1`, 44,068 B) on entering Play, then each game's parts when it is chosen.
- The 8699 tour includes `games/paw-tap` 164,327 B, `games/paw-start` 21,926 B and `games/balance` 240,653 B.
- In slow and late runs on 8699, `games/paw-tap` was drawn for 12–14 frames before it had finished downloading.

## Grade of the 8699 candidate

| Area | Grade | Evidence |
|---|---|---|
| No hollow pieces, no wrong game, pin | Pass | 0 hollow and 0 wrong frames in 6 runs, including an early Lockpick, late assets and the rapid picker. The pin is drawn at both sizes. |
| Steady deck | Pass | 0 px shift across the eight games at both sizes. 8691 moved 10.5 px, and 22 px with a 44 px size change. |
| Slow link, time to a complete preview | Better, still slow | Lockpick about 7.6 s against 15.0 s. Each newly chosen game then takes 1.0–2.6 s behind a placeholder, where 8691 had already prefetched everything. |
| Fast link | Slightly worse | Every switch, including cached revisits, now shows 1–2 placeholder frames, and the preview completes in 30–66 ms against 11–33 ms. |
| Downloads | Mixed | On entering Play: 91,646 B of preview art against about 909 KB. A full tour of all eight costs 979,265 B, 70,191 B (7.7%) more than 8691, mostly Top's sheet and Scale's strip. 10,998 more unattributed bytes before Play. |

## Gaps seen

- **Deck drawn progressively on the slow link.** The deck image is drawn while still downloading for about 400 frames. At 700 ms after the early Lockpick pick the screenshot shows the vault symbol above a thin, partly drawn strip of deck, with the sky not yet painted (`390x844-slow-lockpick-early.png`). Showing the valley, or nothing, until the deck has decoded would remove this.
- **Placeholder flash on every switch.** Decoded parts could be remembered across switches so that a revisited game starts revealed.
- **Heavy strips.** `games/balance` at 240 KB and `games/paw-tap` at 164 KB set the slow-link wait for Top and Scale.
- **Correction:** an earlier version of this note said the "Next flight · Practice" chevron wraps alone onto a second line. That was seen only in two earlier slow-run screenshots, on 8691 and 8693. In the 8699 normal and slow `rapid-end` screenshots the chevron sits inline after "Practice", and `play-controls --centers` passed. No layout defect is claimed.

## Stricter check applied to saved reports

With the drawn-before-ready rule, `--judge` rejects both earlier candidates. It re-applies the checks to each saved report.

| Saved report | Result | What fails |
|---|---|---|
| 8699 `8699-1798802619583` | 4 failed checks | Slow runs: `realm/deck-1` 407 frames, `realm/atlas/valley-0` 62 / 59 frames, `games/paw-tap` 12 / 14 frames. Late runs: `games/paw-tap` 12 / 14 frames, and `realm/deck-1` 1 frame at 320×568. |
| 8693 `8693-1798801806512` | 3 failed checks | Slow runs: `realm/deck-1` 382 / 355 frames, `realm/atlas/valley-0` 60 / 52 frames. Late run at 390×844: `realm/deck-1` 1 frame. |

The revisit-flash metric is new and is not in those saved reports.

## 8705, with the stricter checks

Run `8705-1798803297202`: all checks passed at 390×844 and 320×568 in the normal, slow and late scenarios.

| | 390×844 | 320×568 |
|---|---|---|
| Hollow, wrong-game, drawn-before-ready frames | 0, 0, 0 | 0, 0, 0 |
| Deck shift, pin | 0 px, drawn | 0 px, drawn |
| Early Lockpick on the slow link, complete after | 7,331 ms | 7,315 ms |
| Slow link, first pick of Touchdown / Line / Top / Nobody | 2,183 / 1,201 / 2,648 / 1,832 ms | 2,233 / 1,250 / 2,631 / 1,816 ms |
| First tour, normal: picks with a placeholder, frames, slowest complete | 9 of 9, 19 frames, 49 ms | 9 of 9, 20 frames, 49 ms |
| Cached revisit, same document | 8 of 8, 9 frames, 30–44 ms | 8 of 8, 8 frames, 31–34 ms |
| Warm document | 8 of 8, 10 frames, 31–49 ms | 8 of 8, 11 frames, 29–49 ms |
| Bytes before the Play tap; preview bytes, full tour | 9,135,678; 979,265 | 9,135,678; 979,265 |

The revisit delay remains. Every cached revisit still shows at least one placeholder frame and completes about one frame later than 8691, whose switches completed in 11–33 ms. This is the DOM state sampled once per animation frame; it was not checked pixel by pixel.

## A stable stand and complete return visits · 8707

The symbol stays over a small stand until the fitted deck or the correct valley is ready. Neither the stage nor the large puzzle pieces paint progressively. When waiting for both terrain images, the old stand could slip 150 or 266 pixels down into the controls. The [withheld-terrain check](realm-decks.md) reproduced that in all eight cases on 8706 and passed all eight on 8707.

During one web visit to Play, keep a scene only after it has been shown complete. Turning to another puzzle hides that scene and stops its clocks. A rapid pick that never completes leaves no retained scene. Leaving Play discards the set. Native retains only the active scene.

The test now marks the rapid pass explicitly and counts every revisit. The old minimum of 250 ms between picks left out three of the fastest completions at 390 px. All eight games must complete without a placeholder or empty sample on the normal revisit. Applying this check to 8705 rejected all sixteen revisits.

| Chromium on 8707 | 390 × 844 | 320 × 568 |
| --- | ---: | ---: |
| Revisit time over eight picks | 15–17 ms | 14–17 ms |
| Revisit placeholder frames | 0 | 0 |
| Warm document placeholder frames | 11 | 9 |
| Early Lockpick on 1.6 Mbps | 7,581 ms | 7,133 ms |

All six normal, slow and late runs recorded zero partial, wrong-game or loading large images. The deck stayed in place. A normal full tour transferred 979,265 preview bytes. The visit before Play fell from 9,135,678 to 8,894,054 bytes after moving speculative requests to their destination screens. First visits and new documents can still show the game symbol. A slow connection still needs several seconds for the full vault.

A separate four-tour run at 390 px compared 8705 and 8707. The web preview retained 207 nodes instead of 44 after one full tour. Counts of nodes, images, timers and listeners then held steady. Inactive scene styles stayed fixed during each one-second idle. The preview dropped to zero nodes on Map and rebuilt with one scene on return. This measures the DOM and JavaScript heap, without GPU memory or a physical phone.

## Not covered

- WebKit, a real phone and native builds.
- Reduced motion (`games/paw-rest`).
- The inline 36 px miniature fallback.
- Locales other than en.
- Whether a symbol drawn as inline data belongs to the chosen game, except the vault mark.
- The cause of the extra bytes before Play.
