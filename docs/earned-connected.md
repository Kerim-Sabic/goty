# Connected reward recovery

## Reproduction

Serve the original integrated web build with the in-memory guest host on loopback port 8417. Run the following command from the repository root.

```powershell
node tests/earned-connected.mjs --baseline
```

Run the recovery build separately. Run `node tests/earned-connected.mjs` for port 8421. Override `GAME_URL` for another local build, including a trailing slash. Only `http://127.0.0.1:<port>/` is accepted. Optional filters are `ENGINE` (chromium or webkit) and `CASE` (normal, retry, reload-daily, reload-endless or prewrite (candidate only)). Each run needs a fresh server day within a scenario. Avoid crossing midnight UTC between starting Daily and checking its status.

**The baseline flag expects the historical failure.** A successful baseline test prints GAP for each missing result. Without that flag, a reload must present the original pending result and settlement must succeed.

## What is real

The fixture supplies 11 previous practice scores in the browser, including five each for Perfect and Line and one for To Scale. It also sets the matching solo scout count to 11. It does not open a server ticket or insert a network reward. Each scenario starts with a disposable browser context and the real local in-memory guest cookie. The test compares each hello identity in memory. External origins, sockets and calls outside the host's expected play operations are blocked.

The test navigates through Play → To Scale → Daily. It changes the estimate and presses Lock. The Play endless action on Results starts the next issued round. A further Play again checks that earned controls do not recur. Each submitted move is replayed against the issued Scale revision. The host supplies seed, score and elapsed time. Endless values vary with the dealt boards.

The lost-reply injection intercepts the actual `round.finish` POST, sends it once to the in-memory server and reads the successful HTTP 200 response. Only then does Playwright abort delivery to the page. No server reply or ticket is synthesized. The retry must submit the original key and moves, receive `repeat: true` and keep the original score, elapsed time and Daily metadata. The test never prints or saves request bodies, identifiers or cookies as evidence.

## Checks

| Scenario | Action | Required outcome on a recovery build |
| --- | --- | --- |
| normal | Receive all three replies | Kiln on round 12, Winter Survey on 13, no unlock on 14 |
| retry | Drop Daily and first Endless replies, invoke Retry twice in one turn after each | One replay request and one reward per lost result |
| reload-daily | Drop Daily, reload, choose Later, resume and retry | No automatic resubmission, no premature award, then one Daily result |
| reload-endless | Drop first Endless after a completed Daily, reload and retry | Keep Daily intact and apply one Endless result |
| prewrite | Abort first Endless finish before forwarding it, reload and retry | One original submission on the host, same moves and ticket, no repeat flag required |

The strict Daily case presents the pending test fixture to a separate isolated guest with a different server cookie. That guest must see no recovery, retry or resume control. The second context blocks all round operations.

Before confirmation the save and solo scout count must remain unchanged. After confirmation each new settlement adds one matching history entry, one personal scout and the same increment in the solo world, the expected game stats, Atlas discoveries and `10 + ceil(0.6 × score)` hero XP. The two scout readings are mirrors of one grant. The test also checks the Daily score and streak, previous history, ownership, collection selection, keyboard or touch return, original score and retry position. Reloading after confirmation must not restore an old prompt.

## Baseline observations

Port 8417 produced the same Daily score of 56 for the tested guests. With a normal reply or an in-session replay it yielded 44 XP, one scout and Kiln. Both browsers finished those journeys with 14 history entries and 14 scouts. After the successful Daily reply was lost and the page reloaded, the same guest saw Daily marked done with 56 but still had 11 local rounds and no retry. The first lost Endless result similarly left 12 rounds after reload. In both cases the next button issued a fresh Endless ticket. The original ticket was absent from browser local storage.

Screenshots are local to `.cache/quality/mesa/connected/<port>/`. Compare `chromium-reload-daily-daily-gap.png` with `chromium-retry-daily-result.png` and inspect `webkit-reload-endless-endless-gap.png` at 320 × 568 with Serbian large text and reduced motion. Chromium uses English at 390 × 844. No real accounts, purchases, external services, native devices or host restarts are involved.

## Recovery observations

On port 8420 the four original scenarios passed in each browser. A separate run with `CASE=prewrite` passed in both, giving ten complete journeys and 30 confirmed rounds. Eight successful replies were discarded after commit. All eight retries returned the original result with the repeat flag. Both prewrite aborts recovered after reload as first writes (Chromium 65 points, WebKit 66). No reload resubmitted a finish automatically. The guest identity stayed stable across reloads and the two different-cookie controls saw no pending action.

Daily yielded 56 points and 44 XP in all ten runs. Each journey ended with 14 history entries and 14 scouts. Kiln and Winter Survey each appeared once on their respective results and remained accessible on return from the wardrobe. The subsequent round showed neither award. The primary journey queue was empty or absent after confirmation and the final reload exposed no stale recovery controls.

## Follow-up on 8421

The earlier recovery row pushed the Metre Challenge behind the fixed footer. [Before](../design-log/recovery/earlier.png) and [after](../design-log/recovery/later.png) show WebKit at 320 × 568 with large text. The poster now leaves room for both actions. [Recovery](../design-log/recovery/check.png) names the game and mode. Checking a round requires a tap. Later reopens Play with a button to return to this screen. All ten journeys passed again, including the footer boundary and 44 px hit checks.

## Device boundary

Before submitting a connected Daily or Endless round, the client attempts to save the original key, ticket and moves with a local player tag. Nobody stores reviewed spellings in place of typed variants. The host independently verifies access and returns the final score and time. Client progress and removal of that pending entry use one device save. Neither the pending list nor the previous settlement key goes into cloud backups. Account deletion clears the matching entries. Device storage failure, clearing app data or an expired ticket that never reached the host can prevent recovery.

The list holds up to eight entries and offers recovery for 48 hours. A server deadline still governs a first submission. In the Node checks a stored receipt survived a host restart with the same data and a changed Scale schedule. The browser checks used local guests. Native suspension and deployed hosts remain unverified.
