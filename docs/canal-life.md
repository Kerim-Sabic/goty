# Petalreach · Canal motion

The measuring view stays still. Once all three spans are in place, a koi emerges from the shadow, turns at the surface and swims below the deck again. Pip takes weight on the right bank, looks up and relaxes. The movement adds no interaction, hints, score, delay to the result, or new sound.

## Staging and timing

- The original 30° crossing camera, light rig, brass posts, deck and moving Pip sheet stay in use. The miniature remains one static image. The daytime and lantern scenes use one koi pass, with lower opacity at dusk.
- The 48 Cycles poses articulate the body along a curved path. The tail swings behind the shoulder and the fins change pitch. Two broken rings expand in the plane of the water. The 2.4-second pass starts 550 ms after the final build begins, or after 1.2 seconds on a completed scene. Passes start 9.8 seconds apart. A timer leaves the animation idle between passes.
- Water and its shadow sit below the fish. The actual moving deck and posts draw over it. The clipped fish cell spans x 0.466–0.706 and y 0.200–0.440 in scene-width units. The gift ends at x 0.458. The rail begins at y 0.448. The koi is absent while the survey is open for input.
- The last panel hinges over 500 ms. Walking starts at 600 ms and takes 2500 ms for 120 steps. The position and planted gait sample the same step. The existing cues fire at panel seating, steps 4 and 10 of each 12-pose cycle, and arrival at 3100 ms. Delayed playback skips missed contacts.
- A separate 16-cell sheet uses the original mesh and pose zero. Pressure through the shoulders precedes the turn of the head and the tail swing. The face pieces follow their common pivot. The Blender script checks that planted vertices remain fixed. At either end, the ordinary walking sprite supplies pose zero. The 800 ms reaction can finish after the host releases its animation flag. An early skip seats Pip immediately.
- Reanimated drives transforms and opacity. React handles changes of state, with no React render loop. Calm, reduced motion and backgrounding settle the crossing and remove both effects. Returning can restart ambient swimming without replaying the walk or its sounds.

## Reproduce locally

From the checkout root, use the existing Blender installation, Python with Pillow, Node and the project's Playwright engines. Use one fresh Blender process per pass. The rig loader intercepts the crossing walk script's render function in memory so rebuilding the landing cannot overwrite the walk masters.

```powershell
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/canal-life/render.py -- koi
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/canal-life/render.py -- land
py -3.12 -B art/canal-life/pack.py
node tests/canal-life.mjs 8374
```

The optional argument is a running baseline's loopback port. Without it, the new build and interruption checks run alone. The test exports a local Expo app and a small isolated scene harness, using loopback ports 8388 and 8389. It records live DOM frame samples, audio source starts and browser screenshots under the local quality cache. The survey uses the in-memory host so both versions include the same invitation row. The harness uses the actual MarketGift component. No remote play or store services are needed.

## Local observations

The 960 × 720 fish sheet and 736 × 608 landing sheet total 172,000 compressed bytes and 4,554,752 bytes at four bytes per pixel. This arithmetic excludes decoder temporaries, texture padding and runtime caches.

The final Chromium and WebKit pass compared the 320 × 568 large Serbian Calm survey and the 390 × 844 English moving survey with port 8374. Maximum difference across 84 measured rectangles was 0.0032 CSS px rounded up. Each engine sampled 12 walking poses, all 48 swim slots and all 16 landing slots including the two endpoint holds. Chromium sampled 12 hinge poses and WebKit 11, matching each respective baseline. First movement and arrival were 633 and 3117 ms in Chromium, 635 and 3101 ms in WebKit, relative to detecting the final span. Each observed one bridge-seat, 20 pip-paw and one pip-curious source starts. The interruption run checked Skip, Calm, reduced motion and a simulated visibility change, plus the three installed gifts and 12 miniature combinations.

A separate 390 × 844 Chromium capture was decoded at 25 fps. The 4.88-second silent excerpt contains 122 frames. Detail strips cover the wake from 1.04 seconds and the look from 3.48 seconds. These are presentation checks. Sound counts measure Web Audio starts only. Hardware audio, physical devices, native GPU performance and actual operating-system background transitions remain unverified.

References checked 31 December 2026 include Blender 5.2.3's bundled Python API, [React Native AppState](https://reactnative.dev/docs/appstate), [Reanimated timing](https://docs.swmansion.com/react-native-reanimated/docs/animations/withTiming/), [animated styles](https://docs.swmansion.com/react-native-reanimated/docs/core/useAnimatedStyle/) and [Playwright page capture](https://playwright.dev/docs/api/class-page).
