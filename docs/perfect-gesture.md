# Perfect interruption and recovery

Run at the game root with the packaged web export already available.

```powershell
$env:GAME_URL='http://127.0.0.1:8523/'
node --no-warnings tests/perfect-gesture.mjs --before
$env:GAME_URL='http://127.0.0.1:8528/'
node --no-warnings tests/perfect-gesture.mjs --strict
```

The default and before runs log discrepancies. Strict also fails on any reported issue, even if the retry succeeds. Both fail on harness errors. Traces and PNGs go under `.cache/quality/mesa/perfect-gesture/<port>/observed/` or `strict/`. The JSON records trusted input, window focus changes and control readings. Check the trace for the specific run since first-tap loss is intermittent.

## Retest on 8528

All three runs passed on both layouts in both engines. Across 12 full rounds the angle was 137° and hue was 317 or 318. The game saved exactly one score of 70 per round. All 24 immediately following Lock taps worked, including Chromium contacts 11–16 ms after release. The matched settled attempts agreed with the fast angles. The 320 px Serbian angle stayed at 1° through a held resize, and hue stayed at 260. Each layout accepted the next keyboard adjustment. A separate [control test](perfect-controls.md) exercised 16 before and 16 after journeys. All eight private practice runs and both keyboard journeys passed, including a cancelled stroke, retry and return to Play.

Two intermediate exports caught separate causes. In Chromium a pointer released on the same hue slider after rotation generated a second click on the minus control at the original coordinates. The drawing surfaces now consume the trailing touch event. In WebKit a delayed layout observation could move the control after the player began adjusting. The color card now follows its container width, and the stage measures the rendered box before paint. Rotation and focus loss stop an active adjustment while retaining the last value. The stopwatch and score formulas are unchanged.

## Reproduction on 8523

Open `?game=perfect&mode=endless&seed=127&locale=sr&difficulty=medium&large=1` in Chromium at 320×568. This natural deal gives angle, glaze and stopwatch in that order. English uses 390×844 without large text. Only same-origin GET traffic is permitted. The harness uses fresh browser profiles, local history and the ordinary game clock.

- Hold the angle at (198,237), rotate the viewport to 568×320, move to (201,239), release and restore portrait. Without rotation the identical stroke left 1°. With rotation it changed to 91°. The hue rail changed from 260 to 257 on a purely vertical 2 px move across rotation. Neither submitted an answer. Invalidate the active gesture when the control changes geometry, then accept a fresh press.
- Draw the angle from 25% across and 20% down through (13%,36%) to (13%,60%). Immediately tap Lock. Similarly slide hue from 31% through 62% to 88% and tap Lock. In the earlier `8523/baseline/` traces, Chromium SR missed angle Lock and Chromium EN missed glaze Lock. Down and up landed on the button 23 and 18 ms after release respectively, with no click. The same buttons worked on retry. See `chromium-sr-angle-pad-miss.png`, `chromium-en-slider-hue-miss.png` and matching JSON. These gaps describe input order only. Both fast taps succeeded on the final run. Six animation frames between the angle drag and Lock also worked in all four final layouts.
- A second contact moving over either control followed by touch cancellation preserved the first finger's value in Chromium. An arrow adjustment still worked. After starting the stopwatch by touch, Tab from the last control produced a window blur and Shift+Tab returned focus. Enter stopped the hidden watch. No background suspension was simulated.

## Verdict checks

The harness records final rendered values before reveal because WebKit can update a control between pointerdown and click. The final `observed/` runs registered 137° for 63 points, hue 317 or 318 for 71, and 6.61–6.62 seconds for 75–76. Each history gained one score of 70. The test checks the endpoints, each craft and the recorded round against `packages/game-core/perfect.ts`. It considers every millisecond compatible with the displayed hundredths and stopwatch points. Exact hidden milliseconds are unknown.

These are Playwright mobile layouts. Chromium used CDP touch gestures. WebKit used touch taps and mouse drags. No native hardware, OS suspension, ranked play or physical latency was tested.
