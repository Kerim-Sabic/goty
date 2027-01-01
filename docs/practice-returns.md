# Returning to word practice

In Play, choose Endless, then Lasso's Workshop or Lockpick's First move. A new visit continues the deck even after leaving early. Retry in Workshop still gives the same board. Returning after a reload starts a new session. Each language has its own position, with no changes to the player save, server or ordinary games.

Workshop advances one step at a time through the existing tables. First move advances through eight pairs of opening words. The choice of pair depends only on the independently drawn session salt and position. The target uses its own draw. When it matches one of the previous eight targets, try up to three deterministic alternatives, keeping the seed that was actually played. If all four proposals are familiar, take the least recently seen. This keeps the number of attempts bounded.

## Reproduce

Run `node --test tests/word-practice.test.mjs`. The scripted fixture has 180 single-round visits in each of four languages. It compares the original reset on entry with the new session behavior, keeps both games' first draws the same, and checks the legal solution, replay seed and opening review. A constant source of randomness also exercises the fallback.

| Repeats among 720 visits to each game | Previous behavior | Continue a session |
| --- | ---: | ---: |
| Same Lasso table as previous visit | 264 | 0 |
| Same two opening probes in either order | 93 | 0 |
| Lockpick target among previous eight | 86 | 0 |

This is a fixed simulation, with a separate check for the fallback. It measures neither player satisfaction nor how often a real session lasts that long. A finite deck will repeat, and closing the app clears this memory.

Set `GAME_URL` to the local numeric loopback export. For each of `WORD_BROWSER=chromium` and `WORD_BROWSER=webkit`, run `node tests/lasso-workshop-play.mjs` and `node tests/lockpick-study-play.mjs`. The guest journeys check solve, loss, Retry, separate visits and return to a regular board. In First move, they read every offered letter, compare all eight pairs, test an interrupted turn and check that the prior save stays unchanged. The compact Serbian journey also rotates mid-round.
