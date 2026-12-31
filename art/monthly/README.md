# Monthly outfits

One outfit per calendar month. January uses index 0. Display the 512 × 512 portrait at rest and for reduced motion. For a cheer, use the corresponding 1024 × 768 RGBA sheet, four columns and three rows. Frame i starts at pixel (256 × (i mod 4), 256 × floor(i / 4)). Play indices 0 through 11 at 10 fps for 1.2 seconds. No audio is embedded.

| Index | Month | Role | Outfit | Accessory and companion |
|---|---|---|---|---|
| 0 | January | Knight | Polar Regent | Ice crown, snowflake scepter and penguin |
| 1 | February | Mage | Heartspell | Winged beret, heart wand and rabbit |
| 2 | March | Rogue | Clover Scout | Clover hat, coin dagger, pot of gold and ladybird |
| 3 | April | Barbarian | Rainbreaker | Frog rain hat, thundercloud and floating duckling |
| 4 | May | Knight | Blossom Guard | Petal shield, rose sword and butterfly |
| 5 | June | Mage | Honeywitch | Hive hat, honey dipper and bee |
| 6 | July | Rogue | Reef Runner | Shark hood, trident, starfish and pufferfish |
| 7 | August | Barbarian | Sunmane | Lion hood, sun hammer and firebird |
| 8 | September | Knight | Ink Knight | Feather crest, fountain nib, book and winged ink drop |
| 9 | October | Mage | Pumpkin Hex | Pumpkin hat, bubbling cauldron and bat |
| 10 | November | Rogue | Acorn Thief | Acorn cap, autumn leaf dagger and squirrel |
| 11 | December | Barbarian | Yule Stag | Antlers, folded red cap, candy cane and snowman |

## Rebuild

The source characters, Idle pose and Cheer action come from [KayKit Adventurers 1.0](../../licenses/pack-sources.md) under [CC0](../../licenses/pack-adventurers.txt). Use the unpacked character pack at the path defined by [wardrobe](../wardrobe/render.py). July uses Rogue_Hooded.glb. Other months use the named role GLB. Knight_Helmet stays visible under each knight crest. The other custom hats, handhelds, and companions are original mesh geometry. The existing renderer supplies materials, UV layout, shoulder armor, pose sampling, light rig and 90% camera fit. Accessories follow their parent bones and companions float with the chest. They have no independent animation clips.

From the checkout root in PowerShell with the installed Blender 5.2 and Pillow environment, run the following in order. All intermediate images stay under the ignored art/monthly/work folder.

```powershell
python -B art/monthly/paint.py
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b -t 4 --python-exit-code 1 --python art/monthly/studio.py -- all
python -B art/monthly/pack.py all
python -B art/monthly/pack.py qc
```

For individual months append the same space-separated indices after all in both the Blender and pack commands. Only one OptiX GPU ran at once, with four CPU threads. The camera fits all twelve poses together to avoid pumping between cheer frames.

## Review

The 24 WebPs total 1,864,144 bytes. Decoding found 12 unique portrait masks, 144 unique cheer masks, at least 24 px portrait clearance and 12 px cell clearance. All 156 alpha planes matched the corresponding raw render exactly. The QC command also works without the raw renders and prints how many comparisons were possible.

The phone sheets use 90 and 190 px on light and dark backgrounds. Revisions cleared the duckling during the arm raise, separated the book cover from its gold trim correctly and smoothed the December cap and candy cane. The animated review uses 12 decoded poses, 100 ms per pose. Actual archive playback and unlock logic are outside this art pass.

Local proofs under art/monthly/work are Idle-0-11-90.png, Idle-0-11-190.png, Cheer-0-11-90.png and cheer-review.webp.

## Delivered paths

```text
art/monthly/.gitignore
art/monthly/studio.py
art/monthly/paint.py
art/monthly/looks.py
art/monthly/pack.py
art/monthly/README.md
assets/monthly/0.webp
assets/monthly/0-cheer.webp
assets/monthly/1.webp
assets/monthly/1-cheer.webp
assets/monthly/2.webp
assets/monthly/2-cheer.webp
assets/monthly/3.webp
assets/monthly/3-cheer.webp
assets/monthly/4.webp
assets/monthly/4-cheer.webp
assets/monthly/5.webp
assets/monthly/5-cheer.webp
assets/monthly/6.webp
assets/monthly/6-cheer.webp
assets/monthly/7.webp
assets/monthly/7-cheer.webp
assets/monthly/8.webp
assets/monthly/8-cheer.webp
assets/monthly/9.webp
assets/monthly/9-cheer.webp
assets/monthly/10.webp
assets/monthly/10-cheer.webp
assets/monthly/11.webp
assets/monthly/11-cheer.webp
```
