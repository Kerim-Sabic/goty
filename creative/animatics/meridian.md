# B01 · Meridian crossing | 22–32 s

24 fps, start inclusive and end exclusive. At the end of Pip’s look we share his point of view. A circle of light on water snaps into a watch. Pull away and the watch has wings. Wind in the pennant becomes air under the parachute. The following four cuts follow one movement of the eye through a globe, a ball, a numbered bead and a brass lock.

## 08 · Clock to canopy · f528–575

Use the clean cut at f528. The clock hands are already in silhouette, the sun still luminous in the enamel. Keep the first twelve frames close. The brass ribs peel out toward the edges as the ship overtakes the camera. From f540 the pennant and propeller give opposite clues to direction. The tall gate trails the wide reveal by about a frame and rises farther over the deck. At f551 let the city come up through the cloud break to the left. At f565 the dolly is almost at its stop. Keep flying through f575. No speed ramp or dissolve.

The two HD references are `.cache/quality/mesa/film/optixStory01/{W,V}527.png`. The match uses the bright disc within the central field, excluding the flower. Coordinates use top left origin and diameter as a fraction of picture width. They describe the projection of the cream dial inside its raised rim. The halo, hands, surrounding brass and changing exposure give a different pixel footprint.

| Gate | HD reflection target x, y, diameter | Exit dial x, y | Exit nose x |
| --- | --- | --- | --- |
| W | .499375, .466975, .266172 | .5564, .4860 | .8777 |
| V | .499980, .403366, .460478 | .5680, .4854 | .8885 |

Keep the 50 mm lens and 36 mm long gate. The opening is normal to the face. Ease around the nose by 36.7° wide and 41.8° tall. Different camera distances, pitch and optical shifts keep the vertical frame composed independently. At the exit the perspective makes the dial oval. Match attention and curvature on the globe cut, accepting the abrupt jump in scale.

The model comes from `art/realm/airways.py` and the skyline from `art/realm/meridian.py`. Local authoring units scale by 5.2 to metres for this flight, giving a roughly 13.4 m vessel, a film staging choice. The drive advances +5.18 m/s east and 1.15 m/s south. The envelope banks, the gondola pitches on four socketed stays, the four-blade rotor accelerates around its actual longitudinal hub and the divided fabric mesh carries a travelling fold from the fixed mast. A warm southwest sun lights the ribs against a blue sky fill. Use the back edge of the brass as the brightest metal. The clouds here are sculpted depth layers. Check their seams, the flag tip, fine rib highlights, cabin clearance and the tower crossing again in high resolution before final lighting approval.

## Rebuild and inspect

From the game root with Blender 5.2, Python with Pillow and FFmpeg on PATH. Each take needs a new name. One process, two CPU threads. No audio in the proxies.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/meridian.py -- review01 --unit 20 --samples 4
python -B creative/animatics/meridian_review.py review01
```

The review command needs the two f527 references above for the contact print. The render itself is independent. Find the take in `.cache/quality/mesa/film/meridian/`. The log `flight.jsonl` records each camera projection and render wall time. Use `--check` to exercise only the rig, or `--gate V --frames 528,551,575` to sample one axis. The lead can test the following in a separate process. The existing device selector runs before the shot and reapplies at render time. Use 240 units for a native UHD gate only after reviewing the HD crop.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/cycles_device.py -P creative/animatics/meridian.py -- hdTrial01 --configured-gpu --unit 120 --samples 6 --frames 528,551,575
```

## Capture unit · 09–12

Use isolated English guest play on the approved build. Record a clean native 9:16 image sequence at 24 fps, 24 frames of handles at each end plus the actual resolution of the turn. Log build, seed, viewport, DPR, game state, down/up and painted response frames. Keep one continuous app view per frame. Derive landscape detail from a single proportional crop of the original. When the cue and interaction cannot fit together use the whole app inside the approved inlay, then a tighter cut. Preserve all measurements, gesture direction, feedback, UI timing and identity. No replacement pointer, scores or restaged text.

| Frames | Action and visual bridge | Gate priority |
| --- | --- | --- |
| 576–623 | Touchdown. Bring the sphere in centred near the outgoing dial. Read the actual city. One controlled drag f581–595, Drop f598. Ride the canopy through the cut. | W establish city and sphere in the full gate before a closer canopy view. V keep Drop visible. Preserve any actual distance in the source. Avoid implying a landing during descent. |
| 624–671 | To Scale. Fresh intro, football at 22 cm and Pip initially 22 cm. Drag the ruler f632–650 to 30 cm. Lock size f657. | Match the globe edge to the ball. W show the pair then rail and value together. V retain both identities and the Lock control. Cut on the circular thumb. |
| 672–719 | One Line. Preplay to a legal corner. Start on the active endpoint f679, turn through the next numbered node by f705 and release f708. Choose a route ending horizontally. | W preserve the two adjacent nodes and visible trail. V preserve the full board. Let the last horizontal run lead into the bolt. |
| 720–767 | Lockpick. Ordinary five-letter English, four letters already entered. Final key f727, Try f736. Hold genuine clue marks to f767. Choose a legal non-winning attempt so the clue remains. | W establish the keyboard then read all five dials at once. V keep keyboard and status in view. Cut brass socket to lamp at f768. |

These are target inputs. If the engine settles later, send the actual event map and handles for editorial review. Leave the state transitions intact. Keep the original game contacts separate at 48 kHz. At 2,000 samples/frame the five boundaries from f576 through f768 are 1152000, 1248000, 1344000, 1440000 and 1536000. Preserve Fair local 0 at f768, review at f801 and acknowledgement at f866. Use either the embedded contacts or their matching stems once.

`boards.png` uses archived EN views from `design-log/` identified in the review source. The top row tests subject detail only. The lower row preserves full historical app proportions. These are framing references, including an earlier Lockpick interface. Replace with current real takes for conform.

## Flight02 review

In `.cache/quality/mesa/film/meridian/flight02/` the two silent H.264 proofs are `W.mp4` (320×180) and `V.mp4` (180×320). Blender 5.2.3, CPU, two threads, four samples. The two gates finished in about 107 seconds combined. Each decoded to 48 consecutive frames at 24 fps, 2.000 s, no adjacent exact repeats. Worst frame mean absolute 8-bit RGB differences against source were 5.731 W and 4.354 V. The rig passed its socket distance and opening projection checks. Nose, tail and mast markers stayed inside the 4% inset for the last 16 frames. This marker test does not bound every blade.

I reviewed both decoded contact sheets (`W-motion.png`, `V-motion.png`, eight across) and the junctions in `cut.png`. The wider pullback leaves room ahead of the nose and separates the cabin from the towers. The propeller crosses the distant architecture briefly. Check blade contrast there at full size. These low-sample frames are for blocking. No real-time playback, sound, GPU or HD finish assessment.

If present, the last column of the cut sheet uses the actual 360×640 Paris pilot in `.cache/quality/claude/landing/pilot-2/selects/f576.png`. W shows a possible later detail at y157–360 to preserve the whole canopy and pin. Start on the complete app for the city. V uses the full pilot, with the globe centre at approximately (.50,.46) against the outgoing dial (.568,.485). The change of scale reads better as a direct cut than a graphic morph. Only the opening frame is referenced. The pilot drag and result are excluded.
