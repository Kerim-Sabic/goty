# One Line · a route the player can keep

The opening instruction pairs filling every square with the numbered order. A fast drag now follows the actual grid boundaries between samples. It stops at a rejected edge and leaves an ambiguous corner undecided. It takes 7.5% of a cell to leave the head. A fresh tap retains the original game’s bridging and cut behavior. The keyboard and accessibility actions still use the same step rules.

The web listener records a matching primary pointer release before gesture finalization. Native uses the final gesture coordinates. Cancellation, pointer takeover, blur and layout changes preserve accepted progress and ignore the stale endpoint. A shorter line after an interrupted stroke can be restored even if the cut removed only one square. Normal cuts keep the existing three-square threshold.

## Optional local help

In PlaySession evaluate `canCoachLine(ticket)` on the intact ticket and pass the boolean as `localCoach` for Line. React consumes the reserved key prop. The screen requires explicit permission, Endless on both props and round, and no target or duel progress callback. A missing flag hides help. The ticket guard excludes server tickets, challenges, archives, visits, campaign plots and competitive modes.

* Hint (`line-coach`) marks a single reachable square (`line-guide`) and names a direction in the live status. The button supports keyboard focus. Nothing is filled automatically.
* If no completion follows the current line, the status gives the cut length. The marker shows the last square to keep. A second press on Rewind applies that cut. The existing Restore control can reverse it until the next edit.
* The search runs only on request. It follows the player's branch first at each fork. All longer matching prefixes have therefore failed before a shorter match can win. Every proposed continuation comes from a full path accepted by `isPathComplete`. No comparison to the generator’s preferred path is required.
* The remaining cells must stay connected. An interior square needs two available edges counting the head. One shared limit of 4,096 nodes, at most 49 levels and a fixed-size flood queue bound the search. On exhaustion no cut is offered. The player can Undo normally.
* On completion a gold echo returns along the numbered discs within the existing finish beat. Calm and reduced motion keep static gold, the status and the solve cue. No new timer, sound, move metadata or score adjustment.

## Reproduce

```sh
node --max-old-space-size=256 --test --test-isolation=none --test-concurrency=1 tests/line-coach.test.mjs tests/line.test.mjs tests/line-trail.test.mjs
```

For Endless seeds 0–255 per tier with locales cycling, every sampled opening yielded a hint. Each sampled prefix of the original solver’s route could be kept. Alternate openings differ from the existing solver’s first edge. Turns count changes of direction on its route. Forks count steps with multiple unused adjacent squares after walls, before number order or future feasibility.

| Tier | Grid | Mean turns | Mean forks | Alternate openings | Peak opening nodes |
| --- | --- | ---: | ---: | ---: | ---: |
| Easy | 5×5 | 12.68 | 9.55 | 21 | 80 |
| Medium | 6×6 | 19.00 | 14.18 | 15 | 174 |
| Hard | 7×7 | 25.39 | 20.42 | 26 | 241 |

These describe sampled structure. They do not measure player skill or device latency. A separate 3×4 exhaustive oracle checks longest-prefix decisions. Easy seed 4 accepts the alternate start 8 → 13. On easy seed 25 follow 18 → 19 → 24 → 23 → 22 → 21 → 20 → 15 → 10 → 11. Hint should point back to 10. Rewind removes 11 and Restore returns it. Cells are zero-based in reading order.

Integrated checks remaining include the local ticket gate, 320 large text, 568×234 landscape, final lift, two fingers, cancellation, rotation, reduced motion and a ranked round without Hint. Use the existing line-compact, line-touch, line-trail-touch and line-motion browser suites in the integration pass.
