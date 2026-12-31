# Emberfall, Frostveil and Sunken Crown

These three new pages extend [the Cloudbreak pipeline](README.md). They leave the original images and entry points intact. All seasonal landmarks, creatures, sky materials and terrain were modeled in Blender for Witlands. They need no model downloads.

## Lookup

Each row corresponds to a shared game index. Every entry uses the same 512 px canvas, top center (0.50, 0.60), top size (0.90, 0.56), alternating offset 0.45 and row step 0.42.

| Game | Page 3 · Emberfall | Page 4 · Frostveil | Page 5 · Sunken Crown |
| --- | --- | --- | --- |
| Nobody | 24 Maw guardian | 32 Drakkar | 40 Pearl throne |
| Lockpick | 25 Cinder vault | 33 Moon gate | 41 Treasure vault |
| To Scale | 26 Weighing fires | 34 Glacial serpent | 42 Atoll turtle |
| Touchdown | 27 Storm hammer | 35 Polar bears | 43 Trident |
| Lasso | 28 Sun caldera | 36 Amber mammoth | 44 King crab |
| One Line | 29 Brimstone express | 37 Penguin sled | 45 Pearl diver |
| Perfect | 30 Phoenix | 38 Cuckoo lodge | 46 Nautical compass |
| Top That | 31 Fireglass | 39 Ice palace | 47 Tide pavilion |

## Assets

Paths start at `assets/realm/`. Select the page independently of the game. Read the frame from the game index using four columns and two rows. Each page has eight cells.

- `atlas/{128|256|512}-{3|4|5}.webp` contains transparent square cells. Use the same UVs for `atlas/mask-256-{page}.webp`. Red carries the dominant accent, green carries the flag and blue is zero.
- `{id}.webp`, `roof/{id}.webp` and `flag/{id}.webp` are the 512 px still and individual tint masks. On a creature or artifact the roof mask follows the key detail, such as the mammoth's ears or the shell ribs.
- `sky/{slug}.webp` is an opaque 1170 × 2532 backdrop. The edges and upper third contain the distant scenery.
- `flight/{slug}.webp` is a separate 768 × 512 transparent still facing right. The app can move the image across the sky or hold it still for reduced motion.

| Slug | Light | Suggested creature side | 256 px atlas + mask |
| --- | --- | --- | ---: |
| `emberfall` | Volcanic dawn | Bronze dragon on left | 177,188 B |
| `frostveil` | Aurora night | Lighthouse whale on left | 152,262 B |
| `sunken-crown` | Golden hour | Pearl manta on right | 159,240 B |

## Rebuild and verify

Run from the repository root with Blender 5.2 and Pillow as in the original pipeline. Use a separate process for each page. The default render uses 44 Cycles samples per landmark and 8 for the visible material masks. A single GPU handles the commands in sequence.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
foreach ($page in 3,4,5) {
    & $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/season.py -- $page
}
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/flight.py -- 3 4 5
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/sky.py -- 3 4 5
python art/realm/season-proof.py --pack 3 4 5 --scenes
```

For a preview, insert `--test` immediately after Blender's `--`. Append game indices after the page number to isolate landmarks. For example, `season.py -- --test 3 0 4` previews the dragon and caldera. Raw passes and review images are stored under `.cache/models/realm/`.

To verify just the shipped images in a fresh checkout, run `python art/realm/season-proof.py --scenes`. It decodes all 90 WebPs, compares 72 atlas cells with the original coverage, checks 48 tint channels, and saves `seasons.png`, `small-{page}.png` and `season-stack-{67|95}.png` in the cache. These composites demonstrate art scale and layering. Test the Skia renderer and touch targets in the app separately.
