# Metre challenge

[Start](../design-log/metre-challenge/chromium-en-start.png) · [Fine control](../design-log/metre-challenge/webkit-sr-fine-car.png) · [Tower at the limit](../design-log/metre-challenge/webkit-sr-tower-max.png) · [Median review](../design-log/metre-challenge/chromium-en-results.png)

The integrated six-collection export passed all eight Chromium and WebKit profiles. The geometry check sampled 196 projections across all 21 specimens per browser pair. Maximum deviation was 0.035 CSS px. These are browser measurements. [Simulation and limitations](scale-trial.md).

Open Play → To Scale → Endless → Metre challenge ×5. The trial is optional solo practice. Back discards the attempt and returns to Play. The screen consumes only a locale and a back callback. It has no ticket, save, challenge link, unlock or reward path.

## What the player measures

Every item uses the same one-metre rod. Ten long divisions give decimetres, with a shorter mark halfway between each pair. The red mark is halfway up. Both feet share the same floor. The camera fits both subjects using the current estimate. For example, when estimating a length of two metres, the object's visible width spans twice the rod's height. For height and diameter the vertical span is used. This is a flat silhouette comparison of the supplied artwork. Perspective in the original render can affect the apparent depth.

The image bounds come from the benchmark dimensions and Scale anchors, plus the same fridge bounds as ScaleView. The rod and image share a single pixels-per-metre value. At large estimates the rod can be smaller than a display pixel. A pin marks its position. A corner inset shows the smaller view with an integer zoom factor when its projected size falls to 34 px or less. The camera and detail factor read the chosen size and image geometry only.

Drag the object up or right to grow, or drag the rail horizontally from anywhere. The first contact preserves the estimate. The dominant direction sticks for that gesture. Use plus and minus for coarse steps or toggle Fine tune for the next legal value. Fine dragging moves one step per five layout points. Reset returns to that item's starting value.

With the rail focused, arrows adjust, Shift plus an arrow moves one fine step, Page Up and Page Down move by a quarter octave, Home and End reach both limits, F toggles precision and R resets. Escape cancels a drag. Use Tab to reach Lock and Enter to submit. Losing window focus or document visibility during a web drag restores the prior value.

The main image must load before Lock works. Failed or stalled loads offer a retry after error or an eight-second timeout. Web reconnect also retries. Only the object image can arm the lock. The inset cannot arm it. On items two to five an unchanged starting value has a 245 ms double-press guard. Adjusting immediately clears the guard.

## Reveal

The existing `generateStaffTrial` deals five items. The screen uses `scaleTrial.score` and `trialScores` only after all five estimates. The review sorts the five scores for the median strip and keeps the comparison cards in play order. Each pair shares a scale within its own card. Very large errors can make one thumbnail subpixel, so both values remain labelled. A rounded 100 can include a close estimate. A new deal advances the seed and can draw some of the same specimens.

## Local verification

The shared guest service reads session and Daily status about every twelve seconds, even on the menu. During the challenge the test accepts only that same alternating pair, with no fields beyond the operation name. An early refresh, any answer, any extra payload, a changed save or an unexpected service fails the run. The optional `STAFF_POLL=1` holds the first specimen across a refresh. A Croatian WebKit tablet run on 8492 confirmed the two reads and the unchanged save. The full eight-profile rerun also passed.

From the checkout, run a web export with the integrated menu and an isolated loopback host.

```powershell
node_modules/.bin/expo.cmd export --platform web --max-workers 2 --output-dir .cache/quality/mesa/staff/build1
node tools/host.mjs .cache/quality/mesa/staff/build1 8351
```

In another shell run `node tests/staff-journey.mjs` and `node --test tests/scale-trial.test.mjs`. The browser script accepts a loopback-only `GAME_URL`. Optional filters are `ENGINE` and `LANGS`. The full run checks coverage of the 21-item pool per engine.

The script opens fresh guest contexts, sets language and display preferences locally and passes the opening round before taking the save snapshot. Playwright fixes wall time only at the menu to reproduce seeds 1, 256, 1232 and 443 without adding a seed selector to the app. Each profile completes five locks, checks every review row against the core, redeals, double-clicks once and leaves during the second item. It checks both range limits, the visible measurement span against the transformed rod, alignment at the floor, control bounds and hit centres. The compact Serbian run also drops the second asset and checks disabled submission and manual recovery.

## Observations

On the isolated 8351 web build, Chromium and WebKit each rendered all 21 pool entries. In the first full pass each engine checked 98 projections, including both endpoints for every specimen. The largest absolute difference between the projected axis span and the transformed rod height times the chosen value was 0.0349 CSS px. This measures DOM geometry using the same art bounds, not the precision of the physical models or the rasterized pixels.

| Profile | Seed | Median | Checks per engine | Maximum span error (px) |
| --- | ---: | ---: | ---: | ---: |
| Serbian 320×568, large, reduced | 1 | 83 | 26 | 0.0170 |
| English 390×844 | 256 | 81 | 24 | 0.0229 |
| Bosnian 430×932, large | 1232 | 77 | 24 | 0.0349 |
| Croatian 820×1060, large, keyboard | 443 | 81 | 24 | 0.0269 |

An additional Serbian run in both engines adds a 27th projection in that profile with seed 17 to check the long postbox label. It also walks the replay car to 3.47 m by coarse and fine keys. Minimum observed top clearance including that run was 12 CSS px. The script intentionally steers toward known errors to exercise the median. These scores do not measure human skill.

On 8405 the plinth ended abruptly and a subpixel staff was hard to locate. On 8408 the pointer and fade resolved those issues, but Enter could lose focus on a new item. Capturing the input method before React handles Enter restored keyboard focus on 8351. The tablet profile asserts focus on the next rail or the review scroll view after each lock. The local save payload was unchanged and the trial sent no non-GET requests.

Screenshots stay under `.cache/quality/mesa/staff/<port>/`. Compare `chromium-sr-whale-max.png` between 8405 and 8351. On 8351 see `webkit-sr-tower-max.png`, `webkit-sr-minimum.png`, `webkit-sr-postbox.png`, `chromium-sr-fine-car.png`, `chromium-en-results.png` and `webkit-bs-last.png`.

Mobile profiles use emulated taps and pointer drags. No physical device, native screen reader, haptic or sound playback verification was performed. The test disables audio in the guest settings.
