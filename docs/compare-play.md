# Top That guest check

Run from the repository root against a local build that serves `compare-1`.

```sh
node --max-old-space-size=256 --no-warnings tests/compare-play.mjs 8742
node --max-old-space-size=256 --no-warnings tests/compare-play.mjs 8742 webkit sr
node --max-old-space-size=256 --no-warnings tests/compare-play.mjs 8742 --sanity
```

Alternatively set `GAME_URL` to `http://127.0.0.1:8742/` and omit the port. If both are supplied they must agree. Optional filters are `both|chromium|webkit` and then `en|bs|hr|sr`. The Node-only `--sanity` path checks the stamp, seed, answers, localized lookup and fresh score/card counts without importing Playwright or contacting a host.

Chromium and WebKit run serially. Each engine uses touch profiles EN 390×844, SR 320×568, BS 568×250 and HR 640×320. EN requests normal motion, the others reduced motion. Each profile has two isolated guests. Requests are limited to loopback GETs. The harness strips the in-memory backend marker and blocks `/_play`, redirects, sockets and service workers. It reads the guest ledger without supplying saves, seeds for normal Play, moves or clock overrides.

- The [stamped round](http://127.0.0.1:8742/?game=top&mode=endless&difficulty=medium&seed=137&locale=en&edition=compare-1) uses medium Endless seed 137 and records challenge history as a duel. Ten picks (`0111000111`, left is zero) earn 100 and 15 discoveries. Check Game Boy against Xbox One, the closer Atari VCS rematch, three ordered dates, then a new topic with both values hidden. Each turn checks carry, score, reveal, spoken labels and either calendar order or proportional bars. The first source sheet and sampled beam angles are checked too.
- Search the Atlas for the first losing observation and verify its name, value and scope. Reopen the same link in that guest at the opposite orientation (568×250 or 320×568). Miss on turn two for 10 with no duplicate discoveries.
- The second guest adjusts Pip, locks, reaches the grove, reloads and enters through Play → Top That → Endless. Pick the losing side from the visible prompt and labels. Expect zero points and just the two revealed cards. Replay each result against the saved seed and elapsed time in the scoring core.

Each browser invocation creates `.cache/quality/compare-play/<port>-<timestamp>/` and prints it. Per-engine, locale and entry JSON records include viewport and element bounds, results and failures. PNGs cover selected choices, reveals, results, Atlas recall and failures. Geometry checks allow 1 CSS pixel of edge rounding and 2 pixels of text overflow. Checked touch targets must be at least 44×44 with their centers reachable. These are browser layout and label checks. Physical devices, screen-reader playback and hosted settlement remain outside scope.
