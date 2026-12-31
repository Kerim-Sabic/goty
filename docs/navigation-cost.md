# Repeated navigation cost

## Reproduce

Serve an unchanged web export on 8363 and the candidate on 8351, both
using the same local in-memory host. Run this from the project root.

```powershell
$env:CYCLES=6
node tests/navigation-cost.mjs
$env:GAME_URL='http://127.0.0.1:8351/'
foreach ($width in 320,390) {
  $env:WIDTH=$width
  node tests/studio-stress.mjs
}
```

The cost script takes comma-separated loopback port numbers through PORTS.
BROWSER can restrict execution to chromium or webkit. QUICK=1 skips the
reversed order and routed samples. Fresh browser contexts use the actual
opening round and Settings to select large text, reduced motion and mute.
The isolated proxy excludes external HTTP traffic. Results and screenshots
stay in `.cache/quality/mesa/navigation-cost/<port>/<engine>-<mode>-<pass>`.
The separate stress test writes to `.cache/quality/mesa/stress/<port>`.

## What was measured

Each session warms Play, Crew, Hero and Map, samples 24 idle intervals,
then repeats that sequence. Each timed switch uses the existing DOM button
and records time through the first microtask, six animation frame intervals,
explicit image decode calls, WebP fetches, CanvasKit image construction and
settled element counts. Actual touch and keyboard coverage is separate in
studio-stress. Screenshots and control scans run outside the timed block.

The two primary sessions run A→B then B→A. A third pair uses Playwright
routing like the interaction suite. [Playwright documents that routing
disables HTTP caching](https://playwright.dev/docs/api/class-browsercontext#browser-context-route).
Separate sessions reduce ordering bias but do not eliminate machine load.
The script counts page calls to [HTMLImageElement.decode](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/decode).
The browser may still decode CSS textures or plain images internally.
Overlapping promise times cannot be added to infer CPU time. The first
microtask does not establish paint completion. Frame gaps include browser
compositing, software rendering and competing work.

## Why these changes

The installed React Native Web ImageLoader starts a separate Image and
calls decode on load. Each decorated button mounted three image components
and their hidden image elements. On web, three CSS backgrounds now sample
the same original casting, with matching caps and a stretched center.
Control and icon pictures retain their layout wrapper and use one decorative
image with the requested fit. Only static local asset URLs are retained.
The [Expo Asset module](https://docs.expo.dev/versions/latest/sdk/asset/)
resolves packaged sources. Native rendering, handlers, motion, tab focus
and sound triggers are unchanged.

## Local measurements

Baseline 8363 and the private candidate 8351 ran at 390×844 in English.
Each engine and build had 48 primary switches (288 measured frame gaps)
and 24 routed switches. Values below pool the two primary passes.
Frame gaps use the nearest-rank 95th percentile.

| Browser | Build | Mean click through first microtask, ms | Frame gap p95, ms | Gaps above 50 ms |
| --- | --- | ---: | ---: | ---: |
| WebKit | Baseline | 28.65 | 78 | 42 |
| WebKit | Candidate | 24.69 | 67 | 27 |
| Chromium | Baseline | 17.43 | 33.2 | 0 |
| Chromium | Candidate | 15.31 | 16.8 | 0 |

The same four destinations averaged 381.75 → 278.75 elements, 58.5 → 31.5
image elements and 69.75 → 20.75 explicit decode calls per switch in both
engines. Crew saw the largest reduction, from 518 to 333 elements and
86 to 9 explicit decode calls. Each Map visit still made three WebP fetches
and three CanvasKit image construction calls. Changing the lifetime of
renderer-owned images would require separate checks for disposal and
rapid island changes.

Chromium reported 24 WebP resource entries and zero transfer bytes in
each primary session. With routing it reported 672 entries and 29,610,364
transfer bytes on baseline and 636 entries and 28,920,972 bytes on the
candidate. Routed p95 was 33.3 ms on both. WebKit reported 24 entries and
2,678,556 bytes per session in both modes. Its routed p95 was 59 → 52 ms.
Idle p95 varied from 16 to 27 ms in WebKit and stayed near 16.8 ms in
Chromium. Compare within a browser and mode. These figures describe
only these headless runs.

Visual comparison of the eight first-pass screenshot pairs found a maximum
mean absolute difference of 0.128 per RGB channel on a 0–255 scale, measured
over each full frame. The new button art uses browser resampling. No new
art or per-frame image processing is needed.
