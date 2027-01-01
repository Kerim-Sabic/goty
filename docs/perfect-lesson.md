# Perfect practice · One change

After committing a color mix in private Precision practice, tap a slider adjustment to see its effect. Tap again to restore the original. Every comparison starts from the committed guess. Signed values and the percentage change in color error accompany the swatches. A negative percentage means a closer match. The mark stays fixed.

The helper tries half the remaining gap rounded down, capped at 15 degrees of hue or 6 slider units. It uses the shortest hue arc. It recommends the largest drop in Oklab distance and skips the lesson on a perfect mark or when no drop rounds to at least 1%. No change to recorded moves, timers or rewards.

## Why this suggestion

The test uses practice seeds 1 through 1,000 with Calm on even seeds. It tests the starting mix and halfway mix on each color task. Of 1,394 non-perfect guesses, 1,373 qualified for previews. All policies below compare the same three small changes on those cases. The existing feedback names a channel, so the test applies that channel's adjustment or leaves the guess unchanged for exact feedback.

| Channel choice | Mean reduction in color distance | Increased error |
| --- | ---: | ---: |
| Existing feedback | 10.58% | 297 |
| Largest gap relative to range | 13.38% | 205 |
| Highest practice mark, first on ties | 16.81% | 121 |
| Lowest Oklab distance | 19.22% | 0 |

This measures one simulated adjustment. Human learning and retention remain unmeasured.

Run `node --no-warnings --test tests/perfect-lesson.test.mjs tests/precision.test.mjs tests/perfect.test.mjs`. Set GAME_URL to a loopback export, then run `node --no-warnings tests/perfect-lesson-play.mjs`. Use `--before` on the baseline. Chromium uses isolated local profiles, blocks non-GET traffic and dismisses the resulting network notice. Captures are under `.cache/quality/cipher/perfect/<port>/`. Seeds 62 and 7 retain marks 23 and 0 respectively.
