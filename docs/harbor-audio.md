# Harbor Crew foley

Sunken Crown slots 0–3 use `assets/harbor/harbor-{slot}-{take}.mp3` for the `harbor` set. Alternate between the two takes on each manual moving cheer. Start with the first pose, gain 0.33, rate 1. A replay replaces the previous voice. The Abyss preview slots, static poses, selection and grants do not start these sounds.

## Contacts

The [carrier transforms](../art/sunken-wear/tide.py), [companion joints](../art/sunken-wear/fauna.py) and [actual sheets](../assets/sunken-wear/) define the timing. The buoy wobble damps as the bird steadies. Five leaves open in stages. The crab receives its shell before the claw clicks. The parcel accelerates after the bill opens and depresses the net on frame 7.

| Outfit | Four zero-based contacts |
| --- | --- |
| Buoy Warden | 1 float lifts, 4 balance, 6 wings spread, 9 sandpiper looks down |
| Reef Botanist | 2 fronds, 4 central shoot, 6 inner leaf, 8 outer crown |
| Shell Scout | 3 satchel opens, 5 shell seats, 8 claw, 10 return |
| Dockmaster | 2 rope tension, 4 bill opens, 7 catch, 10 retrieval |

[Harbor synthesis](../audio/harbor.py) uses the [water primitives](../audio/keeper.py) and [shared bench](../audio/kiln.py). Seeds and contact patterns vary between takes. No recorded inputs or music enter the generator. After listening to the individual gestures and five-start overlaps, I softened the bird call and shortened the crab clicks. I could still hear the short clicks and the weight of the net catch in the Chromium recording.

## Rebuild and review

Use the [local prerequisites](kiln-audio.md#rebuild-and-audit) and [shared review workflow](keeper-audio.md#rebuild-and-review).

```
py -3.12 -B audio/harbor.py --render --preview
py -3.12 -B audio/harbor.py
node tests/harbor-audio.mjs
node tests/harbor-audio-play.mjs 8419 chromium
node tests/harbor-audio-play.mjs 8419 webkit
```

Listen to `dry.wav` and `overlap.wav` in `.cache/quality/amrudin/harbor/` before installing reviewed changes with `py -3.12 -B audio/harbor.py --write`. The bare command audits the deployed files against [the manifest](../audio/harbor.json). Both local renders of the final source produced identical hashes.

Eight mono 96 kbps MP3s total 166,248 bytes. Each decodes to 80,160 samples at 48 kHz (1,670 ms). Maximum 4× interpolated peak was −8.565 dBFS dry and −15.914 dBFS for five starts at 237 ms intervals with gain 0.33. Maximum 50 ms K-weighted RMS ranged from −30.11 to −30.07 dBFS at default volume. All 32 decoded accent peaks fell within 28 ms of target.

Chromium and Firefox each passed 48 consecutive offline plays. On port 8419 Chromium and WebKit each verified all eight served hashes, showed 12 poses per full cheer and placed 32/32 projected peaks in the intended cell. Rapid replay, switching, exit, preview silence, mute, Calm and reduced motion passed. Only Chromium supplied a runtime listening capture. These checks use reported starts and sampled poses, so they cannot establish native speaker latency.
