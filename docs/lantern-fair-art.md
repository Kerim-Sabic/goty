# Lantern Fair

Six transparent Capital stills for one shared construction project. Display the entire 1024×576 canvas with contain sizing and a common center. Keep the unused sky in the early stages so the base stays planted. The dark blue backgrounds only appear in review plates.

| Stage | Addition | File size in bytes |
| --- | --- | ---: |
| 0 | Bare timber landing, flower inlay and one lamp maker | 42,790 |
| 1 | Two amber lamps on lacquer posts and a second maker | 59,976 |
| 2 | Teal fluted pavilion, brass fittings and central knot lantern | 80,588 |
| 3 | Two side pontoons, red lamps and draped pennants | 105,518 |
| 4 | Illuminated moon gate and taller paper lamps | 128,640 |
| 5 | A tethered koi above the roof, floating lamps and sparks | 155,752 |

## Offline reproduction

From the repository root, with Blender 5.2.3 LTS, Python 3.12, Pillow 13.0.0 and NumPy 2.5.5. The script uses the project's existing art/realm/sculpt.py primitives and scene setup. New geometry is generated from the scripts. The two Blender invocations are sequential. Use one four-thread process at a time.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/lantern-fair/fair.py -- a
py -3.12 -B art/lantern-fair/pack.py a
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/lantern-fair/fair.py -- final
py -3.12 -B art/lantern-fair/pack.py final
py -3.12 -B art/lantern-fair/pack.py compare
py -3.12 -B tests/lantern-fair-art.py
```

The initial study uses 10 samples. Final uses 32 samples and a warm rim light. The packer adds a bounded optical halo to the lit frames and writes assets/lantern-fair/0.webp through 5.webp at quality 94. The test reads only these WebPs. Compression and render noise can vary by machine.

## Review

The initial fish came within 22 px of the top. Its fin met the roof and pennants crossed the lamp faces. The revision lowers the overall composition, lifts the tips of the roof, shortens the pennants and separates the fish from the ridge. The little attendants' hat colors and lights carry their silhouettes at 162 px. Their facial details are only legible at larger sizes.

I checked all six stages on navy #10213A at 1024×576, 280×154 and 162×90. Under .cache/quality/mesa/fair/ the sheets compare-280.png and compare-162.png put the initial six above the revised six. The full-size compare-0-navy.png through compare-5-navy.png put the initial render on the left. The final/ folder contains individual proofs composited from decoded WebPs.

The six files total 573,264 bytes. Even faint halo pixels leave 46 px horizontally and 26 px vertically. At alpha ≥192 every bounding box ends at y=523 exclusive. Consecutive stages added at least 817 bright pixels at 280×154 and 289 at 162×90, measured where the brightest RGB channel rose from below 80 to above 132. This checks visible growth. The [integrated review](../design-log/lantern-fair/README.md) shows the capital at phone size. The game uses these as six stills. Recognition by real players remains untested.
