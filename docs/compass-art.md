# Compass navigation miniatures

The transparent WebP is a single 960 × 384 image. Each row has ten square 96 px cells. Rows run Map, Play, Crew, Hero from the top. Crop at (96 × column, 96 × row) before scaling. Keep the whole cell centered. All travel is in the artwork.

Use column 0 when inactive. On selection, play 1 through 9 once and hold 9. Try one cell every 40 ms, reaching 9 at 320 ms. Jump directly to 9 for an already selected tab, reduced motion or Calm. Labels, selection cues, focus, sound and hit testing stay in the app. These are proposed timings for integration.

## Rebuild

From the project root, with Blender 5.2 and Pillow available locally, run one Blender job at a time.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/compass/sculpt.py -- study
python art/compass/pack.py study
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/compass/sculpt.py -- final
python art/compass/pack.py final
python tests/compass-art.py .cache/quality/mesa/compass/compass.webp
```

Output stays in `.cache/quality/mesa/compass/`. The default `python tests/compass-art.py` checks the deployed copy at `assets/interface/compass.webp`. Render noise and compression can vary by device and library version.

## Review

The 8577 capture showed clean outlines at 26 px. The earlier Pier compass and helmet lost internal detail there. In `directions.png`, the paired triangles suggested fast-forward and the floating island lost its outline at the smallest size. The final Map plants the flag in a folding landscape. Play compresses on two rods then springs forward. A near shoulder lifts an arm in Crew. Hero dips, blinks in columns 3–4 and looks up again. One upper-left key and cool ambient light keep the inactive porcelain visible.

Inspect `final-motion.png` and `final-poses.png` at 100%. Each block of four rows uses 21, 26, 30 or 34 px, in ascending order. At 21 px the arm and pennant are simplified. Prefer 30 px with space. Tests decode the chosen file, measure transparent gutters, check the poses against navy and sample the four gestures. Contact sheets do not verify controller timing, native sampling or device performance.
