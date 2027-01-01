# Clay Turner · Catch me

Emberfall slot 3 keeps the fitted idle camera and the existing 1,670 ms clock. The pot tips, the salamander leaps on frame 4, rides the left mitt on 5–7 and returns to the pot on 10. The shared glance on 6 doubles as the reduced-motion still. A downward ray test seats the rigid animal on the posed support at each grounded key. This checks sampled vertices only. The wheel, materials, idle portrait, companion, sound and wardrobe rules are unchanged.

## Reproduce from the project root

Use Blender 5.2 with Cycles GPU, existing wardrobe sources and the Emberfall swatch in the local work cache. The first two commands write only the 12 frames and packed sheet in `.cache/quality/mesa/clay-turner/`.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/emberfall-wear/render.py -- stage-turner
python -B tests/clay-turner.py --stage
```

After promotion run `python -B tests/clay-turner.py` against installed art. Add `--require-source` to compare each alpha with the promoted PNG. The original collection regression is `python -B tests/ember-looks-art.py --require-source` and normally writes review sheets in the Emberfall cache.

## Integrated review on 8666

The 149,264-byte `assets/emberfall-wear/3-cheer.webp` had SHA-256 `e7c21ef1c3f4953faa1367aee44fc4b2aee527487b53c5480b879c659173bb7a`. All 13 promoted files matched staged hashes. GPU rerenders may differ slightly in RGB. The collection regression passed with 24 WebPs, 112 source alpha matches, 96 distinct poses and 3.515625% minimum clearance. Review sheets were redirected to scratch. Mean absolute alpha differences from idle were 0.275% and 0.487% at the two cuts. The endpoint difference was 0.417%.

Across six island sets, thresholding at 128 gave 48 unique idle masks and 575 unique cheer masks in 576 cells. Cloudbreak slot 1 already repeats its endpoint silhouette. No Turner frame collided with another pose or idle.

In Chromium, finish the opening Scale round and open Hero → Wardrobe → Emberfall → Clay Turner → Cheer. Fresh local sessions used Serbian large at 320×568 and English at 1280×800. Response hashes matched the installed portrait, companion and cheer in all four runs without substitution. Visible sheet offsets sampled on animation frames showed 0 through 11 in order at 135 and 243 CSS px. Reduced motion showed only 6 until Rest. All four settled center crops matched their initial idle pixels exactly. These are web observations, with no native playback or audio timing measurement.

Local evidence lives in `.cache/quality/mesa/clay-check/8666/` with response hashes, sampled offsets and rest, catch and return screenshots. The staged hash list is one directory above.
