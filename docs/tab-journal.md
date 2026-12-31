# Daily Scale under storage pressure

Run `node --no-warnings tests/tab-journal.mjs` from the workspace with the local playtest at `http://127.0.0.1:8150/`. Set `GAME_URL` to use a different loopback port, including the trailing slash. Optional filters are `ENGINE=chromium` or `ENGINE=webkit` and `CASES=before,after,sound`. Each case starts with an empty browser context, finishes the introductory round and plays Daily Scale through Play. The sound case uses two pages sharing that guest.

At entry to each finish fetch, the test reads the primary journey synchronously. Before forwarding, it checks that the single queued receipt matches the issued ticket, seed and outgoing moves, passes the app's owner predicate for the hello guest and fails it for an unrelated identity. Requests and guest data stay in memory. The host grades the original UI answer.

| Case | Reproduction and required result |
| --- | --- |
| before | Raise QuotaExceededError only for localStorage writes to witlands.journey.2 in A before Lock. Verify Retry appears with no dispatch or credit. Restore writes and tap Retry. |
| after | Hold the first successful finish response after host acceptance. Enable the same fault, deliver the response and verify the original receipt remains without credit. Restore writes, reload and tap Retry. Require the same answer, a repeat verdict and identical score and elapsed time. |
| sound | Hold the accepted response. Open B, defer recovery, go to Map settings and toggle sound. Verify the changed setting and unchanged receipt from both pages before releasing A's response. |

All cases require one additional matching history entry, one round, one scout, the calculated XP increment, Daily score, settlement marker, empty queue and matching recovery mirror after reload. The sound change must survive.

On 8493 and again on 8494 all six cases passed in Chromium English 390 × 844 and WebKit Serbian 320 × 568 with large layout. Eight dispatches per run carried the expected receipt. Each case scored 56 and went from 43 to 87 XP. The two repeat replies added no second reward.

Local evidence under `.cache/quality/mesa/tab-journal/8494/` includes per-case JSON and screenshots named by engine with suffixes `-before-blocked.png`, `-after-blocked.png`, `-after-recover.png` and `-sound-edited.png`. Both Serbian retry messages and buttons fit the compact viewport. The test simulates a targeted storage exception. It does not fill a disk, test storage eviction or cover simultaneous writes, native devices or cloud sync. The [comparison](../design-log/tab-progress/README.md) includes the localized before and after messages.
