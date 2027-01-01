# B01 v1   /   When the bridge takes weight

**Shots 05–06 · Blocking · 24 fps · Silent**
[Camera book](../storyboards/brand.md) · [Unit lock](../art-bible/README.md) · [Blender source](hinge.py) · [Checks and encoding](hinge_review.py)

The question in the insert is whether the wood will hold. Let the audience see the receiver take the end of the deck. Cut to the cat taking the same risk with a small forefoot. The post and the drifting flower hide a cut in distance so the little animal can take real steps. Hold long enough on the far bank to see Pip look for the person who solved it.

## Edit negative

| Film frame | Local frame | Action | Capture handoff |
| --- | --- | --- | --- |
| 288 | 0 | Leaves one and two seated. Last leaf starts 66° up. | First native hinge pose. |
| 296 | 8 | First flush contact. | Follow the native hinge frames in order. |
| 297–299 | 9–11 | 3.25°, .91°, seated. | The actual game seat cue belongs near 299. Keep the native offset. |
| 300–302 | 12–14 | 90 mm. Shoulder takes weight over feet still on the bank. Begin step. | f302 remains at the starting X, first travel at f303. |
| 303–323 | 15–35 | Walk right. The gold and red post crosses the moving camera. | Use the genuine recorded gait as a reference. Keep the leading step clear. |
| 324–344 | 36–56 | Blossom and its shadow meet. First ring begins at 332. | Continue the crossing behind the insert. |
| 345–361 | 57–73 | Emerge on the other side. | Match on the far post. |
| 362–381 | 74–93 | Weight lands, tail follows and gaze turns. | The native curious cue is near 362. The specialist observed last sprite travel at 363. Fit the shot on the reaction, retain the complete audio. |
| 382 | 94 | Look handle into shot 07. | Outside the encoded clip. |

For a conform with a 48 kHz session, frame 288 begins at sample 576000. Nominal seat f299 is 598000, f362 is 724000 and the exclusive edit f382 is 764000. Sound contacts are supplied separately by the capture unit. The blocking files contain no sound. The lead's later Fair plate starts at f768. Its local 33 and 98 cues go to f801 and f866, with the first confirmed frame at f867.

## Physical setup

Run the recipe in a fresh background Blender instance. It imports the original whittled `cat.build` and the cedar, pennon and blossom builders. Poses are evaluated from rest at absolute frame numbers. The body is a deforming mesh. Beads, nose and whiskers inherit one rigid head transform. The neck blends with the torso. Eye highlights retain the original paint. Four planted zones cancel bob, sway and forward motion during stance. Swing arches use a squared sine and the original .098-unit lift. Alternating support lets the sternum dip before the paw moves. The tail settles after the head. A two-thread CPU preview uses .008 voxel spacing. Restore the canonical .0045 for detail approval.

Every length is in metres after import. Pip uses .274696507 m per model unit, −18° presentation, lane y = −.14. The stride is .163101 m. Ten gait cycles span 60 film frames. The change in X origin at f345 happens entirely across the water cut. Never play this track across the whole bridge with an uninterrupted camera. Rehearse a longer walk if the cut changes.

The 65 mm physical insert follows the tip down. Cameras W and V have distinct origins and 36 mm horizontal and vertical fit respectively. The original 40 mm establish is retained for registration. No image cards, baked focus, warped sprites or post zooms. The sun vector follows the bible. Sky and north bounce are artistic approximations pending grey-card and highlight calibration. The water surface and expanding rings are geometry for timing. Finish with reflected and refracted water, shadow break-up, bank detail and atmosphere after shot approval.

## Checks

The verifier reads each pose from the Blender export. It tests centre displacement between consecutive planted samples of each sole, minimum Z against nominal z0, and forward clearance of the sampled sole patches through f301. It excludes the change of bank at f345. It checks all 12 angles and every encoded frame against the corresponding PNG in display space. These checks concern sampled geometry and codec integrity. They do not certify a rigid-body simulation, per-pixel leg visibility or all possible mesh intersections.

## Locked blocking selection

Review **`.cache/quality/mesa/film/h06/W.mp4`** and **`.cache/quality/mesa/film/h06/V.mp4`**. Each has 94 native frames at 24 fps, 3.916667 s, H.264 with no audio stream. Wide is 320 × 180 and tall is 180 × 320. These are working previews. Use the compiled cuts rather than playing the raw h03 sequence. In h06 see W-poses.jpg and V-poses.jpg for 20 keys each, receiver sheets for camera alternatives, compare sheets for the wipe, plant sheets for the final foot transfer, open.png for the decoded portrait opening and check.json for geometry. See the f382 handles in h03.

- **0.000–0.500 s.** West of the receiver the moving edge stays clear of the near brass target. H03 from the east put the target over the seam. H05 changes side while staying south. H06 backs the portrait camera out enough to retain the round rim. Frame 296 seats, 297 lifts 94.49 mm at the tip, 298 lifts 26.47 mm above rest, 299 returns.
- **0.500–1.500 s.** The initial lens test lost the muzzle behind the post by f310. Retain the later wipe on f323. The first front-right plant is f305. The shot includes the first visible forward displacement at f303.
- **1.500–2.375 s.** Use the blossom's shadow to read falling distance. Ripple contact f332. A jump in root X is hidden between this water shot and the tracked arrival. No digital zoom.
- **2.375–3.917 s.** The early stop had no planted samples at f360 and f361. The corrected deceleration keeps FR and HL planted from f359, HR at f361 and FL at f362. The head follows. No final freeze.

In the blocking assembly the original cedar leaves use a shortened final handrail bay on leaf 2 and a relieved underside at the receiver. Pivots, length and timing are unchanged. The relief limits the low nose sweep to 1.666667 m. Before bevels, sampled whole-degree angles from 0 to 66 gave 86.81 mm minimum longitudinal separation from the shortened rail end. This is a clearance estimate for this part. Check the complete joints and the exact receiver contact patch again at final mesh resolution.

Across 95 samples including the handle, two or more paws were down at every frame. Over 254 adjacent stance pairs the maximum sampled travel was 0.000454 mm rounded up. The mesh below .10 model units stayed at least 49.09 mm back through f301. These are numerical checks of a constrained rig, measured against the nominal plane. The verifier decoded every frame of both cuts and compared it with the corresponding input. Worst frame mean absolute RGB channel errors were 4.15 wide and 3.85 tall on a 0–255 scale. Visual review used consecutive strips and matched pose sheets. A full-speed screening with recorded audio remains open.

The low-resolution Survey sync04 contact log puts seat onset at 298.752 and its peak at 299.0865. First paw onset 304.128 precedes the visible plant by .872 frame. Curious onset 362.112. Preserve the high-resolution capture unit's final timings when available. Check the approved shared Fair plate in `.cache/quality/amrudin/fair-8700-1798806523416/` during conform. No Fair media was altered here.

## Rebuild

Run from the project root with Blender 5.2, Python with Pillow, FFmpeg and FFprobe. Use a fresh single folder name. Each invocation is serial, CPU only. The first command renders a consolidated version using the latest receiver across all shots. The review conform used earlier frames outside the retakes, so a unified render can differ in small geometry and shading. No binary scene dependencies.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/hinge.py -- full01 --unit 20 --samples 4
python creative/animatics/hinge_review.py full01
```

For geometry alone add `--check` to both commands. A partial render uses `--frames 288:300` or a comma-separated frame list. The optional `--reverse-insert` opens the comparison angle. The reviewed assembly used `python creative/animatics/hinge_review.py h03 h02 --insert h05 --portrait h06`. This selects h03 for the action, h05 for f288–299 and f357–361, and h06 for the portrait f288–299. H02 supplies earlier comparison frames only. Encoding refuses existing movie names.

Next approve the f382 match into the look and reflection, then block shot 02 against the same bank coordinates. Before final rendering inspect contact shadows, rebalance mint water and cedar under the grey-card lock, model the actual shoreline behind the macro views, evaluate higher-sample temporal noise and check post clearance with motion blur. Preserve the whole sight at every gate.
