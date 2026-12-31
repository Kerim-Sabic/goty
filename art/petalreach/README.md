# Petalreach wardrobe

Each number refers to the same outfit in the still, cheer and companion art. Save the stable ID in [petalLooks.ts](../../packages/game-core/petalLooks.ts). The numeric slot is only for the art index.

| Slot | Canal Keepers | Slot | Festival of Lights |
|---|---|---|---|
| 0 | Reed Marshal and green heron | 4 | Moon Gate and crane |
| 1 | Lotus Cartographer and glass tadpole | 5 | Lantern Orchard and glowworm |
| 2 | Koi Courier and little koi | 6 | Silk Acrobat and masked civet |
| 3 | Lockmaster and river otter | 7 | Parade Lion and paper cub |

A completed bridge enables the four Canal Keepers. Festival looks are private previews. Viewing, comparing and cheering do not save anything. The host receives the ID of an eligible selection and owns the persistent equip action.

## Motion and framing

The full figure and the cheer share the same orthographic camera. The 512 px still and twelve 256 px cells use straight RGBA WebP. Read the 4 by 3 sheet across each row over 1,670 ms. The grip rises on frames 1–2, the double salute drives the sleeve, fan and jaw pivots, and the companion lifts from frame 2 through 10. The crest is on frame 6 at 835 ms. The hero settles at frame 11 and returns to the still. Calm and reduced motion start on the still and show frame 6 without movement on an explicit cheer. There is no embedded audio.

The 256 px companion close-ups come from the same meshes. The 768 by 288 deck carries a soft contact shadow below the central stance. At the wardrobe scale, place its top at 77.6% of the figure square and its width at 101%.

## Rebuild

Use the existing [monthly prerequisites](../monthly/README.md) and local [KayKit Adventurers](../../licenses/pack-adventurers.txt) CC0 rig. The base poses, mesh binding and light setup come from the editable wardrobe pipeline. First Flight supplies the shared enamel, bezel and jewel primitives. The garments, instruments, companions, deck and secondary motion are authored here.

From the project root in PowerShell, using Blender 5.2, one OptiX device, four threads, and Python 3.12 with Pillow, run the following commands.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
py -3.12 -B art/petalreach/pack.py paint
& $blender -b -t 4 --python-exit-code 1 --python art/petalreach/loom.py -- all
py -3.12 -B art/petalreach/pack.py all
& $blender -b -t 4 --python-exit-code 1 --python art/petalreach/dais.py
py -3.12 -B tests/petal-looks-art.py
node --test tests/petal-looks.test.mjs
```

The art check decodes all 25 files. It also compares every alpha plane to its raw PNG when available. Proof sheets go to `.cache/quality/mesa/petal/wardrobe.png` and `.cache/quality/mesa/petal/cheers.png`. For a subset, append the same space-separated slot numbers to the loom and pack commands.

Run `node tests/petal-looks-journey.mjs` against an integrated, indexed local web export served on port 8332. Set `GAME_URL` to another loopback origin with a trailing slash if needed. The browser checks use isolated guests and only seed display, language and sound preferences.
