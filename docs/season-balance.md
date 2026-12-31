# Can one crew hold a majority?

A majority means a single crew holds more than half of all dry land, including the home rings. The simulation records every gain and loss at its event time. A check at midnight alone would have missed five of the six seasons with a majority.

## What changed

A player can no longer start an attack against a visible 100. The same rule applies to simulated seats. In an initial comparison across seeds 0–63, one small-map season crossed 50% before this change and two did afterward. The mean intraday peak for generalists across both sizes moved from 33.90% to 34.36%. The specialist mean moved from 33.13% to 32.82%. Changing a single target can send later captures down a different path.

## Wider check

```sh
node --no-warnings tools/season.mjs 0 256 generalist
node --no-warnings tools/season.mjs 0 256 specialist
node --no-warnings --test tests/world.test.mjs
```

The first command exits 1 by design when any crew exceeds the 50% benchmark. The wider run includes the initial 64 seeds and another 192. Both models use the same schedules. Generalists have one persistent skill level and specialists have one per puzzle. The models assume 80% daily participation, two to five attempts per active seat and 45–105 seconds per attempt. These are synthetic players. They do not establish retention or the behavior of coordinated human crews.

| Model | Cells | Seats | Seasons | Settled attacks | Seasons above 50% | Above 50% at season end |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Generalist | 91 | 20 | 256 | 399,931 | 6 | 0 |
| Generalist | 169 | 72 | 256 | 1,439,784 | 0 | 0 |
| Specialist | 91 | 20 | 256 | 399,957 | 0 | 0 |
| Specialist | 169 | 72 | 256 | 1,439,676 | 0 | 0 |

All 1,024 seasons had ordinary rival captures on each of the final seven days, excluding Golden Hex captures. None finished with a majority. Six exceeded the peak benchmark at some point, spanning ten separate intervals. The longest was 13 hours 9 minutes on seed 170. Its crew finished with 26 of 83 land tiles.

| Small-map seed | Peak tiles of 83 | Intervals | Total time above half in hours | Last day’s closing tiles for that crew |
| --- | ---: | ---: | ---: | ---: |
| 15 | 45 | 2 | 10.04 | 27 |
| 41 | 42 | 2 | 0.56 | 20 |
| 99 | 42 | 2 | 3.17 | 23 |
| 142 | 42 | 1 | 1.35 | 40 |
| 170 | 43 | 2 | 18.78 | 26 |
| 221 | 42 | 1 | 1.65 | 27 |

One crew can still win a majority through legal conquest. Nothing redistributes a lead. Before changing the map rules, test uneven crew sizes, concentrated play windows and deliberate coordination. The [Perfect calibration](perfect-calibration.md) is another reason to treat the current score assumptions cautiously.
