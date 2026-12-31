# Petalreach and Meridian

Use the shared [Cloudbreak tile camera and masks](README.md). The 16 dioramas, skies, airship and koi are original Blender geometry and materials. They require no additional libraries or model packs.

| Game | Page 6 · Petalreach | Page 7 · Meridian |
| --- | --- | --- |
| Nobody | 48 Shrine fox | 56 Elevated express |
| Lockpick | 49 Evening bell | 57 Winged pendulum |
| To Scale | 50 Bamboo spring | 58 Dynamo |
| Touchdown | 51 Carp streamers | 59 Wind-up owl |
| Lasso | 52 Sunset pagoda | 60 Solar orrery |
| One Line | 53 Matcha rabbit | 61 Gramophone |
| Perfect | 54 Blossom lanterns | 62 Rose biplane |
| Top That | 55 Crane on water | 63 Clock spire |

## Placement

All paths start at `assets/realm/`. The WebP sheets in `atlas/` have four columns and two rows. Take the game index modulo 4 for the column and divide by 4, rounding down, for the row. The ground center of each square is (0.50, 0.60). Step by 0.90 horizontally and 0.42 vertically. Offset alternate rows by 0.45 horizontally. The 512 px stills, `roof/` accent masks and `flag/` cloth masks use IDs 48 through 63.

| Asset | Petalreach bytes | Meridian bytes |
| --- | ---: | ---: |
| 128 px color atlas | 64,284 | 64,554 |
| 256 px color atlas | 157,914 | 171,498 |
| 512 px color atlas | 338,714 | 399,952 |
| 256 px packed mask | 16,732 | 19,850 |
| 1170 × 2532 sky | 280,498 | 246,086 |
| 768 × 512 flyer | 73,668 | 65,582 |
| 1170 × 2532 foreground | — | 192,676 |

- `atlas/mask-256-{6|7}.webp` is lossless RGB. Red indicates visible lacquer, enamel, ornament or roof. Green indicates the flag. Blue is zero.
- Place `sky/{petalreach|meridian}.webp` behind the board. On a 390 × 844 screen, the contact sheet places the 162 × 108 px `flight/` stills at (52, 108) for the koi and (196, 113) for the airship. Both face right.
- The transparent `parallax/meridian.webp` adds nearby towers, gears and a lower railway. Its train is part of this layer. The high railway belongs to the sky. Use the same crop and frame as the sky at rest. For vertical parallax, scale the foreground by 1.021 around its center before translating it up to 7 px in either direction at the reference size. This keeps the lower edge covered. Both the parallax and flight movement are app-controlled. Hold the layers still in reduced motion.

## Rebuild

Use the project root as the working directory. Run the existing Blender 5.2 and Python with Pillow tools. The GPU commands run in order.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
foreach ($p in 6,7) {
    & $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/horizons.py -- $p
}
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/airways.py -- 6 7
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/realm/farview.py -- 6 7
python art/realm/horizon-proof.py --pack 6 7
```

Add `--test` immediately after the Blender argument separator `--` to preview in the cache. For the atmospheric renders, `--sky 7` isolates the city sky and `--front 7` isolates its foreground. For landmarks, append game indices after the page number to render just those cells. Repacks require the raw masks in the cache.

To check a clean checkout without Blender, run `python art/realm/horizon-proof.py`. It checks 61 WebPs and saves the contact sheet `horizons.png`, light and dark strips `small-6.png` and `small-7.png`, depth comparison `meridian-depth.png` and tinted stacks `horizon-stack-{67|95|177}.png` under `.cache/models/realm/`. These are art composites. The Expo view and device motion need separate testing.
