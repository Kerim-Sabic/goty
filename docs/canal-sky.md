# Petalreach canal skies

The day and lantern scenes share one camera and a single sun position. In Blender, the cloud banks are smooth unions of lobes with a flattened base. Their heights, outward normals and angle to the sun drive the lighting. The narrow windward rims stay warm, while the underside fades into blue by day and plum at dusk. The distant shelf picks up the sky color.

The final Sunwash composition combines Sail’s taller left bank and Drift’s thin right streamer. At 320 px the gap between them keeps the sun readable. The fall and measuring rail stay clear. Wind is suggested by the taper of each bank. Both scenes use still plates, with no extra runtime textures, timers or motion.

The original cloud pass still supplies indirect light and consumes the original garden seed sequence. The new shelf is visible only to the camera. Calling `sky(dusk)` without a bank retains the original setup for other shots. Compact map sprites already have transparent sky and need no rebuild.

## Rebuild just these plates

From the project root, with Blender 5.2 on the path and the existing Pillow environment, run

```sh
blender --background --factory-startup -t 4 --python-exit-code 1 --python art/crossing/garden.py -- plate
blender --background --factory-startup -t 4 --python-exit-code 1 --python art/crossing/garden.py -- plate dusk
py -3.12 -B art/crossing/pack.py sky
```

The PNGs are staged under `.cache/quality/amrudin/sky/`. Add `quick sail` or `quick drift` to the Blender commands for alternate layout studies. Only the full-size Sunwash pair is packed. Both are opaque 1500 × 1020 WebPs at quality 92.

| Plate | Original bytes | Revised bytes |
| --- | ---: | ---: |
| canal.webp | 215,164 | 207,070 |
| dusk.webp | 198,524 | 200,452 |
| Total | 413,688 | 407,522 |

## Compare two local builds

Keep the original game running on loopback port 8365. Export the current checkout to a fresh numbered scratch directory and pass its name to the test.

```sh
node node_modules/expo/bin/cli export --platform web --max-workers 2 --output-dir .cache/quality/amrudin/sky/site1
node tests/canal-sky.mjs 8365 site1 8393
```

The test hosts the candidate locally, checks the served bytes against the packed pair and checks the unchanged compact atlas digest. It runs a guest survey, locks it and selects jade and lantern previews. Each browser saves the scene crop, whole viewport and measured rectangles in a new proof folder. Compare matching `a` and `b` files.

The 320 × 568, 390 × 844 and 1366 × 768 Chromium and WebKit runs covered 24 pairs. Of 246 rectangles, 222 fixed rectangles matched exactly. The 24 Pip samples differed by at most 0.012 CSS px with the newer walk transform. All 12 compact cells retained clear margins at alpha ≥ 64. These checks used Calm and reduced motion in local web builds. Physical device color and native rendering were not checked.
