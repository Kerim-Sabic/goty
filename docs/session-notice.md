# Connection loss during a Daily

Run at the game root against a local guest build with its in-memory host.

```powershell
$env:GAME_URL='http://127.0.0.1:8534/'
node --no-warnings tests/session-notice.mjs --before
$env:GAME_URL='http://127.0.0.1:8538/'
node --no-warnings tests/session-notice.mjs --strict
```

Before mode records behavioral issues and fails on harness errors. Strict also fails on measured notice overlap with named targets, host errors and recovery discrepancies. It requires the interrupted connection banner to stay off an active board. Per-profile JSON and masked screenshots go to `.cache/quality/mesa/session-notice/<port>/<mode>/`. Compare the same profile's online, lost and restored frames, or Verify and paid frames for Top That.

## Method

Two fresh contexts at a time, Chromium then WebKit. Use local onboarding preferences, Serbian large 320×568 or English 390×844, with timing enabled. Open Play, select the game, select Daily and launch. Require a real keyed ticket, then interrupt the local play endpoint, including the next periodic hello. Static content remains available. No response fixtures, timer changes or direct score calls. Reconnection restores the route to the same guest host.

Measure the warning's rectangular intersection with each target, then check its center and a 5×5 grid with elementFromPoint. Label text rectangles are recorded separately. An overlap percentage measures area, not the proportion of unreadable characters. An edge overlap need not make the control unusable.

## 8534 observations

Both engines agreed across 16 deals. The warning measured about 223×51 CSS px on Serbian and 235×47 on English.

- **Nobody Said That** — Type a valid answer before loss. In Serbian, the warning intercepted 25/25 samples on Info, covered the round label and touched the edge of Back. English lost the title and part of the round label. Clock, score and Submit stayed clear. Dismissing preserved the draft, and the first answer and its score survived reconnect.
- **One Line** — Leave the warning alone. It covered 45% of the compact clock box, 40% of the time text and all the par text. English lost header text but retained the clock. The next successful status refresh cleared the warning on its own.
- **Lasso** — Select the first tile. The warning hid all remaining rope indicators on both layouts and covered 44% of the compact speed bar. Dismissal and reconnect preserved the selection.
- **Top That** — Choose correctly once before loss. The warning hid the title and some compact progress decoration. Back remained reachable at center in all games. Choose incorrectly while disconnected and finish. Verify displayed Retry without a floating banner. Reconnect and tap Retry. Each of four runs delivered the original answer once, scored 10, added 16 XP and one history entry, and cleared the pending queue.

## Integrated behavior

During a dealt round the game now defers the connection interruption banner. Menu warnings and Verify still handle recovery. All 16 cases passed strict checks on both 8537 and 8538. Neither browser displayed the banner across gameplay. After reconnection, 12 unfinished sessions retained the measured state. Each of the four interrupted submissions reached Verify and completed once on Retry.

These are portrait browser emulations with interrupted guest requests. Native devices, landscape and production services were outside this check.
