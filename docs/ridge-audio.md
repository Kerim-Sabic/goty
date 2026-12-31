# Ridge Post wardrobe sound

Each manual cheer starts one mono file from `assets/ridge/ridge-{look}-{take}.mp3` at 1×. Alternate takes 0 and 1. Use 0.33 times the effects setting (0.2574 by default). Stop the old voice on a new cheer, selection change, static pose or exit. Keep silent on automatic previews, rewards, purchases and wins. The file contains the whole action, including the lead-in. No additional delay is needed.

## Pose cues

The four sheets in `assets/cloudbreak-wear` have twelve cells in 1,670 ms. Frame indices start at zero. Nominal design marks below are milliseconds from the manual trigger. A 44 ms allowance for painting the first sprite and stepping its pose clock is already in the files. The absolute peak within each cell is measured separately in `audio/ridge.json`.

| Index | Look | Pose indices | Marks in ms | Gesture |
| --- | --- | --- | --- | --- |
| 0 | Trail Steward | 1, 3, 6, 9 | 210, 485, 902, 1329 | Hollow trail marker, paws spring, marmot squeak, soft landing |
| 1 | Weather Scribe | 1, 5, 7, 9 | 209, 768, 1050, 1343 | Gauge catches, frog throat flutters under rain, drop, splash |
| 2 | Kite Messenger | 1, 4, 5, 9 | 214, 635, 777, 1326 | Swift wing, fabric fills, seam pulls taut, wing folds |
| 3 | Bell Shepherd | 3, 5, 8, 10 | 482, 792, 1178, 1476 | Clapper, lamb hop, lighter return strike, hooves settle |

The bell uses a detuned pair of shell modes and shorter inharmonic overtones. Its return contact has 63% of the initial excitation. The two decoded takes peak at 494–497 ms and 1186–1189 ms for those strikes. Other materials use damped impacts, pressure sweeps, filtered air and short animal calls. All sounds are locally synthesized without source recordings.

## Reproduction

Run from the repository root with Python, NumPy, SciPy, FFmpeg and the project's existing Playwright browsers.

- `py -3.12 -B audio/ridge.py --render --preview` stages a deterministic rebuild, measurements and two private listening reels in `.cache/quality/amrudin/ridge/`. Listen to `dry.wav` and `manual.wav`. The second uses the existing Cloudbreak score at 0.39 and sky bed at 0.56 × 0.68, folded to mono for review only.
- `py -3.12 -B audio/ridge.py --write` copies reviewed files and their manifest after checking the staged bytes. Omit both switches to audit the deployed bank without rewriting it.
- `node tests/ridge-audio.mjs` checks hashes and decodes the eight files in Chromium and Firefox. Each browser renders 48 consecutive starts into an offline mono bus and checks level, frame accents and discontinuities.
- `node tests/ridge-audio-play.mjs 8389 chromium` and `node tests/ridge-audio-play.mjs 8389 webkit` exercise the local guest wardrobe. Substitute the numeric loopback port of a fresh export. The test records source starts, sprite cells, cancellation and mute cases under the private scratch directory. Chromium also captures the pre-device bus in `wardrobe.webm`. A fulfilled media play promise alone cannot establish sustained playback. In WebKit the test checks the active media element following reuse after a natural end.

## Limits

Eight 96 kbps MP3s total 166,248 bytes. The gapless decode has 80,160 samples per file at 48 kHz. WebKit HTML media reported 1,728 ms including padding. The highest 4× interpolated dry peak was −9.184 dBFS. The loudest K-weighted 50 ms RMS at default gain ranged from −30.89 to −29.88 dBFS. The private mono preview peaked at −15.18 dBFS. These are signal checks. The browser pose comparison estimates sync from start calls and decoded peaks, and cannot measure speaker latency or physical display timing.
