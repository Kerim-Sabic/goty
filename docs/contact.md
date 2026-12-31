# Contact sounds · 31 December 2026

Eleven one-shot families for Witlands. Each key below has three takes in `assets/contact/<key>-{0,1,2}.mp3`. Use `audio/contact.json` for filenames, SHA-256, decoded lengths, levels and measurements. The source is deterministic local synthesis in `audio/contact.py`. No samples, generator services, speech, music or player data enter the render.

## Integration

Use one take at a time, ideally avoiding an immediate repeat. Levels are linear multipliers **before** the player's effects slider. All files are mono, 48 kHz, 96 kbps. Keep the attack intact. Preload the short effects and play at rate 1. The browser test also exercises the existing ±4% rate range.

| Key | Length in ms, takes 0 / 1 / 2 | Level | Trigger |
| --- | --- | ---: | --- |
| nav-map | 171 / 163 / 179 | .57 | A soft air sweep into the map |
| nav-play | 109 / 116 / 103 | .52 | Hardwood latch on Play |
| nav-crew | 181 / 192 / 176 | .52 | Two taps on one resonant board |
| nav-hero | 194 / 202 / 185 | .53 | Folded cloth followed by the fitting closing |
| pip-paw | 84 / 91 / 87 | .34 | A soft pad and toes on timber |
| pip-curious | 309 / 332 / 288 | .50 | One upward kitten trill on a moment of curiosity |
| bridge-seat | 294 / 284 / 305 | .62 | Wood, three smaller board impacts and the brass support at pose 11 |
| water-step | 93 / 108 / 101 | .29 | A small air pocket as water enters a tile |
| water-gate | 243 / 260 / 232 | .43 | Resonant wood and drops at a numbered sluice or on an ornament preview |
| water-float | 515 / 555 / 571 | .55 | A shallow splash with collapsing bubbles when the float is placed |
| rope-knot | 143 / 154 / 139 | .46 | A hemp loop settles on a Lasso tile. One contact per selection or stroke |

Use the destination sound in place of the usual click when a tab changes. Skip redundant taps. For Crew, allow about 150 ms before retriggering the pair. Keep the mix quiet during Pip's walk. The kitten inquiry works once per encounter.

The front feet in [Pip's walk](../art/crossing/pip.py) have offsets 8 and 2. Ground contact starts at frames 4 and 10 of 12. [CrossingScene](../src/CrossingScene.tsx) currently uses 120 increments over 2,500 ms following a 600 ms lead. That makes 20 front contacts, from 683.33 through 3,058.33 ms at 125 ms intervals. Trigger on crossing a contact frame, including a skipped frame. Avoid playing a backlog after a stall or resume. Omit footfalls on static, compact and reduced-motion presentations.

## Reproduce locally

From the repository root, the first two commands verify the deployed assets. The desk used Python 3.12, NumPy 2.5.5, SciPy 1.18.1, FFmpeg and FFprobe 9.1 with libmp3lame, and the project's installed Playwright browsers.

```powershell
py -3.12 -B audio/contact.py --reels
node tests/contact-audio.mjs
```

To regenerate in isolation, run `py -3.12 -B audio/contact.py --render --reels`. Inspect `.cache/quality/amrudin/contact/review.json` and audition the WAVs in the same directory. After review, `py -3.12 -B audio/contact.py --write` copies the checked stage to the 33 local paths and updates the manifest. Run the verification commands again. An independent render on the same workstation matched the first 18 encoded hashes. A different encoder or decoder build may change hashes and measurements.

## Listening notes

I listened to all three final takes per row, then six retriggers per row and two combined sequences. I used 24 kHz mono PCM listening copies of the decoded MP3s. The private WAV reels retain 48 kHz. Times below mark each family's first attack window in seconds. Within a row the order is 0, 1, 2, repeating for the trains.

| Sound | solo.wav | trains.wav | stress.wav | What I heard |
| --- | ---: | ---: | ---: | --- |
| Map | 0.000 | 0.000 | 0.000 | A broad puff, softer at the end. The first draft hit too hard at the front. |
| Play | 1.308 | 1.024 | 0.949 | The sharpest of the four tabs, with a hollow centre and a short decay. |
| Crew | 2.431 | 1.972 | 1.822 | The second knock carries more weight. At 80 ms spacing the pairs merge into a roll. |
| Hero | 3.775 | 2.993 | 2.768 | A rustling lead and a bright tick just after it. The click distinguishes it from Map. |
| Paw | 5.151 | 4.023 | 3.723 | A light, muted pat. The repeated steps stay well behind the tab sounds. |
| Curious | 6.208 | 5.055 | 4.580 | A throaty start and a rising, stylized mew. Rapid stacking turns it into a warble. |

`solo.wav` keeps file gain. `trains.wav` uses the recommended levels at intervals of 105 ms for navigation, 125 ms for paws and 400 ms for the trill. `stress.wav` uses 80 ms for every cue. `sequence.wav` plays 12 alternating tabs, a 20-step crossing with one inquiry, then the two passages overlapping. I also compared each group with the existing button at the default effects setting. No physical phone, native game mix, music bed or speaker latency was tested.

The first festival recording used a mechanical lock for every gate and a heavy pin impact on placement. Those sounds competed with the opening mallets. We auditioned two sets of 12 new sounds on 16 kHz mono copies. The second pass reduces the pitch sweep and staggers the small plank contacts. The scene uses the gentler pass.

## Technical results

- 33 distinct files, 110,349 bytes. Decoded 1%-of-peak onset 1.06–5.23 ms. Maximum absolute DC 0.000115. Loudest edge sample −50.51 dBFS. Maximum estimated true peak −3.41 dBTP.
- The meter compares the loudest sliding 50 ms of K-weighted RMS across each family. Largest spread 0.066 dB. Short one-shots are measured without integrated loudness gating. True peak is an estimate from 4× polyphase interpolation.
- At full effects slider and proposed levels, the tab sequence peaked at −9.09 dBTP, walk and inquiry at −13.29 dBTP and overlap at −8.46 dBTP. The highest 80 ms stress peak was −7.67 dBTP for Crew, testing both rotating and identical takes.
- Chromium and Firefox decoded every file to the exact expected sample count. Both offline browser mixes peaked at −8.94 dBFS across 56 scheduled events with varying speed. This is a separate sample-peak test. The installed Windows WebKit lacks OfflineAudioContext and was skipped.
- [Recorded puzzle comparison](puzzle-mix.md) covers three new knot takes, the continuous sweep, and One Line.

## Implementation references

Checked 31 December 2026. [NumPy random generators](https://numpy.org/doc/stable/reference/random/generator.html) provide seeded excitation. [SciPy filters](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.butter.html) shape the noise, and [polyphase resampling](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.resample_poly.html) supports the peak estimate. The encoder uses [FFmpeg libmp3lame](https://ffmpeg.org/ffmpeg-codecs.html#libmp3lame). The browser check uses [Web Audio decoding](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData) and [offline rendering](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext/startRendering).
