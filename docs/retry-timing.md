# Endless retries on a warm web session

## Reproduce

Use a fresh Expo web export served by tools/host.mjs on loopback. The test checks local guest play and uses disposable browser contexts. No deployed services are needed. In PowerShell, set GAME_URL to the local export.

```powershell
$env:GAME_URL='http://127.0.0.1:8356/'
node tests/retry-timing.mjs
$env:LINKED='1'
node tests/retry-timing.mjs
$env:LINKED='0'
$env:GAMES='scale'
$env:CYCLES='8'
node tests/retry-timing.mjs
```

GAMES accepts space-separated IDs. PROFILE accepts en or sr. BROWSER accepts chromium or webkit. JSON and screenshots go to `.cache/quality/mesa/retry/` by port. Run without unrelated workloads for tighter timing comparisons.

## What the clock measures

- Play through seed 25 via a local Endless challenge link. Use real controls and seeded game-core solutions where needed. Top deliberately misses. Perfect starts with angle. Replay uses the actual local launch and a fresh seed.
- The local stub delays play requests 650 ms then rejects. LINKED allows real loopback requests until disconnection and requires the initial daily status response. In both runs, drag off Play again during a blur, release, check the saved result and disconnect with Playwright before the deliberate click.
- Start the page clock on pointer release at Play again. Record mount and hit test separately. Ready is the second consecutive animation frame with a visible enabled input at its center, no Results layer and loaded visible DOM images. Require two distinct Scale subjects and at least 95% opacity up the Lasso tile ancestry. Check response with a real follow-up input after blur. The response check runs outside the timed interval. The clock is a browser rendering proxy and cannot prove physical display latency or GPU completion.
- Fail on an unready round at 1.6 seconds, wrong save count, unexpected offline ticket request, page error, failed image/font request or missing input response. Report the 250 ms objective separately to distinguish scheduling noise from a broken round. In the repeated Scale case, submit once per replay and count live nodes and submit controls.

## Measurements

On baseline 8368, three of four Scale retries missed art even though their buttons were ready. A separate linked check failed in both browsers because an offline retry requested round.start. The integration owner fixed that branch in Game. Lasso dealt the last tile after 210 ms of staggering alone. Its moving English board took 297/319 ms in Chromium/WebKit and 293/301 ms on a repeat.

Arcade now starts up to three concurrent web image prefetches after mounting an Endless session. The 22 Scale subjects total 1,305,558 encoded bytes. Perfect's three potential props total 200,272 bytes. The queue stops on unmount, releases failed keys for retry and retains only names. Lasso's Endless stagger falls from 14 to 5 ms per tile while keeping the spring and other modes intact.

The private candidate on 8351 passed 32/32 offline retries under 250 ms (median 40 ms, maximum 179 ms). A fresh integrated export on 8356 passed 32/32 connected-then-offline retries without a round.start request (median 39 ms, maximum 175 ms). Each cell below is one observed retry in ms, rounded. English ran at 390×844 with motion and Serbian at 320×568 with Calm, large text and reduced motion. Both were muted.

| Game | Local Chromium EN/SR | Local WebKit EN/SR | Linked Chromium EN/SR | Linked WebKit EN/SR |
|---|---|---|---|---|
| To Scale | 30 / 31 | 41 / 53 | 28 / 30 | 41 / 65 |
| Perfect | 46 / 47 | 39 / 42 | 46 / 48 | 45 / 26 |
| One Line | 29 / 30 | 64 / 108 | 27 / 29 | 73 / 45 |
| Lasso | 163 / 34 | 179 / 72 | 175 / 30 | 175 / 72 |
| Top That | 29 / 29 | 37 / 47 | 28 / 30 | 28 / 42 |
| Lockpick | 35 / 31 | 60 / 71 | 30 / 30 | 57 / 105 |
| Touchdown | 29 / 29 | 41 / 60 | 33 / 30 | 45 / 41 |
| Nobody Said That | 30 / 31 | 37 / 58 | 39 / 29 | 23 / 39 |

Eight consecutive Scale retries in each of four contexts took 29–62 ms across 32 samples. Each had one submit control, 10–11 images and 141–146 DOM elements. This checks duplication and bounded visible state, not heap retention. Relatively few observations, randomized replay content and shared workstation activity limit generalization. Cache eviction, disconnection before prefetch finishes, a cold offline launch, native devices, genuine remote latency and OS process suspension remain outside these checks.
