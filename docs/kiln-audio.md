# Kiln Workshop foley

Eight original, locally synthesized mono gestures accompany voluntary wardrobe cheers for Emberfall slots 0–3. Start one take with the first pose at rate 1, level 0.33 (0.2574 at default effects volume). Alternate takes on each replay and cancel the previous voice. A preview selection, grant or win must never start this sound.

## Pose cues

The rendered Emberfall sheets and `art/emberfall-wear/kiln.py` define these zero-based contacts. Each row covers two takes with independent noise and different strokes, rebounds or animal replies.

| Slot | Four accents over 12 poses |
| --- | --- |
| Glaze Keeper | 2 shell tap, 5 cup reaches the hand, 7 glaze crackles, 10 cup settles |
| Smoke Calligrapher | 2 wing flutter, 4 brush drag, 6 smoke curls, 8 leaf opens |
| Coal Sparrow | 2 tail fans, 3 beak strikes coal, 5 crystal breaks through, 7 finch answers |
| Clay Turner | 1 mitts rise, 4 pot leans, 7 opposite tilt, 10 pot steadies |

I listened to all eight decoded takes dry and in five-start overlaps. I reduced the brush squeak, gave the wheel a textured rolling catch and pulled the finch's tail attack closer to its pose. The cup and finch still read through the Chromium wardrobe mix. Keep the shared level.

## Rebuild and audit

From the repo root with the project's Python 3.12, NumPy, SciPy, FFmpeg with libmp3lame, ffprobe and Playwright browsers available, run the following.

```
py -3.12 -B audio/kiln.py --render --preview
py -3.12 -B audio/kiln.py
node tests/kiln-audio.mjs
node tests/kiln-audio-play.mjs 8414 chromium
node tests/kiln-audio-play.mjs 8414 webkit
```

Rendering writes scratch takes, `review.json`, `dry.wav` and `overlap.wav` in `.cache/quality/amrudin/kiln/`. Only after listening, use `py -3.12 -B audio/kiln.py --write` to install a reviewed change. The bare command checks deployed files against `audio/kiln.json`. A second local render produced the same hashes. Encoder versions can affect hashes.

Each take decodes to 80,160 samples at 48 kHz (1,670 ms, 96 kbps MP3). The bank uses 166,248 bytes. The highest 4× interpolated peak was −8.688 dBFS dry and −15.944 dBFS with alternating takes started five times 237 ms apart at 0.33. The maximum K-weighted 50 ms RMS at default volume ranged from −30.10 to −30.08 dBFS across takes. This is a short-window comparison. Each contact targets 46% of the way into its pose, with decoded peaks within 29 ms of target.

The shared `tests/wardrobe-foley.mjs` checks hashes, pose peaks, pair differences, overlap and 48 consecutive offline plays per bank in Chromium and Firefox. The live tests accept only a loopback port. They exercise a fresh guest through Hero and the wardrobe, compare served hashes, observe actual playback starts, sample displayed cells and exercise cancellation, rapid replay, other sets, mute, Calm and reduced motion. Chromium saves the destination mix as `wardrobe.webm` alongside timing logs in the scratch run folder. WebKit observes media playback. Timing projects the decoded peak from the reported start, so device output latency is outside this check.

On the first port 8414 pass all 12 cells appeared on every cheer. Projected peaks matched 32/32 intended cells in Chromium and 30/32 in WebKit. Two WebKit peaks led their sampled cell by 4 and 14 ms. Physical speakers and native builds remain untested.
