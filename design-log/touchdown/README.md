# Touchdown

31 December 2026 • Witlands

[Paris, seed 1](http://localhost:8137/?game=touchdown&seed=1) opens over the Mediterranean. Drag to spin the globe, tap a point to center it, pinch to zoom or use the two buttons. Drop starts a 1.1-second steerable descent. The pin lands at the central sight. The gold line travels from the landing to the green pennant at the city. Calm waits for a separate landing press. Reduced motion skips the camera flight and line animation.

[Opening](aim.png) · [Descent](descent.png) · [Distance](result.png) · [320 × 568, large Serbian Cyrillic](tiny.png) · [430 × 932, Croatian](large.png)

## Scoring and integration

Use the named `Touchdown` component with standard `PlayProps`. The `touchdown` plugin deals one city per round. Each difficulty has 32 targets. The same seed and difficulty give everyone the same city and camera. Targets always begin on the visible hemisphere at 17–29°, 24–50° or 32–68° from the center.

Submit only `{lat,lon}` in degrees, north and east positive. On the host, regenerate the round from the issued seed, level, locale and mode and supply trusted elapsed milliseconds. Call `touchdown.validate(input)` before `touchdown.score(input)`. The code rejects invalid geography, unknown cities, altered initial positions and client score fields. A valid landing earns a permanent card from `touchdownCards(round,moves)` with a stable QID-based ID.

Scoring uses the [haversine distance](https://www.movable-type.co.uk/scripts/latlong.html) with a 6,371 km sphere. Round the result of `100 * exp(-km / 1500)` once. Rounding the displayed kilometers has no effect on points. A short great-circle interpolation centers the result camera on the route midpoint. The pin and flag remain on the near side even across the date line.

## Art and data

The [license and source record](../../content/touchdown/LICENSE.md) identifies the public-domain raster, CC0 city data, QIDs, coordinate checks and localized label edits. The [Skia runtime effect](https://skia.org/docs/user/sksl/) samples two filtered resolutions of the shaded relief. Its spherical projection is the inverse of the tap lookup. The existing canopy attaches to the pin at (256,475) in its 512 px frame. Four new direct WebP imports total 2,404,610 bytes.

Run these from the checkout to regenerate. The data compiler reads frozen HTTP responses from `.cache/touchdown` if available. Fresh upstream results can change. Review them before replacing the checked-in city data.

```powershell
$env:PYTHONUTF8='1'
py -3.12 content/touchdown/places.py
py -3.12 art/touchdown/earth.py
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup -t 2 --python-exit-code 1 -P art/touchdown/pins.py
```

## Verification

- `node --test tests/touchdown.test.mjs` passed 5/5. The 10,000 generated rounds covered all 96 cities and all 48 combinations of locale, mode and difficulty. Both exact and pixel-rounded taps were checked. Tests also cover invalid inputs, pole crossings, the date line and antipodes.
- `npm.cmd run check` passed. The isolated preview in `.cache/td-preview` exported with `expo export --platform web --output-dir dist` and `expo export --platform android --platform ios --output-dir native`.
- The local Playwright harness `node .cache/td-preview/exercise.mjs` and its `--webkit` run both steered to within 17 km of Paris for 99 points. Synthetic two-touch zoom was checked in Chromium. The `timeline.mjs` check steered at 570 ms, confirmed the landing transition and checked the three sound cues. `access.mjs` kept Calm active for two simulated minutes and checked control and text bounds in all four languages at 320 × 568. `app.mjs` played the shared development route on a phone viewport and opened it on desktop.
- No physical iOS or Android device, sound output or remote reward transaction was tested. The local preview harnesses are outside the shipped tree.

## Delivered paths

- `src/Touchdown.tsx`
- `packages/game-core/touchdown.ts`
- `tests/touchdown.test.mjs`
- `art/touchdown/earth.py`
- `art/touchdown/pins.py`
- `assets/touchdown/earth.webp`
- `assets/touchdown/overview.webp`
- `assets/touchdown/pin.webp`
- `assets/touchdown/flag.webp`
- `content\touchdown\places.py`
- `content\touchdown\places.json`
- `content\touchdown\LICENSE.md`
- `design-log/touchdown/README.md`
- `design-log/touchdown/aim.png`
- `design-log/touchdown/result.png`
- `design-log/touchdown/tiny.png`
- `design-log/touchdown/descent.png`
- `design-log/touchdown/large.png`
