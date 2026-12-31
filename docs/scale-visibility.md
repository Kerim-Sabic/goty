# To Scale practice visibility

## What changes on sight-1

Both main subjects keep the same pixels per metre at the player's current guess. Their contact points share the stage floor. The camera leaves clearance under the prompt, including room for the entrance zoom. On a short screen, the lift at lock is capped by remaining clearance. The duration, starting measurement, input mapping, score and reveal sequence are unchanged.

When the smaller projected 768 px artwork square occupies at most 34 layout points, an automatic detail view appears on its side. Its label is the linear enlargement of the current projection, including the current guess. The multiplier follows a stepped 2, 3, 4, 6, 8… sequence. It depends on projected size alone. No correct-size copy, target marker, proximity color or additional snap point is shown. The inset passes all gestures through to the original scene. The camera reserves space before the inset appears, taking account of the inset's own impact on the width available.

The true-scale image can be smaller than a pixel. For example, the tower beside the Moon stays subpixel at the upper endpoint. The labelled detail view carries the readable version. The existing legacy magnifier remains separate.

## Reproduction

Use loopback production exports. Baseline observations skip candidate assertions. The second run checks calibrated silhouette bounds, a common floor within one layout point, scale and zoom within 0.4%, no inset intersection, and return to the starting projection after Reset.

```powershell
$env:GAME_URL='http://127.0.0.1:8373/'
$env:CONTROL='1'
node tests/scale-accuracy.mjs
$env:CONTROL='0'
$env:BEFORE=$env:GAME_URL
$env:AFTER='http://127.0.0.1:8351/'
$env:GAME_URL=$env:AFTER
node tests/scale-accuracy.mjs
node tests/scale-presentation-play.mjs
node --test tests/scale-presentation.test.mjs
$env:BROWSER='chromium'
node tests/expedition-journey.mjs
$env:BROWSER='webkit'
node tests/expedition-journey.mjs
```

[Side-by-side evidence](../design-log/canal/README.md) covers the smallest subjects. Full screens and measurements are stored in `.cache/quality/mesa/visibility/{8373,8351}/`. Compare the matching `chromium-320-362-start.png` football, `chromium-390-24013-start.png` fridge and `chromium-320-12-End.png` Moon. Seed 158 at 97.75 cm exercises the TV and cat near the inset threshold.

## Observed results

Each export produced 114 settled observations in Chromium and WebKit across 320×568 Serbian large, 390×844 English, 430×932 Bosnian and 1024×768 Croatian. These include both endpoints, start and reset. The minimum distance between calibrated subject bounds and the scene's top increased from 17.01 to 26.46 CSS px. Inset intersections fell from 8 to 0. Cases with a projected square under 34 px and no inset fell from 42 to 0. The revised build showed 64 labelled insets with a maximum measured zoom error of 0.091%. The largest contact-line discrepancy was 0.144 px.

The settled measurements do not reproduce a transient initial overlap. Compact practice starts with a more conservative estimate of available space until flex layout reports its actual height. Motion and input were checked separately with the existing presentation play test. Both engines passed all four profiles and clean expedition entry. The expedition journey passed eight profiles and verified one grant and saved finish after three locks.

Run `node --test tests/scale-camera.test.mjs` against the same [projection code](../packages/game-core/scaleCamera.ts) used by the app. The arithmetic check covered all legal slider ticks for 169 ordered pairs. It checked width, top clearance, ratios and inset intersection at six width × available-height combinations (320×165, 320×193, 320×218, 390×455, 430×536 and 650×355). All 3,402,174 configurations passed. This is a calculation, separate from the browser observations. Physical devices and every intermediate frame remain unverified.
