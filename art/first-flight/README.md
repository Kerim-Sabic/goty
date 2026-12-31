# First Flight

The four sky couriers wear the winged compass on their scarves and equipment. The knight carries the kestrel shield, the mage a ringed globe, the rogue a helm wheel and the barbarian a turbine hammer. On victory they spring up together, spread their hinged wings and lift their equipment in salute.

The original [KayKit Adventurers 1.0 characters](../../licenses/pack-sources.md), idle and cheer poses are covered by the [CC0 license](../../licenses/pack-adventurers.txt). This set uses Knight.glb with its visor, Mage.glb, Rogue.glb and Barbarian.glb. The monthly and wardrobe code supplies the rig, material maps, shoulder armor, render setup and lighting. The class equipment, crest, hinged wings, pennant, frame, capture ring and added choreography come from this folder. No embedded sound.

## Game integration

Use `outfitAsset(role,17)` for the equipped outfit after entitlement verification. Portraits are 512 px RGBA. Append `-cheer` for a 1024 × 768 sheet of twelve 256 px frames in reading order. Use the existing Lodge cheer clock of 1670 ms, then return to idle. Calm and reduced motion use the still. The map and store own selection, entitlement and placement.

Import the three decorative squares from [FirstFlight.tsx](../../src/FirstFlight.tsx). The images load by static require. Keep decorative wrappers transparent to pointer events.

| Element | Placement | Motion |
| --- | --- | --- |
| FounderFrame | Centre the full-body portrait at 76% of the square width | Still with a clear middle |
| FlightFlag | Place the foot of the pole at 19% across and 94% down the square | Twelve 160 px frames over 1200 ms, looping. Frame zero for Calm or reduced motion |
| FlightBurst | Centre on the captured tile at about 1.3 times tile width | Twelve 256 px frames over 800 ms. Mount active or switch false to true once. Calm and reduced motion show a stationary badge for the same interval |

All three take a numeric `size`. The burst also takes a boolean `active`. Let the capture go inactive between claims. Each atlas has four columns and three rows.

## Rebuild

Use the existing [monthly prerequisites](../monthly/README.md) and local Adventurers cache. From the repository root in PowerShell, run the following commands in order. The rig uses four CPU threads and one OptiX device. All intermediate images and proof sheets live in the ignored `.cache/amrudin-commerce` directory.

```powershell
python -B art/first-flight/pack.py paint
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender -b -t 4 --python-exit-code 1 --python art/first-flight/flight.py -- all
& $blender -b -t 4 --python-exit-code 1 --python art/first-flight/flight.py -- effects
python -B art/first-flight/pack.py idle
python -B art/first-flight/pack.py cheer
python -B art/first-flight/pack.py effects
python -B tests/first-flight-art.py
```

The proof reads the delivered WebPs, verifies dimensions and per-cell clearance, checks flag continuity, then compares every available raw alpha plane. It writes `phone.png` for light and dark sizes, `motion.png` for all 72 animation cells and a silent `flight.webp` preview of two flag periods at 25 fps. The preview is a timing reference, separate from the runtime sheets.

## Files

```text
art/first-flight/README.md
art/first-flight/flight.py
art/first-flight/insignia.py
art/first-flight/tailor.py
art/first-flight/victory.py
art/first-flight/decorations.py
art/first-flight/pack.py
assets/first-flight/knight.webp
assets/first-flight/knight-cheer.webp
assets/first-flight/mage.webp
assets/first-flight/mage-cheer.webp
assets/first-flight/rogue.webp
assets/first-flight/rogue-cheer.webp
assets/first-flight/barbarian.webp
assets/first-flight/barbarian-cheer.webp
assets/first-flight/frame.webp
assets/first-flight/flag.webp
assets/first-flight/burst.webp
src/FirstFlight.tsx
tests/first-flight-art.py
```
