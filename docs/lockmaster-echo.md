# Lockmaster and river otter

[Compare the previous cheer on the left with the new exchange on the right](../design-log/compass/lockmaster.mp4). The clip compares the art at its authored timing. The separate integrated check below used the running game.

Only Canal Keepers slot 3 changes. The key rises as the keeper glances down. The otter plants its feet, crouches, jumps and settles into the answering nod. The motion uses named solids, the original rig, swatch, camera fit and light. No new runtime path, sound, save field or ownership rule.

## Rebuild in isolation

Use the [Petalreach prerequisites](../art/petalreach/README.md) and the local CC0 rig. Run from the repository root with Blender 5.2 on PATH, one GPU job and three threads.

```powershell
python -B tests/lockmaster-echo.py --paint
blender -b -t 3 --factory-startup --python-exit-code 1 -P art/petalreach/loom.py -- stage-echo
python -B tests/lockmaster-echo.py --pack
python -B tests/lockmaster-echo.py --staged
```

The staging root is `.cache/quality/mesa/character-life/release/`. Review `3-cheer.webp` and `delta.json`. The delta records the replacement against the original sheet when present. The ordinary Petalreach cheer builder uses the same pose recipe.

After approval replace only `assets/petalreach/3-cheer.webp`. The art index entry stays unchanged. If the local Petalreach build cache exists, refresh its twelve matching raw PNGs under `.cache/quality/mesa/petal/work/` from the staged `work/` directory. The collection check compares any cached raw alpha planes it finds. Run both checks after integration.

```powershell
python -B tests/lockmaster-echo.py
python -B tests/petal-looks-art.py
```

## Timing and checks

Twelve 256 px cells, four across, 1670 ms total. Frame 2 at 278 ms carries the key cue. Frame 6 at 835 ms is the lift and the explicit reduced-motion hold. The apex moves from frame 6 to 7 at 974 ms. Ground contact returns on 9 at 1253 ms instead of 10 at 1392 ms. The last gaze eases into the unchanged portrait. These are intended sample times, independent of display scheduling.

The test measures alpha bounds in separate boot and otter strips, clearance between the upper key and hat silhouettes, opaque pixel luminance variation and endpoint similarity. On the staged sheet the boot bottom stayed at 242, the otter rose 33 px and the closest raised key and hat pixels were 13.6 px apart. Check both eyes visually during the nod, especially in Compare. Use Hero → Island wardrobe → Petalreach → Lockmaster → Cheer, then repeat with reduced motion.

## Integrated check on 8603

The shipped check passed. The collection check found 96 unique cheer silhouettes, 112 matching raw alpha planes and 11 px minimum padding. Chromium received the 164,770-byte sheet directly from the local host. Its SHA-256 matched the review sheet (`781155c4e490f1f3a8ed61f512eebaa8579cac93dfb2c62988c84ff7fdaa76cd`).

Fresh guests finished the introduction and opened the preview through Hero. At 320×568 Serbian large and 390×844 English, browser animation-frame samples recorded all 12 cells in order at 135 and 280 CSS px. At 568×234 Serbian large with reduced motion, Cheer held only cell 6 at 109 CSS px. Compare showed both figures. Evidence is under `.cache/quality/mesa/character-life/release/8603/`. These observations cover DOM state and screenshots, without native playback, audio sync or equip verification.
