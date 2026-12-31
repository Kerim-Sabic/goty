# Perfect practice study

Repeated gestures work too well in the [original game](perfect-calibration.md). This study compares a first proposal with one private practice round. Neither changes the server, XP, crews, tickets, saved scores or daily puzzles. Every player in the tables is a script. The results measure the specified strategies, with assumed errors for players who use the cues.

## First proposal

Keep the ordinary Endless test selection and the mean of three scores. Give the stopwatch one of 21 announced targets from 2 to 12 seconds, with a half-second step. Add a circle to trace, with its centre independently chosen on each axis in the interval 0.32–0.68 of the slate and its radius in 0.16–0.30. Keep the moving slate. Draw the angle and colour starts independently of their answers. Tighten the colour tolerance to 70%. Multiply the original circle score by the fraction left after subtracting centre and radius errors divided by 60% of the guide radius, floored at zero.

The first 800 held-out Medium boards looked promising. A learned fixed gesture beat 42 on 8.88%, and an answer learned for each starting sector beat it on 9.50%. That conclusion did not survive the larger run below. The comparison also originally asked the control player to aim for the changing target on the seven-second watch. The corrected script aims for seven in the control arm and the displayed target in the experimental arm. It uses the ordinary centre pin for freehand control circles.

The table uses 800 training deals and 10,000 different held-out boards per row. The first two percentages are captures with fixed gestures, then with guesses grouped by starting control position. The last two are the same assumed input errors, applied to the corresponding targets. Calm omits the clock.

| Setting | Fixed above 42 | Grouped above 42 | Original at 80+ | Proposal at 80+ |
| --- | ---: | ---: | ---: | ---: |
| Easy | 13.11% | 13.29% | 62.60% | 32.05% |
| Easy Calm | 14.79% | 13.85% | 69.71% | 26.92% |
| Medium | 10.89% | 10.07% | 54.43% | 24.85% |
| Medium Calm | 11.37% | 10.90% | 60.23% | 21.79% |
| Hard | 7.37% | 7.18% | 42.06% | 18.77% |
| Hard Calm | 6.77% | 7.19% | 47.76% | 14.55% |

The check asks whether any tested fixed strategy clears 42 more than 10% of the time or reaches 80 on more than 2%. Even Hard cost many accurate players a high mark. We did not adopt these formulas.

## Precision practice

[The practice board](../packages/game-core/precision.ts) uses the same three-task deal as Medium Endless. It draws new controls from a separate stream. The guide radius occupies 20–29% of the drawing area with at least 4.5% clear around it. The clock display hides after 1.25 seconds so it never counts all the way to a short goal. The closest attempts lose points slowly. The weakest mark counts twice so a single lucky stroke carries less weight.

Each mark falls as the cube of its fractional error. A chalk stroke keeps the existing freehand score as its ceiling. Its total centre and radius error is measured against 46% of the guide radius. On the other tasks, zero credit comes at a split 18.5 percentage points away from half, an angle error of 19.5 degrees, a time error of 1.515 seconds or an Oklab distance of 0.187. A miss on the slate always scores zero. Scores of 100 require full credit under the original measurement too. A loop must also miss its guide by no more than 2.5% of the radius for full credit.

A separate run trained on 1,200 boards and scored 10,000 unseen boards in each setting. The two fixed columns show the strongest of three policies for each threshold. The input-error columns compare the ordinary Medium game with the practice version on **the same underlying tasks and noise draws**. The rough model triples the skilled model's deviations.

| Setting | Fixed above 42 | Fixed at 80+ | Original at 80+ | Practice at 80+ | Original rough above 42 | Practice rough above 42 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 8.96% | 0.76% | 53.43% | 71.37% | 96.72% | 80.86% |
| Calm | 8.77% | 0.62% | 60.58% | 69.89% | 98.50% | 77.46% |

Larger errors are more costly, especially in Calm. Keep the different scoring in a voluntary practice session. The existing Endless round remains available. The sample records first attempts only. These results do not cover retries, players learning from corrections or a strategy that changes after seeing an earlier score.

## Reproduction and limits

```sh
node --no-warnings tools/perfect-study.mjs 800 .cache/first
node --no-warnings tools/perfect-study.mjs 800 .cache/first-large 10000 alternate-hold
node --no-warnings tools/perfect-threshold.mjs 1200 10000 .cache/threshold.json
node --no-warnings --test tests/perfect-study.test.mjs tests/precision.test.mjs
```

The first study limits training to 360 tasks of each kind. Its grouped policy uses 45-degree starting sectors for angles and six hue sectors by two lightness bands for colour. The separate threshold study fits whole boards. Each strategy has one fixed action per craft. It optimises first for mean marks, then separately for clearing 42 and for reaching 80. It varies one action at a time from six starting policies for up to ten passes per policy. It tests all three policies on a separate seed set. The finite search can miss stronger gestures.

The input-error model uses clock deviation of 8%, circle-centre deviation of 2.5% of slate size per axis, 8% radius deviation, 5% wobble, slice offset deviation of 3.5%, dial deviation of 7 degrees and colour deviations of 12, 9 and 7 on hue, saturation and lightness. The skilled and rough models multiply those deviations by 0.5 and 1.5. Neither these assumptions nor the chosen thresholds establish fairness on a real phone. Human tests still need to check timing, finger occlusion, colour memory and the extra weight given to the lowest mark.
