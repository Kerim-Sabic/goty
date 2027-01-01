# Pending round during an interrupted Play screen · 1 January 2027

`tests/play-interruption.mjs` blocks every request except `hello`, so it never submits a round. `tests/pending-interruption.mjs` covers the case it leaves out: a finished round whose confirmation never arrived, seen on Play while the connection is stale, then reopened after reloads until it is paid exactly once.

```powershell
$env:GAME_URL='http://127.0.0.1:8651/'; node tests/pending-interruption.mjs            # 568, 320 and 390, one browser at a time
$env:GAME_URL='http://127.0.0.1:8651/'; node tests/pending-interruption.mjs 568        # a single viewport
```

Reports and screenshots are written to `.cache/quality/claude/pending-interruption/<port>-<ts>/`.

## What is real and what is simulated

- **The server is the local host's in-memory `/_play`.** It issues the real daily Scale ticket (`round.start`) and scores the answers (`round.finish`). Every other origin and every other server operation is aborted. There are no accounts, no provider sign-in, no database and no seeded save.
- **The lost confirmation:** the first `round.finish` reaches the server and is recorded. The test then drops the reply (`connectionreset`), so the client never hears the result. This is the same technique as `tests/reward-short.mjs`.
- **The stale connection:** while it is on, `daily.status` is refused. The host's periodic bootstrap, every 12 s, then raises "Connection interrupted" by itself. The test never sets any app state.
- **The opening round** is played with touch taps, followed by a real daily Scale round (`+`, then Lock).

## Steps and checks

| Viewport | Locale | Screens checked |
|---|---|---|
| 568 × 234 | Serbian, large text | lost reply, Play with both items, keyboard, reentry, results |
| 320 × 568 | English | the same |
| 390 × 844 | English | the same |

1. **Lost reply.** Verify shows Retry and Back. The server recorded the finish, and `replayScale` of the ticket and answers reproduces the server score. The device keeps one pending receipt, and the save is untouched.
2. **Back to Play, connection stale.** "Check last round" (`resume-finish`) and the connection notice (`network-notice`) are both on screen.
   - Each is at least 44 × 44, fully inside the viewport and every clipping container, takes its own centre tap, has uncropped text, and does not overlap the other.
   - Labels: the notice reads `Connection interrupted · Dismiss` and the recovery button reads `Check last round`. Neither text contains the other.
   - Launch and the tabs stay exposed. None of the 8 game picks, `play-events` or the 4 mode chips sits under either item, and every one on screen takes its own centre tap.
3. **Keyboard.**
   - Tab from the start of the document reaches the notice, and Enter dismisses only the notice. "Check last round" stays, and nothing is sent.
   - Tab then reaches "Check last round", and Enter opens the receipt on Verify without sending anything.
4. **Reentry while still stale.** After a reload the game offers the receipt again (`recover-finish`, Retry, Later). It is still unpaid and nothing is sent.
5. **The connection returns.**
   - Retry sends exactly one more `round.finish`, with the same key and the same answers. The server answers `repeat` with the same score.
   - The receipt closes with `lastSettlement` set to the ticket.
   - The reward lands once: one more round, one more Scale result, one history entry at the head with the earlier history intact, and the daily result. The results screen shows the score.
6. **Second reentry.** After another reload, Play has no "Check last round" and no Verify screen. No request is sent, and the stats, XP and round count are unchanged. No page errors occur.

## Results

8651, Chromium, one browser at a time: **PASS** for 568, 320 and 390.

| Viewport | Tab presses to the notice | Tab presses to Check last round | Reward | Stale refusals |
|---|---:|---:|---|---:|
| 568 × 234 Serbian, large | 13 | 25 | +49 XP, +1 scout, 1 round, score 64 | 2 |
| 320 × 568 | 6 | 26 | the same | 2 |
| 390 × 844 | 6 | 26 | the same | 2 |

**Negative control.** 8648 is the build before the new placement. At 568 × 234 it **fails** on step 2:
- The notice covers 7 game picks (`lockpick`, `scale`, `touchdown`, `lasso`, `line`, `perfect` and `top`) plus the `endless` and `daily` chips.
- It blocks the centres of 5 picks.

This matches what `tests/play-interruption.mjs --before` records for 8648, so the check can tell the placements apart. I did not run 320 or 390 against 8648.

**Not covered:** WebKit; native apps; a duel or war receipt (those use `duel-resume` and the map instead); more than one pending receipt (see `tests/eight-finishes.mjs`); and other tabs (see `tests/tab-journal.mjs`).
