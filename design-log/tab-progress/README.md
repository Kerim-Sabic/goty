# One guest playing in two tabs

A player adjusts To Scale in one tab while a second tab turns sound off. The host accepts the Daily answer, then the browser loses the reply.

| Earlier build | Revised build |
| --- | --- |
| ![The old storage warning tells a player to refresh while the connection panel offers Retry](daily-old.png) | ![The updated screen offers Retry and Back with no conflicting advice](daily-current.png) |

In the earlier build, refreshing lost the pending answer. The host remembered a score of 56 while the profile stayed at 43 XP. The revised build saves the answer ahead of submission. A repeat verdict restored 87 XP, the second history entry and the second scout. Sound stayed off.

## Storage under pressure

| Write prevented before submission | Reply arrived while writes were blocked | Reopened later |
| --- | --- | --- |
| ![Free space and retry](space-needed.png) | ![Keep this screen open and try to save the result](awaiting-write.png) | ![Check the saved answer now or later](recover.png) |

The Serbian text and both actions fit the 320 × 568 WebKit viewport at the larger text setting. These are untouched local browser captures. [Two-tab checks](../../docs/tab-progress.md) also cover simultaneous retries. [Storage checks](../../docs/tab-journal.md) explain the simulated write failures. A physical phone running out of space is still untested.
