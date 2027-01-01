# B01 18 · Pip signs off

The Fair ends on a brass sphere. Pick it up on the left axle of the sign, follow the gold line and find Pip studying a red key. His front paw seats the key. The winged clock on the back of the inscription rolls away, leaving a line the player can read. Pip releases, lands, looks up and gives the camera the last beat. In portrait the sun returns in the water under the landing.

The scene runs at 24 fps from f1248 inclusive through f1439, eight seconds. Keep the first frame on the cut. The two 55 mm cameras have independent travel and framing. Both move into a paw detail by f1296, then pull out from f1320 to f1347. This revises the earlier board so the contact has enough room. At f1348 the inscription is level. Hold the type still for all 92 remaining frames. The last 72 frames are the quietest.

## Picture and mix marks

| Frame | Shot time | 48 kHz sample from shot start | Direction |
| --- | --- | --- | --- |
| 1248 | 0.000 | 0 | Carry the previous water through the match. No hit on the edit. |
| 1297 | 2.042 | 98000 | Pip shifts onto three paws. Leave space for the movement. |
| 1318 | 2.917 | 140000 | First contact. A small dry touch on lacquer. |
| 1323 | 3.125 | 150000 | Key bottoms out. Start a quiet brass ratchet with the half turn. |
| 1336 | 3.667 | 176000 | Spring returns under the toe. Let the mechanical sound thin out. |
| 1343 | 3.958 | 190000 | Inscription faces front and rebounds just over two degrees. |
| 1348 | 4.167 | 200000 | Seat the latch. Leave the following beat open for the line. |
| 1354 | 4.417 | 212000 | One soft cedar foot contact. Let the canal carry to the end. |

Add 2496000 samples for the full film clock. These are mix directions only. No sound was created or added.

## Construction

* The reference is the B01 art bible. Both inscriptions are actual extruded, bevelled curves cut from the local `assets/fonts/Black.ttf`. The gilt WITLANDS face has 12 mm relief. Cream enamel lettering has 8 mm relief. The wide leaf reads YOUR MIND BUILDS WORLDS. The tall leaf breaks after MIND. Both include the final period.
* The sign is a 2.4 m cedar header with an aubergine recess, two posts, four metal collars, a winged seal and a rotating teal inscription. The campaign line is physically on the other face. The sweep check reserves over 15 mm beneath the header. The broad lettering gains fill as the face turns toward the light.
* Pip uses the model in `art/scale/cat.py` and the actor definitions and scene setup in `creative/animatics/hinge.py`. The reach follows the wrist solution in `creative/animatics/discovery.py`. The 0.274696507 m scale stays fixed. Review gates below unit 60 use a .012 sampling grid. The HD command uses the original .008 grid. The shoulders and tail counter the moving front paw.
* The red cap travels 14 mm. Its housing radius is 35 mm. The brass sleeve starts 27 mm from the axis and ends at 61 mm. The wire starts at 48 mm, giving 8 mm of overlap into the housing and 13 mm into the sleeve. The line runs to the right upright. The spring return and axle are frame-driven. The film implies an internal linkage.
* Petalreach cherry trees, waterfalls, pavilion roofs and blossoms use `art/realm/petalreach.py` and `art/realm/sculpt.py`. The landing, foliage placement, clouds, disc, sign and mechanism are film staging. The red key is a story prop.

## Rebuild

Run from the game root. Give every run a fresh name. The output root is `.cache/quality/mesa/film/title/`. Check free system commit above 7.5 GiB before a local pilot. One two-thread CPU instance at a time.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/title.py -- pilot02 --pilot --frames 1248:1440 --samples 4 --unit 26
python -B creative/animatics/title_review.py pilot02
```

The review command expects the full two-gate pilot log and the 13 selects per gate. It uses the prior `.cache/quality/mesa/film/fair/lock01/` f1247 PNGs when available. For the lead's HD trial, first check these frames. For the full shot change the list to `1248:1440`. Add `--gate W` or `--gate V` for one orientation. Omit the pilot flag for continuous output.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P creative/animatics/cycles_device.py -P creative/animatics/title.py -- titleHD01 --configured-gpu --unit 120 --samples 16 --frames 1248,1318,1323,1333,1348,1354,1439
```

## Lock01 evidence

Review `.cache/quality/mesa/film/title/lock01/` with `cuts.png`, `phone.png`, `W-proof.png`, `V-proof.png` and `log.jsonl`. The first measured CPU pass stopped at float serialization. The fresh full pilot and review passed after correction. The first wide composition left the toe near the bottom edge. The chosen close-up places the key under the paw and shows the sleeve. The revised wide axle clears the header.

1. **Cut.** The projected smooth sphere centres in HD pixels are W (460.07,721.01) and V (264.18,1141.01), each within a pixel of the Fair target. The incoming metal is darker. Compare the upper-left highlight and the bright vertical sky gap in the HD grade.
2. **Touch.** Across the sampled mesh the gap was 1.16 mm at f1317 and within 0.3 mm of zero from f1318 through f1336. It rose to 1.77 mm at f1337. The other three support masks stayed within 0.3 mm of the landing. The returning sole is planted from f1354. The sleeve looks connected at phone scale. Recheck against the denser HD mesh.
3. **Read.** The projected lettering bounds stayed separate and stationary from f1348 through f1439. At 360 pixels across, W bounds are about 31 and 11 px tall. V bounds are 32, 19 and 19 px tall. I read both lines and the period in the phone print. The single wide line is the limiting size.
4. **Cost.** Blender 5.2.3 evaluated 192 times in two gates and rendered 26 stills at 416 × 234 and 234 × 416. Last save at 39.016 s, median per rendered frame 1.379 s W and 1.176 s V. Sampled peak working set was 1.47 GB. The HD cost is unmeasured.

No GPU run, continuous playback, HD proof or audio review in this pass. Check trunnion motion, small lettering, reflections and the denser paw contact in the lead render.
