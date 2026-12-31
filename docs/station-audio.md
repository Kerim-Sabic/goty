# Meridian Station wardrobe foley

The first four [Meridian looks](meridian-looks.md) have two manual cheer takes each. Start one `assets/station/station-{look}-{take}.mp3` at unity speed when the animation starts. Alternate takes 0 and 1. Use 0.33 × effects gain (0.2574 at the default setting). The whole action fits the 1,670 ms timeline. The display allowance is in the files. Keep the generic button sound off during a voiced cheer.

An interrupted cheer should relinquish its voice on replay, changing looks or collections, leaving the wardrobe or switching to a still pose. No Station cue should start from an automatic preview, a still pose, a muted action, another collection, a grant or a purchase.

## Mechanical contacts

Times are milliseconds from the manual trigger. Frame numbers start at zero. The [costume mechanisms](../art/meridian-wear/costumes.py) and [companion joints](../art/meridian-wear/toys.py) define the motion. Each mark is inside a sampled pose at 12 cells per 1,670 ms.

| Slot | Poses | Marks in ms | Motion |
| --- | --- | --- | --- |
| 0 · Stationmaster | 1, 3, 5, 10 | 209, 486, 763, 1456 | Pigeon wing, ticket slides into guides, punch closes, pigeon departs |
| 1 · Minute Reader | 2, 4, 5, 10 | 347, 625, 765, 1457 | Sleeves turn, cricket taps once, dial halves meet at noon, latch releases |
| 2 · Rooftop Runner | 2, 4, 6, 10 | 342, 625, 902, 1456 | Gecko grips two rungs, flag snaps open, brushes settle |
| 3 · Lift Keeper | 2, 4, 5, 10 | 345, 623, 766, 1459 | Pulley turns, mouse catches the wheel, platform seats, rope lowers |

The [generator](../audio/station.py) combines damped impacts, filtered air and contact friction. The pulley uses a speed envelope matching the eased platform rise. In listening review, the first punch sounded too close to the dial latch. A shorter low impact separates them. Softer brush and axle noise leaves room for the flag and landing. No source recording enters the effect files.

## Rebuild and verify locally

From the project root, use Python 3.12 with NumPy, SciPy, FFmpeg and the existing Playwright installation.

- `py -3.12 -B audio/station.py --render --preview` regenerates private takes, `review.json`, `dry.wav` and `manual.wav` in `.cache/quality/amrudin/station/`. The second reel uses the existing Meridian score at 0.39 and sky bed at 0.56 × 0.68, summed to mono for comparison.
- After listening, `py -3.12 -B audio/station.py --write` verifies the staged measurements and hashes before copying the takes and manifest. `py -3.12 -B audio/station.py` audits the deployed files only.
- `node tests/station-audio.mjs` decodes all eight, checks the 32 accent windows and renders 48 consecutive plays in Chromium and Firefox.
- `node tests/station-audio-play.mjs 8399 chromium baseline` checks the earlier export. `node tests/station-audio-play.mjs 8400 chromium` checks the integrated export. Substitute `webkit` for the fallback path or change the numeric loopback port. Browser traces and Chromium's pre-device recording stay in local scratch.

The eight files total 166,248 bytes. Each is mono at 96 kbps with 80,160 gapless samples at 48 kHz. The highest 4× interpolated dry peak is −7.518 dBFS. Loudest K-weighted 50 ms RMS at default gain ranges from −30.42 to −29.97 dBFS. The private comparison mix peaked at −17.61 dBFS. These measurements cover the tested mix only. The browser compares source start plus decoded peak time with sampled sprite changes. It cannot establish hardware speaker or display latency.
