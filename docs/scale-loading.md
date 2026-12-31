# Scale image loss on a private challenge

From the repository root, use two loopback exports served by the local playtest host. Run `node tests/scale-loading.mjs --baseline` against 8389 and `node tests/scale-loading.mjs` against the rescue build on 8391. To run the undisturbed control alone use `--normal-only`. A child-process `SCALE_PORT` can select a different local port.

Each scenario uses a fresh Playwright context. Chromium uses English at 390×844 and WebKit uses Serbian at 320×568. Both request reduced motion. Routing disables HTTP caching. Use seed 24013, easy Endless, with either no revision or `scaleRev=sight-1`. The bicycle is the reference. The fridge is the target. Abort every matching request for one WebP including any warming requests, while letting all other local assets load.

## Baseline, 31 December 2026

8389 accepted all four blind submissions with the fridge missing. Both browsers saved one history row and one scout. Legacy locked 228 cm for 66 points and sight-1 locked 17 cm for 0. The latter also showed a blank magnification inset. Four undisturbed control rounds accepted a drag and matched game-core replay.

## Acceptance

- With the target missing, try Enter and a tap at Lock when visible. Verify no reveal or reward. Restore delivery and press Retry.
- With the reference missing, restore delivery and cycle the browser offline and online without pressing Retry.
- In a separate failure, leave for Play and compare progress with the initial save.
- For normal and recovered play, require both images decoded with nonzero dimensions, original ruler start and corresponding controls, a working drag, the same seed and exactly one history entry and scout. Compare the result with game-core. Reject round and purchase requests.

Evidence stays under `.cache/quality/mesa/scale-loading/<port>/`. These private links use no server ticket. This cannot establish live ticket retention, native recovery or payment behavior.

## Rescue builds 8391 and 8395

All 16 scenarios passed. Four normal rounds, four manual retries and four online rescues each recorded one round, one scout and exactly the expected XP. Four exits returned to Play with progress unchanged. All 12 failure paths blocked blind submission. Drag results matched controls in each browser. Chromium produced 144 cm legacy and 6.75 cm sight, WebKit 142 cm and 6.5 cm respectively. The 320 px Serbian error card and both actions fit on screen. The gesture check starts after recovery. It does not cover a download failing during an existing drag.

[Blind submission before the fix](../design-log/scale-recovery/before.png) · [Recovery in Serbian](../design-log/scale-recovery/retry.png) · [Restored objects and original ruler](../design-log/scale-recovery/recovered.png)

A visible image must finish loading for each of the two roles. The magnifier, a preload, or a late event from a previous attempt cannot satisfy the lock. On web the next Endless round can use a compressed set of 22 objects held for the page lifetime. The cache stops at 24 objects or 2 MiB. These are limits on retained file bytes, separate from temporary downloads and browser decoding. The app retries a failed transfer on connectivity recovery or a deliberate tap. A cold disconnect can still leave the player needing to reconnect. The [ticket rehearsal](scale-wire-play.md) covers server-issued boards.

## Input while the first image is in flight

The first extracted build occasionally ignored a keyboard nudge in the second bridge puzzle. `--held-only` holds the target request open, presses Right, attempts an early Enter, releases the image and checks the nudge still applies. It then reverses the nudge and completes the same drag as the control. This failed on 993fae4. Build 8397 passed all 20 cases, including the four new held requests and both language profiles. Eight bridge journeys passed. The keyboard remains inactive on the failure screen, where the player can retry or exit.
