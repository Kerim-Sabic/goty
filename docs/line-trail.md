# One Line · Restore after a cut

The integrated rerun on port 8581 restored nine squares on both WebKit profiles. The WebKit and Chromium input checks and all 16 short-window rounds also passed. Real-device performance remains open.

Proposal and implementation by Claude, 1 January 2027 (t208). Files: `src/Line.tsx`, `packages/game-core/lineTrail.ts`, `tests/line-trail.test.mjs`, `tests/line-trail-touch.mjs`, `tests/line-trail-study.mjs`.

## What changed for the player

Dragging onto any earlier square cuts the line back to it. On a grid the only drawn squares next to the head, other than the previous one, are at least three steps back, so a brushed square always removes three or more. When a stroke ends having cut three or more squares, or Clear removes three or more, Undo reads **Restore N**. A faint dashed trace shows what will come back, and the hint says what happened. One tap brings back exactly the line the player drew. Any other change to the line withdraws the offer, and Undo is a single step again.

Single-step Undo, Clear, Backspace/Z, Esc/R/Delete, the accessibility actions, drag cancellation, rotation and the short landscape layout work as before. A deliberate step back over one or two squares never offers a restore. Labels are in en, bs, hr and sr.

## Why this and not the other two

`node --no-warnings tests/line-trail-study.mjs 300` uses the real generator, `solveLine`, `extendPathToCell` and an exhaustive completion count. It covers 300 endless boards per difficulty, with output in `.cache/quality/claude/t208/study-300.json`.

| | easy 5×5 | medium 6×6 | hard 7×7 |
|---|---:|---:|---:|
| Boards with two or more solutions (exhaustive, none undecided) | 193 / 300 | 236 / 300 | 275 / 300 |
| Decision points along a solution, mean | 7.8 | 12.5 | 18.2 |
| Doomed legal moves along a solution, mean | 8.1 | 12.4 | 17.4 |
| Squares drawn into a dead branch before the rules block it, median (max) | 4 (21) | 5 (32) | 5 (45) |
| Head positions where a one-square slip cuts the line | 51% | 54.4% | 57.9% |
| Squares lost to such a slip, median (max) | 7 (23) | 7 (33) | 7 (47) |

The core matched the predicted cut in all 20,856 slips.

1. **Restore after a cut (built).** The board already asks for real decisions, roughly one step in three, and wrong branches run about five squares before the rules stop them. What wastes an attempt is input, not thought: half of all positions are one brushed square away from losing a median of seven. On 8577, seed 25, easy, 15 squares drawn, one brush left 6, and Undo made it 5. Restore only replays the player's own line. It searches nothing and reveals nothing, so it is fair in Daily, Duel and War.
2. **Alternative route after success (rejected for now).** Most boards do have a second route. But `Line.tsx` hands the result to the shell 120–380 ms after a solve, so a replay needs a Results change outside this scope, or a delayed `finish`. For Daily, Duel and War it would also publish a full route for a board others are still playing.
3. **Endgame analysis (rejected).** There is material, in the form of the long dead branches above. But One Line has no failed attempt: every round ends in a solve or an exit. During play, "your line died at square N" is solver help, which the ranked rules exclude.

## Checks

```powershell
node --no-warnings --test tests/line-trail.test.mjs tests/line.test.mjs
$env:GAME_URL='http://127.0.0.1:8577/'; node --no-warnings tests/line-trail-touch.mjs --before
$env:GAME_URL='http://127.0.0.1:<build with this change>/'; node --no-warnings tests/line-trail-touch.mjs --strict
```

- The unit tests offer back every slip along solutions of 450 boards, and each restored line replays legally through `extendPathToCell`. A restored and finished line validates and scores the same as an uninterrupted solve at equal time. Short steps back, forward strokes and strokes that overtake their own longest line offer nothing. The helper imports nothing and holds no board knowledge.
- `--before` reproduces the loss on the old build in English at 390×844 and Serbian large text at 320×568.
- `--strict` checks the Restore 9 label, its accessible name and that it is not clipped, and the exact restore, shown when the next solution square extends it. It then checks single Undo twice, no offer for a two-square step back, Restore after Clear, and Esc, Backspace and Z on the keyboard. Last, it checks a finished round whose saved score equals `line.score` at the recorded time.

## Unchanged and open

Moves, `line.ts`, validation and score are untouched. Historical scores and replays are unchanged. Because a slip costs less time, later ranked times can be a little faster. That comes from correcting input, not from help with the puzzle. Restore plays the existing `line-draws` sound. That cue has no haptic weight in `src/sound.ts`, so there is no haptic. The dashed trace has not yet been checked on a native device. Only the most recent cut can be restored. Comparing two branches, so the player could explore one and return to the other, is a possible next step.
