# Island first paint and texture lifetime

## Reproduce

Serve the original integration export on 8364 and the candidate on 8351.
Run `node tests/island-loading.mjs` in the project root. BEFORE and AFTER
can specify other loopback origins with trailing slashes. BROWSER and WIDTH
select one engine or width. ONLY_AFTER=1 skips the baseline comparison.
The harness uses isolated browser contexts and blocks off-origin traffic.
Screenshots and traces stay under .cache/quality/mesa/island/<port>/.

The recorded Petalreach transition around 17.6 seconds displayed controls
and scores over a dark background. For the repeatable short path, start
at ?expedition=survey, lock, go back, then explore the map. An observer
samples animation frames from map mount until the first settled scene.
It watches drawing calls on the map canvas, the presence of a painted
terrain preview, plot controls, scores and the primary action. These
samples indicate draw submission and DOM state. They do not measure
presentation by a device compositor. A separate Chromium video confirmed
terrain in the first visible map frame on this run.

## Handoff

Survey and Expedition call warmIsland for the selected web realm. The
returned cleanup unpins sheets on departure. Preloading and the live
view share one pending request per sheet. There is no navigation barrier.
Web can paint the base terrain synchronously into a temporary 2D canvas
using small bitmaps made from the same downloaded bytes. Native skips
the web preview. A matching sky gradient sits behind the realm artwork.
The preview excludes labels, ownership, heroes and touch targets.

The scene renderer mounts the complete set of required sheets together.
The Skia tree signals its commit, then the next animation frame publishes
the overlays, plot targets and main action. The previous canvas cannot
supply a new realm's controls. Missing sheets show a localized retry,
and unrelated navigation stays available. On failure the request is
removed from the cache. An abandoned load can finish into the bounded
cache but its callback cannot change the new selection.

The cache charges four bytes per pixel for both Skia images and optional
preview bitmaps. The reusable budget is 8 MiB below a 72-point tile and
14 MiB otherwise. Active sheets are pinned, so the budget may be exceeded
while drawing, especially during a change of realm. The accounting omits
transient encoded buffers, browser caches, GPU surfaces and driver overhead.
Eviction closes the preview and disposes the Skia image. Root cleanup
calls releaseIslandTextures to drain idle sheets and mark remaining entries
for disposal once their last user leaves. The warm-up tier and realm list
must stay aligned with FirstMap and Realms.

## Local results

| Cold entry | Baseline frames with early scores | Candidate | Additional image constructions over returns |
| --- | ---: | ---: | ---: |
| Chromium 390 | 9 | 0 | 36 → 0 over 12 |
| WebKit 390 | 4 | 0 | 36 → 0 over 12 |
| Chromium 320 large, reduced motion requested | 7 | 0 | 9 → 0 over 3 |
| WebKit 320 large, reduced motion requested | 3 | 0 | 9 → 0 over 3 |

Each candidate loaded three atlas images on entry and made no further
atlas fetches on the same-realm returns. All four runs switched through
six realms twice. The instrumented Skia image count showed 30 disposals
per run. End-of-tour image estimates were 8 and 14 MiB respectively.
Both engines recovered from a blocked terrain sheet, then switched back
from a held Meridian request to Petalreach before releasing that response.
The harness checks for no detached controls. It tolerates missing terrain
during the injected failure.

A slow entry shows a localized status after 500 ms. A web request that takes ten seconds including its body is cancelled and the island offers a retry. Its other successful sheets remain available. [Return checks](return-play.md) include stalled responses, partial downloads and switching builds.

A direct entry without prewarming, a browser without bitmap support or
a slower network can show the sky alone while the first sheets arrive.
The frame-boundary signal cannot establish GPU health after WebGL context
loss. iOS and Android bundle generation passed. Native rendering, memory
pressure and physical-device interaction remain unverified.
