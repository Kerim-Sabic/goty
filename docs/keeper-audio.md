# Canal Keepers foley

Petalreach slots 0–3 use `keeper-{slot}-{take}.mp3` from `assets/keeper/`. The set ID is `keepers`. Start a single voice on a manual moving cheer at rate 1 and gain 0.33 (0.2574 with default effects volume). Alternate takes. Cancel on replay, change of look, change of family, exit or reduced motion. Preview-only outfits, still poses, grants and selection do not trigger a keeper voice.

## Contacts

The [paired sheets](../assets/petalreach/) follow the [Blender rig](../art/petalreach/loom.py). Frame numbers start at zero. The grip lifts first, the two swimmers turn at the crest of their arc, and the land companions finish their hops on frame 10.

| Outfit | Four contacts |
| --- | --- |
| Reed Marshal | 1 paddle shaft, 3 heron toes, 6 reed cape, 10 landing |
| Lotus Cartographer | 2 chart rim, 4 bubble trail, 6 glass tadpole crests, 9 dip |
| Koi Courier | 1 letter case, 4 tail stroke, 6 turn, 9 wake |
| Lockmaster | 2 brass key, 3 push-off, 6 otter chirrup, 10 paws |

[Keeper synthesis](../audio/keeper.py) adds changing air-pocket resonance and spray to the [shared bench](../audio/kiln.py). Each take has a fixed seed and its own articulation. No samples or music enter the generator. After listening to the dry and overlapping takes I softened the cape friction, lowered the tadpole resonance and adjusted the second koi turn. The letter case and otter reply remain audible over the recorded Chromium mix.

## Rebuild and review

Use the [local bench prerequisites](kiln-audio.md#rebuild-and-audit) from the repo root.

```
py -3.12 -B audio/keeper.py --render --preview
py -3.12 -B audio/keeper.py
node tests/keeper-audio.mjs
node tests/keeper-audio-play.mjs 8419 chromium
node tests/keeper-audio-play.mjs 8419 webkit
```

The first command writes scratch renders, `review.json`, `dry.wav` and `overlap.wav` under `.cache/quality/amrudin/keeper/`. Only after listening, install deliberate changes with `py -3.12 -B audio/keeper.py --write`. The bare command checks the deployed bank against [its manifest](../audio/keeper.json). Both final renders produced identical hashes locally.

The eight mono 96 kbps MP3s total 166,248 bytes. Each decodes to 80,160 samples at 48 kHz (1,670 ms). Maximum 4× interpolated peak was −9.169 dBFS dry and −16.684 dBFS for five overlapping starts at 237 ms intervals and gain 0.33. Maximum 50 ms K-weighted RMS ranged from −30.09 to −30.07 dBFS at default volume. All 32 decoded contact peaks fell within 23 ms of the authored offsets.

[Wardrobe checks](../tests/wardrobe-foley.mjs) decode the bank offline in Chromium and Firefox and render 48 consecutive plays per engine. A loopback guest journey observes real starts and visible sprite changes. On port 8419 Chromium and WebKit each showed all 12 cells per full cheer, matched all eight served hashes and placed 32/32 projected peaks on their intended cells. Rapid replay, cancellation, quiet preview slots, mute, Calm and reduced motion passed. Chromium saves the actual destination mix as `wardrobe.webm` next to `run.json` in the scratch run folder. WebKit provides playback events. Projecting decoded peaks from those starts excludes hardware latency. Native devices remain untested.
