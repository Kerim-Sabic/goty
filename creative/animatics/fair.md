# B01 · Light on the water

## Continuity

The conform for **09 is Hanoi**, replacing the Paris pilot. Checked `.cache/quality/claude/landing/pilot-6/selects/f576.png` at 360 × 640. Keep the genuine city and first aim, 1.0° N 85.9° E. The ring stays centred at x180 near y299. Use this reference in place of the Paris column of the earlier flight contact sheet. Never combine the two runs.

The local seventh contribution is already complete at the start of this section. Retain the genuine UI, including the 262 balance and reset terms, through f935. Fair source `.cache/quality/amrudin/fair-8700-1798806523416/167.png` is 1170 × 2532. The art inside it shows Flying koi 5/5. At f936 the film enters the model. The reveal is a cinematic arrangement of the eight original Petalreach tiles. It does not assert that buying the last lantern unlocks those tiles, makes a permanent town, or changes realm ownership.

| Frame range at 24 fps | Direction |
| --- | --- |
| 936–959 | Complete 14. Hold the central lamp badge across the cut. Push in along the sightline on the same bank. The whole picture changes from a receipt to water. |
| 960–1007 | 15. Pick up the light below the dock, follow it back to the source, then tilt to the silk fish. Keep its two supports planted. Wind takes the hanging paper first. |
| 1008–1127 | 16. Continue from the same 50 mm fish framing and widen to 35 mm over 46 frames. Let the eaves drop below the lens as the camera rises and moves south. The first clear water is the space between the two banks. |
| 1128–1247 | 17. Rise west toward the upper landing. Reveal the crane opposite the palace. Leave the open centre legible. Shift focus to the brass post and cut on the round highlight. |

The lamp fixture, workers, roof, red arch and fixed windsock are from `art/lantern-fair/fair.py`, final stage 5. Tile provenance is `art/realm/petalreach.py`, original floor and tile functions with their horizon seeds. The lookout, ridge, finite atmospheric layer, reflective canal and layout are film set dressing. Motion is generated in 3D. One local dock unit maps to ten metres. The camera faces north from the south bank. Silent review only. Retain existing contacts at Fair local 33 and 98 without repeating the acknowledgement at f936.

## Edit handoff

Frames start inclusive and end exclusive. Source coordinates are relative to the game root. The proof sheets fit the unaltered receipt onto navy for registration only. The lead owns the surrounding metalwork. W box in HD pixels is (738,60,444,960), V (96,0,888,1920). Override with `--wide X Y W H` and `--tall X Y W H` on both programs. The matched point is the raised central stud at source (585,1123.5). The camera matches its projection and derives initial distance from the 356 CSS pixel image width. A perspective view replaces the original orthographic stage. The dock is photographed separately on open water in 14, with the town and the foreground railing out of this insert. At the reflection cut the set changes to the town view.

End on the post. For shot 18 at 55 mm match its projected silhouette in HD, retaining the upper-left specular highlight. The round boss has radius 1.27 m at 12.70 m axial depth, a deliberately enlarged foreground scenic detail. Coordinates are from the upper left. For the silhouette centre use the perspective sphere bounds, which differ slightly from the projected origin. The decorative ring has its own edge.

| Gate | Projected origin | Smooth sphere centre | Approximate silhouette |
| --- | --- | --- | --- |
| W | 465,719 | 460,721 | 357 × 345 |
| V | 267,1139 | 264,1141 | 347 × 345 |

## Rebuild

Use a new take name each time. Keep render processes serial. The program writes under `.cache/quality/mesa/film/fair/`. At unit 36 or lower it simplifies small bevels to one segment. The camera path and geometry anchors are unchanged. Full HD is unit 120. Keep the CPU pilot and lead device trial separate.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/fair.py -- pilot01 --frames 936,947,959,960,979,1007,1008,1050,1102,1128,1180,1218,1231,1247 --samples 4
python -B creative/animatics/fair_review.py pilot01
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/fair.py -- rig01 --check --frames 936:1248
python -B creative/animatics/fair_review.py rig01
```

For the lead only, test the registered cuts and fine brass before committing to the full range. The optional gate switch is `--gate W` or `--gate V`. The default interleaves both.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/cycles_device.py -P creative/animatics/fair.py -- hd01 --configured-gpu --unit 120 --frames 936,960,1007,1128,1247 --samples 6
```

## Evidence and limits

The reviewed take is `.cache/quality/mesa/film/fair/lock01/`. See `W-proof.jpg`, `V-proof.jpg` and the two `-fit.png` crops. Across the two gates, 28 CPU stills, 320 × 180 and 180 × 320, four samples each. The first pass had a stray foreground pole at f936. The second cleared that pole but lost part of the koi at the end of the push. The third protected the roofline and eliminated the camera jump at f1008. Lock01 cooled the muddy reflection, separated the gold from the water and gave the tail more room. The warm paper reflected in the water at f960 is the visual reason for the cut. Check the small eye and gold filament again at HD. The complete receipt occupies little space in landscape, so retain the reading time before the cut.

* Badge projection at f936 agreed with the chosen receipt point within .001 HD pixel in both logs. This is numerical registration to a manually estimated image coordinate. The silhouette and illumination differ. At 360 wide the W dock is about 65 pixels across.
* At f960 the virtual lamp centre projects to (.5,.5) in both gates. Ripples spread the actual reflection.
* At f1007 and f1008 the same eye position and koi projection hold through the change of camera logic. The separate `rig01/proof.jsonl` check evaluated 312 frames per gate. Positive focus throughout. Maximum centre travel per frame during the crane was .4655 m W and .4169 m V.
* The projected brass origins at f1247 agree with the table to a pixel. Retain the approach from the left. The smooth silhouette calculation is a framing guide. Confirm the actual highlight and bevel in the HD sign test.

No full motion or HD render, real-time playback, audio review or GPU trial was done in this pass. Check fine reflections for shimmer and focus speed at 24 fps before approval. Blender 5.2.3 emits node API deprecation warnings. The CPU render and projection checks completed.
