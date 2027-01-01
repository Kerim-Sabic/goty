# Fjord Ranger · Snow tug

Frostveil slot 0 keeps the fitted camera, idle, companion portrait and 1,670 ms wardrobe clock. The seal hops onto the ice and grabs the towel. The Ranger looks down, braces and recoils as the seal lets go. Frame 6 holds the tug in reduced motion. No voice, runtime or unlock changes.

| Pose index | Existing Winter Survey sound | Action |
| --- | --- | --- |
| 1 | Fringe, 203 ms | Raise towel |
| 4 | Floe, 621 ms | Land |
| 5 | Seal, 760 ms | Catch the fringe |
| 6–7 | | Lean apart |
| 8 | Towel, 1,177 ms | Release |

The renderer solves the forearm and towel as two rigid links. At poses 5–7 the mouth and tassel anchors agreed within 0.000001 scene units. This checks keyed contact. It does not simulate cloth between keys.

## Reproduce

From the repository root with the existing Frostveil wardrobe inputs, swatch, Blender 5.2 GPU and Pillow, stage the 12 raw frames and one sheet under `.cache/quality/mesa/fjord-ranger/`.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/frostveil-wear/render.py -- stage-ranger
python -B tests/fjord-ranger.py --stage
```

The ordinary `cheer 0` render uses the same poses. Keep the 12 matching PNGs in the local Frostveil work cache for repacks. Check installed art with `python -B tests/fjord-ranger.py`. Add `--require-source` to compare the raw alpha. The test follows the connected silhouette across the cloth above the ice through pose 7 and checks separation on 8.

## Review

Promoted `assets/frostveil-wear/0-cheer.webp` is 137,854 bytes. SHA-256 `4136bb8adf689e052a8b5bba33b58927bd933657079e05edaae2c08d63e032db`. All 13 hashes matched staging. GPU rerenders can vary slightly in RGB. Every alpha plane matched the approved pilot. Minimum clearance was 11 px and the lower edge stayed on row 240. Mean absolute alpha differences to idle were 0.113% and 0.166% at entry and exit. The wrap measured 0.085%.

The collection regression `tests/frost-looks-art.py --require-source` matched 112 alpha planes across 24 WebPs with review sheets redirected to scratch. All 96 Frostveil cheer silhouettes were distinct. The 12 new masks thresholded at 128 matched none of the other 948 wardrobe cells. All three tests in `tests/frost-looks.test.mjs` passed.

## Delivered wardrobe on 8673

Fresh Chromium guests opened Hero → Wardrobe → Frostveil → Fjord Ranger → Cheer in Serbian large at 320×568 and English at 1280×800. All four responses matched the promoted hash without asset substitution. Both animated runs displayed poses 0–11 in order at 129 and 243 CSS px. Reduced motion held only 6 for the 1.9 s sample and returned on Rest. The settled character crops in all four runs matched idle pixel for pixel, and both held crops matched animated pose 6.

The 1.67 s Web Audio source started at rate 1 about 2.8 ms and 2 ms after the first observed pose on phone and desktop respectively. Pose 8 occupied 1,133–1,300 ms and 1,134–1,300 ms from that pose. The 1,177 ms release cue fell inside both windows after accounting for the start offset. The other three marks also fell inside their intended poses. Neither reduced run started that source. These measurements cover browser scheduling only. Device output latency and native playback remain unmeasured. Evidence is under `.cache/quality/mesa/fjord-check/8673/`.
