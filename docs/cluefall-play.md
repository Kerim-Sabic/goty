# Cluefall guest journey

Set `GAME_URL` to the approved numeric loopback root, including the trailing slash. Run `node --no-warnings tests/cluefall-play.mjs` once with `BROWSER=chromium` and separately with `BROWSER=webkit`. Screenshots stay in `.cache/quality/cipher/cluefall/<port>/<engine>/`. Each context opens the private lab with seed 19. The router permits same-origin GET only and blocks the game service and sockets.

## Loopback build 8724

All eight journeys passed again after restricting the flag to loopback hosts and reserving two label lines at intermediate widths. The two English journeys also checked normal entry, Survey and Lockpick deep links. A second seed starts at 390×844, retains the second clue at 844×390 and shows the correct answer and 70 points after rotating back. [Screens](../design-log/cluefall/README.md).

The first orientation test compared the new viewport to a cached 320-pixel width. The revised assertion reads the live viewport, waits for the playfield to resize, then checks the target center and bounds. The first reload test compared the entire local journal. The actual gameplay save stayed unchanged but the simulation clock advanced. The test now checks the player save and permits only the expected clock change in the simulation.

## Served build 8723

Chromium and WebKit each passed EN 320×568, SR 320×568 large, BS 568×234 large and HR 640×320 large. Each profile checked all 14 distinct answers and crossed into the next deck. The test matches the four decoded assets, visible and accessible names, hit centers, clue text, reveal markers, explanations and totals to the shipped turn. The first two sets scored 210 and 110 with a deliberate miss on the cone. A repeated digit, a different answer after reveal, another hint at the limit and a rapid footer tap after Next left progress intact.

Chromium used touch cancellation. WebKit used a mouse drag off the choice before release. Both used real taps and keys. Reloading a 70-point review returned to the opening at zero. Escape or Back led to the fresh To Scale screen. The saved player record stayed identical, including zero XP and no rounds. The only journey field allowed to advance was the local simulation clock `solo.now`, observed on reload.

On 8722 long labels touched the tile lip. I inspected all 14 opening captures in Serbian Chromium and Bosnian WebKit on 8723. The two-line labels fit. In the 568×234 layout the snow on the mug and the suitcase ridges are tiny. Keep the later clues usable without fine visual discrimination. Browser emulation does not establish native accessibility or player difficulty.

## Replay limits

Run `node --no-warnings tests/cluefall-play.mjs --panels` without a browser. Memorize the correct ID for each unordered group of pictures in the first seed 19 deck. Predict each first-deck answer for seeds 0–255 from the group alone.

| Core sampled | Correct from group alone |
| --- | ---: |
| Original fixed groups | 3,584 / 3,584 |
| 8722 rotation | 854 / 3,584 |
| 8723 matching | 880 / 3,584 |

Excluding seed 19 gave 866 / 3,570 on the latest sample. All four objects in each of the 14 groups appeared as correct, with 49–79 appearances per pairing. Correct slots occurred 945, 881, 872 and 886 times. This measures one memorization strategy. The wording and the answer to an individual riddle remain learnable.
