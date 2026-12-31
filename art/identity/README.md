# Witlands Store Identity Pipeline

Original Blender 5.2 Cycles OptiX renders + pure Python/Pillow packaging for Witlands' store icons, favicon, Android adaptive foreground, and Google Play feature graphic. Zero AI imagery, zero vector world, zero external image editing.

## Provenance
- **Hero winged helmet + red plume + honey-gold/mint floating hex + clouds + sky dome:** 100% original beveled Blender `bmesh` geometry authored in `art/identity/render.py`.
- **Feature graphic miniatures:** Real shipped Witlands in-game Blender renders (`assets/realm/0.webp`, `assets/realm/2.webp`, `assets/wardrobe/knight-0.webp`, `assets/wardrobe/mage-0.webp`).
- **Typography:** Brand font `assets/fonts/Bricolage.ttf` (`WitBricolage 96pt ExtraBold`).

## Rebuild
Run sequentially from `.` (one Blender OptiX job at a time, 4 threads):

```powershell
$b = "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe"
& $b -b --factory-startup -t 4 --python-exit-code 1 -P art/identity/render.py -- proposal-a
& $b -b --factory-startup -t 4 --python-exit-code 1 -P art/identity/render.py -- proposal-b
python art/identity/pack.py compare

# Winning Proposal A masters
& $b -b --factory-startup -t 4 --python-exit-code 1 -P art/identity/render.py -- final-icon --variant a
& $b -b --factory-startup -t 4 --python-exit-code 1 -P art/identity/render.py -- final-favicon --variant a
& $b -b --factory-startup -t 4 --python-exit-code 1 -P art/identity/render.py -- final-adaptive --variant a
& $b -b --factory-startup -t 4 --python-exit-code 1 -P art/identity/render.py -- final-feature-bg --variant a
python art/identity/pack.py build --variant a
```

Intermediate renders stay under gitignored `.cache/identity/`.
