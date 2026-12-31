# Sunken Crown wardrobe

The eight [studio concepts](studio/v2-input.json) at indices 40–47 map to slots 0–7 of [sunkenLooks](../packages/game-core/sunkenLooks.ts). Use `sunkenLook(id)` for stable IDs of the form `sunken.role.slug.v1`. The `harbor` and `abyss` sets describe the artwork. The caller controls access and equipment.

Each slot in `assets/sunken-wear/` has a 512 px portrait, 256 px solo companion (`-pet`) and a 1024 × 768 paired performance (`-cheer`). Read the 256 px cells in four columns, row by row, from zero. Play one silent 1,670 ms pass and return to the portrait. Frame six begins at 835 ms. Keep the portrait feet on row 480 and the paired feet on row 240. Only the pilot takes off.

| Slot | Pair | Action and contact to review |
| --- | --- | --- |
| 0 | Buoy Warden and sandpiper | The rocking buoy stays on the hand. The bird spreads its wings and steadies by frame 8. |
| 1 | Reef Botanist and seahorse | The seahorse rises through the sleeves. A central shoot opens into five leaves over frames 2–8. |
| 2 | Shell Scout and hermit crab | The purple shell lifts from the satchel at frame 3. The crab waves from beneath the shell at frames 5–9. |
| 3 | Dockmaster and pelican | The beak releases the parcel after frame 4. It drops into the net at 7, bobs with the catch and returns to the bird. |
| 4 | Pearl Envoy and pearl ray | The lid hinges open before the three towers emerge. The ray banks across the foreground at frame 6. |
| 5 | Abyssal Librarian and lanternfish | The fish leans over the open book. Little spirals and stars rise past the left cuff in sequence. |
| 6 | Nautilus Pilot and silver shrimp | The shrimp clicks at frame 2 and swims above the fins as they open. The pilot circles up to frame 7 and lands by frame 11. |
| 7 | Whale Cantor and miniature whale | The whale surfaces among rising bubbles at frame 4, then bows and fans its flippers at 7. |

## Production

The [monthly setup](../art/monthly/README.md) provides the [CC0 body rigs](../licenses/pack-adventurers.txt). This set reuses the Meridian fixed lens and bone attachment helpers, the shared wardrobe lights and the Petalreach palette and encoder. The new geometry, translucent materials, pearl shading and individual animal joints are in [sunken-wear](../art/sunken-wear/). The camera fits all poses once per look.

From the game root, use one four-thread Blender 5.2 OptiX process at a time with the existing Python 3.12 and Pillow environment.

```powershell
py -3.12 -B art/sunken-wear/pack.py paint
blender -b --factory-startup -t 4 --python-exit-code 1 --python art/sunken-wear/shoot_sea.py -- full 0 1 2 3
blender -b --factory-startup -t 4 --python-exit-code 1 --python art/sunken-wear/shoot_sea.py -- full 4 5 6 7
py -3.12 -B tests/sunken-looks-art.py --raw
py -3.12 -B art/sunken-wear/pack.py all
py -3.12 -B tests/sunken-looks-art.py --require-source
node --test tests/sunken-looks.test.mjs
```

Use `study` in place of `full` and run the art test with `--study` for a lighter proof at frames 3, 6 and 8. Without render passes, omit `--require-source` to check only the shipped files. Local proofs live in `.cache/quality/amrudin/sunken/`. The `final-` sheets and timed motion preview use decoded assets.

The first study showed the hood covering the librarian’s eyes and the folded net hanging below the boots. The second version cuts the bell at its rim, lifts the net and gives the white cap and ray blue edging. The final pass separates the pelican from the rising net and moves the shrimp outside the pilot’s head and fins.
