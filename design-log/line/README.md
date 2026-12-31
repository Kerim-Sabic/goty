# One Line (`line` / `Line`)

Procedural, language-independent single-stroke puzzle built with pure TypeScript rules (`packages/game-core/line.ts`) and a Skia + Gesture Handler slate screen (`src/Line.tsx`). Uses existing Blender WebPs (`games/slate`, `games/chalk`) and sound IDs (`line-draws`, `land-line`, `good-hit`, `great-hit`, `score-tick`, `score-lands`, `back`, `miss`) with zero edits to shared files, `src/art.ts`, or dependencies.

## Integration Contract

- **Plugin (`packages/game-core/line.ts`):** Named export `line: Plugin<LineRound, LineMoves>` (uses explicit `./common.ts` import for Node 24).
  - `generate(seed, difficulty, locale, mode, variant?)` — deterministic backbite Hamiltonian path generator (`easy`: `5×5` / 6 waypoints / 5 walls / 18s par, `medium`: `6×6` / 8 waypoints / 9 walls / 28s par, `hard`: `7×7` / 10 waypoints / 13 walls / 42s par). Optional `variant`: `'calm'`, `'5x5'`, `'6x6'`, `'7x7'`. Board geometry excludes `locale` so challenges are identical across languages.
  - No hidden solution is stored on `LineRound`. Every generated board is verified both against its planted path and by the independent pruning solver `solveLine(round)` before being returned.
  - **Moves:** `LineMoves = { path: number[] }` (0-based row-major indices `r * cols + c`).
  - **Validation:** Rejects tampered rounds, invalid/duplicate/out-of-bounds/non-orthogonal moves, wall crossings, wrong start/end, out-of-order waypoints, and invalid `elapsedMs`.
  - **Scoring:** `points(100 * round.parTimeMs / elapsedMs)` capped `0..100` (`100` for untimed Calm rounds).
- **Screen (`src/Line.tsx`):** Named export `Line` taking `PlayProps<LineRound, LineMoves>`.
  - Calibrated to `art/games/build.py` slate inner frame (`62/1024` offset, `900/1024` clear square) and measured `assets/games/chalk.webp` tip `(0.09, 0.902)`.
  - Supports single-finger drag (with straight-line and bounded corner fast-drag bridging), drag-backtrack, tap-to-advance/backtrack, `Undo` (`Backspace`/`Z`), `Clear` (`Esc`/`Delete`/`R`), and keyboard `Arrow`/`WASD`.
  - Calm mode (`useScreen().calm || round.calm`) hides timers and par deadlines. Reduced motion parks the chalk at the frame corner.
  - Localized UI copy for `en`, `bs`, `hr`, and `sr` (Cyrillic).
  - `testID`s: `line`, `line-exit`, `line-board`, `line-clock`, `line-progress`, `line-undo`, `line-clear`, `line-hint`.

## Verification Results (2026-12-31)

- `npm.cmd run check` (`tsc --noEmit`) — exit `0`.
- `npm.cmd test` (`node --test tests/*.test.mjs`) — exit `0`, **`64/64` pass**, including **`12,000` independently machine-solved One Line boards** (`3,000` per locale across all 3 difficulties and 4 modes) in **`3,389 ms`**.
- Isolated Expo Web + Skia CanvasKit playtest (`.cache/line/verify.mjs` -> `design-log/line/playtest.json`, zero console/page/HTTP errors):
  - Fast-drag bridging: `1 / 25` → `10 / 25`
  - Backtrack: `10 / 25` → `5 / 25`
  - `Undo` (`4 / 25`) and `Clear` (`1 / 25`)
  - Live full solve (mouse drag first half + keyboard arrows second half): `valid: true`, `score: 100`, `elapsedMs: 2981`
  - Calm mode (`360×740`, `sr`, `large=1`): displays `Без сата` (no timer), zero clipping/overflow
- Visually inspected all 7 screenshots in `design-log/line/`:
  - `390-en-start.png`, `390-en-mid.png`, `390-en-solved.png`, `360-sr-calm-large.png`, `360-bs-hard-7x7.png`, `430-hr-reduced-war.png`, `1366-en-desktop.png`.
  - Fixed during visual review: eliminated a CanvasKit `(0, 0)` corner artifact by rendering `<Path>` only when `path.length >= 2`, and set wall segment inset to `0` so raised walls join seamlessly at corners.

## Official Documentation References (checked 2026-12-31)

- React Native Gesture Handler v3 (`usePanGesture`, `touchAction`): https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/use-pan-gesture/
- React Native Skia (`Canvas`, `Path`, `CornerPathEffect`, `strokeCap`, `strokeJoin`): https://shopify.github.io/react-native-skia/docs/paint/overview/

## Unverified / Pending

- Physical iOS/Android touch feel, frame pacing, haptics, and ElevenLabs audio playback (`line-draws`, `land-line`) were not tested on hardware.
- Wiring `line` / `Line` into `src/Arcade.tsx`, `packages/game-core/index.ts`, and `/?game=line` remains with the shell owner.
- Browser playtest ran on Chromium SwiftShader; WebKit/Safari drag verification was not executed.
