# To Scale duel return

## Reproduce

From the project root with the local host already running and Playwright browsers installed, run `node tests/duel-return.mjs --before` against the extracted baseline on port 8434. This mode requires the known failure signatures. Use `node tests/duel-return.mjs --strict` with `GAME_URL` set to the candidate's numeric HTTP loopback origin including port and trailing slash. Optional filters are `ENGINE=chromium` or `ENGINE=webkit` and comma-separated `CASES=normal,request,reply,sync-request,sync-reply`.

Each case uses two new guest contexts with reduced motion. Chromium runs English at 390×844 and WebKit runs Serbian at 320×568 with large text. Only local UI requests are forwarded. The script keeps private comparison material in memory and masks invite controls in captures. Output goes under `.cache/quality/mesa/duel/<port>-before/` or `<port>-strict/` as `<engine>-<case>-<step>.png`.

1. Finish the opening round. In Play choose To Scale, Duel and Play later. Join the invite in the second profile. For live cases choose Race live and ready both players.
2. The rival locks the initial size. The creator moves one step and locks. Async verifies the rival score on the second ticket. Live verifies the shared start. The two tickets must have distinct keys and the same seed.
3. For request loss abort the creator's first finish before forwarding. For reply loss discard its successful HTTP 200. Wait for Retry, then reload without pressing it.
4. On baseline, reopen the invite. If the ticket is still open, re-enter the original size using the same step. The harness blocks a changed submission. On strict builds require one persisted answer, a recovery prompt, no automatic finish and an explicit retry. Request loss also exercises Later and another cold page load. Require first settlement for request loss and a repeated verdict with identical score and time for reply loss.
5. Compare both score panels including localized seconds and winner against host replies. Reopen the invite and reload again in each profile. Check stable guest identity, history, XP, scouts in both personal ledgers, stats, settlement marker and empty queue. The normal case skips interruption.

## Baseline observations

Port 8434 reproduced all ten expected paths. Values below are creator score / milliseconds / XP gained. Seeds and times vary per run.

| Case | Chromium | WebKit |
| --- | --- | --- |
| Normal | 61 / 915 / 47 | 58 / 1008 / 45 |
| Request | 61 / 3157 / 47 | 57 / 4377 / 45 |
| Reply | 61 / 917 / 0 | 63 / 1055 / 0 |
| Sync request | 54 / 4782 / 43 | 61 / 5891 / 47 |
| Sync reply | 64 / 2913 / 0 | 53 / 2536 / 0 |

All eight interruptions showed Retry with an empty device queue. Reload lost that action. Four undelivered submissions reopened at the default guess on the original ticket, with elapsed time still running. Manual reconstruction credited one round each. Four discarded successes left completed boards and no creator XP, scout, history entry or settlement marker change even after revisiting. The rival received one credit in all ten matches. On WebKit the creator won the async lost-reply case 63 to 54 and missed 48 XP. See `.cache/quality/mesa/duel/8434-before/webkit-reply-lost.png` and `webkit-reply-final.png` in the same directory.

The strict Chromium request case failed at the missing queue entry on 8434 as expected. Scope covers short interruptions on the creator's submission after the rival finished in guest matches. Expiry, signed-in identity changes, native clients and server database inspection are outside this run.

## Verified on the integrated export

On 31 December 2026 the revised build passed ten strict profiles. Eight interruptions and two ordinary matches settled for both players. Each guest received one history entry, their own XP and a scout. The four lost successes kept the host's original response time. The other four took the time of first successful delivery. All four live-race cases reopened the original invitation after **Later**. The board offered **Check last round** and did not launch a second race.

The interrupted player can also go to Play and check their saved round. If a new invitation is opened first, that invitation has priority. Each saved finish still belongs to the player and ticket that created it.

The [shared recovery suite](../tests/shared-recovery.test.mjs) covers the deadline with both the memory store and PostgreSQL. A recorded result remains available after the deadline. A first submission after it ends cannot earn a scout. See the [compact screenshots](../design-log/shared-recovery/README.md).

## Repeating the packaged check

The clean package from `a67b6ed` passed the ten-match matrix in Chromium and WebKit. In the first pass one WebKit player timed out while returning through Later. Six targeted synchronous matches and the full rerun settled with the right awards. No answer loss recurred. The original timeout had no stored control state, so its cause is unresolved. Failure diagnostics now record only known control names, seat number and request counts.
