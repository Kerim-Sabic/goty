# The Petalreach crossing

Use [CrossingScene](../../src/CrossingScene.tsx) as a pointer-transparent scenic layer. The host owns the survey, spoken instructions, answer lock, replay and saved progress. Pass `ghost` in metres only after the answer is locked. No numbers, labels or controls are embedded in the scene.

## Projection and choreography

All screen coordinates below use the scene **width** as the unit. Height is 0.68. The 30° orthographic camera puts the brass target centres at (0.20, 0.28) and (0.80, 0.28). The separate foreground rail starts at 0.20 and has width `0.60 * reference / span` including both flat end faces. The attempted distance uses the same projection. An arrow replaces the marker where its cap would run outside the frame.

1. The newest two-unit crossing section pivots down about a fixed axle, rebounds once, then settles. The twelve Blender poses play over 500 ms. Prior panels stay mounted.
2. After the final landing there is a 100 ms pause. Pip crosses from 0.12 to 0.88 in ten strides over 2500 ms. Each planted foot moves backwards by the same projected distance its root advances. Use the same clock for the sprite cell and its position.
3. Calm, reduced motion and non-animated views settle immediately. Reactivating motion preserves the settled position. The pocket view uses a separate transparent render with shorter cascades, smaller trees and an additional 0.008 vertical offset.

The original cat, paint, eyes, nose and whiskers come from [To Scale](../scale/cat.py). The plants, reservoir, spillway, brass sights, articulated bridge and survey pieces use the existing [realm carving tools](../realm/horizons.py). The festival light belongs to the lantern finish. Cedar and jade share the daytime water passes. The three water states include Cycles reflections and shadows from camera-hidden bridge geometry.

## Rebuild

Run in PowerShell from the repository root with Blender 5.2, Python and Pillow. One render runs at a time using four threads. The miniature passes can use the CPU while another artist uses the GPU.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
foreach ($file in 'pip','bridge','garden') {
    & $blender -b --factory-startup -t 4 --python-exit-code 1 -P "art/crossing/$file.py"
}
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/crossing/garden.py -- dusk
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/crossing/garden.py -- mini cpu
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/crossing/garden.py -- mini dusk cpu
python -B art/crossing/pack.py
& $blender -b --factory-startup -t 6 --python-exit-code 1 -P art/crossing/market.py
node tools/art-index.mjs
node tests/crossing-art.mjs
```

The market pass writes eight more WebPs for the channel pieces, dam, pool and three festival decorations. Use `tests/garden-journey.mjs` against a playtest host to inspect their placement.

The test exports a local Expo fixture and runs Chromium and WebKit at 127.0.0.1 on port 8331. Screenshots, frame samples, gate.png and map.png go to `.cache/quality/amrudin`. The renderer never contacts a game service. Layout measurements use CSS pixels. Final rasterization still snaps to device pixels.

Checked 31 December 2026 against Blender 5.2.3's bundled API, [Pillow WebP](https://pillow.readthedocs.io/en/stable/handbook/image-file-formats.html#webp), [React effects](https://react.dev/reference/react/useEffect), [React Native Image](https://reactnative.dev/docs/0.88/image), [Expo export](https://docs.expo.dev/more/expo-cli/#exporting) and [Playwright screenshots](https://playwright.dev/docs/api/class-page#page-screenshot).
