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
