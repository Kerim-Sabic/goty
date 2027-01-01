# The first press belongs to the title

```powershell
node --no-warnings tests/opening-handoff.mjs 8612 --before
node --no-warnings tests/opening-handoff.mjs 8618 --strict boot boot-key
node --no-warnings tests/opening-handoff.mjs 8621 --strict
```

Supply a numeric loopback port. Omit case names for all 18 journeys. Both modes fail incomplete checks. Strict mode also fails on regressions. The second command reproduces two known failures. The printed directory under `.cache/quality/nabke/opening-handoff/` holds the summary, traces and paired slow-path screenshots.

## Findings on 1 January 2027

- **8612** exposed a lone object for 1,404 ms in Chromium and 1,393 ms in WebKit. The eight-second stall exposed it for 7,977 ms. A held Lock could score on release.
- **8615** fixed post-mount gestures. A fast handoff still showed a transparent target for one sampled frame.
- **8618** removed that gap. Two presses before React mounted still reached the game. In `boot`, down on the title at 59 ms, ready at 429 ms and release at 485 ms caused a click at 488 ms and awarded 43 XP. In `boot-key` a held ArrowRight repeat at 466 ms moved 22 to 23 and stopped Gate.
- **8621** passed 18/18. Both pre-mount presses left the ruler at 22. A fresh tap 16 ms after the dismissing click moved to 23 once. Every journey ended with one reveal, one round and 48 XP. No sampled frame showed an empty handoff. Six contact preloads transferred once each in cold Chromium, totaling 12,366 encoded bytes.

## What the checks mean

Fresh Chromium 390 × 844 and WebKit 320 × 568 guests run serially with untouched clocks and saves. `boot` measures Lock in a separate `fast` guest, then holds the JS request across touch-down. `pending` tries Enter and Lock after early dismissal. `hold` waits a second past readiness. `retry` and `retry-key` recover a failed bundle by touch and Tab → Enter. `fast` also verifies a reload to Map without replaying Gate.

Frames sample loaded images, geometry, opacity and controls. Exposure counts incomplete pairs before input or recovery. Chromium separates transfers from cache hits. WebKit routing disables caching. Strict autoplay traces track denial, trusted input and recovery. On 8621, ArrowRight and Enter each produced a playing event after 17 ms and nonzero gain output after 32 and 31 ms respectively. A deliberate adjustment retires Gate. The meter observes existing Web Audio gain, or media position and volume on the direct path. Physical presentation and speaker latency remain unmeasured.

## The bridge at daybreak

The browser paints an original Petalreach skyline before game code loads. The moonlit roofs, lanterns, blossom trees, birds and falling water are inline SVG. Pip uses the existing 64 px image. On a wide screen the bridge crosses the right side, away from the text. At very short and narrow sizes the artwork gives way to a plain sky. Reduced motion stops the lanterns and Pip. The scene is hidden from assistive technology and has no pointer targets.

In the source template, Brotli at quality 4 rose from 3,881 to 5,789 bytes and gzip at level 5 from 3,992 to 5,987. These counts exclude the export's generated script and renderer tags. No new image request was observed.

Run `node tests/title-art.mjs` with `GAME_URL` set to an exported loopback build. The test serves an empty response for the external bundle to inspect the initial HTML, then fails the script request on reload to inspect recovery. On 8647 all 24 states passed across Chromium and WebKit, from 320 × 430 to 1152 × 720. The lowest tenth-percentile ratio for the status text was 9.53 to 1, sampling opaque glyph pixels against a second capture with the text transparent. This only covers the tested rendering.

Separately on 8642 the real application passed the 18 handoff checks, all eight localized retry journeys and strict mobile startup. At 8 Mbps with 150 ms latency the first playable pair appeared at 5,892 ms. The controls mounted 17 ms earlier under the title. The first exposed frame already had both objects and an enabled Lock. The existing recovery timers and gesture rules are unchanged.
