# Frostveil wardrobe

The catalogue follows `docs/studio/v2-input.json` → `looks[32..39]` (zero based).
`packages/game-core/frostLooks.ts` exports `frostLooks` and `frostLook(id)`.
The ID format is `frostveil.<role>.<slug>.v1`. Labels cover English, Bosnian, Croatian and Serbian. The catalogue carries no unlock state.

| Slot | Set | Role | Slug | Action |
|---|---|---|---|---|
| 0 | Winter Survey (`survey`) | knight | fjord-ranger | A seal slides toward a hand-held towel. |
| 1 | survey | mage | snow-archivist | A white vole lands on the snow page and stamps it. |
| 2 | survey | rogue | glacier-skater | An ermine traces a figure eight below a split scarf. |
| 3 | survey | barbarian | cabin-builder | A beaver raises the roof tile as the chimney puffs. |
| 4 | Northern Theatre (`theatre`) | knight | aurora-patron | A silver hare jumps with the opening aurora. |
| 5 | theatre | mage | ice-organist | A glass owl cues six pipes in sequence. |
| 6 | theatre | rogue | mirror-dancer | A snow lynx leaps with the dancer. |
| 7 | theatre | barbarian | mountain-bass | A musk ox calf hums over a snow ripple. |

Under `assets/frostveil-wear/`, each numeric slot has a 512 px square still, a 256 px square `-pet` portrait and a `-cheer` WebP with twelve 256 px cells in four columns, row-major. The companion already appears in the still and cheer. Use the still for reduced motion. The grounded baseline is row 480 in the still and row 240 in the opening and closing cells.

## Rebuild

Run from the repository root with the existing Blender 5.2.3 LTS GPU setup and Python 3.12 with Pillow. The render uses the shared Meridian camera, wardrobe rig and Petalreach packer. The local scripts define the clothing geometry, materials, animals and motion. The camera stays fixed within each take.

```powershell
py -3.12 -B art/frostveil-wear/pack.py paint
foreach ($first in 0,4) {
  $slots = $first..($first+3)
  & 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' -b -t 4 --python-exit-code 1 --python art/frostveil-wear/render.py -- all @slots
  if ($LASTEXITCODE) { throw 'Render failed' }
}
py -3.12 -B art/frostveil-wear/pack.py all
py -3.12 -B tests/frost-looks-art.py --require-source
node --test tests/frost-looks.test.mjs
```

For a quick composition check use `proof` in place of `all` on the Blender line, then run the art test with `--proof` before rendering all frames. The test without options checks the shipped WebPs and compares any available raw alpha planes.

## Review

Local plates in `.cache/quality/mesa/frost/` show the original composition (`a-peak.png`, `a-horizons.png`) and revision (`peak.png`, `horizons.png`). The revision closes the gaps in the aurora, separates the seal from the towel, adds a blue page edge, covers the raised fists, shortens the scarf and lays the spare tile flat. Inspect `small.png` for 44 and 94 px silhouettes, `half.png` for portraits and `cheers.png` for all cells. At 44 px the page stamp and stitches are incidental details.

The final 24 files total 1,675,790 bytes. All 112 decoded alpha planes matched the source PNGs. The smallest edge clearance was 3.52% of cell width. Across the eight takes the mean absolute alpha change from first to last cell was at most 0.11% rounded, compared with 6.79–20.85% at maximum excursion. These measurements check silhouettes. The plates are local composites and do not exercise runtime timing, text fit or unlocks.
