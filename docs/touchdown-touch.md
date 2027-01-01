# Touchdown gesture checks

## Short landscape windows

Run `node tests/touchdown-wide.mjs --before` against port 8530, then `--strict` with GAME_URL pointing to a new local export. The test captures the board and reads the actual bounds of controls, including clipping and hit targets. It plays from the globe's visible center with a 26 × 20 CSS pixel offset, checks reversible zoom, compares the distance and points to the core and holds a press across rotation at 320 px height.

On 1 January 2027, the original Drop button began at 498.75 px. Sixteen large-text web views at 568 × 234 and 568 × 320 required 334 or 248 px of scrolling. The first split layout clipped city names on the shortest screens. Below 258 px the action heading now uses the top row. The full city stays on its own line. On port 8532, 24 Chromium and WebKit layouts passed without scrolling, including all four languages and three-digit longitudes. Heights under 234 px still scroll. Physical landscape play and native input are unverified.

Run from the game root with the packaged site already serving on numeric loopback.

```powershell
$env:GAME_URL='http://127.0.0.1:8517/'
node --no-warnings tests/touchdown-touch.mjs --before
$env:GAME_URL='http://127.0.0.1:8524/'
node --no-warnings tests/touchdown-touch.mjs --strict
```

Both modes log discrepancies and fail on harness errors. Before mode collects observations even when expectations fail. Strict mode also fails on any reported issue, including the proposed short-stroke requirement. Evidence goes to `.cache/quality/mesa/touchdown-touch/<port>/<mode>/`. Each engine and locale gets a JSON trace and PNGs. Use the JSON to identify the cases reached in a run.

The private URL is `?game=touchdown&mode=endless&seed=25&locale=en&difficulty=easy` with `locale=sr&large=1` for compact Serbian. Only GETs to the same loopback origin are allowed. No Continue presses, posted scores, modified clocks or injected DOM events. Each case opens the same Rio round. Chromium uses CDP touch paths including cancellation and multiple contacts. WebKit uses touch taps and mouse drags or held presses in mobile emulation. Neither is physical device coverage.

## Verified fix on 8524

A second run against the archive on 8523 reproduced all four failure modes from 8517. The revised globe handles a second contact as soon as it lands. A change of surface size or window dimensions ends the held gesture. Only the globe cancels native touch scrolling during a drag. On release, a short correction without an intermediate move event goes through the same four-pixel threshold and steering gain. A cancelled gesture has no final correction.

On the revised export all four profiles passed strict mode. Chromium zoomed to 1.6× on the first Zoom tap 7 and 11 ms after release. The first Drop taps arrived after 10 and 11 ms and both started descent. A stationary second thumb and a held press through resize left the original coordinates intact. Both engines registered the 12×8 px correction and agreed on the results.

| Profile | Fine correction | Longer stroke |
| --- | --- | --- |
| 320×568 Serbian, large type | 265 km · 84 points | 471 km · 73 points |
| 390×844 English | 246 km · 85 points | 414 km · 76 points |

All 16 revealed distances and scores matched the core. These timings describe the test inputs. They do not estimate latency on a physical phone.

## Observed on 8517

1. Pan left 40 and down 16 CSS px from center in four steps, release and tap Zoom + or Drop immediately in separate attempts. Both Chromium layouts registered down/up on the intended control without a click. The first Zoom contacts came 6 ms (SR) and 5 ms (EN) after release. ArrowRight still moved 6°, then 3.75° after a retry. The first Drop contacts came 10 and 5 ms after release. Aim remained visible after 650 ms. Retry worked. See `chromium-sr.json` cases `zoom` and `drop`, and `chromium-sr-miss.png`. These are deliberately tight transitions. WebKit accepted both after mouse drags. A globe tap immediately after pan worked in all four runs.
2. Touch 40 px left and 15 px above center, add a second thumb 80 px to the right, lift the second then the first without moving. Chromium recentered on the first thumb, from 14.2° S 71.3° W to 7.5° S 87.8° W on SR and 8.9° S 84.6° W on EN. See `two`. Single and paired touchCancel preserved aim. Cancelling a moving pinch retained zoom and did not shift center. Retaining live zoom is recorded as behavior.
3. Hold 32 px left and 28 px below center. Change height 568→700 on SR or 844→712 on EN and release. Both engines retargeted to 0.3° S 84.1° W or 45.9° S 86.4° W respectively. See `resize`. A geometry change should invalidate an unfinished tap.
4. After pan, tap just off Rio, zoom, confirm 1.6× using reversible keyboard displacement and Drop. During descent drag from center by (+12,+8) in two steps. Chromium reported two pointer moves and no touchmove during the stroke. Aim stayed fixed. The hint invites fine corrections, so strict mode expects movement above the component's 4 px threshold. Browser drag thresholds can differ. A (+24,+16) stroke worked in all runs. See `fine`, `target` and `webkit-en-target.png`.

## Scoring and access

The harness reconstructs the camera from the rendered surface, the projection and pan gain in `src/Touchdown.tsx`, and the measured zoom. It compares displayed coordinates, then checks revealed integer kilometres and points with `packages/game-core/touchdown.ts`. For a lost steering stroke it checks the unchanged aim separately from the intended displacement. The core distance score is time independent. Elapsed time for validation is observed from browser input through reveal.

All 16 reveals matched the registered position, including two Drop retries. Longer strokes gave 471 km and 73 points on SR, 414 km and 76 on EN. Chromium short strokes gave 212 km and 87 points on SR, 176 km and 89 on EN. WebKit mouse corrections gave 265 km and 84, 246 km and 85 respectively. Arrow keys, Shift fine steps, keyboard zoom, Tab and Enter reached 2654 km and 17 points in all four runs. Landed distance stayed fixed after an arrow and tap. The aim ring is below the suspended pin before landing. Rim tests 5 px inside and outside agreed with inverse projection. Controls fit at least 44×44 CSS px. Screen reader behavior, physical touch latency and native gesture handling remain unverified.
