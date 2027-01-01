# Discovery practice study

Use three independent comparisons in private practice. Ask for all three estimates before showing any real size, mark or aggregate. Keep references visible and labelled. Award no campaign credit. A fixed rail removes the legacy endpoint giveaway, but a small catalog still makes some pairs predictable.

## Contract

- Call `generateDiscovery(seed, catalog, newIds)` with unique `{id,meters,axis}` entries. Catalog order is irrelevant. Pass the six new IDs to guarantee at least one new subject. The other entries supply known references. An empty new-ID list enables the original corpus. A catalog without a comparable new subject or a viable deal can throw.
- Show one item at a time. Resolve artwork by `id` and `referenceId`. Use `axis` and `referenceAxis` for the measured dimensions. Display `referenceMeters`. Use `start` at the exact midpoint. All numeric input is in metres. Convert only the readout. `discoveryValue(referenceMeters,p)` maps 0 through 1 to one eighth through eight times the reference. `discoveryPosition` is its inverse. Keep full precision for input and clamp after any rounding.
- Use `reviewDiscovery(round,catalog,guessesInMeters)` with the unchanged catalog. Incomplete or out-of-range attempts return null. Each mark includes the id, metres, estimate, ratio of guess to truth and existing scaleScore. A ratio of 1.3 means 30% over. The score is the rounded mean. Mastery counts matches within a factor of 1.1 in either direction. This is a local review, without authenticity checks or persistent rewards.
- A subject and reference differ by a factor of 1.25 to 6. Prefer references with at least two alternatives in either direction when possible. Shuffle the featured slot independently. No dimension appears twice, including the two existing 1.8 m pieces. Changing the catalog may change the deal.

## Reproduction

Run `node --max-old-space-size=256 --no-warnings tests/discovery-study.mjs`. The exploratory sample informed the 1.25 lower limit. The final study uses disjoint 4,000-seed training and 4,000-seed evaluation sets per mode. Legacy and Sight-1 use the actual Hard Endless plugins and all 22 chain entries. Unkeyed Endless practice already uses Sight-1 input behavior. Metre Challenge uses the production five-item staff trial and median. The three candidates use the 21 non-Moon entries plus Mesa's six supplied dimensions, matching the proposed UI input. Nearest takes the closest eligible old reference within 6 times. Wide chooses a random one within that limit. Both share the three-item mean and disjoint dimensions. Discovery runs the helper.

Mean board marks follow. Bounds, reference and reference plus axis are three separate lookup strategies trained to maximize mean item score using observed dimensions. They know the visible unit but never the current subject ID, seed or image. For Discovery the bounds imply the reference dimension. The last three columns use true metres multiplied by the stated factor raised to a standard normal draw, then apply legal controls. This assumes equal relative difficulty for all subjects. It does not measure human performance.

| Mode | Start | Log midpoint | Low / high | Bounds | Ref | Ref + axis | 1.10 | 1.25 | 1.50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Legacy | 43.92 | 75.29 | 0 / 31.59 | 100 | 56.50 | 65.87 | 89.17 | 74.94 | 58.91 |
| Sight-1 | 16.83 | 19.32 | 2.11 / 3.71 | 28.47 | 53.52 | 60.62 | 89.18 | 74.67 | 56.53 |
| Metre | 0.38 | 0 | 0 / 0 | 0 | 0 | 4.92 | 90.27 | 77.21 | 58.84 |
| Nearest | 61.68 | 61.68 | 0 / 0 | 85.66 | 85.66 | 89.99 | 89.12 | 74.55 | 55.92 |
| Wide | 16.20 | 16.20 | 4.63 / 1.31 | 37.35 | 37.35 | 47.85 | 89.12 | 74.62 | 56.47 |
| Discovery | 11.84 | 11.84 | 4.07 / 1.31 | 35.03 | 35.03 | 47.04 | 89.12 | 74.61 | 56.39 |

A fixed Metre sequence learned by coordinate ascent scored 3.12 with guesses 0.10, 0.28, 0.50, 1.21 and 300 m. No optimality claim. A stronger learner that excludes earlier targets and references using perfect recall scored 90.45 on Nearest, 49.30 on Wide and 48.09 on Discovery. On Discovery the reference-plus-axis script reached 80 on 9.05% of boards versus 35.98% at 1.25 scatter. The modest advantage over Wide could change with the catalog. Metre resists these scripts more effectively.

## Sparse pairs

Mesa supplied the following values on 2027-01-01. The study uses them directly as fixtures, without external measurement verification. Choices are mean distinct target sizes observed in training given the reference and axis. The final column is conditional mean item score of that lookup. A constant guess can be right for one subject and wrong for its counterpart.

| ID | m | Seen | References | Choices | Smaller than reference | Lookup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pingpong | 0.04 | 874 | 3 | 2.38 | 100% | 100 |
| puck | 0.0762 | 1007 | 5 | 2.23 | 100% | 42.28 |
| tenpin | 0.381 | 1101 | 11 | 11.26 | 61.85% | 61.27 |
| stumps | 0.7112 | 910 | 8 | 11.86 | 11.32% | 75.07 |
| shuttle | 56.0832 | 618 | 2 | 2 | 51.46% | 22 |
| elizabeth | 96 | 695 | 2 | 2 | 51.51% | 100 |

Whale and tower appeared only as rulers. Either narrows the subject to shuttle or Elizabeth Tower. A lookup favoring 96 m scores 100 on one and 22 on the other. The two small diameters always fall below their rulers. More tiny and large comparators would help. Across all items 2.47% of reference-and-axis buckets by exposure had just one training answer. The catalog itself allows memorization. Keep this practice private.

The separate capacity check runs 500 seeds each with zero, six and twelve new entries. Only the twelve-entry check adds six synthetic lengths. It verifies order independence, coverage, unique dimensions, inverse controls, exact mastery, invalid moves and catalog failures.
