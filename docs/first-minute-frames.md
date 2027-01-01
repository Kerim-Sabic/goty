# A first minute on Pip and a return to the Grove

Run `node tests/first-minute-frames.mjs 8728` against a local game export. Use the actual port. Run one engine at a time, with other browser, build and render work idle. The script creates a fresh output directory, keeps HTTP caching and permits static loopback GETs only. It removes the local service opt-in from HTML. A failed route, unexpected backend call, visibility change or lost save fails the run. Timings are diagnostic.

For each engine a 390 × 844 guest adjusts the first measurement, locks, sees the 62-point result, then visits Play, Hero and Map four times. A new tab in the same context repeats the four laps from the saved Map. Each visit lasts at least 60 seconds. Startup ends at the first usable controls. Interactive windows include the callback that straddles a press through one second after the target appears, extended to 1.25 seconds for the Grove.

## Packaged main 7a88a84

Four visits produced 14,475 callback intervals and 52 trusted touches. All four finished with one round and Grove 62. Zero API requests and no external traffic. Values are milliseconds, rounded to the precision of the traces.

| Engine | Entry | Ready from navigation | Active p50 | p95 | p99 | Longest | GETs |
|---|---|---:|---:|---:|---:|---:|---:|
| Chromium | Pip | 389.9 | 16.7 | 17.9 | 23.8 | 89.5 | 113 |
| Chromium | Saved Map | 493.6 | 16.6 | 18 | 24.5 | 32.7 | 7 |
| WebKit | Pip | 840 | 15 | 30 | 46 | 239 | 37 |
| WebKit | Saved Map | 862 | 15 | 30 | 45 | 62 | 31 |

The largest cold stalls occurred as Map mounted. WebKit reached the Map DOM at 4,242 ms and the Grove at 4,508 ms. A separate instrumented visit spent 150 ms in the first WebGL context request, inside a 230 ms callback gap. Chromium spent only 2.8 ms in the same call and still had a 92.3 ms gap. Both saved visits avoided a new renderer WASM transfer. WebKit refetched scripts and some artwork.

The observer uses requestAnimationFrame callbacks, timed touches and DOM checks. These results include instrumentation and desktop scheduling. They cannot establish display presentation, GPU load, thermals, battery, real startup on a mobile network or native 60 fps. The 16.67 ms target remains open.

## Personal island experiment

The 14-plot personal Map draws the original atlas with the browser's 2D canvas when a single set of full-resolution artwork and masks is available. The neutral handoff and final image use the same response bytes. Owned plots use the same red and green coverage factors as the Skia colour matrix. The helper reuses the overlay while its tile flips and releases it with the component. Compact thumbnails can be promoted after a rotation without downloading the same atlas again. Larger realms, fog, custom capitals, small sheets and native targets keep Skia. A missing bitmap, rejected decoder, lost 2D context or unsupported resolution also falls back to Skia.

Reproduce with the following commands and the local export port.

```sh
node tests/personal-terrain.mjs 8731
node tests/personal-retry.mjs 8731
node tests/first-minute-frames.mjs 8731
```

Sixteen cases passed across Chromium and WebKit. At 390 × 844 with DPR 1 and 320 × 568 with DPR 2 the four middle-band comparisons against the same build using Skia differed by 0.047–0.451 intensity levels per RGB channel on average. At most 0.002% of sampled pixels differed by more than 25 on average. The pairs cover a saved 62-point Grove. Neither an identical image on every GPU nor performance at higher DPR is established.

A separate forced 503 exposed Retry centered under the action panel on the previous build. In both engines its center at 568 × 234 and 568 × 320 was x = 284 and unreachable. Loading and Retry now stay at x = 122 outside the capture zoom. All eight profiles recovered with a direct touch and retained the save. At 640 × 280 the previous export requested the wrong 256 sheet before requesting 128 twice. The new build asks for 128 on both the interrupted request and retry. The touch suite also exercised all 14 plots via direct taps, score badges and keyboard in four guest journeys.

## Four new one-minute visits

Run on a loose Expo web export served at 8731. Same 52 touches and 14,504 intervals. The packaged baseline uses precompressed JS and WASM, so comparisons of initial launch time include a packaging difference. Both engines made the same number of GET requests as before.

| Engine | Entry | Ready from navigation | Active p50 | p95 | p99 | Longest | GETs |
|---|---|---:|---:|---:|---:|---:|---:|
| Chromium | Pip | 431.8 | 16.6 | 17.9 | 18.4 | 45.7 | 113 |
| Chromium | Saved Map | 423.8 | 16.7 | 17.7 | 18.4 | 29.4 | 7 |
| WebKit | Pip | 809 | 15 | 31 | 38 | 82 | 37 |
| WebKit | Saved Map | 911 | 15 | 30 | 43 | 64 | 31 |

The cold interactive maximum dropped in both samples. The saved WebKit visit was a little slower at entry and its interactive maximum rose 2 ms. One run per profile cannot resolve small changes reliably. In the WebKit cold sample, four active gaps still exceeded 50 ms.
