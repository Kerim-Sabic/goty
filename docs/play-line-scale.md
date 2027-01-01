# One Line and To Scale

Run with a fresh output directory.

```sh
node --max-old-space-size=256 creative/playable/build.mjs .cache/quality/cipher/pack08 line scale
node --max-old-space-size=256 tests/play-line-scale.mjs .cache/quality/cipher/pack08
```

Both local HTML files passed serial headless Chromium at 320×568 and 568×250 with touch emulation and reduced motion. The test permits only the two local document GETs, blocks service workers and sockets, and fails on unexpected requests or page errors. Optional PLAY_SHOTS=1 captures full pages in .cache/quality/cipher. Short layouts permit scrolling. This covers browser emulation only.

- One Line starts with easy calm seed 5. Restart clears the same board. Next board advances the seed and replaces Undo on completion. The regression checks circular labels, wall rejection, tap rewind, undo, restart, cancellation, a continuous solver-derived touch path and a single Next tap. Seed 6 must start at cell 6 and accept each of 24 arrow moves. Both solutions score 100 through the core.
- To Scale replays the seeded opening comparison (seed 0). Pip starts at 22 cm beside a fixed 22 cm football. The test checks controls, scene drag and cancellation, slider taps, both limits, key steps, rapid confirmation and replay. At 15 cm the core awards 0, at 30 cm it awards 100. Review shows true size. The two WebPs total 129,370 bytes.
- Geometry checks project the studio bounding boxes and feet through each rendered image, test separation and containment, and compare the football diameter and calibrated cat height on one scale. The guide follows the ear landmark. The tilted camera and raised tail make the raw silhouette height unsuitable. These checks trust the supplied art calibration.
