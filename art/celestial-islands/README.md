# Sun Throne and Moon Sanctuary

These are two cosmetic capital skins. Draw one in the normal tile slot, under the existing map UI. Its top center remains (0.50, 0.60) and the hex spans 90% of the image width and 56% of its height. Use the map's current column and row steps. There is no lift or adjustment to the playable territory. No purchase, progression, entitlement or game logic is included.

| Skin | Reduced motion · 768 × 768 | 16 poses · 1536 × 1536 |
| --- | --- | --- |
| Sun Throne | `assets/celestial/sun.webp` | `assets/celestial/sun-loop.webp` |
| Moon Sanctuary | `assets/celestial/moon.webp` | `assets/celestial/moon-loop.webp` |

The four images are transparent WebPs. A loop sheet holds four columns by four rows of 384 px square cells. Select frame `f = floor(elapsedMilliseconds / 100) % 16`. Read the square starting at `x = 384 * (f % 4)` and `y = 384 * floor(f / 4)`. Frame 15 advances to frame 0. A cycle takes 1.6 seconds. The two high-resolution stills reproduce the first pose. Show the relevant still for reduced motion or a frozen preview.

## Rebuild

All meshes are original Blender geometry, using the existing realm camera, mesh helpers and lighting setup in read-only imports. The gold feathers flex at staggered phases. The shrine, solar disk and light trail have separate motion. The owl turns its head and closes its eyes at frame 14. The crescent and water streams move independently. The orbit passes behind the sculpture and returns to the foreground. These are silent assets.

Run from the repository root with the same Blender and Pillow installation as [the realm art](../realm/README.md).

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/celestial-islands/render.py
python art/celestial-islands/proof.py --pack
```

Append `-- --test --only moon --poses 0 4 12 14` to the Blender command for selected test poses. The full render produces a separate 2π sample to check continuity. The loop atlas excludes that extra sample.

## Check the saved files

Run `python art/celestial-islands/proof.py` without Blender. This decodes the sheets and verifies dimensions, alpha padding, ground coverage, pose uniqueness, the wrap transition, correspondence with the still and the 100 ms playback cadence.

Local review files under `.cache/models/celestial-islands/` include `playback.webp`, `capitals.png`, `sun-frames.png`, `moon-frames.png`, `wrap.png` and `board.png`. The wrap sheet shows frames 14, 15, 0, 1 and the still. The board is a 100 px composite with 0.89 column and 0.414 row spacing on Petalreach and Meridian. App rendering and reduced-motion selection are separate integration checks.
