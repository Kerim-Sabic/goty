# One Line touch, interruption and scoring

From the game root in PowerShell, use a local packaged build. Only static reads from the selected numeric loopback origin are allowed. The connection notice on Results comes from blocking gameplay services. No scores are posted.

```powershell
$env:GAME_URL='http://127.0.0.1:8517/'
node --no-warnings tests/line-touch.mjs --before
```

Use `--strict` on a corrected export. Set ENGINE to `chromium` or `webkit` for one engine. Historical mode requires a missing first action in the Chromium quick trials and a specific cross-layout backtrack in each profile. Strict requires each first tap to work exactly once and a resize to stop drawing while retaining all filled cells.

## Reproduction on 8517

Open `?game=line&mode=endless&difficulty=easy&locale=en&seed=25` at 390 × 844 or use `locale=sr&large=1` at 320 × 568. Cell indices below run from 0 at top left to 24 at bottom right, in reading order. The game starts on 18.

1. Draw 18 → 19 → 24 → 23, release and tap the centre of Undo or Clear. Repeat immediately and after eight animation frames. Chromium's first taps at 23–155 ms after release left 4/25 in all eight trials across the two sizes. Each button received trusted pointer down and up without a click. A second tap produced 3/25 or 1/25 as intended. The controls measured 139 × 48 and 174 × 52 CSS pixels. Ordinary taps followed by Undo worked. The separate backtrack screenshot shows 6/25 remaining after Undo where 5/25 was expected.
2. Follow the first 21 cells of the solution below, keeping the pointer down on 4. Swap viewport width and height, wait for layout, then drift 16 px right without lifting. The original pointer stays active. The drift remains inside the original cell but now falls on occupied cell 2 in Serbian and 11 in English. Both browsers dropped to 19/25 and 14/25 respectively. The shorter path remained after release and rotation back. The core backtrack is correct for the new position. The UI should retire the pointer from the old layout.

The same failures reproduced on port 8519. The slate now consumes only its own touch moves. A change to the grid retires the active stroke and preserves the path. The short-window layout puts the board beside the status and actions. [Compare the actual screens](../design-log/line-input/README.md).

## Controls and score

The harness derives centres from the rendered canvas and checks the 900/1024 slate inset ratio. It compares the displayed count, accessible waypoint number and active chalk tip with the path from `packages/game-core/line.ts`. It exercises a blocked wall, earlier occupied cells, a fast corner, reverse travel, a straight skipped-cell bridge and a fresh stroke after rotation. Chromium also receives a real browser touch cancellation and an additional contact moving across the board. Both left three cells filled and allowed a fresh tap to reach four.

The seed-25 solution from `solveLine` was

```text
18 19 24 23 22 21 20 15 10 5 0 1 6 11 16 17 12 7 2 3 4 9 8 13 14
```

One continuous drag used 72 pointer moves and centre offsets up to 5 px. A second traversal after reload used 24 trusted touch taps per profile. Every saved result and displayed score matched the core at the recorded elapsed time. No clock overrides were used.

| Profile | Drag duration (ms) | First round elapsed (ms) | Tap round elapsed (ms) | Scores |
| --- | ---: | ---: | ---: | --- |
| Chromium SR large | 1597 | 7974 | 2062 | 100, 100 |
| Chromium EN | 1480 | 7915 | 1934 | 100, 100 |
| WebKit SR large | 336 | 4342 | 1812 | 100, 100 |
| WebKit EN | 343 | 4526 | 1868 | 100, 100 |

First-round time includes interruption tests and screenshots. The baseline rounds all finished within the 18 s par. Chromium uses CDP touch paths. WebKit uses mouse drags and touchscreen taps, so its post-drag button checks are mixed-input controls. Viewport resizing simulates rotation. Hardware touch, native orientation events and server grading remain open.

## Verification on 8522

```powershell
$env:GAME_URL='http://127.0.0.1:8522/'
node --no-warnings tests/line-touch.mjs --strict
node --no-warnings tests/line-compact.mjs --full
node --no-warnings tests/line-compact.mjs --paced
```

All 16 rapid presses landed once, 20–158 ms after release. All four turns kept 21/25 and required fresh contact before drawing again. Eight scored traversals matched the core. The strict run also covers contact cancellation, multi-touch interruption in Chromium and safe reentry after turning the viewport back.

The extra 32 large-text rounds covered English, Bosnian, Croatian and Serbian on both browsers at 568 × 234, 568 × 320, 550 × 272 and 844 × 390. They cover five-, six- and seven-cell rows, Calm, a blocked edge and both corrections. Each displayed the expected score. Bounds and text overflow checks passed. Undo, Clear and Back each had at least 44 × 44 CSS pixels. Grid cells can be smaller, especially with seven rows.

The paced run spaced each of 24 taps by 850 ms. Chromium recorded 21,283 ms and 85/100. WebKit recorded 21,646 ms and 83/100. Both correspond to 18 seconds of par divided by measured time. The browser and game clocks ran normally. Timing varies across runs. This is local guest scoring only.

## Evidence

Inspect `.cache/quality/mesa/line-touch/8517/before/`. The per-profile JSON holds pointer traces, control bounds, quick trials and results. Compare `chromium-sr-fast.png`, `chromium-sr-undo.png`, `chromium-sr-rotate.png`, `chromium-sr-return.png`, `chromium-sr-last-turn.png` and `webkit-en-tap-result.png`. Each engine and locale uses the same suffixes. Strict runs write to a separate directory. See `.cache/quality/mesa/line-touch/8522/strict/` for the same checks after the fix. The compact tests place screenshots and JSON under `.cache/quality/amrudin/line/8522/<run>/`.
