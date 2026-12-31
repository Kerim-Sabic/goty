# Petalreach survey

| Browser layout | Earlier build | Integrated |
| --- | --- | --- |
| Chromium 390 × 844, English | [Canal](8400-chromium-390-rail-hold-ready.png) | [Daylight](8403-chromium-390-rail-hold-ready.png) |
| WebKit 320 × 568, Serbian | [Canal](8400-webkit-320-posts-retry-ready.png) | [Large text](8403-webkit-320-posts-retry-ready.png) |

[An interrupted download](webkit-320-posts-retry-error.png) holds the answer and offers a retry. [A completed night crossing](chromium-430-dusk-retry-answer.png) uses the same measurement. The [surround](../../docs/canal-frame.md) is decorative. Only the live canal, posts and brass reference are required before submission.

## Reproduce

Serve the current web export locally, set `GAME_URL` to its loopback URL with a trailing slash, then run `node tests/survey-recovery.mjs`. Set `BASELINE_URL` to an earlier export for geometry comparison. Build 8400 used the original panel. Build 8403 added the surround and guarded submission. Browser storage and art failures are local to each test context.

- Ten recovered surveys in Chromium and WebKit retained 3.1 m before reset. Two additional exits left no answer. A held rail, failed posts, day and night failures, connection return and manual retries were covered.
- The seven tested rectangles in each recovered survey matched the original at all 280 x, y, width and height readings. Inputs during active drags did not submit. Escape, window blur, simulated hidden document and lost pointer capture each rolled back to the last estimate. Foreign pointer cancellation left the drag alone.
- All ten recovered surveys recorded exactly 5.0 m and 100 points. The ordinary five-profile survey test also passed in both browsers. The local private challenge test passed both engines through invitation, rematch and reload.

These are browser results. Device suspension and GPU memory are unverified.
