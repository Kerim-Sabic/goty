# Navigation motion · browser audit

Run serially from the repository root. Each case uses a fresh touch-enabled Chromium context on numeric loopback, an actual opening Scale round and no injected save. Only the rail is captured.

```powershell
$env:GAME_URL='http://127.0.0.1:8590/'
node tests/navigation-motion.mjs --before
$env:GAME_URL='http://127.0.0.1:8592/'
node tests/navigation-motion.mjs
```

The historical mode records the previous behavior. The default mode checks the atlas, final beacon center, fixed seats, navigation, labels, reduced motion, delayed remount and failed fetch. Replaying against 8591 should expose the blank remount.

## What changed

- **8590, 568×234 Serbian large.** Tap Play twice at (366,210) after arriving on Map. The dock expanded from the right panel (x244, 324 wide) to 568 wide. The second tap opened Crew 69 ms after the first in the initial probe. The localized labels were legible even though their scroll heights exceeded the line by 2 px. The check uses visible bounds and records internal overflow separately.
- **8591.** The full-width rail kept Play under the finger. With HTTP caching disabled, hold the second compass request after leaving Map. All four icons disappeared while the labels and beacon remained. At least 160 ms after Play appeared, the icon crops had zero pixels over the brightness threshold. Releasing returned 344, 369, 401 and 323 bright pixels.
- **8592.** The same exercise needed no second request. One 87,458-byte encoded sheet served each healthy session. With all requests blocked from startup the four line marks remained usable, but there were 13 failed requests over the journey.
- **8594.** With a 15 second cooldown, the same blocked journey made one request. The underlying symbols, labels and hit boxes remained usable. [Before and after](../design-log/compass/README.md).

## Motion and geometry on 8592

The test visits Play, Crew, Hero and Map. Each of the twelve ordinary transitions sampled all nine active atlas columns. Separate pixel strips showed 5–8 changes per icon above the threshold of ten pixels changing by more than 22 levels in any RGB channel. The Play launch, Crew wave and Hero nod read clearly. The Map fold is more subtle. Mint label and colored icon identify the destination immediately while the beacon crosses intermediate seats.

| CSS viewport | Locale | Seat (px) | RAF gaps | Median / p95 / max (ms) |
|---|---|---|---:|---|
| 320×568 | sr large | 80×68 | 151 | 16.7 / 17.8 / 40.2 |
| 390×844 | en | 97.5×77 | 151 | 16.7 / 17.6 / 38.5 |
| 568×234 | sr large | 142×48 | 153 | 16.6 / 18.0 / 31.6 |

On 8590 the corresponding p95 gaps were 18.0, 17.7 and 17.8 ms in table order. The largest absolute difference was 0.2 ms in these single runs. The older marks changed mainly through lift and scale, yielding 2–5 above-threshold pixel changes per activation.

Seat centers and eight inset points per seat hit their buttons. Interrupting Hero with Crew at 54–84 ms settled on Crew. Reselecting Crew held its final pose. Browser reduced motion at 320 used only column 9 and a stationary beacon on each destination. The separate Calm preference and physical devices were outside this audit.

## Reading the evidence

See `.cache/quality/mesa/navigation-motion/<port>/report.json`, per-case traces and PNG strips. Compare `390-delayed.png` on 8591 and 8592, then `568-live-Play.png`, `320-live-Crew.png` and `390-live-Hero.png`. Read top to bottom. Brightness counts use R+G+B > 370. Clip timestamps indicate screenshot completion, not exact presentation time.

RAF gaps pool consecutive callbacks on each selected destination during a 620 ms window, excluding transitions between pages. DOM reads add work. Screenshots run on separate visits. The headless measurements cannot establish device FPS, input latency, GPU cost or bandwidth on a production host.
