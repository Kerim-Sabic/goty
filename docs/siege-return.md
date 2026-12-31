# Live Siege return

Use a quiet local host with guest play enabled. The public queue must have room for all ten seats. Run sequentially from the repository root with Playwright Chromium and WebKit installed.

```powershell
$env:GAME_URL='http://127.0.0.1:8460/'
node tests/siege-return.mjs --strict
node tests/siege-return.mjs --lost-result --strict
node tests/siege-return.mjs --retry-result --strict
```

Only numeric 127.0.0.1 origins with an explicit port and trailing slash are accepted. Omit --strict on the second command to record the missing result without failing that assertion. All other checks remain active.

## Procedure

Two fresh guest profiles open Crew → Siege → live 5v5. Chromium uses English at 390×844 and WebKit uses Serbian large at 320×568. A local captured flag skips onboarding. Eight isolated API contexts fill the queue using the real host and play with game-core flash grading. Keep the host isolated from other players. These are ten occupied seats with two rendered clients. This checks public Siege independently of friend rooms, duels, frontier attacks and scheduled crew competition.

Drop an accepted WebKit move response and press Retry. Reload Chromium mid-question and return through Crew → Siege. Verify the guest seat and active question, release an older poll after a newer move, repeat scripted intents and reconcile the walls with unique events. Check both localized results in the normal run. Read every seat's final state twice and compare personal progress and ownership across reloads.

## Reopening the verdict

The host keeps a completed player's seat separate from a live battle. An active seat appears as `hello.siege`. After play ends the same player can receive `hello.siegeResult` for up to one day from the final move or timeout. Neither a lobby that never started nor an unseated guest gets a result link. The link stores no wall values or names.

**View battle result** asks for the saved match through `siege.state` and goes straight to both line-ups. **Continue** sends `siege.leave` for that match. Its server-side check only clears the same player's matching pointer, so a late request cannot clear a newer battle. An interrupted acknowledgement can leave the link available on the next launch. It cannot award currency or change the verdict.

## Revised export 8462

| Run | Match clock | Mid-match return | Walls | Result after tap |
| --- | ---: | ---: | --- | ---: |
| Normal | 12,530 ms | 614 ms | 62–0 | Live |
| Reply dropped until reload | 14,555 ms | 698 ms | 63–0 | 125 ms |
| Another loss while reopening | 14,140 ms | 626 ms | 62–0 | 140 ms after Retry |

Each run occupied ten seats, rejected 16 repeated moves and preserved personal progress. After Continue, reload showed the regular lobby in both browsers. See [both sides and the compact lobby](../design-log/siege-return/README.md). The second-outage test blocks delivery through the first recovery attempt, then restores delivery for Retry. The same guest remains in the match.

The memory and PostgreSQL runs of `tests/server-versus.test.mjs` exercise a match that ended with nobody watching, another user's access, repeated reads and acknowledgements, a newer join, abandoned lobbies and the exact one-day boundary.

## Earlier export 8460

| Run | Match clock | Chromium return | Walls | Events | Rejected repeats |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normal | 14,111 ms | 656 ms | 63–0 | 62 | 16 |
| Lost final | 14,221 ms | 632 ms | 63–0 | 62 | 16 |

Both resumed the same flash, accepted six UI moves and handled one deliberately delayed poll. Personal XP, scouts, history and equipment stayed stable. Public live play has no personal payout in this build. These checks cannot establish scheduled crew rewards or physical device performance. Timings and scores vary.

Before the change, the interrupted player could only start another match, even while the server still returned the original verdict. To compare versions, omit `--strict` for the older client and retain the checks on score and personal progress. The harness saves the latest run for each host port and scenario under `.cache/quality/mesa/siege/`.
