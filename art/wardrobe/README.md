# Witlands Hero Wardrobe (`art/wardrobe/`)

Playable 3D hero wardrobe rendered locally in **Blender 5.2.3 LTS** (Cycles OptiX GPU, `OPENIMAGEDENOISE`, 4 threads) from the verified **CC0 1.0 KayKit Adventurers** pack ([licenses/pack-sources.md](../../licenses/pack-sources.md)). All custom headgear, pauldrons, weapon accents, and companion pets are original beveled geometry built via `art/realm/sculpt.py`. Zero AI imagery.

- **Owns:** `art/wardrobe/` and `assets/wardrobe/`
- **Scratch cache (gitignored):** `.cache/wardrobe/` (`textures/`, `portraits/`, `cheers/`, `review/`)

## Assets (`assets/wardrobe/` — 32 WebPs)

- **16 transparent portraits (`512×512` RGBA, centered, tight framing, full body crisp at 160 px):**
  - `assets/wardrobe/{knight,mage,rogue,barbarian}-{0,1,2,3}.webp`
- **16 unique 12-frame cheer sprite sheets (`1024×768` RGBA, `4×3` grid of `256×256` cells, row-major, zero-based):**
  - `assets/wardrobe/{knight,mage,rogue,barbarian}-{0,1,2,3}-cheer.webp`
  - Sampled at half-open intervals across KayKit's `Cheer` action (`start + i * (stop - start) / 12`, avoiding duplicate boundary frames).

### Theme & Companion Catalog

| Variant | Realm Theme | Knight | Mage | Rogue | Barbarian |
|---|---|---|---|---|---|
| `0` | **Cloudbreak** (Brass & Crimson) | Silver/brass plate, crimson plume, `1H_Sword` + `Badge_Shield` | Indigo robe, brass/cyan gem hat, `2H_Staff` + `Spellbook` | `Rogue.glb`, brass aviator goggles, swept crimson plume, clockwork songbird pet | Crimson cloth, cream fur, brass horns, `1H_Axe` + `Barbarian_Round_Shield` |
| `1` | **Emberfall** (Dragon Forge) | Obsidian/bronze plate, dragon horns, magma crest, `Spike_Shield`, **baby ember-drake pet** | Charcoal/ember robe, horn crown, floating magma crystal, brazier staff + `Spellbook` | `Rogue_Hooded.glb`, ember hood, bronze fang crest, **cinder-sprite pet** | Charcoal/crimson, obsidian horns, spiked pauldrons, dual `1H_Axe` |
| `2` | **Frostveil** (Ice Aurora) | Platinum/glacier plate, ice antlers, aurora prism, `Rectangle_Shield` | Glacier/violet robe, crystal halo, ice-star `1H_Wand` + `Spellbook`, **snow-owl pet** | `Rogue_Hooded.glb`, white fur ruff, aurora brow star, `1H_Crossbow` + `Knife_Offhand` | Glacier blue, snow-fur mantle, icicle horns, `2H_Axe`, **frost-puff pet** |
| `3` | **Sunken Crown** (Pirate Coral) | Navy/teal plate, coral cape, pirate tricorne + crown, pearl shield | Sea-teal robe, coral crown, gold **trident** staff + `Spellbook`, **crowned octopus pet** | `Rogue.glb`, corsair tricorne, gold-hilted daggers, **sea-parrot pet** | Teal/coral cloth, sunken gold coral crown, diving pauldron, anchor-axe, **hermit-crab pet** |

Note: Skin `(0,0)`, hair/brows `(1,0)`, eyes/black `(2,0)`, and Mage hands `(7,2)` are preserved untouched from KayKit's base 8×4 textures in all 16 palettes.

## Commands

```bash
# 1. Generate all 16 themed 8x4 palette textures into .cache/wardrobe/textures/
python art/wardrobe/palettes.py

# 2. Render portraits only (512x512, 36 samples, OptiX GPU, ~55s)
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python-exit-code 1 --python art/wardrobe/render.py -- --portraits-only

# 3. Render all 16 unique 12-frame cheer sheets (256x256, 18 samples, OptiX GPU, ~95s)
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python-exit-code 1 --python art/wardrobe/render.py -- --cheers-only

# Or render specific outfit(s) only:
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python-exit-code 1 --python art/wardrobe/render.py -- --only knight-1 --only mage-3

# 4. Pack WebPs, validate alpha/dimensions/framing/uniqueness, and build review sheets
python art/wardrobe/pack.py
```

Review contact sheets generated under `.cache/wardrobe/review/`:
- `portraits-light.png` (4×4 on `#EEF3FA`)
- `portraits-dark.png` (4×4 on `#101A2B`)
- `portraits-160px.png` (split light/dark phone thumbnail check)
- `cheers-sample.png` (frames `0, 3, 6, 9` for all 16 cheer sheets)

## Source Attribution

Base character rigs, meshes, animations (`Idle`, `Cheer`), and texture layouts: **KayKit Adventurers 1.0** by Kay Lousberg — CC0 1.0 Universal (`licenses/pack-sources.md`, `licenses/pack-adventurers.txt`). All custom theme palettes, headgear, pauldrons, weapon accents, and pets are original additions in `art/wardrobe/palettes.py` and `art/wardrobe/props.py`.
