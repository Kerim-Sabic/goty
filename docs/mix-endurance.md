# Map audio endurance

Run against an already running local web export. The port identifies the build under test. The original comparison used 8381, the focus and recovery patch used 8382, and the loop correction used 8383.

```sh
node tests/mix-endurance.mjs 8383 chromium
node tests/mix-endurance.mjs 8383 webkit
```

Append one case name for a focused run. Use the installed full Chromium channel for the real focus switch. Each case starts with a fresh guest profile and blocks service workers. The tests exercise the shipped game with touch events. They do not install a substitute audio context, decoder, timer or media player. Allow about two minutes per full run. The tour waits for the game's own randomized field schedule.

| Case | Observation |
| --- | --- |
| tour | Six forward switches, one real field event per world, six exits during playback, twelve rapid reverse switches, three circuits of the four tabs, then a puzzle. At rest expect one advancing score and one bed on the map. |
| switches | Turn off each channel, isolate the others, then reload with all three muted. |
| visibility | Send duplicate hidden and visible notifications through the real document listener for three cycles. Check silence, music position and loop count. Only the visibility flags and notifications are simulated. |
| blur | Move actual focus to another page while the original remains visible. Chromium only. |
| recovery | Interrupt both startup requests, restore connectivity and tap Hero then Map. Check that both voices return, advance and survive another switch. |
| late | Withhold the real bed, score and navigation responses until after muting. Check for stale starts before restoring the two sustained channels. |
| field | Leave while a field response is pending. Release it, stay away for 10.4 seconds, then return and check for fresh playback. |
| record | Record the Chromium mix in a separate context, including the field, rapid navigation and mute. |
| wrap | Keep the map idle across a 30-second loop. Verify identity and time advancement in two samples after the boundary. |

## What changed in the local builds

- On 8381 Chromium, aborting the initial Petalreach score and sky loop left the score at time zero with media error 4. Hero and Map effects worked after connectivity returned. Switching realms restored only the score. A separate visible but unfocused window continued advancing music for 0.75 seconds during the blur check.
- On 8382 both startup voices recovered. Chromium blur stopped playback. Windows WebKit exposed a separate fault. A looping HTML player paused at zero after 30.073 seconds. The source remained assigned and silent across navigation. The idle-only run confirmed it without switching realms.
- On 8383 the same WebKit player resumed 13 ms after its natural rewind. The test permits a replay only on that same media player near an actual loop boundary. Chromium had one bed start. No stale field voice started after exit. The final navigation snapshot retained one assigned score on both engines. WebKit also retained one bed and 13 pooled effect players. Chromium's sampled window and document listener counts matched before and after the tour.

## Evidence and limits

Every run writes case JSON under `.cache/quality/amrudin/endurance/<port>-<engine>-<timestamp>/`. Inspect `checks`, `shots`, `played`, `events` and `requests`. Player references are weak. Chromium inspection excludes the test driver's own touch interceptor. This is a check for growing listeners and retired players with live sources, not a JavaScript heap audit. The target intentionally fades scores through a brief overlap.

The network cases use [Playwright routing](https://playwright.dev/docs/network) and [browser-context offline changes](https://playwright.dev/docs/api/class-browsercontext#browser-context-set-offline). Windows WebKit sends media outside page routing, so those three cases use a loopback relay for the actual export and byte ranges. The relay returns HTTP 503 on the selected failure and can defer responses. Chromium aborts the chosen requests directly. Recovery includes gestures because media errors can arrive after an online event.

The separate recording uses the existing playback probe to tap the Web Audio destination and route HTML music into the same capture. The other scenarios leave media routing alone. Auditioned the 8383 Chromium capture in stereo and folded mono. The 7.86-second take retained the wind, score, distant brass movement and quick tab sounds. Decoded sample peak was −10.52 dBFS, stereo RMS −35.10 dBFS and mono RMS −36.53 dBFS. A recorder can stop emitting frames when the final source disconnects, so the silence checks use actual players and source lifetimes. No device speakers, native builds, physical background suspension or external services were tested.
