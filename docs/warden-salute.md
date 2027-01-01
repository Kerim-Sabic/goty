# Buoy Warden · Aye aye

The Warden raises a hand and the sandpiper answers with one wing before they bow. The Sunken Crown slot 0 cheer keeps the original fitted camera and 1,670 ms timeline. The buoy rotates about the hand and the bird's feet share its brass plate transform. The idle, solo portrait, sounds, wardrobe access and other looks stay unchanged.

## Reproduce

From the project root use Blender 5.2 with GPU rendering, existing Sunken Crown work swatches and Pillow. Staging writes 12 PNG cells and one WebP in `.cache/quality/mesa/warden-salute/`.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/sunken-wear/shoot_sea.py -- stage-warden
python -B tests/warden-salute.py --stage
```

The regular `cheer 0` render uses the same choreography. The matching work cells are `.cache/quality/amrudin/sunken/work/0-cheer-{0..11}.png`. Run `python -B tests/warden-salute.py` on installed assets or add `--require-source` to compare the 12 raw alpha planes. The glove and wing color checks are visual proxies for the salute.

## Release checks

All 13 promoted hashes matched staging. The 150,934-byte `assets/sunken-wear/0-cheer.webp` has SHA-256 `747b08026980e738ee2f9ac66fa8c868cccbed19fe5d5c1a903b125da3c52b0e`. GPU rerenders can vary in RGB. All 12 alpha planes matched the approved pilot. Clearance was at least 12 px, occupied bottom rows 239–240. Mean absolute alpha differences to idle were 0.135% and 0.203% at entry and exit, with a 0.111% wrap.

The collection check `tests/sunken-looks-art.py --require-source` matched 112 source alpha planes across 24 WebPs with proof output redirected to scratch. All 96 Sunken Crown silhouettes were distinct. None of the Warden masks thresholded at 128 collided with the other 948 wardrobe cells. All three tests in `tests/sunken-looks.test.mjs` passed.

## Delivered wardrobe on 8675

Fresh Chromium guests opened Hero → Wardrobe → Sunken Crown → Buoy Warden → Cheer. All five responses matched the installed atlas without substitution. Serbian large at 320×568 and English at 1280×800 showed all 12 poses in order at 129 and 243 CSS px. The table gives sampled visible pose windows in milliseconds relative to the Web Audio start call at normal speed.

| Pose | Authored cue | Phone | Desktop |
| --- | --- | --- | --- |
| 1 | Buoy 203 | 160–327 | 166–299 |
| 4 | Balance 621 | 593–727 | 599–732 |
| 6 | Wings 899 | 860–993 | 866–999 |
| 9 | Head dip 1317 | 1293–1427 | 1299–1432 |

Browser reduced motion at both sizes and in-game Calm on desktop showed only 6 in the 1.9 s sample. No 1.67 s cheer source started in those runs. Their held character crops matched animated pose 6 exactly. All five settled crops matched initial idle. Evidence under `.cache/quality/mesa/warden-check/8675/` includes `check-320.png`, `check-1280.png`, sampled frame times and source starts. Native playback and speaker latency were not measured.
