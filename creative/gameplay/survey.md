# B01 · Survey capture

Use the existing English web export on `http://127.0.0.1:8700/`. From the game root, with the local Chromium, Node dependencies, FFmpeg (libx264rgb) and FFprobe available, choose a fresh take name.

```sh
node --v8-pool-size=2 --max-old-space-size=512 creative/gameplay/survey.mjs fresh-name --take
```

`--pilot` rehearses at 432 × 768. Output goes under `.cache/quality/nabke/bridge-film/<name>/`. `--finish` resumes encoding and verification from a complete capture under the same name. A new recording refuses to overwrite a take. The browser closes before encoding. Only GETs for the local game are allowed. Service calls, service workers and sockets are blocked. No saves, artwork or displayed values are supplied by the recorder.

## Edit map

24 fps, first frame inclusive, cut out exclusive. Use `source.mov` for B01 numbering. **Subtract 96** for `gate.mov`, the crops and `review.mp4`. The clean gate covers [96,406), with 24 frames before f120 and another 24 from f382. `frames.csv` records the actual browser clock and sprite frames. The clock advances to the nearest millisecond per frame, independently of the time taken to capture pixels.

| B01 | Action |
| --- | --- |
| 0–95 | Fresh guest, Pip 22 → 30 cm, Lock size, Grove 100, open Pip’s bridge. The offline notice is dismissed by touch. Use this section as provenance. |
| 96–199 | 3.0 m, both brass sights and the 2.0 m reference. |
| 200–249 | One continuous touch along the ruler through all 21 readings. |
| 250–287 | 5.0 m held for reading. Lock press at f284, release just before f288. |
| 288–299 | The first two spans are seated. Third hinge shows all 12 poses, first landing f296. The exact answer is present from f288. |
| 300–362 | Planted through f302, first screen travel f303, far bank f362. |
| 363–405 | Look visible f364–380, eyes toward the viewer near f373, settled at f381. |

These are measured points from the 8700 take on 1 January 2027. The 48 Hz walk can shift one pose relative to a 24 fps sample. Read the saved frame map for each take. `painted_estimate_m` follows the thumb in the captured pixels. The preceding DOM read sometimes lags by a frame. On this take 4.0 first painted at f224 and 5.0 at f244.

## Files

The local take folder contains `capture.json` with the served bundle, input events and geometry, `verified.json` with stream checks and edit points, and native PNGs in `selects/`. The XOR frame store in `pixels/` keeps identical frames implicit. Decoded RGB of every lossless MOV is checked against the corresponding source pixels. Only the H.264/AAC review is downsampled to 1080 × 1920.

| MOV | Native pixels | Top left | Content |
| --- | --- | --- | --- |
| source, gate | 2160 × 3840 | 0, 0 | Full screen, RGB lossless and contact mix |
| canal | 2048 × 1152 | 56, 832 | Water, both sights, physical rail |
| rail | 2048 × 1536 | 56, 464 | Adds the complete 2.0 m caption |
| reading | 2048 × 1280 | 56, 2464 | Estimate, slider and Lock, then result |

The gate uses a 432 × 768 mobile viewport rendered at 5× device scale. Existing art keeps the game’s own sampling. Crops are silent and unscaled.

## Game sound

`contacts.wav` and all six files in `stems/` start at B01 f000. `contacts-in096.wav` starts with the clean gate. The six stereo tracks are canal entry, ruler, Lock, bridge seat, paws and look. Each frame spans 2,000 samples at 48 kHz, 24-bit PCM. The contact mix starts with the canal control. Intro audio, music and the ambient bed are omitted.

An AudioWorklet mirrors the actual post-gain and post-pan output. Each stereo event is compared sample by sample with its decoded game source and observed settings. Device time keeps running between screenshots. The recorder places each take on the game clock at its measured start, including the measured render delay. `contacts.csv` lists offsets, peaks, gain and pan. Cue variants can change between runs. No added or retimed effects.

A separate rehearsal showed five paw attacks whose first sample alone was attenuated by √½ on both channels. The recorder logs this in `capture.json` as `firstSampleFactor` and preserves that sample. All other samples must match within 10⁻⁶. The native take had no such exceptions.

In the native take, 35 starts included 11 rail ticks and 20 footfalls. Lock peaks at f287.820 (−12.91 dBFS). The seat peaks at f298.907 during the settle, about three frames after first contact. Paws travel from pan −0.32 to +0.32. Pip’s last call starts at f361.968 and peaks at f366.040. The largest measured stereo sample difference before 24-bit quantization was 1.08 × 10⁻⁸. Use the combined track or its stems once.
