# Witlands Celestial Hero Sets & Base Reaction Emotes

All-original Blender 5.2.3 LTS Cycles OptiX GPU renders (zero AI imagery, zero external reference-game copying, zero words baked into art), built on top of the verified CC0 KayKit Adventurers pack (`.cache/models/KayKit-Character-Pack-Adventures-1.0-main`, Attribution: Kay Lousberg / CC0 1.0) using `art/realm/sculpt.py` read-only.

## Deliverables (`assets/divine/` — 12 WebPs, `1,706,194` bytes / `1.63 MB`)

### Celestial Hero Portraits (`512×512` RGBA, transparent)
| File | Variant | Distinct Silhouette & Features | Size |
| :--- | :--- | :--- | ---: |
| `knight.webp` | **Radiant Ivory** | 6-tier sculpted feathered seraph wings, double-ring sunburst astrolabe halo, winged crown diadem, twin gilded crescent moons, sun-aegis shield crest, radiant blade aura | 52,700 B |
| `mage.webp` | **Ultramarine** | 4-lobe nebula crystal moth wings with gold ribs, 3-axis interlocking armillary sphere halo, 3 staggered moons, billowing starlight stoles, mini solar-system staff orrery | 60,278 B |
| `rogue.webp` | **Aurora** | Hooded silhouette, razor-sharp crystal-pinion wings, 6 undulating emerald→violet aurora veil curtains, split-crescent eclipse halo, opposing helical comet trails, prism daggers | 57,738 B |
| `barbarian.webp` | **Rose Sun** | Armored solar-ray flame wings, blazing 12-ray rose-gold corona halo, fluted solar horns cradling a floating solar core orb, ringed dwarf-moon, solar `2H_Axe` halo | 52,504 B |

### Celestial Hero Idle Loops (`1280×1280` RGBA = `4×4` row-major `320×320`, 16-frame seamless)
Half-open periodic interval `phase = 2π · f / 16` with real per-frame 3D vertex deformation on wings (hinge flap + spanwise whip + tip flutter), rippling ribbons/aurora veils, live-rebuilt curved comet trails, counter-rotating symmetry-locked halos, and divine hover. Play at `12–16 fps` (`row = floor(f / 4)`, `col = f % 4`).

| File | Max 3D Vertex Deform | Seam Ratio (`f0-f15 / median`) | Size |
| :--- | ---: | ---: | ---: |
| `knight-loop.webp` | `0.424 u` | `1.12` | 276,342 B |
| `mage-loop.webp` | `0.483 u` | `1.26` | 308,426 B |
| `rogue-loop.webp` | `0.443 u` | `1.05` | 313,230 B |
| `barbarian-loop.webp` | `0.426 u` | `1.07` | 275,062 B |

### Base-Hero Close-Up Reaction Emotes (`768×576` RGBA = `4×3` row-major `192×192`, 12-frame @ `12 fps`)
Original base KayKit hero textures (no celestial recolor, no weapons), floating bust-collar medallion base for clean `>= 4 px` alpha margins on all 4 sides, world-space bone aiming. Play at `12 fps` (`1.0 s` seamless loop).

| File | Hero | Action & Props | Seam Ratio | Size |
| :--- | :--- | :--- | ---: | ---: |
| `bravo.webp` | Barbarian | Double clap in front of chest, rosy cheeks, horizontal gold burst ring, 6 gold/coral sparks | `0.99` | 76,920 B |
| `oops.webp` | Rogue | Hand on temple + shrug, wincing brows, `"o"` mouth, cyan sweat-drop, 3 orbiting dizzy stars | `1.12` | 72,128 B |
| `wow.webp` | Mage | Hands wide beside cheeks, popping hat (`+0.36u`), golden star-eyes, wide `"O"` mouth, wonder sparks | `0.64` | 76,160 B |
| `respect.webp` | Knight | Visor salute + left fist on chest, noble nod, connected gold/mint laurel wreath, visor glint | `1.14` | 84,706 B |

## Pipeline & Re-run Commands
```bash
python art/celestial-heroes/palettes.py
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --portraits-only
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --loops-only
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --emotes-only
python art/celestial-heroes/pack.py
```

Key flags for `render.py`: `--only <name>`, `--samples 48`, `--loop-samples 28`, `--emote-samples 32`, `--no-bloom`.
Proof sheets are generated in gitignored `.cache/celestial-heroes/review/` (`portraits-light.png`, `portraits-dark.png`, `celestial-64px.png`, `loops-strip.png`, `emotes-sheet.png`, `emotes-64px.png`).

## Verified Render Timing (RTX 5070, Blender 5.2.3 LTS Cycles OptiX, 4 threads)
- Portraits (`512×512`, `48 spp`, bloom): `3.9–6.1 s` each (`~18.6 s` all 4).
- Loops (`320×320 × 16`, `28 spp`, bloom): `10.2–11.2 s` each (`~42.2 s` all 4).
- Emotes (`192×192 × 12`, `32 spp`, tight bloom): `4.2–5.1 s` each (`~17.8 s` all 4).

## Known Limitations
- **Faint fine-detail softening at 64 px:** Delicate outer pinion spikes (`rogue`), narrow halo ticks (`knight`/`mage`), and the horizontal `bravo` clap ring soften at exact `64×64` px downsampling, though all 4 hero silhouettes and 4 reactions remain clearly distinguishable on both `#EEF3FA` light and `#101A2B` dark.
- **No in-app playback check:** Sprite sheet runtime wiring (`src/art.ts`), Expo Web/iOS/Android GPU memory & decoding performance, and physical device appearance have not been tested in this art-only task.
- **Celestial islands out of scope:** This deliverable covers hero skins and reaction emotes only (`art/celestial-heroes/` and `assets/divine/`).
