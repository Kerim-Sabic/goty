# Perfect under repeated gestures

A player can repeat the same response for each kind of test and still clear 42 on 95.1% of the sampled medium War rounds. If they choose a response using only the initial controls, the rate rises to 97.9%. These are simulations. They measure a weakness in how much the score rewards attention to a new deal. They cannot estimate real players’ performance.

## Method

```sh
node tools/perfect-calibration.mjs 1500
node --no-warnings --test tests/perfect-calibration.test.mjs
```

The tool deals real rounds and calls the shipped validator and scorer. Each row has its own 1,500 training seeds and 1,500 disjoint evaluation seeds. Any seed collision stops the run. The resulting `perfect-calibration.json` contains both the current rules and the moving-slate experiment. The second argument sets the output directory and the third sets an independent seed series.

The dial uses whole degrees from 1 to 179. The three colour sliders cover hue 0–360, saturation 0–100 and lightness 10–92. A cut is drawn on the slate and mapped by `canonicalCut` using the same offset as the UI. Every submitted move passed validation. Medium War and duel deals use a stationary slate. The shipped Endless presentation moves the slate.

- Fixed responses maximize average points on the training sample separately for each test kind. The grid covers scripted circles, stop times, cuts at four angles and 21 offsets, all dial angles and 1,573 colour combinations.
- The starting position experiment also fits one response per 45° starting dial sector and one per combination of six starting hue sectors and two lightness bands. The policy can see these initial controls without reading the target.
- Motor habits use an imperfect circle, a stop around seven seconds with 0.7 seconds of noise, a swipe through the middle, a dial left at 90° and the initial colour.
- The estimate models see the stimulus, with assumed aiming, timing and memory errors. The rough model doubles those errors. Neither represents measured people.

## Held-out rounds

Each pair reports the percentage strictly above 42 and the percentage at 80 or higher. Estimate columns show only the first threshold.

| Deal | Fixed | Starting positions | Motor habits | Estimate | Rough estimate |
| --- | --- | --- | --- | --- | --- |
| War | 95.1 / 34.0 | 97.9 / 41.9 | 83.1 / 11.5 | 100 | 94.2 |
| Duel and room | 95.9 / 30.1 | 97.9 / 41.1 | 80.8 / 12.3 | 99.9 | 94.5 |
| Endless medium | 81.7 / 16.5 | 85.9 / 20.7 | 56.3 / 1.7 | 99.9 | 92.7 |
| Endless Calm medium | 67.9 / 4.6 | 73.9 / 8.1 | 43.1 / 1.1 | 100 | 95.9 |

Leaving the controls unchanged and sending minimum legal gestures cleared 42 in none of the eight scenarios. A scripted circle and a consistent seven-second stop earned 98–100 on their respective tests. Calm omits the stopwatch.

### What the opening controls reveal

A single offset from the starting angle or colour performed no better than fixed guesses. Grouping by the starting controls gave a different answer. The generator keeps the starting angle at least 28° away from the target. A small opening angle therefore rules out part of the target range. The angle score in War rose from 22.46 to 34.61. Colour rose from 43.61 to 48.82.

Four additional series named `check-positions-a` through `check-positions-d` each used 1,500 new training and 1,500 evaluation rounds for War. The grouped approach cleared 42 on 97.07–98.13% of rounds and reached 80 on 40.73–41.73%. This result held across all four repetitions. These grid searches provide a lower bound on what someone ignoring the stimulus could achieve.

### Moving the slate

The fixed cut averages about 90 points in ranked play and 25–34 in Endless. In a paired experiment, moving the slate for every deal reduced War clears from 95.1% to 79.3% for fixed responses, from 97.9% to 84.4% for the grouped policy and from 83.1% to 55.1% for motor habits. Every policy still exceeded the proposed 10% ceiling. Any future competition change needs a versioned replay rule. This experiment changed no issued round, score or live setting.
