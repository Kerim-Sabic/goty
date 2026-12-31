# Meridian wardrobe

The [eight studio briefs](studio/v2-input.json) map to [MeridianLook](../packages/game-core/meridianLooks.ts) in role order. Use `meridianLook(id)` for saved IDs. Only the versioned ID is stable across releases. The `station` and `concert` tags group the artwork. No purchase, reward or wear permission is implied.

| Slot | Look and companion | Action to check |
| --- | --- | --- |
| 0 | Stationmaster and clockwork pigeon | The ticket travels with the beak into the breastplate punch. The jaws close on frame 5 and retract to reveal the star. |
| 1 | Minute Reader and brass cricket | The cricket taps once on frame 4. Two half dials meet with both hands at noon on frame 5. |
| 2 | Rooftop Runner and mechanical gecko | The gecko alternates feet up the tilted sign. The brushes swing apart and a flag opens above it. |
| 3 | Lift Keeper and copper mouse | The mouse drives a wheel and the pulley shoulders turn as the platform rises with the keeper. |
| 4 | Velvet Usher and tuxedo beetle | The beetle jumps for the tassel. The curtains part as the miniature stage unfolds. |
| 5 | Orrery Conductor and silver moth | Both planets rotate while the moth traces a smaller orbit. The baton pivots at the palm. |
| 6 | Midnight Soloist and black songbird | Keys yield beneath three landings at frames 0, 4 and 8. The lapels close on the last beat. |
| 7 | Grand Carillon and wind-up bear | The bear bows at its hips as a wave passes through the nine telescoping pipes from left to right. |

## Placement

Each `meridian-wear/N` is a transparent 512 px square. The companion close-up `-pet` is 256 px square. The hero and buddy perform together in `-cheer`, a 1024 × 768 WebP with four columns and three rows. Read the 256 px cells left to right, starting at zero. Use 1,670 ms for one performance, then restore the portrait. Frame 6 at 835 ms is the held cheer. There is no sound or automatic playback in the assets.

## Rebuild

The local [monthly prerequisites](../art/monthly/README.md) supply the existing [CC0 base rig](../licenses/pack-adventurers.txt). The Meridian sources use the project's sculpt primitives, Petalreach palette and atlas helpers, First Flight enamel and the wardrobe light rig. Props and companions are procedural 3D meshes. The core poses come from the existing rig. Each pair shares a fixed orthographic camera fitted over the portrait and the full motion.

From the repository root with Python 3.12, Pillow and Blender 5.2 on the path, use a single four-thread OptiX job.

```powershell
py -3.12 -B art/meridian-wear/pack.py paint
blender -b -t 4 --python-exit-code 1 --python art/meridian-wear/shoot.py -- all
py -3.12 -B tests/meridian-looks-art.py --raw
py -3.12 -B art/meridian-wear/pack.py all
py -3.12 -B tests/meridian-looks-art.py --require-source
node --test tests/meridian-looks.test.mjs
```

Use `proof` in place of `all` on the Blender line for a portrait, companion and frame 6. Append slot numbers for a partial shoot. Finish the full shoot before packing. The art test writes `wardrobe.png`, `tabs.png`, `cheers.png` and `motion.webp` under `.cache/quality/amrudin/meridian/`. The raw check prefixes these with `raw-`. Without local render passes, omit `--require-source` to check the decoded art alone.
