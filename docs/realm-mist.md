# Territory mist

The integrated atlas contains eight original Blender reliefs. Their crests lean with a common wind. Each bank has its own shoulders and curl. Wind is part of the static sculpt. The existing map chooses a frame using only plot ID modulo eight. No terrain, owner, score or route enters the render.

## Reproduce from the checkout root

Use the installed Blender executable and Python with Pillow. Run one render job at a time.

```
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/mist.py
python art/realm/pack-mist.py
python tests/realm-mist.py --staged --proof final
```

The renderer reuses the realm survey camera, pitch and orthographic span, with a four-thread limit and the realm helper's OptiX preference. The packer downsamples each transparent 512 px render into a 256 px cell in row-major order. Both scripts write only to the ignored staging folder `.cache/quality/mesa/mist/`. Compare `mist.webp` with the game sheet `assets/realm/atlas/mist.webp`. The scripts leave the game sheet in place.

Run `python tests/realm-mist.py --proof before` to measure the installed sheet. Both modes check format, byte budget, unique frames, transparent gutters, footprint and interior coverage. Staged checks also require crest variation and tonal separation in the central crop.

## Review

Compare `before-board.png`, `first-board.png`, `second-board.png` and `final-board.png` in staging. The upper panels simulate the compact 82 px close view and the 91- and 169-plot overviews at about 26 and 19 px. The lower strip uses 149 px. `final-cells.png` shows the decoded sheet at native size. These are offline placement proofs on flat backgrounds. They approximate Skia's filtering, draw order, .887/.412 spacing, .60 anchor and 64%/86% opacity with full opacity for the selected plot.

The first study had a distracting bright wedge. The continuous surface removed it. Higher crests restored detail, and extending the underside at the waist raised the lowest sampled full-opacity interior alpha from 247 to 254 out of 255. The final sheet measured 56,118 bytes. The half-alpha footprint is 230 px wide and the bottom is at 236 px versus 245 px on the previous sheet. The shorter skirt leaves the top-plane anchor unchanged. On 1 January 2027 the local 8575 web export drew the sheet beside explored tiles and the sky at close and overview distances. Inspected the 568 × 234 Serbian and portrait English game frames. The cloud banks retain their scalloped contours without the previous white strip. The three runs of `node tests/territory-short.mjs` with one argument each (`--strict`, `--crew`, `--edges`) completed twelve Chromium and WebKit journeys including scouting and reload. Animation cadence on physical devices remains unmeasured.
