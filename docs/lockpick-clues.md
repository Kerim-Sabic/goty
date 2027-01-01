# Lockpick clue review

Single-lock Endless play without a target keeps unresolved violet letters in the existing status row. Each copy occupies one place. Tap the row or use Tab and Enter to step back through committed tries. A crossed-out duplicate is an excess copy. Close the review to see the loose letters again. Typing and erasing keep the draft independent of the review. The next submission resets review.

## Decision

The test draws seeds 0 through 31 in each of the twelve locale and difficulty pools. It plays two pool words thirteen entries apart, preserving gold dials. Of 384 rounds, 371 remained open. In 77 the latest row had no violet marks although letters were still loose.

The test replays each pool candidate against the same two guesses. Counts sum compatible words across the 371 boards after the draft clears the last row. All comparisons retain the current dials, key colours and full tags.

| Display | Compatible words |
| --- | ---: |
| Existing board | 787 |
| Add loose copies | 786 |
| Keep latest marks | 787 |
| Keep both rows | 786 |

The small difference supports a memory aid. The player can recover repeated copies and check prior positions without a solver suggesting a word. These counts measure information retained under the test model. They do not measure player improvement. Only tests enumerate candidates. No new moves, rewards or score paths.

## Reproduction

On 8584, touch followed by Enter produced the expected score of 85 in all four languages. The eight Chromium and WebKit input profiles also passed. Tab focus remains independent of the last letter touched.

Run `node --no-warnings --test tests/lockpick-clues.test.mjs tests/lockpick.test.mjs`. Set GAME_URL to a local loopback export and run `node --no-warnings tests/lockpick-clues-play.mjs`. Add `--touch-finish` to submit the last attempt by touch instead of physical Enter. Screenshots go to `.cache/quality/cipher/<port>/`.
