# A question worth coming back to

The 1 January browser run used the private `almanac-1` edition with four separate UTC days. Each guest played against an isolated game engine. The schedule remains off by default. All captures come from the exported game at the viewport sizes below. The answers use the initial estimates.

| View | What to check |
| --- | --- |
| [English, Chromium, 390 × 844](chromium-en-answers-4.png) | Tau earns 48 points with 52 estimated hands. Five other letters span the range, and the estimate label stays visible. |
| [Serbian, WebKit, 320 × 568](webkit-sr-question.png) | The full outdoor decathlon prompt fits beside the untimed indicator in large text. |
| [Bosnian, Chromium, 360 × 740](chromium-bs-answers-0.png) | The first reveal keeps names and points in separate columns. |
| [Croatian, WebKit, 568 × 234](webkit-hr-result.png) | The short landscape layout shows the 51-point result, progress, replay and map. |

In the [first WebKit capture](webkit-en-entry.png) the input was ready while the stadium was still missing. The [settled view](webkit-en-question.png) shows the same question after artwork arrived. That gap is a real first-paint issue. The two capture times include screenshot overhead.

[Replay the check](../../tests/almanac-play.mjs) with a local export. Both engines produced the same scores in each language. Four interrupted finishes survived reload with one reward each. See the [schedule and compatibility notes](../../docs/daily-revision.md) and [five-year inventory](../../docs/daily-exposure.md).
