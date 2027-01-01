# Lasso touch and recovery

From the game root in PowerShell, use a numeric loopback playtest URL. The harness allows static reads only and blocks sockets and service traffic. A connection notice on Results is expected. No saved profiles or live scores are needed.

```powershell
$env:GAME_URL='http://127.0.0.1:8510/'
node --no-warnings tests/lasso-touch.mjs --before
```

For the patched export set GAME_URL to its local address and run `node --no-warnings tests/lasso-touch.mjs --strict`. Optionally restrict ENGINE to chromium or webkit. Evidence goes to `.cache/quality/mesa/lasso/<port>/<mode>/`. A historical pass reproduces the old gesture defects. Strict requires cancellation on extra contact or rotation without changing the prior selection, a usable next stroke and accurate early taps.

## Reproduce on 8510

Use `?game=lasso&mode=endless&difficulty=easy&seed=194&locale=sr&large=1` at 320 × 568 or seed 109 with locale en and no large parameter at 390 × 844. Indices start at zero in reading order. Both deals have a genuine group at 0, 1, 4 and 5. The harness checks the rendered labels against the core before drawing.

1. Select tile 15. Move from the centre of 0 to 1. Keep that finger still while placing another on 14 and moving it 15 CSS pixels right. Lift the second finger, then the first. On Serbian Chromium the rope tip moved from (119, 136) to (166, 245). Tile 1 joined the prior 15. English added 0 and 1. See `chromium-sr-second.png`, `chromium-sr-second-up.png` and the primary and secondary objects in `chromium-sr.json`.
2. Start again with 15 selected. Drag across 0 to 2 and rotate to landscape while still down. Release and return to portrait. The old trace remained visible after rotation in all four profiles. Both compact Serbian profiles added 0 and 1. See `webkit-sr-rotated.png` and `webkit-sr-rotate-up.png`. Neither scenario spent a rope. Explicit Chromium touchCancel preserved 15. After clearing each probe the next sweep caught exactly 0, 1 and 2.
3. Enclose the top-left square from 2 px inside the screen. Pull and immediately tap an enabled loose tile while the words regroup. Repeat after each of the first three bundles. The harness aims at a currently hittable centre farthest from its expected destination. It records trusted event targets, centre at contact, settled centre, selection, then clears and retries the same tile at rest. On English WebKit both contact events hit Juice (tile 3) at (329, 259), 202 px from its eventual (147, 346). Selection stayed empty. Tapping it at rest worked. See `webkit-en.json` fast[0] and `webkit-en-fast-0.png`. One of twelve early taps missed in this run. All twelve settled retries worked. The early race varies with frame scheduling. Historical mode records its outcome without requiring that miss.

## Other observations

All 16 tile centres and four side probes per tile were reachable in each portrait layout. Minimum dimensions were approximately 73 × 58 CSS pixels at 320 and 89 × 71 at 390. The four profiles corrected a wrong fourth choice, caught the entire bottom row on an edge sweep and selected only the four intended words on enclosure. All finished with 100 points, matching core replay with the stored elapsed time. See `chromium-sr-loop.png`, `chromium-sr-bundle.png` and `webkit-en-result.png`.

Small centre movements through 13 px selected the starting tile. A 20 px movement sometimes produced no selection, notably on Chromium. The jitter series is diagnostic because the intended boundary between tapping and drawing is unspecified. The 24 ordinary touch-end to aria-pressed mutation samples ranged from 4.1 to 31 ms. This measures DOM response, not display latency.

Chromium uses browser touch protocol paths including multiple contacts and cancellation. WebKit uses touch taps and mouse drags in a mobile viewport. Resize simulates orientation change. Physical iOS and Android contacts, OS interruptions and server validation remain untested.

## Patched build 8516 · 1 January 2027

The browser now follows [one captured pointer](https://www.w3.org/TR/pointerevents3/#setting-pointer-capture) including the initial contact and release sample. A click after a completed stroke cannot toggle the word again. The [native responder](https://reactnative.dev/docs/panresponder) cancels a stroke when more than one contact is active. Both paths discard a stroke on a board resize. Loose tiles finish their slide in 110 ms, with a final position check on the first playable frame. The 170 ms tug, 120 ms return to input and 1,300 ms timed finish stay unchanged.

```powershell
$env:GAME_URL='http://127.0.0.1:8516/'
node --no-warnings tests/lasso-touch.mjs --strict
node --no-warnings tests/lasso-touch.mjs --strict --reduced
```

- Eight browser journeys completed across both motion preferences. All 24 early touches hit the intended word with zero measured pixels of travel left. All 24 repeat taps matched.
- Each profile kept its previous selection after explicit pointer capture loss and rotation. The four Chromium runs also kept it through touch cancellation and a second finger. Each follow-up sweep selected exactly 0, 1 and 2.
- Centre movements of 0, 5, 9, 13 and 20 px and a five-step 20 px stroke selected word 0 once. Moving from word 0 to 2 in one event caught all three. Enter, Escape and a new tap then worked.
- All eight replays agreed with the saved score of 100. The 48 ordinary DOM responses ranged from 3.9 to 22 ms. [Review the original browser frames](../design-log/lasso-input/README.md).

The test releases real browser pointer capture by script. It does not simulate a system call or actual device rotation. The native responder still needs a device test.

## Short landscape on 1 January 2027

Set `GAME_URL` to the target loopback export. Run `node tests/lasso-short.mjs --before` on the old layout or `node tests/lasso-short.mjs --strict` on the candidate. Evidence goes to `.cache/quality/amrudin/lasso-short/<port>/`.

On 8542 the initial view exposed only four complete tiles in Serbian at 568 × 234 and Croatian at 550 × 234, eight in English at 568 × 320, and twelve in Bosnian at 844 × 390. Pull was outside the window every time. Chromium and WebKit agreed.

On 8544 the controls sit beside the same sand surface. All 16 tiles, status and controls fit each large-text window. The smallest opening tile measured 74.36 × 45.5 CSS px. Each run tapped the bottom corner and dropped the selection, tried a near miss, then solved all four groups. All eight scores matched the core at 95. The Croatian round used the untimed variant and continued manually. Absolute screen taps checked the actual hit targets without scrolling. The separate portrait gesture suite passed in both engines with motion on (8543) and reduced (8544).
