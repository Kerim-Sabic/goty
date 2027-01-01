# Witlands   /   The missing step

**B01 v1 · Camera, model and stage lock · Preproduction**

A small paw stops because there is nowhere to put it. Someone measures the distance. Hold on the moment the timber takes weight. That is the promise of the film. Return to the same paw under a sign big enough for a town. The audience can follow the little problem before they know the name of the game.

[Script and campaign plan](../scripts/brand.md) · [Shot book](../storyboards/brand.md) · [Landscape](../storyboards/brand.wide.webp) · [Portrait](../storyboards/brand.tall.webp)

## Unit lock for all departments

Work in Blender metres, 1 BU = 1 m. Z up. Origin at the left bank hinge on the finished walking surface. Travel +X to screen right. Camera south at −Y looking north toward +Y. Far rail +Y. Keep both cameras on the south side. Water z = −0.720. Near walking lane y = −0.140. Treat the visual boards as thumbnails. The figures below govern blocking.

* Survey seed 0 in Petalreach. Between post centres **5.000 m**. Foreground comparison rail **2.000 m**. In the native orthographic view both sights sit at x = .20 and .80, y = .28 of width within the .68-high canal plate. Preserve the 2/5 ratio in the puzzle. Return to the captured camera before inviting measurement. Perspective foreshortening belongs in the story shots.
* Use the cedar solids from `art/crossing/bridge.py`. Uniform scale 5/6 around each local hinge. Pivots (0,0,0), (5/3,0,0), (10/3,0,0). Seven planks per leaf. Walking width 1.2917 m. Rail line y = +.5625. Retain the underside beams, fasteners and narrow gilt reveal. Check the last free edge against its receiver at x = 5. Keep the boss clear of the paw lane.
* 24 fps progressive, first frame 0, exclusive cuts. f288–299 local Y angles in degrees **−66, −63, −57, −49, −39, −27, −14, −4, 0, −3.25, −.91, 0**. Third hinge is the hero. At f296 wood strikes, f297 rebound, f299 seated. At Lock show leaves 1 and 2 already seated. Only leaf 3 takes the hinge clock per `src/CrossingScene.tsx`. The bridge-seat sound request occurs at 11/12 of 500 ms, around f299. Preserve the recording offset. Keep the gap open before Lock. Resolve any beam intersections in a section test before surfacing. No full-span leap.
* f300–301 shift weight, f302 release the first foot, f362 far-bank match, f382 settled look. Original clock in `src/CrossingScene.tsx` has a 500 ms hinge, walk at 600 ms for 2500 ms and an 800 ms landing. The cut list rounds contacts to the nearest film frame. Use continuous game time on the plate. The physical unit cuts out distance behind the post and water insert. At true scale a .76 / 1.28 unit stride is about .1631 m. Ten cycles cover about 1.63 m. Do not drag planted feet to force a five-metre tracking shot.
* 36 mm horizontal gate, horizontal sensor fit on landscape. Establish at **40 mm**, (2.5, −8, 4.7) aiming at (2.5, 0, .18). **65 mm** third hinge, **90 mm** contact insert. Portrait gets a separate camera. Use 36 mm vertical fit, aim down the canal from the south-west and find the second post by travel. Keep native Survey orthographic in both. No blur baked into gameplay. Names B01_W, B01_V, B01_S and B01_F for wide, vertical, square and feed.
* Sun source direction from subject **(−.42, −.36, .83)**. Warm pale west key, cool north sky and canal return. **3:1** key to fill on a neutral grey card, measured separately in linear light, about 1.58 stops. Use Khronos PBR Neutral for scene review, sRGB stills. These are proposed film settings. Originals use their own studio setup.

## Pip   /   Model sheet

![The shipped Pip in slot zero followed by eight original Blender inspections](../characters/pip.webp)

Build from `art/scale/cat.py`, function `build()`, seed as authored, voxel .0045, root yaw −30° at studio match. The shipped `assets/scale/cat.webp` includes a floor shadow. The adjacent inspection is the same construction with transparent floor. For the crossing use −18° yaw and the planted gait of `art/crossing/pip.py`. The ball vignette has its own screen direction. Keep left and right anatomically consistent.

| Feature | Keep through every shot |
| --- | --- |
| Scale | Root 0.2746965071537259 m per local unit. Ground to ear design datum 1.09211436 units = 300 mm. A posed silhouette can be lower. The crossing sprite's 1.28 scale is a framing aid. |
| Head | Preserve the carved tilt about (.385, −.012, .712), XYZ (−7°, −9°, −37°). Move head, eye beads, nose and six tapered whiskers together. Head turn from neck (.242, 0, .476) following the landing recipe. |
| Face | Round .10 local radius eye beads with .054 opening. Keep painted yellow, lime and deep green iris, dark rim, two glints and pink button nose. Set the camera reference once, then direct gaze toward a physical mark. Limit eye aim to 7°. Never reproject eyes on camera moves. Respect the incised mouth. |
| Stance | FR (.300, −.100, .047), FL (.196, .100, .047), HR (−.288, −.128, .047), HL (−.152, .128, .047) in model space. Front and rear radii .083 and .090 along X, .067 across, .047 high. Carved toe lines. No grasping fingers. |
| Weight | Four phase offsets 2, 8, 5, 11 on 12 poses. Maintain contact through the stance half. Swing with the original .098 sine-squared lift and .018 × (1 − cos) body bounce. Pin the contact patch in world space. Shift chest toward the loaded diagonal before lifting a paw. Target ≤1 mm slip. |
| Paint | Orange #F5902A, light #FFBE62, stripe #C25A14, cream #FFF8EC, inner ear #FF9CAE, nose #F0667C. Follow the wood grain and preserve hook tail and cream tip. Keep studio wood roughness around .52, coat .16, enamel nose .22 and .8. Preserve the whittled surface without added fur. |

**Acting keys.** Curious at f48, pupils find the post, neck follows two frames later, ears remain part of the carved silhouette. At f81 a front paw unloads on the bank and the tail arrests a beat later. Anticipation at f296 starts with the eyes. The chest dips only after the rebound. At f362 the forefeet take weight before the tail catches up. At f382 Pip turns toward us just enough to clear the outside whiskers against water. Read the question and answer with the sound muted. Test the silhouette at 144 and 50 px. Keep at least one clean gap between muzzle and brass. Keep the idle mouth paint intact.

## Supporting cast, places and props

![Original shipped game gestures, costumes, vehicles, mechanisms, buildings and treasure](field-guide.webp)

Read by row. No relative world scale is implied by this sheet.

1. Crossing, landing and ball-touch frames come from `crossing/pip`, `canal-life/land` and `games/paw-tap` under assets. Frame numbers start at zero. Match the loaded shoulder in the ball tap. Allow spin only after contact. The blue knight keeps the gold winged helmet, dark visor, red plume and shield. Keep eyes visible under the brow.
2. Petalreach slot 3 is the Lockmaster with river otter. Preserve the cap badge, cuff, key, brass trim and relative partner height from the paired artwork. Turn the eyes first, tilt the cap with the skull, let the cuff lag. Lock palm to handle, curl the mitten around the far side, transfer load at the wrist. Keep the otter on its own feet. Use approved outfit geometry with its existing head-to-body ratio. For film blocking only start the standing human at three Pip ear heights and verify the railing clears their face. No new outfit or ownership claim.
3. The wing-clock airship belongs to Meridian. The Petalreach vehicle is a silk koi. Separate locations with a round brass match cut. Propeller turns on its shaft, gondola hangs below lift, cloth flag trails velocity. The Fair roof koi is fixed to the pavilion. Keep distinct silhouettes. Preserve the original vault sockets, red drop marker and gem chest. The chest is a collectible reference only.
4. Roof shapes and stacked land come from `art/realm`. For plate registration use tile centre (.50,.60), footprint .90 × .56, row advance .42, alternate offset .45. Build occluding rock undersides in depth for the crane. Keep the Fair deck height through all stages per `art/lantern-fair/fair.py`. The finished roof has clear air between the fish and both lamps. Use actual stage art for proof.

## Light, atmosphere and lettering

Start almost still. Soft wide daylight catches bevels on the camera-left edges. Age cedar locally around the hinge. Use the author's three plank hues #E79043, #EC9D51, #FFD080, painted edge #A33A2B and real metal caps with modest roughness variation. Keep the brass darker than Pip's cream toes except for the precise reflected key. Test the grey card, black bead and polished highlight together. The key stays fixed as the camera travels. Simulate sunrise with a raking reflection and distant peach sky, retaining the locked key for readable faces.

Keep the existing falls active before the solve. Refract the underside through water with IOR 1.333. Aim the first ripple at a falling petal, expand from its point of contact, break the reflected sun along the crest and let the energy die. A wet stalk springs back as the leaf sheds the drop. Show a pre-existing bloom opening in elapsed time. Keep garden rewards in their actual puzzle. Use separate low-density cloud banks below the rock roots and a backlit layer behind the distant roofs. Maintain a clear sightline to the hands and the eye glints. Wind moves cloud edges, pennants and petals in the same direction with different inertia.

Cut the main word from the shipped Black face in `assets/fonts/Black.ttf`. Check the font outlines and counters before beveling. Use a 2.4 m cedar crosspiece, inset aubergine face, raised brushed gilt WITLANDS, four brass caps, cream enamel motto in a recessed second course. Start at 8 mm relief, 1.5 mm round-over. Bricolage is the alternate for the motto if counters fill. Compose the small lines anew for each gate. Keep the dots of the I clear, every stem solid at 360 px display width and the inscription level for the last 72 frames. Use the post boss as the rivet template. Keep the sign supported by posts in the same world and let the moving shadow reveal the lettering.

## Reference audit

Local 8700 export matched all 35 WebPs tested against the worktree. Pip SHA-256 `bf7710c52dc55f14181421eab3849b87d20d36a9ccdb65f0d72581e5ad533dcc`. The inspection script measured distances at the original 768 px gate from `art/scale/anchors.json` to ear tip, ground centre, eye L, eye R and tail top of .525, .409, .439, .478 and .483 px. These are projection checks. Lighting and the floor shadow differ. The eight inspection views used Blender CPU Cycles, three threads, 384 square, 12 samples. They are reference renders only.

Run from the game root. Pick a new scratch folder each time. The last step refreshes the four small review sheets. Browser captures require the existing 8700 guest export. The two Fair board stills are private proof frames 060.png and 099.png from the lead. Supply their folder after ref02 if it differs from the shot book. No remote service is needed.

```sh
blender -b -t 3 --python-exit-code 1 -P creative/characters/pip_reference.py -- .cache/quality/mesa/film/ref02
node creative/storyboards/brand.capture.mjs
python creative/storyboards/brand.py ref02
```
