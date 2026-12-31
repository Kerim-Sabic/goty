# Winter Survey foley

Frostveil slots 0–3 use two locally synthesized, alternating performances per manual cheer. The wardrobe maps the `survey` set to `winter-0` through `winter-3`. Play one at rate 1 and level 0.33 from pose zero. Cancel it on replay, exit or a change of look. Keep static poses, outfit selection and grants silent.

## Movement

The Frostveil sprite sheets and `art/frostveil-wear/wildlife.py` supplied the zero-based landmarks. The seal's two landings and the beaver's roof placement use different contact spacing between takes.

| Slot | Four accents over 12 poses |
| --- | --- |
| Fjord Ranger | 1 fringe lifts, 4 seal lands, 5 soft snort, 8 towel brushes |
| Snow Archivist | 2 page flexes, 3 vole squeaks, 5 paw compresses snow, 8 powder falls |
| Glacier Skater | 2 blade leans, 5 ermine crosses, 7 return arc, 10 stop |
| Cabin Builder | 2 timber lifts, 5 roof seats, 7 chimney exhales, 10 paws land |

I auditioned the eight dry takes, five-start overlap reels and the recorded Chromium wardrobe bus. I shortened the resonance behind the snow stamp and softened the ice scrape so the crossing paws stand out between turns. The seal's second snort and chimney puff remained audible through the background. Keep the shared level.

## Verification

```
py -3.12 -B audio/winter.py --render --preview
py -3.12 -B audio/winter.py
node tests/winter-audio.mjs
node tests/winter-audio-play.mjs 8414 chromium
node tests/winter-audio-play.mjs 8414 webkit
```

The [shared rebuild and audit process](kiln-audio.md#rebuild-and-audit) runs from the repo root. Winter imports the foley primitives and audit runner from `audio/kiln.py`. Listen to `dry.wav` and `overlap.wav` in `.cache/quality/amrudin/winter/` before installing reviewed changes with `py -3.12 -B audio/winter.py --write`. Re-rendering locally reproduced all hashes in `audio/winter.json`.

The eight 48 kHz mono MP3s occupy 166,248 bytes. Each decodes to 80,160 samples (1,670 ms). The loudest 4× interpolated peak was −8.768 dBFS dry and −15.357 dBFS with five alternating starts 237 ms apart at 0.33. Maximum 50 ms K-weighted RMS at the default 0.2574 gain ranged from −30.13 to −30.06 dBFS. All 32 decoded accent peaks were within 31 ms of target.

The initial loopback 8414 passes showed all 12 poses on every cheer. Each browser placed 30/32 projected peaks on the exact cell. The others were 5–14 ms early against sampled pose changes. A repeat measured 30/32 in Chromium and 31/32 in WebKit. Both passes verified hashes, rapid replay, switching, exit, reduced motion, mute and Calm. The browser clock omits hardware latency. WebKit playback was instrumented, with listening confined to the Chromium runtime capture and offline reels. Native devices remain unverified.
