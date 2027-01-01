# Wardrobe transition

In Chromium, finish the guest introduction with +1 and Lock. Open Hero → wardrobe → Cloudbreak → Weather Scribe. Tap Cheer, let the motion finish or tap Rest on a held pose, choose Kite Messenger, then return to Weather Scribe.

```powershell
$env:GAME_URL='http://127.0.0.1:8632/'
node tests/wardrobe-transition.mjs --before
$env:GAME_URL='http://127.0.0.1:8633/'
node tests/wardrobe-transition.mjs --strict
```

Each run uses six isolated contexts in one browser. The 320×568 Serbian large guest has OS reduced motion. The 390×844 English guest plays the full animation. The 568×234 English guest turns on Calm in Settings. Each repeats with the first cheer sheet and Kite Messenger still held until 400 ms after the corresponding tap. The latter also delays its thumbnail. All responses are original loopback GETs. No clock or save overrides.

The check records compositor PNGs, samples the torso above the plinth and saves the first gap of each type. Fewer than 3% warm or dark pixels indicates empty sky. More than 97% indicates the empty navy stage. These thresholds apply to this daylight pair only. Additional screenshots during both gates check that the original still remains. Animation-frame samples record loaded, visible sprite offsets separately. Chromium can omit unchanged frames or drop samples. Timestamps are relative to touch end, not display latency or exact blank durations. Inspect each case’s trace.json, pending shots and settled views under the ignored wardrobe-transition output for that port.

## Findings

On 8632, replacing the keyed pose discarded the loaded image on toggles. Changing looks remounted the scenery. The timeline could advance before the delayed sheet was ready. The motion run returned to idle without an observed gap, while both held modes showed the bare plinth on release.

On 8633 the stable seat retains the loaded still until its replacement is ready. The sheet starts its clock after load. The two full performances showed indices 0–11 in order, the four still performances held only 6 and all six returned to the original idle. These checks cover local web preview only, excluding native devices, audio timing, comparison mode and failed downloads.

## A late portrait after a change of mind

Repeated testing on 8655 found an intermittent error during an ordinary Cloudbreak selection. A returning Weather Scribe could stand behind the correct title for one frame, then give way to the mail carrier indefinitely. The grid still highlighted the Scribe. Cancelling a request cannot cancel a decode already in progress.

The seat now records the currently requested picture and performance number at commit. Only matching image completions can take the stage. A completed performance can retire only its own turn. The existing delayed-load probe also records its last events, button state and a screenshot on failure.

Run `node tests/wardrobe-order.mjs` and repeat with `--webkit`, using `GAME_URL` set to the local export. The probe holds the real carrier image's completed decode, switches back to the Scribe and releases the old callback. On 8655 both engines reproduced the wrong portrait at 390 × 844, 320 × 568 and 568 × 234 with `--before`. On 8657 the Scribe held the stage across all 15 sampled frames in each of the six visits and remained after Cheer. The original six Chromium transition checks passed three consecutive times, including the 400 ms image delays. Physical devices remain untested.
