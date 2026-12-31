# Petalreach survey surround

The survey takes one reading of local time per puzzle. It uses `assets/canal-frame/dusk.webp` from 21:00 to 05:00 and `assets/canal-frame/day.webp` otherwise, matching the actual live plate. The bridge keeps the player's selected cedar or jade finish. Lantern remains a separate expedition preview. Each optional opaque still includes a complete garden behind the playable scene. Mount only the matching one. The live scene still supplies every post, reference, attempt, character, bridge section and moving detail.

## Slot

For a live panel of width W starting at (x, y), draw the surround at (x, y − 0.31W), with width W and height 1.30W. Keep the panel at (x, y) with its existing height 0.68W. If the available space is short, crop the outside of the surround without changing its scale. Use the same horizontal origin and width for both layers. A gap, inset border or independently scaled background breaks the waterfalls. Keep the artwork behind the interface and out of pointer and accessibility handling.

At 1000 × 1300 the panel begins at row 310 and ends just before row 990. The [original camera](../art/crossing/stage.py) stays at 30° with projected centre −0.35. The additional 3.1 scene units above and below preserve the ten-unit width. Both spillways continue at x = ±2.13 to a lower pool. The original splash draws go to that pool to preserve the random sequence of the [seeded garden](../art/crossing/garden.py). The distant mist stops below the lower join. The blossom and lantern branches leave the upper centre clear for the title.

## Rebuild and inspect

Run one Blender job at a time from the game root. Use Blender 5.2 with the existing local Python, NumPy and Pillow environment. The commands below use CPU rendering. Remove `cpu` for the crossing studio’s regular GPU selection. Add `draft` for a separate 500 × 650 layout study.

```powershell
blender --background --factory-startup -t 4 --python-exit-code 1 --python art/canal-frame/render.py -- cpu day
blender --background --factory-startup -t 4 --python-exit-code 1 --python art/canal-frame/render.py -- cpu dusk
py -3.12 -B art/canal-frame/pack.py
py -3.12 -B tests/canal-frame-art.py
```

Full renders are `reach-day.png` and `reach-dusk.png` under `.cache/quality/amrudin/canal-frame/`. The encoder checks opacity and size before writing the two WebPs. Each decoded RGBA buffer would occupy 5,200,000 bytes, excluding runtime overhead.

The test compares the top and bottom 20 pixels of overlap with each shipped crossing plate scaled to the panel. It checks mean and 95th-percentile absolute channel differences, plus 20 local bins on each boundary row. It also tracks the blue water width and centre over 63 rows at each outlet. The combined compressed budget is 400,000 bytes.

Review `pair-320.png`, `pair-390.png` and `pair-560.png` in the same scratch directory. They place the shipped panel layers over each surround at the [renderer’s fractions](../src/CrossingScene.tsx), with the daylight survey on the left and completed lantern crossing on the right. These are static registration proofs. See [integrated captures and recovery](../design-log/canal-frame/README.md). Native device memory and playback remain open.
