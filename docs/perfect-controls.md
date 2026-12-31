# Ordinary Perfect controls

Run `node tests/perfect-controls.mjs` at the repository root with Playwright installed. BEFORE and AFTER default to `http://127.0.0.1:8453/` and `http://127.0.0.1:8455/`. Overrides require numeric IPv4 loopback, port and trailing slash. Set ENGINE to chromium or webkit for a shorter rerun. Each invocation replaces the local report. A baseline difference is recorded. A scenario that cannot run or a candidate check failure fails the command.

## Reproduction

1. Open `?game=perfect&mode=endless&seed=25&locale=sr&difficulty=medium&variant=color` at 320×568, large text, Calm, reduced motion and dark browser preference. Use the first mix action. Touch the hue track at 82% immediately, then touch the same screen coordinate 1.4 seconds later. Touch saturation at 31% and lightness at 71%.
2. Check arrows on the focused sliders. Tap both nudge buttons and activate the focused plus and minus buttons with Enter and Space. Lock the adjusted mix. Confirm the target and guess swatches and craft score.
3. Change variant to angle. Compare the reference and board before and after lock. Exercise touch and keyboard increments and decrements, then tap the movable arm's path at 34°. Verify the feedback gives the actual submitted angle and 23° target.
4. Repeat at 390×844 in English with standard motion. Repeat both layouts on unpinned private links with mode=duel, no variant and seeds 7 for color and 21 for angle. The latter uses 114° against 125°. These are local first crafts. No multiplayer guest, server round, Precision practice or full-round settlement is involved.

The script runs one engine at a time with fresh contexts, disables service workers and multiplayer opt-in, blocks nonlocal requests and suppresses audio through device settings. It confirms the first generated craft and visible control IDs. A mutation observer timestamps the newly mounted hue track. Real Playwright touchscreen events provide the actual CSS coordinates. Expected values use the event position divided by the rendered width with the slider's min and max. WebKit rounds coordinates to whole CSS pixels. The check permits one value unit and 1.5 px of thumb error. Reveals use evaluateColor and evaluateAngle on the resulting inputs. The bounds check intersects clipping ancestors, checks control centers and requires 44 px minimum dimensions. It cannot certify every painted pixel.

## Observations

The command exited 0 across 32 first crafts, 16 per export. First touches reached the track 39–52 ms after mount and repeats followed 1,406–1,433 ms later.

| Touch at 82% | 8453 first → repeat | 8455 first → repeat |
| --- | --- | --- |
| WebKit 320 | 200° → 294° | 294° → 294° |
| WebKit 390 | 265° → 294° | 294° → 294° |
| Chromium both widths | 295° → 295° | 295° → 295° |

Both link forms reproduced the WebKit discrepancy. The old first values correspond to a 200 px divisor for touches 111 and 147 px from the left. Rendered widths were 136 and 180 px. The candidate reads the live track width in PigmentSlider in src/Perfect.tsx. Saturation reached 31 and lightness 68. All candidate color reveals matched the swatches and core scores of 62 or 28.

The old angle card and board shifted down 25 px on compact reveals and 24 px at 390. Candidate displacement was zero and 1 px upward respectively. The compact reference changed from 177×99 to 246×78. Both builds retained 44×44 nudge buttons and had zero measured ancestor clipping. Visual inspection showed complete reference arms and legible candidate guesses. All candidate angle scores matched 63. Keyboard coverage uses focused buttons and arrows, with no assumption of global plus or minus shortcuts.

Evidence is under `.cache/quality/mesa/perfect-controls/`. The report.json file contains touch offsets, thumb positions, roles, labels, focusability, geometry and scores. Compare `before-webkit-sr-color-endless-first.png` and `after-webkit-sr-color-endless-first.png`. See `after-webkit-sr-angle-duel-reveal.png` for the wide reference. Desktop browser emulation cannot establish physical touch latency or native layout.
