# B01 01 · Between the banks

24 fps, first frame 0, out 48. The first cut is to the south-west 90 mm view in Discovery. Give the viewer a reason to look where Pip looks. Find the two flags and follow the falling petal into the space between them. Land the camera on the animal that has to cross it.

| Frames | Staging |
| --- | --- |
| 0–11 | Reveal the morning disc, ridge and floating rock roots. The lower cascade continues down into the cloud bank. |
| 12–27 | On the descent, keep both cedar ends legible. The flower falls through the empty span. Keep the water and two-metre rail in their authored positions. |
| 28–40 | Let the right bank leave the frame. Use the left post and the pale foam as visual guides toward Pip. |
| 41–47 | Aim into the same bank from the same side as 02. Slow at the end of the move. Cut to f048 on the planted pose, before the glance. |

A 40 mm camera uses the 36 mm long gate. W opens square to the gap. V starts higher and farther west to stack the banks in depth. This broad approach replaces the board's short lateral drift for the requested aerial. The camera cuts closer at f048. No synthetic zoom between images. Leave the fall audible through the cut. This recipe produces silent frames only.

## Set

`creative/animatics/hinge.py` supplies the original actor, camera setup and physical 5 m gap. The selected construction statements from `creative/animatics/discovery.py` retain the bank, posts, blossoms, ruler, water surface, waterfall, warm key and local bounce. The CLI and render loops are excluded. The three completed bridge sections and intermediate supports stay hidden as in the unsolved reach. `art/scale/cat.py` builds Pip at .274696507 m per model unit. Small reviews below unit 60 use .012 voxel sampling. The lead gate uses .008. The reach itself is unchanged.

The aerial adds the outer rim around the retained pool, lower waterfall, a Petalreach palace and cherries on each side from `art/realm/petalreach.py`, and separate wind-driven banks of sculpted cloud with scattering volumes around the foreground forms. The distant sun is visible only to camera. The original reflection and physical lighting stay in the Discovery rig. This expanded island is campaign scenery.

## Pilot and lead commands

Run from the game root, serially, after machine clearance. Choose a fresh take name for each Blender command. Output root is `.cache/quality/mesa/film/sunrise/`. The pilot evaluates all poses and renders ten per gate. The review appends the approved d06 f048 reference to each sheet. Use `--next` with a different sibling folder containing both frame images and `poses.jsonl` to replace that comparison.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/sunrise.py -- pilot01 --pilot --unit 20 --samples 4 --frames 0:48
python -B creative/animatics/sunrise_review.py pilot01
```

For the lead's HD trial, inspect foreground occlusion and the cut before rendering all frames. Replace the frame list with `0:48` for full motion. Add `--gate W` or `--gate V` for one orientation. The default renders W then V for each frame.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/cycles_device.py -P creative/animatics/sunrise.py -- hdTrial01 --unit 120 --configured-gpu --samples 16 --frames 0,12,24,40,47
```
