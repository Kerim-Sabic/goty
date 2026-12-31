# Private playtest · 31 December 2026

The [run record](measurements.json) identifies the extracted ZIP by SHA-256. These are screens from the game, including the [opening](pip.png), [first capture](capture.png), [fridge comparison](fridge.png), [four locks](four-locks.png), [1v1](duel-siege.png), [5v5 reconnect](squad-rejoin.png) and [compact standings](standings.png).

## What improved

| Task | Before | After |
| --- | --- | --- |
| Pick a game at 320 × 568 with large Cyrillic text | [The navigation covered the launch control](a-320-play.png) | [All eight games and the launch button fit](b-320-play.png) |
| Read the result at 390 × 844 | [The level reward sat apart from the hero](a-390-result.png) | [Hero on the island, best score and rank progress together](b-390-result.png) |
| Select an island | Two of 14 taps hit the wrong plot on the compact Cyrillic screen | [14 of 14 correct](320-sr-target.png). Checked all 91 and 169 overview centers in Chromium and WebKit. |
| Resume a timed Siege comparison | The clock could start before the objects had loaded | [Both props were present in the first sampled frame](siege-320.png) at 320 and 390 px in both engines. |
| Recover an invitation | A missing response could create another invitation. Refresh could dismiss the error. | [Retry stays available](retry.png). The room and both duel types return their original codes. |
| Read the Daily rule | Its last line extended 7.1 px beyond the compact Play panel in Serbian. | [Both lines fit](daily-320.png) with room above the button and no scrolling. |
| Read an eight-letter Lasso tile | A width limit hid the last letters of Бушилица. | [The full word fits](lasso-320.png) at 15 px, with zero horizontal overflow. |
| Check an answer after a miss | A short screen could hide the information control. | [The header keeps the control](miss-315.png) beside a wrong-answer prompt in a 320 × 315 viewport. |

## Measurements

Both browser engines ran on the same Windows workstation over local HTTP. Tests started in clean profiles. The opening script moves Pip to 30 cm, presses Lock size and records elapsed time from navigation until the map and canvas appear. It also checks for the capture confirmation. In four Chromium viewports the capture took 1.93–2.04 seconds. WebKit at 390 × 844 took 2.25 seconds. These are scripted timings. A first-time player has to discover the interaction.

Across the eight arcade games, the retry script measures pointer release through the first painted, enabled board control, including the round-start request. Chromium took 47–49 ms and WebKit took 43–93 ms. One Line was tested by keyboard and by drag. Read the individual observations in [measurements.json](measurements.json). The five-person check uses the [observer sheet](../../store/OBSERVE.md).

## Checks and boundaries

- The [compact browser test](../../tests/word-controls.mjs) checked all eight games, four modes and four languages in Chromium and WebKit, for 256 checks at 320 × 568 with larger text. Both engines handled desktop Enter, the Iceland miss on an EU prompt, a resized viewport and an incompatible service revision. Chromium accepted two overlapping touches as T and H in order. The Android key path still needs a real device.

- All 257 tests passed with no skips. The 51 SQL checks used disposable PostgreSQL with stand-ins for the hosted auth and Realtime schemas. A player could previously reset Daily entry and earn back spent banners by wiping their game data. The play service now rejects this request. Confirmed account deletion still removes the player from the database. Four concurrent room creation requests produced one room and one seat. A lost Daily reply resulted in one credited round. A reconnect restored the same War attack and spent one banner on settlement.
- In two separate player profiles, 1v1 Siege used two human seats controlled by the browser scripts. For 5v5 both seats agreed to eight labeled bots. Tests covered joining, replaying requests and rejoining. A match with ten real people on separate devices remains open.
- Each game passed at least 10,000 generated cases. All 16 standard seasons stayed active on each day in week four. Ordinary rival captures ranged from 103 to 336 in the final week. See [the earlier extended run](../launch/README.md) for a dry-land majority in one stress case.
- The 90-day calendar passed 2,610 checks, with 52 items left for editors. The bank contains 46 sounds in three takes each. The verifier found zero clipped samples and 17.97 dB between effects and ambience. The [film frames](cut-sheet.png) and [cuts](boundaries.png) belong to the separate fifteen-second [gameplay edit](../launch/README.md).
- Account and purchase tests used local doubles. After a simulated successful checkout and empty verification, retries, changing Plus terms, restoring and reloading did not call the purchase sheet twice. A confirmed account deletion cleared its pending state. See [release needs](../../NEEDED.md) for the live sandbox and hardware checks.

## Season Pass

The store fixture supplied a valid Season Pass quote. The checkout test observed zero purchase requests and one successful restore of the existing pass. The guest shop kept all 40 tiers accessible and showed no purchase button. Both browser engines passed at 320 × 568 with large text in [English](season-en.png), [Bosnian](season-bs.png), [Croatian](season-hr.png) and [Serbian](season-sr.png). Live purchases remain disabled.

## Repeat locally

Follow the [setup guide](../../README.md) and set `GAME_URL` to the running local playtest. Use separate ports for concurrent multiplayer runs. Set `BROWSER` to `chromium` or `webkit`, `TIMING=1` for the arcade retry run, `ALL=1` for extra opening sizes and `TEAM=5` for the larger Siege. Pass a fresh capture folder name to the tools to preserve earlier runs.

```sh
node tools/opening.mjs opening-check
node tools/arcade-proof.mjs controls-check
node tools/multiplayer.mjs multiplayer-check
node tools/invites.mjs rooms-check
node tools/journey-proof.mjs journey-check
node tools/layout-proof.mjs
node tests/shop-pass.mjs
node tests/word-controls.mjs
node tests/siege-art.mjs
node tests/audio-fallback.mjs
```

For the solo map test, serve the exported web directory using a static HTTP server and point `GAME_URL` at it before running `node tests/map-territory-touch.mjs`. A multiplayer host enters the shared campaign instead.
