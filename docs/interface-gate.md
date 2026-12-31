# Witlands interface checks

Run `node tests/studio-stress.mjs` against an isolated production web export
and the local in-memory host. The default is http://127.0.0.1:8362/.
Set GAME_URL to another loopback root including the trailing slash.
WIDTH and BROWSER optionally select a profile, for example 320 and webkit.
The script uses fresh contexts, blocks requests outside the test origin
and writes local screenshots and report.json under
`.cache/quality/mesa/stress/<port>/<engine>-<width>/`. A rerun updates the
same profile. Read the report from the latest run before using any image.

The opening uses default settings. After the first capture each profile sets
large text, reduced motion and mute through Settings. The test covers
Serbian 320/393/768, Bosnian 360/430, Croatian 375/412 and English 390/1366.
It tests interrupted drag recovery, a keyboard step, the daily round,
Results, the three bridge steps, outfit preview, score toggle and reload.
At 390 it adds 52 loops of Play, Crew, Hero and Map, 26 island advances
and 26 returns. At 320 it taps map coordinates directly and scrolls each
picker item into view before selection.

## Reading failures

A failed journey, browser exception, incorrect selection, lost dock
keyboard focus, undersized picker, missing names, empty screen, detected
text overflow or horizontal document overflow fails the run. The original
8362 export is expected to fail the tightened focus and picker assertions.

Inspect reported small controls, edge intersections and covered centers
individually. An overlaid score can receive the same action as its plot.
The desktop Hero ranks row partially crosses the fold and scrolls clear of
the dock. The six-by-eight center sample detects gross blank screens and
records occupancy by row. Artwork backgrounds can fill those samples, so
inspect screenshots for missing foreground content.

## Observations from the local pass

The initial Chromium and WebKit runs on 8362 covered 18 profiles in stages,
including 186 captures and 2,740 control observations. They exposed 40×44
picker items and focus returning to the body on all 48 dock keyboard changes.
After the integration fixes, reruns at 320, 390 and 1366 on 8351 passed in
both engines. The picker measured 44×48. All 28 plot-center taps worked even
though compact plot heights remain about 29 px. Chromium touch scrolling
moved the strip 32 px with unchanged selection and zero extra audio starts.
A deliberate tap changed selection and started one sound. This probe counts
playback calls and does not measure audible output.

During each patched long run, the map had 265 DOM nodes at loops 5, 27 and
52. Chromium used 57.1, 60.6 and 37.8 MB of JS heap at those points without
forced collection. These samples cannot establish freedom from leaks.
The 95th percentile requestAnimationFrame interval was 16.8 ms in Chromium
and 55 ms in WebKit. WebKit had 100 of 1,209 intervals above 50 ms.
These are headless host observations under automation, including driver
and machine load. Profile on a device before attributing stalls to a component.

The blur and visibility interruption probes dispatch browser events.
Chromium accepted freeze and resume commands without reporting a visibility
transition. Native backgrounding, physical touch, audible output and
hardware rendering performance remain unverified.
