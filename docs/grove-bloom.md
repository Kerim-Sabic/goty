# Petalreach grove bloom

A claimed grove carries a coral blossom at the bamboo spout. FirstMap supplies the existing capture phase in milliseconds only for Petalreach before the bridge project. Island checks ownership of plot 7. The petals spread from 650 to 1000 ms, after the flip, and remain open. Other captures, re-entry, Calm and reduced motion use the open pose. The blossom follows tile lift beneath the scores. It adds no persistent state, input target, sound or animation clock.

## Local replay

Use a packaged guest host. Run serially from the repository root.

```powershell
$env:GAME_URL='http://127.0.0.1:8603/'
node tests/grove-bloom.mjs --before
$env:GAME_URL='http://127.0.0.1:8605/'
node tests/grove-bloom.mjs --strict
node tests/grove-bloom.mjs --strict --webkit
```

Wait until the opening title clears, press Home on the introduction ruler and verify it reaches its minimum, then lock and return from the miss to check the unclaimed grove. In a fresh guest, tap +1 and lock. Turn on Scores, select plot 6 and tap the flower center. Selection must return to plot 7 with all fourteen accessible labels preserved. The English run changes realm and returns, then starts Pip’s bridge, measures and reloads to verify replacement. The Serbian runs reload the claimed map without starting a bridge.

## Observations

Chromium on 8603 showed no flower. On 8605 Chromium and WebKit both showed a 28 px bloom at 390×844 English and 16.75 px at 320×568 Serbian large. At 568×234 Serbian large with browser reduced motion both showed a single 14 px pose. All three layouts retained visible petal pixels with all scores shown. No bloom appeared on a miss, in Meridian or over the bridge.

On 8639 a delayed image showed why the Home press must wait. The covered key left the ruler at 22 and claimed the grove. After the handoff it moved to 14 and produced the intended miss. Both Chromium and WebKit passed the full sequence with all three sizes and the new strip.

Screenshots and measurements are under `.cache/quality/mesa/grove-bloom/<port>/<browser>/`. Width samples start when the plot control is ready and may miss early frames. They check progression, not display latency. Native builds and a separate Calm setting run were not exercised.
