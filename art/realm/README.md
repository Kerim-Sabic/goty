# Witlands realm art

All tiles use orthographic Blender geometry, Cycles lighting and a transparent background. The 512 px stills, motion frames and masks share the same camera. Place the top-face center at **(0.50, 0.60)** in the sprite. The pointy-top footprint is **0.90 × 0.56**. Advance columns by 0.90, offset alternating rows by 0.45 and advance rows by 0.42. Draw from back to front. Secondary landmarks leave space near (0.50, 0.76) for a score.

## Texture layout

All paths below start at `assets/realm/`. The color index equals the ID modulo 8.

| Land | Page 0 | Page 1 | Page 2 |
| --- | --- | --- | --- |
| Coral | 0 Castle | 8 Clock town | 16 Forge |
| Violet | 1 Observatory | 9 Crystal shrine | 17 Wizard tower |
| Mint | 2 Elder tree | 10 Mushroom cottages | 18 Timber mill |
| Ocean | 3 Lighthouse | 11 Caravel | 19 Kraken |
| Desert | 4 Sun temple | 12 Oasis palace | 20 Cat sphinx |
| Lime | 5 Windmill | 13 Pumpkin farm | 21 Balloon |
| Blossom | 6 Pagoda | 14 Blossom bridge | 22 Lotus fountain |
| Cyan | 7 Alpine town | 15 Igloo | 23 Cable car |

- `{id}.webp` is a 512 × 512 still. Its matching `roof/{id}.webp` and `flag/{id}.webp` contain white RGB and antialiased coverage in alpha. The roof channel identifies the dominant accent on structures without conventional roofs, including canopies, sails, ornaments and the kraken.
- `atlas/{128|256|512}-{page}.webp` contains four columns by two rows, with square cells of the indicated edge length. Select page `floor(id/8)`, column `id%4` and row `floor((id%8)/4)`.
- `atlas/mask-256-{page}.webp` uses the same 1024 × 512 layout as its 256 px color sheet. It is lossless opaque RGB on black. Red stores roof coverage, green stores flag coverage and blue is zero. Apply each channel as a separate alpha mask or derive overlay alpha from their sum. Color channels encode data. Skip any gamma conversion when sampling. Retain enough of the base image to show highlights.
- `motion/{0…7}.webp` replaces a page 0 tile with a looping sequence of complete rendered frames. Each strip is 1024 × 768, four columns by three rows of 256 px cells, row-major. A 1.8 s cycle suits the flag and the sails. Static masks fit the stills. Use the still for reduced motion and for tinted tiles.
- `heroes/{knight|mage}.webp` is a 512 px portrait. `heroes/{knight|mage}-{idle|walk|cheer}.webp` uses the same 4 × 3 grid of 256 px cells and a constant camera per character. Idle and walk run for 1.067 s per loop. Cheer runs for 1.667 s as a one-shot. The last sample is one frame short of the end to avoid doubling a pose.

## Rebuild

The verified local tools were Blender 5.2.3, Cycles OptiX on an RTX 5070 and Python with Pillow 13.0.0. The renderer falls back to CPU when OptiX is unavailable. First unpack the two [KayKit archives](../../licenses/pack-sources.md) into the ignored `.cache/models/` directory, retaining their default top-level `-main` folders. Use the project root as working directory. Render in order on a shared GPU.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
foreach ($page in 0,1,2) {
    & $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/realm.py -- --masks --samples 44 --variant $page
}
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/realm.py -- --samples 16 --motion
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/heroes.py
python art/realm/pack.py
```

Append one or more land indices (0–7) after the render arguments to rebuild selected lands. For still experiments, `--test` writes the WebP into the cache. Use `--masks-only` to regenerate only the raw mask passes. The packer also accepts `--page 1`, `--motion` and `--heroes`. A full pack verifies alpha, clipping, nonempty masks, atlas sizes, exact RGB mask storage and unique animation frames. The cache holds proof sheets, including 100 px and 220 px tile stacks on light and dark surfaces.

## Model provenance

The terrain, lights, camera, vegetation, buildings, ships and landmarks are original meshes created by the Python scripts. Work by Kay Lousberg is credited in [the source ledger](../../licenses/pack-sources.md).

| Layer | Imported KayKit models or actions |
| --- | --- |
| Page 0 and map motion | None |
| Page 1 | 8 uses `barrel`, `wheelbarrow`. 13 uses `sack`. 15 uses `bucket_empty`. |
| Page 2 | 16 uses `resource_stone`, `barrel`. 18 uses `resource_lumber`. 19 uses `barrel`. 21 uses `crate_A_big`, `crate_A_small`. |
| Adventurers | `Knight.glb` and `Mage.glb`, their original skeletons, capes, headwear and `Idle`, `Walking_A`, `Cheer` animation tracks. The knight's gold studs and plume and the mage's jeweled brooch and pendant are new geometry attached to the headwear. |

All Medieval props come from `Assets/gltf/decoration/props` with the accompanying gradient atlas. Other KayKit characters and the pack's prebuilt buildings and hexes are excluded from the delivered art.
