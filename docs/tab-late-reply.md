# A late Daily retry after another payout

Run from the game root against a local guest playtest host. Use the corresponding numeric loopback ports on your machine. The default port is 8150.

```powershell
$env:GAME_URL='http://127.0.0.1:8500/'
node --no-warnings tests/tab-late-reply.mjs --before
$env:GAME_URL='http://127.0.0.1:8510/'
node --no-warnings tests/tab-late-reply.mjs --strict
```

## Reproduction

1. Play through the opening in A, launch To Scale Daily from Play, adjust and lock. Abort delivery of the first successful finish response. Open B in the same browser context and verify the pending ticket belongs to this guest.
2. In A press Retry. Hold its successful repeat response at the browser boundary. In B retry the same answer and collect the reward.
3. In B choose Play endless, adjust and finish. Run once connected and once with the browser offline for launch only. The second case retains the previous settlement marker. Return to Map and toggle sound off in B.
4. Deliver A's repeat response before the client deadline. If Retry remains, press it again. Leave through Back or the Results return control. Inspect Play before reloading each tab.

On 8500 the connected path shows a save conflict in A, offers a Retry that cannot send anything, then shows Check last round on Play even though the queue is already empty. Chromium also showed Best 55 while the Daily scored 56 and Endless scored 65. Reload clears the stale view. The local path returned to Daily Results without repeating credit. Historical mode requires the connected retry to be reproducible. Strict rejects that retry and a stale recovery control after exit.

## Evidence

### Updated game · 8510

The older tab adopts the current validated save when a newer settlement has replaced the prior marker and the receipt has already gone. It offers Back and says the round is no longer pending. It never rebuilds the consumed receipt or awards credit for a second time. Invalid saves and ownership changes retain their existing checks.

Both engines passed all six scenarios. Four responses were held for 1,691–1,968 ms while the other tab played. In the two additional cases A waited to press Retry until B had finished both rounds. No request was sent from the obsolete button. In each run both tabs showed no stale prompt on return and retained three history entries, three scouts, the expected XP, sound off and zero pending rounds. Chromium checked the current personal best on Play before reload. The [screen comparison](../design-log/tab-progress/README.md) includes the Serbian terminal state. All 16 ordinary tab scenarios and six storage-pressure scenarios passed on this export too.

### Baseline · 8500

The baseline passed all four historical scenarios. Holds lasted 1,692–1,909 ms. Chromium 390 × 844 English and WebKit 320 × 568 Serbian large each advanced from 43 to 87 XP for Daily, then 136 for connected Endless or 97 for local Endless in this run. Subsequent rolls can differ. Both profiles ended with three history entries and three scouts including onboarding. Both tabs retained sound off, an empty queue, the expected marker and the matching recovery copy.

See `.cache/quality/mesa/tab-late-reply/8500/before/` for per-case JSON plus late, again and exit screenshots. Comparisons use the full save, solo scout count, settlement marker, pending queue and mirror equality. The test checks real moves and host repeat status privately. It does not evaluate simultaneous disk writes, native apps or actual disconnected play throughout an entire round.
