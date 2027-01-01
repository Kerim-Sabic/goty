# The missing step   /   Discovery and reflection

B01 v1 · 24 fps · Separate cameras W and V
[3D source](discovery.py) · [Review and encoding](discovery_review.py) · [Earlier joint](hinge.md) · [Direction](../art-bible/README.md)

## Directing the turn

Pip asks a question with a foot. On the other bank the question has become an answer. Leave time to see that answer before the next little discovery pulls the eyes down. Echo the brass sight in the clearing reflection, then land the Meridian clock on the same screen position.

**02 A, across the shoulder.** The water stays visible ahead of the raised paw. The amber silhouette crosses the cool waterfall and the forefoot breaks free against blue. Keep this direction through the crossing. **02 B, from the water.** The foreground post gives depth and we see more of both eyes. The reach foreshortens and the shoulder competes with the muzzle. Keep this for a closer expression-led edit. The two cameras share the ruler insert. The later game plate is independently recorded.

| Global frames | Local at 24 fps | Performance and edit |
| --- | --- | --- |
| 48–69 | 02 +0–21 | Open on a planted stance. Beads tip first from f54. The neck begins to follow at f57. The torso shifts away from the front right leg. |
| 70–82 | 02 +22–34 | Unweight, then reach. Hold a breath at the edge. The cream hook follows the torso with a delay. Keep the look down through the paw. |
| 83–99 | 02 +35–51 | Withdraw. Dry touch at f94. Release the shoulder before cutting wider. |
| 100–119 | 02 +52–71 | Show the empty 5 m span and its physical 2 m measuring rail. The oblique orthographic shot keeps the two parallel lengths in proportion. Preserve the full rail. |
| 120 | Next shot | Cut to the native game. Keep the actual prompt, reference and distance controls. The model has no added lettering. |
| 382–405 | 07 +0–23 | Match the f382 look handle from 06. Lift the chest and chin just enough for a glimpse of pride. Keep the paws quiet. |
| 406–430 | 07 +24–48 | Follow Pip's gaze toward water. Let the torso settle. The lens closes the distance as the head dips. |
| 431–449 | 07 +49–67 | Cut on gaze to the bead carried by a real petal. The corolla starts to open from outside inward. |
| 450–461 | 07 +68–79 | The bead breaks free. The lower surface reaches nominal water between f453 and f454. Let the first ripple break the reflection. |
| 462–527 | 07 +80–145 | Drift off the opened flower and onto the reflected disc. Surface normals settle. Match the disc to the clock at f528. |

## Geometry and look

`discovery.py` imports the definitions above the shot loop in `hinge.py` using the Python syntax tree. It calls the actual H06 actor, bank and lighting setup in a fresh Blender scene. Keep both scripts together. H06 is unchanged. The existing whittled mesh, iris paint, bead radius, face assembly, six whiskers and root scale stay intact. Pitch acts about the head's transverse axis. Each eye rotates locally relative to its socket. Chest translation is cancelled at the planted feet. The lifted front paw has separate travel and lift curves. Contact metrics use the weighted forefoot zone and the same sole patches as H06.

The two banks remain at x = 0 and x = 5. The petal camera has a 90 mm lens. The 2 m comparator follows `art/crossing/bridge.py` with the authored three-unit section at two-thirds scale. The physical shot uses two brass caps, an ivory centre and submerged supports. Bridge-only piers and all three leaves are hidden before the solve. The background uses the world's blossom geometry, a new stepped cascade and independently phased runoff. Two warm area lights pick out the bank edges. The camera sees the painted surface, the original sun direction and a moving water field. A second, distant emissive sphere is visible to reflection rays, representing the low dawn disc. It is a designed reflection source. The water is a deformed mesh with an analytic travelling disturbance and a glossy enamel surface. Its depth and flow are art directed. Final refractive water and aerial volume are still a separate surfacing pass.

The droplet tracks the fifth zero-based outer petal through f449, then follows gravity at 9.81 m/s² to the ripple centre. The displacement function starts from the nominal z = −.72 plane. The reported impact solves that plane with the lower edge of the sphere. Small ripples, bevels, wind and the underlying mesh interpolation are outside the contact equation.

## Editorial sound handoff

The review cuts are silent. Keep the f94 paw on wood dry and small. Reserve the first water tick for f454. At 48 kHz relative to global f0 those frames start at samples 188000 and 908000. Leave clean air around the native measuring ticks and the four game cuts.

The local Survey take at `.cache/quality/nabke/bridge-film/take01/` begins its clean plate at f096. For shot 03, f120 is 24 frames into that plate. The lead capture's f120 reference is 2160 × 3840. Preserve the full width of the reference and both posts in the landscape insert. Its source rectangle including the caption is x56 y464 w2048 h1536 per the capture unit. Its native 3.0 m field reaches 5.0 m before Lock. Use the exact capture log for audio. The combined contacts file uses f000 while contacts-in096 uses f096. Pick the appropriate combined file or the isolated stems once.

The inspected take01 contact table places Lock at f287.472, bridge seat at f298.608 and the curious cue at f361.968. The curious peak is f366.04 and the clip ends by f368.88. Do not trigger it again in shot 07. Preserve the full H06 portrait receiver. Match the dawn fill and shoreline across the join before final compositing.

## Conform and review

The chosen take carries the uninterrupted side angle through the reach. Use 02-W or 02-V for that cut. The corresponding 02B variants keep the frontal angle. 02C takes B through f65 and A from f66. The split lands at local 0.750 s, before the weight change. The first impression is more personal but the change of screen position makes the movement harder to follow. Keep A unless the preceding sunrise shot already establishes Pip from the same side. All three versions end with the same physical comparator. The end of 02 and beginning of 07 are separated by gameplay and the hinge, so they are separate files.

For shot 07 take the earlier f382 frame as a handle only. Use the new f382 as picture. Across that join the largest measured difference between H06 and this pass for the four sole centres is under .002 mm. The render lighting and planting behind Pip changed. Relight the previous shot for the final edit to avoid a small contrast change. The returning look extends the gesture as a film performance. The actual game settles earlier. Do not pass this part off as gameplay.

The reflection cut to the Meridian clock has separate target marks for each lens. At f527 the centroid of pixels with R above 226 and G above 176 is (.490, .468) for W and (.483, .400) for V. The equivalent disc diameter from bright area is .261 and .435 of frame width respectively. Check against the graded shot. The motion needs to continue from that exact point outward to the hull.

For editorial review read opening sheets in two rows, camera A then B. The eyeline sheets bracket the f66 cut. Drop sheets compare the first near-pad trajectory above with the corrected bead below. Contact sheets isolate the paw and water contacts. The original unchecked drop landed at the edge of the pad. The replacement targets (2.950, −2.780, −.720) and gives 13.76 mm nominal lateral clearance after accounting for the sphere radius. The contact frame is f454. The reflected light divides briefly into bands at the crest. Test the strength of that effect under the final grade before adding spray.

The native gate movie is now available from the capture unit as `.cache/quality/nabke/bridge-film/take01/gate.mov`. It already includes PCM. Its local frame 24 is the first game frame here. Do not double its track with the contact stems.

## Review selection and reconstruction

Outputs below are relative to `.cache/quality/mesa/film/`. Keep the movies from d13. Earlier individual pictures include rejected poses.

* **d13/** has 02-W.mp4 and 02-V.mp4, opening alternatives 02B and 02C, and 07-W.mp4 and 07-V.mp4. Each 02 runs 72 frames (3 s), each 07 runs 146 frames (6.083333 s). Silent H.264, 24 fps, native 320 × 180 and 180 × 320. All 724 frames across eight encodes were decoded and compared with their respective source images. No adjacent duplicate decodes. Worst frame mean absolute channel error below 4/255. Visual review used stills, strips and full-size crops. Real-time screening and audio conform remain open.
* **d10/W081.png and V081.png** are the corrected native HD wrist stills. See d10/wrist.png for the earlier pinch and the articulated replacement. The front paw moves 46.15 mm forward and lifts 37.08 mm. The forward edge of the weighted zone stays 2.95 mm back from the gap. Maximum support-point displacement from initial stance was below .001 mm. The foreleg rotates from an elbow target and blends back into the level pad. Keep the carved elbow bend visible.
* **d08/W405.png, V405.png, W461.png and V461.png** are HD look and bloom candidates. **d09/W461.png** is a native UHD water test. d08 and d09 frame 081 are historical cost and comparison samples only. Always use the current rig for motion.
* **d14/W119.png** is the cleared 1920 × 1080 empty-bank still, without Pip, rail, sight faces or UI. The lead owns the housing, aperture and further plate renders. Clean mode accepts f100–199 with the same fixed camera. Only f119 was rendered in this mode.
* **d15/** tests the matching bridge stage in both gates at f288, 305, 332, 381 and 382. Use the same file to evaluate the original H06 angles and movement under this light. Finish the distant dark wedge at upper right in W288 and inspect the reflected highlight behind the falling blossom before locking production. H06 remains the approved blocking cut.

Blender 5.2 from the root, using a different fresh take name per command. These are individual recipes. Run one at a time. The specimen at 81 uses a native 1920 × 1080 gate. The 16 by 9 unit is 120 at HD and 240 at UHD. The portrait gate swaps dimensions. Ranges exclude the end.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P creative/animatics/discovery.py -- wrist01 --frames 81 --gate W --unit 120 --samples 4
blender -b --factory-startup -t 3 --python-exit-code 1 -P creative/animatics/discovery.py -- discovery01 --unit 20 --samples 4
blender -b --factory-startup -t 3 --python-exit-code 1 -P creative/animatics/discovery.py -- front01 --frames 48:100 --reverse-insert --unit 20 --samples 4
python creative/animatics/discovery_review.py discovery01 review01 --other front01
blender -b --factory-startup -t 3 --python-exit-code 1 -P creative/animatics/discovery.py -- bridge01 --frames 288,305,332,381,382 --unit 20 --samples 4
blender -b --factory-startup -t 3 --python-exit-code 1 -P creative/animatics/discovery.py -- bank01 --clean-bank --frames 119 --gate W --unit 120 --samples 4
```

For the approved review assembly use `python creative/animatics/discovery_review.py d06 review02 --other d07 --arms d11 d12 --master d08 d09 d10`. This picks up f450–454 from d07 and the corrected arms f70–93 from d11 and d12 respectively. Fresh full renders include those changes already. d13/report.json records the exact tests.

CPU is the default. The lead can pass `--configured-gpu` after the script separator in an already configured Blender process. This requests scene GPU rendering only. It does not enable a backend or write preferences. Verify the actual backend and memory independently. No GPU was tested here.

## Native time budget

Blender 5.2.3 Cycles on three CPU threads, 4 samples, fast CPU denoise and PNG output. Native trials warm up at 5 percent before timing the full-size render call. Build, warm-up, final compositing, higher sampling, motion blur and retries are excluded. No upscaling. Estimates multiply the mean by 218 frames per gate. The range multiplies the fastest and slowest individual frames. It is not a confidence interval.

| Size | Sample | Seconds per frame | One gate | Both serial |
| --- | --- | --- | --- | --- |
| 1920 × 1080 or reverse | 8 frames across W and V, including both wrist versions | 11.79–16.84, mean 14.79 | .90 h | 1.79 h, range 1.43–2.04 |
| 3840 × 2160 | 2 landscape frames, original wrist and bloom | 50.15–66.88, mean 58.51 | 3.54 h | 7.09 h, range 6.07–8.10 |

The UHD portrait estimate assumes equal cost per pixel. Benchmark native 1080 motion on the approved device before committing to UHD. Evaluate elbow silhouette, sparkle on the moving water, near-eye sharpness, shadow noise and visual continuity at the four cuts first. The tested 4-sample stills are candidates for review, not final-quality certification.
