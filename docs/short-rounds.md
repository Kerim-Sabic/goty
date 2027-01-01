# Short landscape rounds

Use the installed Playwright browsers with a local packaged web build. From the game root run

```powershell
node --no-warnings tests/short-rounds.mjs 8534 --before
$env:GAME_URL='http://127.0.0.1:8540/'
node --no-warnings tests/short-rounds.mjs --strict
node --no-warnings tests/short-rounds.mjs --strict --languages
```

A positional port overrides GAME_URL. Only HTTP on 127.0.0.1 is accepted. Defaults to port 8534. Before mode reports discrepancies and fails on harness errors. Strict also fails on missing, clipped or obstructed gameplay targets and incorrect actions or scores. Results bounds are recorded separately. See `.cache/quality/mesa/short-rounds/<port>/<mode>/` for per-round JSON, trusted pointer events, scroll adjustments and screenshots.

## Reproduction

Open a private challenge with `?game=perfect&seed=127&mode=endless&locale=sr&large=1&difficulty=medium`. English omits large text. Repeat with Perfect seed 42 and Top That seed 870. No Daily deals or score posts. Only same-origin GETs are allowed, so an interrupted-connection banner may appear on Results.

Start at 568×234 or rotate from 320×568 to 568×320 before the first choice. The harness measures clipping and center hit testing before recovery. It uses touch taps at measured coordinates, Chromium touch strokes and WebKit mouse strokes. For offscreen targets it uses a Chromium wheel or explicit WebKit playfield scroll, then checks the hit point again. A completed round does not imply initial reachability.

## 8534 observations

- **Top That** — Both 110 px cards occupy y381–491 before scrolling on both landscape heights. Scroll to the bottom and advance. New cards are playable, but Back, the question and score are above the viewport. See `chromium-sr-short-top-870-choice1.png`.
- **Perfect** — At 568×234 Serbian large, 31 of 173 px of the angle pad are visible. Lock starts at y494. Scroll to Lock, then advance. The 334 px offset persists into the three-second memory phase. Only 33.5 of 210 px of the target remain, primarily the progress strip. The matching phase hides the mixture and hue rail. The stopwatch Start button appears with none of the readout visible. At 568×320 the same sequence leaves 119.5 of 210 px of the target visible. Compare `chromium-sr-short-perfect-127-color.png`, `-match.png` and `-stopwatch.png` with the rotated run.
- **Independent touch recovery** — On Chromium Serbian 568×234, swipe in the playfield margin at x83 from y213 to y21 in twelve steps. After settling, Top That scrolled 0→334 and the left tap gave 10. Perfect took two swipes, 0→185→334, and + changed 40° to 41°. See `finger-top.json` and `finger-perfect.json` from this separate CDP probe.

All 24 rounds reached Results with scrolling assistance and added one matching history entry. Top replay scored 100 in eight runs. Perfect totals matched the three displayed grades in sixteen runs. Angle, color and stopwatch scores were checked against core rules using the registered values and the displayed watch rounding interval. Circle and slice used real strokes without separate mathematical regrading. No physical device testing.

## Revised export on 8540

[Compare the same four moments](../design-log/short-rounds/README.md). Top That keeps the scope and comparison above both cards, with the balance and progress to their left. Perfect uses the full height for the work area and a separate column for controls. The reference sits beside the angle pad. The timer and scoring rules are unchanged.

The standard run passed 24 rounds. The language extension added 44 large-text rounds at 550 × 234 and 844 × 390. All 36 Top That rounds reached 100 and all 32 Perfect totals agreed with the mean of the three displayed scores. No recovery scroll was needed. The measured primary controls spanned at least 44 CSS pixels on each axis. The separate [gesture checks](perfect-gesture.md) passed four more portrait rounds.

The extra Top That seeds exercise long country and president names, atomic mass and area. Each opens and closes the explanation before choosing. The strict test checks the question, scope and comparison results. It checks the readout during real elapsed time and lets the memory swatch expire. The full Results screen is captured separately and is outside the fit assertions.
