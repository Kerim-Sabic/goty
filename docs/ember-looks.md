# Emberfall outfits

The editable Blender source in [art/emberfall-wear](../art/emberfall-wear/) implements [studio concepts](studio/v2-input.json) 24–31, counting from zero. The four roles repeat in knight, mage, rogue and barbarian order. [emberLooks.ts](../packages/game-core/emberLooks.ts) maps stable IDs to these slots and localizes names and pets. A lookup confers no ownership.

| Slot | Set | Model | Performance |
|---|---|---|---|
| 0 | Kiln Workshop | Glaze Keeper | The clay tortoise offers a cup with a cobalt star. |
| 1 | Kiln Workshop | Smoke Calligrapher | A wrist-bound brush lifts. The soot moth follows the stroke to a leaf. |
| 2 | Kiln Workshop | Coal Sparrow | Copper panels open as a finch pecks and a crystal surfaces. |
| 3 | Kiln Workshop | Clay Turner | The mitts rise and the wheel turns as the salamander balances on a wobbling vessel. |
| 4 | Glass Eclipse | Obsidian Regent | A lava snail traverses the basalt arch, lighting the ruby edge. |
| 5 | Glass Eclipse | Prism Diver | The prisms oscillate as the crystal jelly spreads a fan of light. |
| 6 | Glass Eclipse | Cinder Mirage | The glass slats flare as the smoky fox jumps into its reflection. |
| 7 | Glass Eclipse | Furnace Heart | The magma calf nudges the rim and an amber flower opens. |

## Rebuild

Use the repository's existing [KayKit base rig](../licenses/pack-adventurers.txt), monthly UV swatches, Petalreach lighting and packing, and Meridian Workshop pivots and camera. The scripts assemble each scene in memory. They write intermediate passes under `.cache/quality/mesa/ember/work`. Tested with Blender 5.2.3 LTS, Cycles GPU, Python 3.12 and Pillow.

```powershell
py -3.12 -B art/emberfall-wear/pack.py paint
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' -b -t 4 --python-exit-code 1 --python art/emberfall-wear/render.py -- all
py -3.12 -B art/emberfall-wear/pack.py all
py -3.12 -B tests/ember-looks-art.py --require-source
node --test tests/ember-looks.test.mjs
```

The art test also runs without Blender or the source passes by omitting `--require-source`. It writes half.png, small.png and cheers.png under `.cache/quality/mesa/ember/`. The 512 px portraits end at y=480. Pet close-ups are 256 px square. Each silent WebP sheet is 1024 × 768 with twelve 256 px cells in row-major order. Use 1,670 ms per cheer and cell 6 for a requested still reaction.

## Review

The first cut had a loose brush, a dark arch against the night clouds and overlapping fox and cape silhouettes. The revised wrist transform, emissive rim and graduated cape lengths were inspected in the decoded sheets and a Chromium composition using the actual Emberfall horizon and plinth. The latter is a composition test outside the running wardrobe.

On 31 December 2026, all 112 alpha planes matched the raw PNG passes. The 96 cheer masks were distinct. Across the eight sheets, mean absolute alpha change from cell 11 to cell 0 was at most 0.23% of full opacity rounded to two decimal places, compared with at least 10% at peak displacement from cell 0. Total runtime payload was 1,611,276 bytes for 24 files. These are decoded-asset checks. Playback cadence and unlocks need the integrated app.
