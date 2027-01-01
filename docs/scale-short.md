# First Scale comparison on short landscape screens

Run from the game root with the packaged web build already running.

```powershell
$env:GAME_URL='http://127.0.0.1:8542/'
node --no-warnings tests/scale-short.mjs --before
# Point GAME_URL at a candidate to enforce the checks.
node --no-warnings tests/scale-short.mjs --strict
```

Both modes fail on harness errors. Before logs behavioral issues. Strict also fails on those issues. Only numeric HTTP loopback GETs are allowed. The resulting connection warning can appear after the round. Each run gets a fresh browser context. JSON traces and PNGs are under `.cache/quality/mesa/scale-short/<port>/<mode>/`.

## Reproduce on 8542

1. Open `/?locale=sr&large=1` or `/?locale=en` at 568×234 and 568×320. At 234 high in Serbian only 7.4 px of the ball and 8.7 px of Pip were visible within their calibrated bounds. At 320 the pair fit. Neither height showed the initial estimate, ruler, step buttons or Lock. Lock occupied y496–560 on the 568 px tall board.
2. Append `&game=scale&mode=endless&seed=9&difficulty=easy` for an unranked car and whale. At 234 high the car was below the fold and its magnified inset was cut off. Compare the first and adjusted frames. The harness flags a reference under 20 CSS px on its longest axis without a fully visible magnifier. This is a screening heuristic, not a user legibility study.
3. On the English root at 320×568, drag from (166,233) to (166,199) and hold. Rotate to either landscape height. The display remained 27 cm through resize but changed to 26 cm when released at the identical position in both engines. Serbian retained 27 cm. See `chromium-en-rotate-234.json` and its held and adjusted frames. Check the drag basis on pointer release in `src/ScaleView.tsx`.

## Evidence and limits

Across 24 runs the expected images had loaded when Lock first enabled. CSS image widths combined with the studio pixels-per-metre calibration matched the expected estimate-to-truth scale ratio within 0.07% (2% test tolerance). The visibility check excludes shadows using the studio bounding boxes.

After measuring the untouched viewport, the harness scrolls for recovery with a Chromium wheel or WebKit playfield scroll. Both use touch taps. Held drags use Chromium CDP touch and WebKit mouse. Minus, plus, plus gave the expected steps. All 24 localized estimates, truths, score stamps, final tallies and saved entries agreed with the game rules. The 16 introductions reached Map and eight private rounds reached Results. At least one calibrated image was clipped at reveal in 20 runs. The unchanged opening deal adjusted to 23 cm, revealed 30 cm and scored 62. No physical devices or connected scores were tested.

## Candidate on port 8548, 1 January 2027 UTC

The comparison occupies the left side of a short web window from 550 CSS px wide. The prompt, measures and active controls share the right. Resizing ends a drag at its last measured value before changing the divisor. On web, the reference gets its measured frame before paint and a completed ruler change updates both the number and the accessibility value.

Both engines passed all 24 cases at 568 × 234 and 568 × 320. No scroll assistance, clipped subjects or obscured controls. Eight held drags kept 27 cm through release. The largest measured scale error was 0.08%. The 16 opening rounds reached Map and eight private comparisons reached Results. The separate map layout is covered by `tests/map-short.mjs`.

Both `node tests/scale-input.mjs chromium 8548` and its WebKit counterpart passed four opening profiles and nine comparison pairs. This check caught a late first measurement on WebKit in the earlier build. In a separate 430 × 932 WebKit trace, the first post-tap reading lagged the ruler after 9 of 15 taps on 8546. The same sequence had zero mismatches on 8547. The trace used the same Croatian large-text ruler inputs as `tests/scale-input.mjs`, with repeated seeds.
