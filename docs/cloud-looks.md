# Cloudbreak wardrobe

The eight Cloudbreak entries follow the Ridge Post and Stratosphere briefs in [the studio input](studio/v2-input.json), in array positions 8 through 15. [cloudLooks.ts](../packages/game-core/cloudLooks.ts) supplies the names, companions and asset keys. Use the full versioned ID for saved references. The collection carries no ownership or availability decision.

| Slot | Look | Companion | Motion to inspect |
|---|---|---|---|
| 0 | Trail Steward | Marmot | The knight raises a pointer. The marmot bounds over a planted trail sign. |
| 1 | Weather Scribe | Rain frog | A drop falls toward the cup as the frog springs up. |
| 2 | Kite Messenger | Swift | Both wing panels fan open for one hop. The swift flaps with a red ribbon. |
| 3 | Bell Shepherd | Lamb | The bell pivots twice, on cells 3 and 8. The second hop is lower. |
| 4 | Nimbus Captain | Puffin | Twin leaves of the dome open and the sun lifts from inside as the puffin salutes. |
| 5 | Cirrus Weaver | White ferret | The ferret darts into the helix. A small bow appears on its descent. |
| 6 | Wind Surfer | Flying squirrel | The sail banks. The squirrel turns once above the landing. |
| 7 | Thunder Baker | Dough bird | The bird swells with the loaf and the cloud peaks at cell 8. |

The fixed orthographic frame includes the full range of motion. Use the 512 px portrait at rest, the 256 px pet close-up for inspection and the 1024 × 768 sheet in row-major order for a 1,670 ms cheer. Its twelve 256 px cells start at zero. Cell 6 at 835 ms is the reduced-motion pose on demand. These are silent sheets. The bow, rain, glider, bread and sail cues use model motion. The swift already holds its ribbon, the squirrel performs the spin and the chef's glove cuffs stay with the bowl.

## Local production

The editable Blender scripts use the existing [wardrobe](../art/wardrobe/), [KayKit Adventurers CC0 base](../licenses/pack-adventurers.txt), monthly swatches, First Flight enamel and Petalreach camera and packing functions. New geometry, companion shapes, pivots and motion are in [cloudbreak-wear](../art/cloudbreak-wear/). The pipeline reads existing character rigs and writes only Cloudbreak files and local scratch. Use Blender 5.2 with the existing OptiX setup and Python 3.12 with Pillow.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
py -3.12 -B art/cloudbreak-wear/pack.py paint
& $blender -b -t 4 --python-exit-code 1 --python art/cloudbreak-wear/shoot.py -- all
py -3.12 -B art/cloudbreak-wear/pack.py all
py -3.12 -B tests/cloud-looks-art.py
node --test tests/cloud-looks.test.mjs
```

Append matching slot numbers to the shoot and pack commands for a partial rebuild. The optical frame calculation samples the same poses even for stills. GPU denoising and codec versions may vary between machines. Tests check decoded dimensions, distinct silhouettes, padding, movement, optional raw alpha equality and a 2,500,000-byte ceiling. The packed sheet review and 44, 72 and 235 px lineup go to `.cache/quality/mesa/cloud/cheers.png` and `wardrobe.png`. The first pass was retained locally as `before.png` and `first-cheers.png`.
