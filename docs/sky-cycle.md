# Sky cycle · 31 December 2026

Cloudbreak now has windmills, high pastures and a steady line of floating islands on both sides of a desktop map. Cropping a second copy of the portrait scene had put a second moon in the margins. The six transparent pairs in `assets/horizon/wings-*.webp` contain scenery only. Each half sits in its own margin behind the playfield. The playfield and all interactive coordinates stay in the app's existing layout.

## Light and motion

Both `SkyWorld` and `WideSky` use the shared local clock in `src/daylight.ts`. Dawn starts at 05:00, noon lighting at 08:00, golden hour at 17:00 and night at 21:00. Dawn and evening use separate colour gradients over the daylight renders. Night replaces the source. Frostveil keeps its original ringed moon and aurora and gets an ice-blue day. Cloudbreak gets both day and night. The other four landscapes use the original daytime images and new moonlit renders. The crescents use a lit hemisphere, crater relief in the surface colour and faint light on the shadow side.

An incoming plate triggers a 1.1 s dissolve after load. Calm and reduced motion switch directly and stop the drift. The foreground stays mounted during the dissolve. Short screens have extra sky above the scenery so the navigation row clears the moon. All new images have literal React Native imports, independent of the shared art index.

## Rebuild

From the project root, use the existing Blender 5.2 install in background mode. These two commands replace only this collection's WebPs. The first builds the seven 780 × 1688 portraits. The second builds six 1120 × 840 transparent pairs.

```powershell
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/horizon/render.py --
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/horizon/render.py -- wings
```

The scene imports the project's original scenery from `art/realm`. Passing a portrait stem after the double dash renders just that one. Replaying the daytime placement sequence before building trees and spires preserves the original landscape across light changes. The 13 WebPs total 635,104 bytes.

## Local evidence

Run the pre-change app on 8362 and the candidate on 8372. With Playwright installed, run from the same project root.

```powershell
foreach ($engine in 'chromium','webkit') {
  node tests/sky-cycle.mjs 8362 $engine
  node tests/sky-cycle.mjs 8372 $engine
}
```

The first argument is a numeric loopback port. 8362 captures the baseline at four fixed hours with fresh loads because the original view freezes its hour. 8372 requires that baseline for comparison. Any other port runs the candidate checks and compares against the same baseline if available. Results go under `.cache/quality/amrudin/horizon/<port>/<engine>/`. Open `320.png` and `1440.png` for the comparison sheets. The `motion` third argument limits candidate checks to animation and rotation.

Both engines captured all 24 sky states in a 320 × 568 large-text Calm viewport and a 1440 × 900 reduced-motion viewport. The candidate stayed mounted through clock travel. Per engine, 672 plot rectangles matched the baseline rounded to CSS pixels. Checks also sampled flight transforms and intermediate opacity at 390 × 844 and inspected 430 × 932, 844 × 390 and 360 × 800 layouts. A separate 20:59 to 21:00 clock probe left the original Petalreach in golden hour while the new board and margins both switched to night. Browser emulation only. Native device memory, frame rate and physical displays remain unchecked.

References checked 31 December 2026 include the installed Blender 5.2.3 Python API, [React Native images](https://reactnative.dev/docs/image), [Animated](https://reactnative.dev/docs/animated), [Expo gradients](https://docs.expo.dev/versions/latest/sdk/linear-gradient/) and [Playwright Clock](https://playwright.dev/docs/clock).
