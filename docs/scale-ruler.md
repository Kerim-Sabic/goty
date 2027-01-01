# To Scale and the daily rotation

The local preview kept the January 1, 2027 challenge on `sight-1`. On January 2, `ruler-1` takes over. The setting lives in `PREVIEW_SCALE_SCHEDULE`. The hosted rollout still requires an explicit `SCALE_REV_SCHEDULE`. Clients declare both revisions. A client missing a scheduled revision receives an upgrade response before using an attempt.

## What changes

The rotation keeps the unit bands, increments, starting formula and scoring curve. In each cycle all 22 objects appear exactly once. The deck avoids the previous ten targets across cycle boundaries and prefers a different measurement axis on consecutive days. The rotation window spans January 1, 2027 through December 31, 2031, including leap day. The fixed deck key `ruler-1/daily/68834` preserves the original opening target. It was selected by checking the entire calendar for tomorrow's answer on the labelled reference.

For each target the generator first looks for a compatible reference outside the next ten targets. If the set is empty it excludes tomorrow's target and checks again. Within the available set it draws from the three closest ratios in log space. These rules use only the shared calendar. Recent personal history affects fresh Endless deals separately.

A `ruler-1` Daily always carries its seed. Validation reconstructs the whole round, checks its shape and values, then applies the same measurement limits as `sight-1`. Beyond the rotation window the underlying board and score match `sight-1`. Casual play retains the original round shape. A saved stamp takes precedence over the active schedule, even for an interrupted Daily. Links to rotated Dailies retain the UTC day and validate the corresponding seed. The device never includes a server key in those links.

## Five years of medium Dailies

The right column includes the original January 1 board and the scheduled switch. The measurements cover 1,826 days in English. All four languages use the same objects.

| Measure | Original sight-1 | New preview schedule |
|---|---:|---:|
| Next-day target repeats | 104 | 0 |
| Target repeats within 7 / 10 / 30 days | 513 / 684 / 1,347 | 0 / 0 / 1,692 |
| Shortest return in days | 1 | 11 |
| Complete 22-target cycles | 0 / 83 | 83 / 83 |
| Labelled reference reveals tomorrow’s target | 81 | 0 |
| Labelled reference appears as a target in the next 10 days | 673 | 128 |
| Same axis as yesterday | 984 | 759 |
| Mean absolute log size ratio | 1.175 | 1.011 |
| Distinct pairs | 169 | 154 |

This trades more returns within a month for fewer in the first ten days. A larger calibrated collection is still needed. The old five-year deal digest remains pinned in the test.

## Verification

```sh
node --max-old-space-size=256 --test --test-concurrency=1 tests/scale-ruler.test.mjs tests/scale-calendar.test.mjs tests/scale-history.test.mjs tests/finish-queue.test.mjs
```

The tests cover the window, lost receipts, forged or missing seeds, replays, archive precedence, every date in each locale and old clients. Run `tests/scale-wire-play.mjs --active-only --ruler` with `SIGHT_URL` pointing to a loopback host configured for `ruler-1` on the test day.
