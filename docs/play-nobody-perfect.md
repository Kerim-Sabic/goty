# Playable demos: Nobody Said That and Perfect

Two offline, English, one-prompt showcases built from the real game logic. Sources: `creative/playable/nobody.ts` and `creative/playable/perfect.ts`. Test: `tests/play-nobody-perfect.mjs`.

## Build and test

```sh
node creative/playable/build.mjs .cache/quality/<name>/packNN nobody perfect
node --max-old-space-size=256 tests/play-nobody-perfect.mjs .cache/quality/<name>/packNN
```

The test starts one headless Chromium. Each check gets a fresh context. Any request that is not `file:` or `data:` fails the run, and so does any page or console error.

## Nobody Said That

- **Question:** real questions from `nobody.generate(seed,'easy','en','endless')`, starting at seed 1 (flightless birds). *Next question* moves to the next seed, which walks the game's 12 easy prompts in order. *Try this one again* keeps the same question.
- **Judging:** `resolveNobody` first, then `nobodyResult`, exactly as `src/Nobody.tsx` does.
  - A known form of an answer, such as "emus", is offered as "Did you mean Emu?". It scores only if the player says Yes and the returned answer is that one.
  - Typos the matcher accepts show "Matched · …".
  - Anything else is a miss and never scores.
  - Pass scores 0.
- **Quick picks:** three real answers from the roster: the highest-estimate answer, the median one and the one at the 15th percentile, in seeded order.
- **Result:** the estimated hands out of 100 with a 100-dot grid, +score (100 − hands) and the five answers `nobodyResult` reports as missed.
- **Honesty:** the page says the estimate starts from English Wikipedia page views, is not a survey, and adds no player answers here (no snapshot, sample 0). It also says hands can overlap, and that the game is timed (20 s, a miss costs 2 s) while this demo is not.

## Perfect: Copy the angle

- **Test:** `generate(seed,'medium','en','endless','angle').tests[0]`, starting at seed 1. *New angle* moves to the next seed; *Try this angle again* keeps it.
- **Showing the angle:** the gold sample is drawn at `referenceBaseDeg` with no number. The player's arm opens from `playerBaseDeg` and starts at `startDeg`.
- **Input:** the same pointer rule as `AngleCraft`: the angle is measured from the fixed arm, rounded, and clamped to 1–179 without wrapping. The alternatives are − and + buttons (±1°) and a focusable `role=slider`: arrows ±1°, Page Up/Down ±10°, Home and End.
- **Scoring:** `evaluateAngle` at medium. After locking, the page shows the score out of 100, "Yours N° · Target M°", the game's feedback wording and the dashed true arm. It states the rule (full marks within 0.5°, 0 at 32.5° off) and that a real round averages three crafts.
- Locking is one-shot. After it the board becomes a described image and is no longer a slider.

## Evidence (pack03, 2027-01-01)

- Built sizes: Nobody 1,065,575 B (media `icons/hand.webp`, 7.9 KB); Perfect 409,906 B (media `games/slate.webp`, 70 KB).
- Every button is clicked at least once:
  - Nobody: Show hands (click and Enter), quick pick, Yes, No, Pass, Try this one again, Next question;
  - Perfect: −, +, Lock angle, Try this angle again, New angle.
- Headings are asserted on every screen, including the shell's WITLANDS • title header.
- 8 of 8 checks passed:
  - the matcher's results equal `nobodyResult` for a quick pick, a typo, a form and a pass, and HTML typed as an answer stays text;
  - the angle score equals `evaluateAngle` for keyboard, button and drag input;
  - a double tap on Lock gives one result;
  - reduced motion lights the grid at once;
  - nothing overflows sideways and controls are at least 44 px at 320×568 and 568×250.
- Screenshots at 320×568, 390×844 and 568×250 were inspected by eye.

## Limits

- English only. The core supports four locales; these pages do not.
- The Angle task is visual. A screen reader hears the current value but not the sample, which matches the app.
- Nobody uses easy prompts only and no real answer counts.
- WebKit passed the shared pack journeys. The detailed scoring and input checks here used Chromium. Physical devices, Firefox and screen readers remain untested.
