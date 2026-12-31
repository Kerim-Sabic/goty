# Connected Endless recovery

Run `node tests/eight-finishes.mjs` with Node 24, Playwright and the local in-memory host serving the integrated export on the selected port. `GAME_URL` accepts a loopback URL like `http://127.0.0.1:8418/`. The test blocks third-party origins, sockets and service workers. No cloud configuration is required. Set optional environment variables `ENGINE=chromium` or `ENGINE=webkit`, `GAMES=perfect,nobody` and `LOSS=reply` or `LOSS=request` to narrow a run.

## Protocol

Each case has a fresh context, a disposable guest and a local onboarding-complete preference fixture. Chromium uses 390 × 844 English. WebKit uses 320 × 568 Serbian, large text, Calm and reduced motion. The browser enters Play, chooses the game and launches Endless. All inputs go through the game UI. The host issues each deal. The harness uses its seed, locale, variant, revision and snapshot to drive reproducible actions. It uses game-core solutions for One Line, Lasso and Lockpick, one win followed by a miss for Top That and reviewed spellings for Nobody Said That. In Perfect the keyboard cuts from the left edge to the right at the midpoint of the visible tile’s height. A fixed centre stroke missed a tile shifted toward the upper left on a compact WebKit run. The game correctly required a new stroke. This exercise measures settlement only.

| Failure | First finish | Required result of manual Retry |
| --- | --- | --- |
| reply | Forward exactly once and abort delivery only after HTTP 200 and success | Host reports a repeat with unchanged score and elapsed milliseconds |
| request | Drop the POST before it reaches the host | Host accepts its first delivery and scores it with the new elapsed time |

Before retry, the test checks one local journal entry, an unchanged save and scout balance, and a recovery prompt after reload. It checks the same guest, no automatic finish, the original key, and structurally identical moves. Nobody Said That is intentionally different. The player types a reviewed name followed by three periods. The first POST, device record and retry all use the reviewed answer, same prompt and timing. This also checks the first submission for unnecessary player text. The typed, submitted and replayed moves must validate and score identically at the host's elapsed time. The distinctive input must be absent from local and session storage after loss and settlement.

Each result must show the host score after the tally animation, add one matching history entry, increment the game count once and award `10 + ceil(score × 0.6)` XP. Personal and solo-world scout counters must each reflect one grant. The journal clears, the settlement marker matches and the full save stays unchanged on a further reload. The test rejects a second start, extra finishes, stale prompts, unexpected collection awards and changes to Daily or owned products.

Screenshots stay under `.cache/quality/mesa/eight/<port>/`. No cookies or raw request and response bodies are written. The run does not model server restarts, real accounts, simultaneous tabs or native devices.

## Port 8418 observations

The supplied a000455 baseline passed all 32 combinations across the matrix and focused reruns. The working checkout had advanced to 7b59aef. The registry, game-core, Arcade adapter and finish queue had no diff from a000455 at the check. The host was left running unchanged.

| Game | Chromium reply | Chromium request | WebKit reply | WebKit request |
| --- | ---: | ---: | ---: | ---: |
| Nobody Said That | 87 | 46 | 25 | 23 |
| Perfect | 30 | 35 | 13 | 41 |
| One Line | 100 | 100 | 100 | 100 |
| Lasso | 100 | 100 | 100 | 100 |
| Top That | 10 | 10 | 10 | 10 |
| Lockpick | 100 | 100 | 100 | 100 |
| Touchdown | 28 | 21 | 13 | 15 |
| To Scale | 67 | 64 | 64 | 58 |

Cells give the confirmed score for separate deals. Only the two deliveries of the same ticket should match. All 16 post-commit retries returned the first score and time. The 16 pre-delivery interruptions yielded first writes. Across those 32 completed cases each profile gained exactly one entry and one scout and retained its save after another reload. All four Nobody cases preserved the reviewed answer without the typed suffix.

There were 32 prompt and 32 result captures. Examples include `webkit-nobody-reply-prompt.png`, `webkit-nobody-reply-result.png`, `webkit-lasso-reply-result.png` and `chromium-top-request-result.png`. The folder also contains early development captures with a failure suffix. Perfect initially missed some immediate strokes in mobile WebKit. Waiting for a stable pad and using paced keyboard input passed both WebKit cases twice. Calm Lasso requires Continue after the last pull.

### Packaged rerun

At `07e7cce`, the extracted archive passed all 32 paths after correcting the Perfect keyboard stroke. For Medium Endless seeds 0 through 4,999 in normal and Calm play, there were 6,789 slice tiles. The original fixed stroke missed 282 of them. The full-width stroke positioned at the nearest 5% row to the tile’s vertical midpoint missed none. No game rule changed.

### Separate fast-input observations

During initial automation an immediate wrong arrow and Next on Top That in Chromium reached Round rejected before submission. The client requires 60 ms per pick. Advancing Perfect immediately and solving Calm Lasso with rapid clicks in WebKit produced host `too_fast` replies. The host floors are 900 ms plus stopwatch time and 400 ms per pull respectively. These are rule checks, outside the successful delivery comparison. Return or Retry and Back were visible. Exit from those individual rejection screens was not exercised. The recovery run uses paced presses and unchanged validation.
